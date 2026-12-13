from __future__ import annotations

import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from kafka import KafkaConsumer

BOOTSTRAP_SERVERS = "localhost:9092"
TOPIC_NAME = "toll_events"
GROUP_ID = "toll-lake-group"

REQUIRED_FIELDS = (
    "txn_id",
    "plaza_id",
    "vehicle_type",
    "toll_fee",
    "fastag_status",
    "timestamp",
)
VALID_PLAZAS = {"PLAZA_ERODE", "PLAZA_SALEM", "PLAZA_COIMBATORE"}
VALID_VEHICLES = {"CAR", "LCV", "BUS", "TRUCK"}
VALID_STATUSES = {"OK", "LOW_BALANCE", "BLACKLISTED"}

PROJECT_ROOT = Path(__file__).resolve().parent.parent
AIRFLOW_DIR = PROJECT_ROOT / "airflow_app"
INCLUDE_DIR = AIRFLOW_DIR / "include"
ENV_FILE = AIRFLOW_DIR / ".env"
CREDS_FILE = INCLUDE_DIR / "google_creds.json"

BASE_DATA_DIR = INCLUDE_DIR / "data"
RAW_DIR = BASE_DATA_DIR / "raw"
DLQ_DIR = BASE_DATA_DIR / "dead_letter"
RAW_FILE = RAW_DIR / "toll_events.jsonl"
DLQ_FILE = DLQ_DIR / "bad_events.jsonl"

if str(INCLUDE_DIR) not in sys.path:
    sys.path.insert(0, str(INCLUDE_DIR))

from toll_transforms import (  # noqa: E402
    PLAZA_VEHICLE_HEADERS,
    normalize_events,
    parse_shift_config,
    with_gspread_backoff,
)


def _load_airflow_env() -> dict[str, str]:
    vals: dict[str, str] = {}
    if ENV_FILE.exists():
        for raw_line in ENV_FILE.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            vals[k.strip()] = v.strip().strip('"').strip("'")
    return vals


class PlazaSheetLiveSync:
    """Streams valid toll events into per-plaza Google Sheets tabs (newest at row 2)."""

    def __init__(self) -> None:
        env_vals = _load_airflow_env()
        self.sheet_id = (os.getenv("TOLLPULSE_SHEET_ID") or env_vals.get("TOLLPULSE_SHEET_ID") or "").strip()
        self.tz_name = (os.getenv("TOLLPULSE_TZ") or env_vals.get("TOLLPULSE_TZ") or "Asia/Kolkata").strip()
        self.shift_cfg = parse_shift_config(
            shift_a_start=(os.getenv("SHIFT_A_START") or env_vals.get("SHIFT_A_START") or "06:00"),
            shift_b_start=(os.getenv("SHIFT_B_START") or env_vals.get("SHIFT_B_START") or "14:00"),
            shift_c_start=(os.getenv("SHIFT_C_START") or env_vals.get("SHIFT_C_START") or "22:00"),
        )
        self.enabled = bool(self.sheet_id and self.sheet_id != "YOUR_GOOGLE_SHEET_ID" and CREDS_FILE.exists())
        self._spreadsheet = None
        self._worksheets: dict[str, Any] = {}
        self._seen_txns: dict[str, set[str]] = {}

    def _get_spreadsheet(self):
        if self._spreadsheet is None:
            import gspread

            client = gspread.service_account(filename=str(CREDS_FILE))
            self._spreadsheet = with_gspread_backoff(lambda: client.open_by_key(self.sheet_id))
        return self._spreadsheet

    def _get_plaza_worksheet(self, plaza_id: str):
        if plaza_id in self._worksheets:
            return self._worksheets[plaza_id]

        import gspread

        ss = self._get_spreadsheet()
        try:
            ws = with_gspread_backoff(lambda: ss.worksheet(plaza_id))
            existing_ids = set(with_gspread_backoff(lambda: ws.col_values(1))[1:])
        except gspread.WorksheetNotFound:
            ws = with_gspread_backoff(
                lambda: ss.add_worksheet(
                    title=plaza_id,
                    rows=500,
                    cols=len(PLAZA_VEHICLE_HEADERS),
                )
            )
            with_gspread_backoff(lambda: ws.update(range_name="A1", values=[PLAZA_VEHICLE_HEADERS]))
            existing_ids = set()

        self._worksheets[plaza_id] = ws
        self._seen_txns[plaza_id] = existing_ids
        return ws

    def sync_event(self, payload: dict[str, Any]) -> bool:
        """Normalize a single event and insert at row 2 of its plaza tab. Never raises."""
        if not self.enabled:
            return False

        cleaned_list = normalize_events([payload], tz_name=self.tz_name, shift_config=self.shift_cfg)
        if not cleaned_list:
            return False
        event = cleaned_list[0]
        plaza_id = event["plaza_id"]
        txn_id = event["txn_id"]

        try:
            ws = self._get_plaza_worksheet(plaza_id)
            seen = self._seen_txns.setdefault(plaza_id, set())
            if txn_id in seen:
                return False

            row = [event.get(col, "") for col in PLAZA_VEHICLE_HEADERS]
            with_gspread_backoff(
                lambda: ws.insert_row(row, index=2, value_input_option="USER_ENTERED"),
                max_retries=2,
                base_delay=0.5,
            )
            seen.add(txn_id)
            return True
        except Exception as exc:
            print(f"[GSHEET_WARN] Live sync skipped for {txn_id} ({plaza_id}): {exc}")
            return False


def ensure_directories() -> None:
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    DLQ_DIR.mkdir(parents=True, exist_ok=True)


def append_jsonl(path: Path, record: dict[str, Any]) -> None:
    with path.open("a", encoding="utf-8") as fh:
        fh.write(json.dumps(record) + "\n")
        fh.flush()


def validate_event(payload: Any) -> list[str]:
    """Return a list of validation errors; empty list means valid."""
    if not isinstance(payload, dict):
        return ["Payload must be a JSON object"]

    errors: list[str] = []

    missing = [field for field in REQUIRED_FIELDS if field not in payload or payload[field] is None]
    if missing:
        errors.append(f"Missing required fields: {', '.join(missing)}")

    plaza_id = payload.get("plaza_id")
    if plaza_id is not None and plaza_id not in VALID_PLAZAS:
        errors.append(f"Invalid plaza_id '{plaza_id}'")

    vehicle_type = payload.get("vehicle_type")
    if vehicle_type is not None and vehicle_type not in VALID_VEHICLES:
        errors.append(f"Invalid vehicle_type '{vehicle_type}'")

    fastag_status = payload.get("fastag_status")
    if fastag_status is not None and fastag_status not in VALID_STATUSES:
        errors.append(f"Invalid fastag_status '{fastag_status}'")

    toll_fee = payload.get("toll_fee")
    if toll_fee is not None:
        if isinstance(toll_fee, bool) or not isinstance(toll_fee, (int, float)):
            errors.append(f"toll_fee must be numeric (got {type(toll_fee).__name__})")
        elif toll_fee <= 0:
            errors.append(f"toll_fee must be > 0 (got {toll_fee})")

    return errors


def route_to_dlq(
    raw_payload: Any,
    error_reason: str,
    partition: int,
    offset: int,
    txn_id: str = "UNKNOWN",
    plaza_id: str = "UNKNOWN",
) -> None:
    dlq_record = {
        "raw_payload": raw_payload,
        "error_reason": error_reason,
        "kafka_partition": partition,
        "kafka_offset": offset,
        "ingested_at_utc": datetime.now(timezone.utc).isoformat(),
    }
    append_jsonl(DLQ_FILE, dlq_record)
    print(
        f"[DEAD_LETTER] txn_id={txn_id} | plaza_id={plaza_id} | "
        f"partition={partition} | offset={offset} | "
        f"dest=dead_letter/bad_events.jsonl | reason={error_reason}"
    )


def main() -> None:
    ensure_directories()
    sheet_sync = PlazaSheetLiveSync()
    print(
        f"Starting lake_consumer (group={GROUP_ID}, topic={TOPIC_NAME}, "
        f"broker={BOOTSTRAP_SERVERS})..."
    )
    print(f"  Raw lake   : {RAW_FILE}")
    print(f"  DLQ file   : {DLQ_FILE}")
    print(f"  Live Sheet : {'ENABLED (per-plaza tabs)' if sheet_sync.enabled else 'DISABLED'}")

    consumer = KafkaConsumer(
        TOPIC_NAME,
        bootstrap_servers=BOOTSTRAP_SERVERS,
        group_id=GROUP_ID,
        auto_offset_reset="earliest",
        enable_auto_commit=True,
    )

    try:
        for message in consumer:
            partition = message.partition
            offset = message.offset
            raw_bytes = message.value

            try:
                decoded = raw_bytes.decode("utf-8") if isinstance(raw_bytes, (bytes, bytearray)) else str(raw_bytes)
                payload = json.loads(decoded)
            except (UnicodeDecodeError, json.JSONDecodeError, TypeError) as exc:
                raw_text = repr(raw_bytes)
                route_to_dlq(
                    raw_payload=raw_text,
                    error_reason=f"Malformed JSON payload: {exc}",
                    partition=partition,
                    offset=offset,
                )
                continue

            errors = validate_event(payload)
            if errors:
                txn_id = str(payload.get("txn_id", "UNKNOWN")) if isinstance(payload, dict) else "UNKNOWN"
                plaza_id = str(payload.get("plaza_id", "UNKNOWN")) if isinstance(payload, dict) else "UNKNOWN"
                route_to_dlq(
                    raw_payload=payload,
                    error_reason="; ".join(errors),
                    partition=partition,
                    offset=offset,
                    txn_id=txn_id,
                    plaza_id=plaza_id,
                )
                continue

            append_jsonl(RAW_FILE, payload)
            synced = sheet_sync.sync_event(payload)
            sheet_tag = f" + Sheet:{payload['plaza_id']}" if synced else ""
            print(
                f"[RAW_LAKE]    txn_id={payload['txn_id']} | plaza_id={payload['plaza_id']} | "
                f"partition={partition} | offset={offset} | "
                f"dest=raw/toll_events.jsonl{sheet_tag}"
            )
    except KeyboardInterrupt:
        print("\nStopping lake_consumer...")
    finally:
        consumer.close()


if __name__ == "__main__":
    main()
