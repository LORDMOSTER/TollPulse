"""TollPulse Apache Airflow 3.x batch analytics DAG.

Reads raw Kafka-ingested JSONL events from the local lake, deduplicates by
txn_id, normalizes UTC events into Asia/Kolkata hours and shifts (A/B/C), builds
all summary/analytics CSV reports, reconciles shift cash against human-entered
Shift_Declarations, and syncs all tabs to Google Sheets.
"""

from __future__ import annotations

import csv
from datetime import datetime, timedelta, timezone
import json
import os
from pathlib import Path
import sys

import gspread
from airflow.sdk import dag, task

INCLUDE_DIR = Path(__file__).resolve().parents[1] / "include"
if str(INCLUDE_DIR) not in sys.path:
    sys.path.insert(0, str(INCLUDE_DIR))

from toll_transforms import (  # noqa: E402
    CASH_FINES_HEADERS,
    HOURLY_TRAFFIC_HEADERS,
    LOW_BALANCE_HEADERS,
    PLAZA_ORDER,
    PLAZA_VEHICLE_HEADERS,
    SHIFT_DECLARATIONS_HEADERS,
    SHIFT_RECONCILIATION_HEADERS,
    SUMMARY_HEADERS,
    build_cash_fines_rows,
    build_hourly_traffic_rows,
    build_low_balance_rows,
    build_plaza_vehicle_rows,
    build_shift_reconciliation_rows,
    build_summary_rows,
    normalize_events,
    parse_shift_config,
    reconcile_base_shift_rows,
    with_gspread_backoff,
)

RAW_EVENTS_PATH = INCLUDE_DIR / "data" / "raw" / "toll_events.jsonl"
PROCESSED_DIR = INCLUDE_DIR / "data" / "processed"
PROCESSED_CSV_PATH = PROCESSED_DIR / "toll_summary.csv"
HOURLY_CSV_PATH = PROCESSED_DIR / "hourly_traffic.csv"
SHIFT_CSV_PATH = PROCESSED_DIR / "shift_reconciliation.csv"
CASH_FINES_CSV_PATH = PROCESSED_DIR / "cash_fines.csv"
LOW_BALANCE_CSV_PATH = PROCESSED_DIR / "low_balance_alerts.csv"
PLAZA_ERODE_CSV_PATH = PROCESSED_DIR / "plaza_erode_vehicles.csv"
PLAZA_SALEM_CSV_PATH = PROCESSED_DIR / "plaza_salem_vehicles.csv"
PLAZA_COIMBATORE_CSV_PATH = PROCESSED_DIR / "plaza_coimbatore_vehicles.csv"
GOOGLE_CREDS_PATH = INCLUDE_DIR / "google_creds.json"

PLAZA_CSV_PATHS: dict[str, Path] = {
    "PLAZA_ERODE": PLAZA_ERODE_CSV_PATH,
    "PLAZA_SALEM": PLAZA_SALEM_CSV_PATH,
    "PLAZA_COIMBATORE": PLAZA_COIMBATORE_CSV_PATH,
}

TAB_SPECS: list[tuple[str, Path, list[str]]] = [
    ("Summary", PROCESSED_CSV_PATH, SUMMARY_HEADERS),
    ("Hourly_Traffic", HOURLY_CSV_PATH, HOURLY_TRAFFIC_HEADERS),
    ("Shift_Reconciliation", SHIFT_CSV_PATH, SHIFT_RECONCILIATION_HEADERS),
    ("Cash_Fines", CASH_FINES_CSV_PATH, CASH_FINES_HEADERS),
    ("Low_Balance_Alerts", LOW_BALANCE_CSV_PATH, LOW_BALANCE_HEADERS),
    ("PLAZA_ERODE", PLAZA_ERODE_CSV_PATH, PLAZA_VEHICLE_HEADERS),
    ("PLAZA_SALEM", PLAZA_SALEM_CSV_PATH, PLAZA_VEHICLE_HEADERS),
    ("PLAZA_COIMBATORE", PLAZA_COIMBATORE_CSV_PATH, PLAZA_VEHICLE_HEADERS),
]


def _write_csv(path: Path, headers: list[str], rows: list[dict]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=headers)
        writer.writeheader()
        for row in rows:
            writer.writerow({col: row.get(col, "") for col in headers})


def _read_csv_as_matrix(path: Path, headers: list[str]) -> list[list]:
    values: list[list] = [headers]
    if not path.exists():
        return values
    with path.open("r", newline="", encoding="utf-8") as handle:
        reader = csv.DictReader(handle)
        for row in reader:
            values.append([row.get(col, "") for col in headers])
    return values


def _get_or_create_worksheet(
    spreadsheet: gspread.Spreadsheet,
    title: str,
    headers: list[str],
    min_rows: int = 100,
) -> tuple[gspread.Worksheet, bool]:
    try:
        ws = with_gspread_backoff(lambda: spreadsheet.worksheet(title))
        return ws, False
    except gspread.WorksheetNotFound:
        ws = with_gspread_backoff(
            lambda: spreadsheet.add_worksheet(
                title=title,
                rows=max(min_rows, 100),
                cols=max(len(headers), 10),
            )
        )
        with_gspread_backoff(lambda: ws.update(range_name="A1", values=[headers]))
        return ws, True


@dag(
    dag_id="toll_analytics_pipeline",
    description="Hourly/on-demand ETL from raw Kafka JSONL lake to CSV and Google Sheets",
    start_date=datetime(2026, 12, 1),
    schedule="@hourly",
    catchup=False,
    default_args={
        "owner": "data-team",
        "retries": 2,
        "retry_delay": timedelta(minutes=2),
    },
    tags=["tollpulse", "kafka", "etl", "google-sheets"],
)
def toll_analytics_pipeline():
    @task
    def extract_raw_events() -> list[dict]:
        """Read raw JSONL toll events from disk. Fail if missing/empty so retries engage."""
        if not RAW_EVENTS_PATH.exists():
            raise FileNotFoundError(
                f"Raw lake file not found at {RAW_EVENTS_PATH}. "
                "Start lake_consumer.py and dispatch toll events first."
            )

        raw_events: list[dict] = []
        with RAW_EVENTS_PATH.open("r", encoding="utf-8") as handle:
            for line_num, line in enumerate(handle, start=1):
                stripped = line.strip()
                if not stripped:
                    continue
                try:
                    raw_events.append(json.loads(stripped))
                except json.JSONDecodeError as exc:
                    print(f"[WARN] Skipping malformed line {line_num}: {exc}")

        if not raw_events:
            raise FileNotFoundError(
                f"Raw lake file {RAW_EVENTS_PATH} exists but contains zero events."
            )

        print(f"Extracted {len(raw_events)} raw event(s) from {RAW_EVENTS_PATH}.")
        return raw_events

    @task
    def clean_and_deduplicate(raw_events: list[dict]) -> list[dict]:
        """Deduplicate by txn_id, normalize fields, and attach IST hour/shift buckets."""
        tz_name = os.getenv("TOLLPULSE_TZ", "Asia/Kolkata")
        shift_cfg = parse_shift_config(
            shift_a_start=os.getenv("SHIFT_A_START", "06:00"),
            shift_b_start=os.getenv("SHIFT_B_START", "14:00"),
            shift_c_start=os.getenv("SHIFT_C_START", "22:00"),
        )
        cleaned = normalize_events(raw_events, tz_name=tz_name, shift_config=shift_cfg)
        if not cleaned:
            raise ValueError("No valid records remained after cleaning and deduplication.")
        print(f"Cleaned and deduplicated down to {len(cleaned)} unique event(s).")
        return cleaned

    @task
    def aggregate_plaza_revenue(clean_events: list[dict]) -> str:
        """Compute Summary, Hourly_Traffic, base Shift_Reconciliation, Cash_Fines, and Low_Balance_Alerts CSVs."""
        generated_at_utc = datetime.now(timezone.utc).isoformat()
        opening_float = float(os.getenv("OPENING_FLOAT", "2000"))

        summary_rows = build_summary_rows(clean_events, generated_at_utc=generated_at_utc)
        hourly_rows = build_hourly_traffic_rows(clean_events)
        cash_fines_rows = build_cash_fines_rows(clean_events)
        low_balance_rows = build_low_balance_rows(clean_events)
        base_shift_rows = build_shift_reconciliation_rows(
            clean_events,
            declarations=None,
            opening_float=opening_float,
        )

        _write_csv(PROCESSED_CSV_PATH, SUMMARY_HEADERS, summary_rows)
        _write_csv(HOURLY_CSV_PATH, HOURLY_TRAFFIC_HEADERS, hourly_rows)
        _write_csv(CASH_FINES_CSV_PATH, CASH_FINES_HEADERS, cash_fines_rows)
        _write_csv(LOW_BALANCE_CSV_PATH, LOW_BALANCE_HEADERS, low_balance_rows)
        _write_csv(SHIFT_CSV_PATH, SHIFT_RECONCILIATION_HEADERS, base_shift_rows)

        for plaza_id in PLAZA_ORDER:
            plaza_rows = build_plaza_vehicle_rows(clean_events, plaza_id=plaza_id)
            _write_csv(PLAZA_CSV_PATHS[plaza_id], PLAZA_VEHICLE_HEADERS, plaza_rows)

        print(
            f"Wrote processed CSVs in {PROCESSED_DIR}: "
            f"Summary={len(summary_rows)}, Hourly={len(hourly_rows)}, "
            f"Shifts={len(base_shift_rows)}, CashFines={len(cash_fines_rows)}, "
            f"LowBalance={len(low_balance_rows)}"
        )
        return str(PROCESSED_CSV_PATH)

    @task
    def update_google_sheet(csv_path: str) -> str:
        """Reconcile against Shift_Declarations (never cleared) and rewrite DAG tabs."""
        sheet_id = os.getenv("TOLLPULSE_SHEET_ID", "").strip()
        if not sheet_id or sheet_id == "YOUR_GOOGLE_SHEET_ID":
            raise ValueError(
                "TOLLPULSE_SHEET_ID is not configured. Set it inside airflow_app/.env."
            )

        if not GOOGLE_CREDS_PATH.exists():
            raise FileNotFoundError(
                f"Google service account credentials not found at {GOOGLE_CREDS_PATH}."
            )

        opening_float = float(os.getenv("OPENING_FLOAT", "2000"))
        client = gspread.service_account(filename=str(GOOGLE_CREDS_PATH))
        spreadsheet = with_gspread_backoff(lambda: client.open_by_key(sheet_id))

        # 1. Ensure human-entered Shift_Declarations tab exists; NEVER clear it.
        decl_ws, _ = _get_or_create_worksheet(
            spreadsheet,
            title="Shift_Declarations",
            headers=SHIFT_DECLARATIONS_HEADERS,
            min_rows=200,
        )
        declarations = with_gspread_backoff(lambda: decl_ws.get_all_records())

        # 2. Finalize shift reconciliation CSV by joining latest declarations.
        base_shift_rows: list[dict] = []
        if SHIFT_CSV_PATH.exists():
            with SHIFT_CSV_PATH.open("r", newline="", encoding="utf-8") as handle:
                base_shift_rows = list(csv.DictReader(handle))

        final_shift_rows = reconcile_base_shift_rows(
            base_rows=base_shift_rows,
            declarations=declarations,
            opening_float=opening_float,
        )
        _write_csv(SHIFT_CSV_PATH, SHIFT_RECONCILIATION_HEADERS, final_shift_rows)

        # 3. Idempotent clear + full rewrite for every DAG-owned tab.
        for tab_name, path_override, headers in TAB_SPECS:
            target_path = Path(csv_path) if tab_name == "Summary" and csv_path else path_override
            matrix = _read_csv_as_matrix(target_path, headers)
            ws, _ = _get_or_create_worksheet(
                spreadsheet,
                title=tab_name,
                headers=headers,
                min_rows=len(matrix) + 25,
            )
            with_gspread_backoff(lambda w=ws: w.clear())
            with_gspread_backoff(lambda w=ws, m=matrix: w.update(range_name="A1", values=m))
            print(f"Synced tab '{tab_name}' ({len(matrix) - 1} data row(s)).")

        return f"Updated {len(TAB_SPECS)} tabs in Google Sheet {sheet_id}"

    raw_events = extract_raw_events()
    clean_events = clean_and_deduplicate(raw_events)
    csv_path = aggregate_plaza_revenue(clean_events)
    update_google_sheet(csv_path)


toll_analytics_pipeline()
