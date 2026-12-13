"""Pure transformation, bucketing, and reconciliation helpers for TollPulse.

Kept under airflow_app/include/ so Airflow's DAG Processor does not scan it as a
DAG module, while both toll_analytics_dag.py and unit tests import the exact
same business logic.
"""

from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timedelta, timezone
import random
import time
from typing import Any, Callable, TypeVar
from zoneinfo import ZoneInfo

T = TypeVar("T")

PLAZA_ORDER: tuple[str, ...] = (
    "PLAZA_ERODE",
    "PLAZA_SALEM",
    "PLAZA_COIMBATORE",
)
SHIFT_ORDER: tuple[str, ...] = ("A", "B", "C")
DEFAULT_OPENING_FLOAT: float = 2000.0
DEFAULT_TZ: str = "Asia/Kolkata"

SUMMARY_HEADERS: list[str] = [
    "plaza_id",
    "total_vehicles",
    "total_revenue",
    "low_balance_count",
    "blacklisted_count",
    "fines_collected",
    "cash_collected",
    "generated_at_utc",
]

HOURLY_TRAFFIC_HEADERS: list[str] = [
    "date",
    "hour",
    "plaza_id",
    "vehicle_type",
    "vehicles",
    "toll_revenue",
    "low_balance_count",
    "blacklisted_count",
    "fines_collected",
    "cash_collected",
]

SHIFT_RECONCILIATION_HEADERS: list[str] = [
    "shift_date",
    "shift",
    "plaza_id",
    "opening_float",
    "cash_transactions",
    "cash_collected_total",
    "expected_cash",
    "declared_cash",
    "variance",
    "status",
    "declared_by",
    "declared_at_utc",
]

SHIFT_DECLARATIONS_HEADERS: list[str] = [
    "shift_date",
    "shift",
    "plaza_id",
    "declared_cash",
    "declared_by",
    "declared_at_utc",
    "note",
]

CASH_FINES_HEADERS: list[str] = [
    "txn_id",
    "timestamp",
    "shift_date",
    "shift",
    "plaza_id",
    "vehicle_type",
    "vehicle_plate",
    "toll_fee",
    "fine_amount",
    "cash_collected",
    "payment_mode",
    "receipt_no",
    "fastag_status",
]

LOW_BALANCE_HEADERS: list[str] = [
    "txn_id",
    "timestamp",
    "shift_date",
    "shift",
    "plaza_id",
    "vehicle_type",
    "vehicle_plate",
    "toll_fee",
    "fastag_status",
]

PLAZA_VEHICLE_HEADERS: list[str] = [
    "txn_id",
    "timestamp",
    "local_date",
    "local_hour",
    "shift_date",
    "shift",
    "plaza_id",
    "vehicle_type",
    "vehicle_plate",
    "toll_fee",
    "fastag_status",
    "payment_mode",
    "fine_amount",
    "cash_collected",
    "receipt_no",
]


def _hhmm_to_minutes(value: str, fallback: str) -> int:
    raw = (value or fallback).strip()
    parts = raw.split(":")
    if len(parts) != 2:
        parts = fallback.split(":")
    hours = int(parts[0])
    minutes = int(parts[1])
    if not (0 <= hours <= 23 and 0 <= minutes <= 59):
        raise ValueError(f"Invalid HH:MM time string: {value!r}")
    return hours * 60 + minutes


def parse_shift_config(
    shift_a_start: str = "06:00",
    shift_b_start: str = "14:00",
    shift_c_start: str = "22:00",
) -> dict[str, int]:
    """Parse shift start times (HH:MM) into minutes since local midnight."""
    return {
        "A": _hhmm_to_minutes(shift_a_start, "06:00"),
        "B": _hhmm_to_minutes(shift_b_start, "14:00"),
        "C": _hhmm_to_minutes(shift_c_start, "22:00"),
    }


def parse_utc_timestamp(ts_str: str) -> datetime:
    """Parse an ISO-8601 UTC timestamp string into an aware UTC datetime."""
    cleaned = str(ts_str).strip()
    if cleaned.endswith("Z"):
        cleaned = cleaned[:-1] + "+00:00"
    dt = datetime.fromisoformat(cleaned)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def utc_to_local_bucket(
    timestamp_str: str,
    tz_name: str = DEFAULT_TZ,
    shift_config: dict[str, int] | None = None,
) -> dict[str, Any]:
    """Convert a UTC timestamp into local date, hour (0-23), shift, and shift_date.

    Shift C spans midnight (22:00 to 06:00 by default) and is attributed to the
    shift_date on which it started.
    """
    cfg = shift_config or parse_shift_config()
    utc_dt = parse_utc_timestamp(timestamp_str)
    local_dt = utc_dt.astimezone(ZoneInfo(tz_name or DEFAULT_TZ))
    local_minutes = local_dt.hour * 60 + local_dt.minute
    local_date = local_dt.date()

    a_start = cfg["A"]
    b_start = cfg["B"]
    c_start = cfg["C"]

    if a_start <= local_minutes < b_start:
        shift = "A"
        shift_date = local_date
    elif b_start <= local_minutes < c_start:
        shift = "B"
        shift_date = local_date
    else:
        shift = "C"
        # Early-morning hours before Shift A belong to the Shift C that started yesterday.
        shift_date = local_date if local_minutes >= c_start else local_date - timedelta(days=1)

    return {
        "local_date": local_date.isoformat(),
        "local_hour": local_dt.hour,
        "shift_date": shift_date.isoformat(),
        "shift": shift,
    }


def _safe_float(value: Any, default: float = 0.0) -> float:
    if value is None or value == "":
        return default
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


def normalize_events(
    raw_events: list[dict[str, Any]],
    tz_name: str = DEFAULT_TZ,
    shift_config: dict[str, int] | None = None,
) -> list[dict[str, Any]]:
    """Deduplicate by txn_id, normalize fields, and backfill legacy events.

    Backward compatible with earlier 6-field events that lack payment_mode,
    fine_amount, cash_collected, receipt_no, or vehicle_plate.
    """
    cfg = shift_config or parse_shift_config()
    seen_ids: set[str] = set()
    cleaned: list[dict[str, Any]] = []

    for event in raw_events:
        if not isinstance(event, dict):
            continue
        txn_id = str(event.get("txn_id") or "").strip()
        if not txn_id or txn_id in seen_ids:
            continue

        plaza_id = str(event.get("plaza_id") or "").strip().upper()
        vehicle_type = str(event.get("vehicle_type") or "").strip().upper()
        fastag_status = str(event.get("fastag_status") or "").strip().upper()
        timestamp = str(event.get("timestamp") or "").strip()
        if not plaza_id or not vehicle_type or not fastag_status or not timestamp:
            continue

        toll_fee = round(_safe_float(event.get("toll_fee"), 0.0), 2)
        vehicle_plate = str(event.get("vehicle_plate") or "UNKNOWN").strip().upper() or "UNKNOWN"
        receipt_no = str(event.get("receipt_no") or "").strip().upper()

        raw_payment_mode = event.get("payment_mode")
        if raw_payment_mode:
            payment_mode = str(raw_payment_mode).strip().upper()
        elif fastag_status == "BLACKLISTED":
            payment_mode = "CASH_FINE"
        else:
            payment_mode = "FASTAG"

        if "fine_amount" in event and event.get("fine_amount") not in (None, ""):
            fine_amount = round(_safe_float(event.get("fine_amount"), 0.0), 2)
        elif fastag_status == "BLACKLISTED":
            fine_amount = toll_fee
        else:
            fine_amount = 0.0

        if "cash_collected" in event and event.get("cash_collected") not in (None, ""):
            cash_collected = round(_safe_float(event.get("cash_collected"), 0.0), 2)
        elif fastag_status == "BLACKLISTED":
            cash_collected = round(toll_fee + fine_amount, 2)
        else:
            cash_collected = 0.0

        bucket = utc_to_local_bucket(timestamp, tz_name=tz_name, shift_config=cfg)

        seen_ids.add(txn_id)
        cleaned.append(
            {
                "txn_id": txn_id,
                "plaza_id": plaza_id,
                "vehicle_type": vehicle_type,
                "vehicle_plate": vehicle_plate,
                "toll_fee": toll_fee,
                "fastag_status": fastag_status,
                "payment_mode": payment_mode,
                "fine_amount": fine_amount,
                "cash_collected": cash_collected,
                "receipt_no": receipt_no,
                "timestamp": timestamp,
                **bucket,
            }
        )

    return cleaned


def _ordered_plazas(found_plazas: set[str]) -> list[str]:
    ordered = list(PLAZA_ORDER)
    for plaza in sorted(found_plazas):
        if plaza not in ordered:
            ordered.append(plaza)
    return ordered


def build_summary_rows(
    clean_events: list[dict[str, Any]],
    generated_at_utc: str,
) -> list[dict[str, Any]]:
    """Aggregate per-plaza Summary metrics across all cleaned events."""
    stats: dict[str, dict[str, Any]] = defaultdict(
        lambda: {
            "total_vehicles": 0,
            "total_revenue": 0.0,
            "low_balance_count": 0,
            "blacklisted_count": 0,
            "fines_collected": 0.0,
            "cash_collected": 0.0,
        }
    )

    for event in clean_events:
        plaza = event["plaza_id"]
        bucket = stats[plaza]
        bucket["total_vehicles"] += 1
        bucket["total_revenue"] += float(event["toll_fee"])
        bucket["fines_collected"] += float(event["fine_amount"])
        bucket["cash_collected"] += float(event["cash_collected"])
        if event["fastag_status"] == "LOW_BALANCE":
            bucket["low_balance_count"] += 1
        elif event["fastag_status"] == "BLACKLISTED":
            bucket["blacklisted_count"] += 1

    rows: list[dict[str, Any]] = []
    for plaza in _ordered_plazas(set(stats.keys())):
        bucket = stats[plaza]
        rows.append(
            {
                "plaza_id": plaza,
                "total_vehicles": bucket["total_vehicles"],
                "total_revenue": round(bucket["total_revenue"], 2),
                "low_balance_count": bucket["low_balance_count"],
                "blacklisted_count": bucket["blacklisted_count"],
                "fines_collected": round(bucket["fines_collected"], 2),
                "cash_collected": round(bucket["cash_collected"], 2),
                "generated_at_utc": generated_at_utc,
            }
        )
    return rows


def build_hourly_traffic_rows(clean_events: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Aggregate events by (local_date, local_hour, plaza_id, vehicle_type)."""
    grouped: dict[tuple[str, int, str, str], dict[str, Any]] = defaultdict(
        lambda: {
            "vehicles": 0,
            "toll_revenue": 0.0,
            "low_balance_count": 0,
            "blacklisted_count": 0,
            "fines_collected": 0.0,
            "cash_collected": 0.0,
        }
    )

    for event in clean_events:
        key = (
            event["local_date"],
            int(event["local_hour"]),
            event["plaza_id"],
            event["vehicle_type"],
        )
        bucket = grouped[key]
        bucket["vehicles"] += 1
        bucket["toll_revenue"] += float(event["toll_fee"])
        bucket["fines_collected"] += float(event["fine_amount"])
        bucket["cash_collected"] += float(event["cash_collected"])
        if event["fastag_status"] == "LOW_BALANCE":
            bucket["low_balance_count"] += 1
        elif event["fastag_status"] == "BLACKLISTED":
            bucket["blacklisted_count"] += 1

    rows: list[dict[str, Any]] = []
    for (local_date, local_hour, plaza_id, vehicle_type), bucket in sorted(grouped.items()):
        rows.append(
            {
                "date": local_date,
                "hour": local_hour,
                "plaza_id": plaza_id,
                "vehicle_type": vehicle_type,
                "vehicles": bucket["vehicles"],
                "toll_revenue": round(bucket["toll_revenue"], 2),
                "low_balance_count": bucket["low_balance_count"],
                "blacklisted_count": bucket["blacklisted_count"],
                "fines_collected": round(bucket["fines_collected"], 2),
                "cash_collected": round(bucket["cash_collected"], 2),
            }
        )
    return rows


def build_cash_fines_rows(clean_events: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Extract all events involving cash collection or blacklisted fines."""
    rows: list[dict[str, Any]] = []
    for event in clean_events:
        if (
            event["fastag_status"] == "BLACKLISTED"
            or float(event["cash_collected"]) > 0
            or float(event["fine_amount"]) > 0
        ):
            rows.append(
                {
                    "txn_id": event["txn_id"],
                    "timestamp": event["timestamp"],
                    "shift_date": event["shift_date"],
                    "shift": event["shift"],
                    "plaza_id": event["plaza_id"],
                    "vehicle_type": event["vehicle_type"],
                    "vehicle_plate": event["vehicle_plate"],
                    "toll_fee": round(float(event["toll_fee"]), 2),
                    "fine_amount": round(float(event["fine_amount"]), 2),
                    "cash_collected": round(float(event["cash_collected"]), 2),
                    "payment_mode": event["payment_mode"],
                    "receipt_no": event["receipt_no"],
                    "fastag_status": event["fastag_status"],
                }
            )
    rows.sort(key=lambda r: r["timestamp"], reverse=True)
    return rows


def build_low_balance_rows(clean_events: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Extract all LOW_BALANCE events ordered most-recent first."""
    rows: list[dict[str, Any]] = []
    for event in clean_events:
        if event["fastag_status"] == "LOW_BALANCE":
            rows.append(
                {
                    "txn_id": event["txn_id"],
                    "timestamp": event["timestamp"],
                    "shift_date": event["shift_date"],
                    "shift": event["shift"],
                    "plaza_id": event["plaza_id"],
                    "vehicle_type": event["vehicle_type"],
                    "vehicle_plate": event["vehicle_plate"],
                    "toll_fee": round(float(event["toll_fee"]), 2),
                    "fastag_status": event["fastag_status"],
                }
            )
    rows.sort(key=lambda r: r["timestamp"], reverse=True)
    return rows


def build_plaza_vehicle_rows(
    clean_events: list[dict[str, Any]],
    plaza_id: str,
) -> list[dict[str, Any]]:
    """Extract all individual vehicle events for a single plaza, newest-first."""
    target_plaza = plaza_id.strip().upper()
    rows: list[dict[str, Any]] = []
    for event in clean_events:
        if event["plaza_id"] != target_plaza:
            continue
        rows.append(
            {
                "txn_id": event["txn_id"],
                "timestamp": event["timestamp"],
                "local_date": event["local_date"],
                "local_hour": int(event["local_hour"]),
                "shift_date": event["shift_date"],
                "shift": event["shift"],
                "plaza_id": event["plaza_id"],
                "vehicle_type": event["vehicle_type"],
                "vehicle_plate": event["vehicle_plate"],
                "toll_fee": round(float(event["toll_fee"]), 2),
                "fastag_status": event["fastag_status"],
                "payment_mode": event["payment_mode"],
                "fine_amount": round(float(event["fine_amount"]), 2),
                "cash_collected": round(float(event["cash_collected"]), 2),
                "receipt_no": event["receipt_no"],
            }
        )
    rows.sort(key=lambda r: r["timestamp"], reverse=True)
    return rows


def _latest_declarations_map(
    declarations: list[dict[str, Any]],
) -> dict[tuple[str, str, str], dict[str, Any]]:
    """Pick the latest declaration per (shift_date, shift, plaza_id) by declared_at_utc."""
    latest: dict[tuple[str, str, str], tuple[str, int, dict[str, Any]]] = {}

    for idx, decl in enumerate(declarations):
        if not isinstance(decl, dict):
            continue
        shift_date = str(decl.get("shift_date") or "").strip()
        shift = str(decl.get("shift") or "").strip().upper()
        plaza_id = str(decl.get("plaza_id") or "").strip().upper()
        if not shift_date or not shift or not plaza_id:
            continue

        declared_at = str(decl.get("declared_at_utc") or "").strip()
        try:
            sort_ts = parse_utc_timestamp(declared_at).isoformat() if declared_at else ""
        except ValueError:
            sort_ts = declared_at

        key = (shift_date, shift, plaza_id)
        prev = latest.get(key)
        if prev is None or (sort_ts, idx) >= (prev[0], prev[1]):
            latest[key] = (
                sort_ts,
                idx,
                {
                    "declared_cash": round(_safe_float(decl.get("declared_cash"), 0.0), 2),
                    "declared_by": str(decl.get("declared_by") or "").strip(),
                    "declared_at_utc": declared_at,
                },
            )

    return {k: v[2] for k, v in latest.items()}


def reconcile_base_shift_rows(
    base_rows: list[dict[str, Any]],
    declarations: list[dict[str, Any]] | None = None,
    opening_float: float = DEFAULT_OPENING_FLOAT,
) -> list[dict[str, Any]]:
    """Join base per-shift cash stats against the latest Shift_Declarations rows."""
    cash_stats: dict[tuple[str, str, str], dict[str, Any]] = defaultdict(
        lambda: {
            "cash_transactions": 0,
            "cash_collected_total": 0.0,
            "opening_float": float(opening_float),
        }
    )
    active_shifts: set[tuple[str, str]] = set()
    found_plazas: set[str] = set()

    for row in base_rows:
        shift_date = str(row.get("shift_date") or "").strip()
        shift = str(row.get("shift") or "").strip().upper()
        plaza = str(row.get("plaza_id") or "").strip().upper()
        if not shift_date or not shift or not plaza:
            continue
        active_shifts.add((shift_date, shift))
        found_plazas.add(plaza)
        cash_stats[(shift_date, shift, plaza)] = {
            "cash_transactions": int(_safe_float(row.get("cash_transactions"), 0)),
            "cash_collected_total": round(_safe_float(row.get("cash_collected_total"), 0.0), 2),
            "opening_float": round(_safe_float(row.get("opening_float"), opening_float), 2),
        }

    decl_map = _latest_declarations_map(declarations or [])
    for s_date, s_name, plaza in decl_map:
        active_shifts.add((s_date, s_name))
        found_plazas.add(plaza)

    plazas = _ordered_plazas(found_plazas)
    rows: list[dict[str, Any]] = []
    shift_rank = {name: idx for idx, name in enumerate(SHIFT_ORDER)}

    for shift_date, shift in sorted(
        active_shifts,
        key=lambda item: (item[0], shift_rank.get(item[1], 99), item[1]),
    ):
        for plaza in plazas:
            bucket = cash_stats[(shift_date, shift, plaza)]
            row_opening = round(float(bucket["opening_float"]), 2)
            cash_txns = int(bucket["cash_transactions"])
            cash_total = round(float(bucket["cash_collected_total"]), 2)
            expected_cash = round(row_opening + cash_total, 2)

            decl = decl_map.get((shift_date, shift, plaza))
            if decl is None:
                declared_cash: Any = ""
                variance: Any = ""
                status = "PENDING"
                declared_by = ""
                declared_at_utc = ""
            else:
                declared_cash = round(float(decl["declared_cash"]), 2)
                variance = round(declared_cash - expected_cash, 2)
                if abs(variance) < 1e-9:
                    variance = 0.0
                    status = "BALANCED"
                elif variance < 0:
                    status = "SHORT"
                else:
                    status = "OVER"
                declared_by = decl["declared_by"]
                declared_at_utc = decl["declared_at_utc"]

            rows.append(
                {
                    "shift_date": shift_date,
                    "shift": shift,
                    "plaza_id": plaza,
                    "opening_float": row_opening,
                    "cash_transactions": cash_txns,
                    "cash_collected_total": cash_total,
                    "expected_cash": expected_cash,
                    "declared_cash": declared_cash,
                    "variance": variance,
                    "status": status,
                    "declared_by": declared_by,
                    "declared_at_utc": declared_at_utc,
                }
            )

    return rows


def build_shift_reconciliation_rows(
    clean_events: list[dict[str, Any]],
    declarations: list[dict[str, Any]] | None = None,
    opening_float: float = DEFAULT_OPENING_FLOAT,
) -> list[dict[str, Any]]:
    """Compute per-(shift_date, shift, plaza_id) reconciliation rows.

    Joins expected cash (opening_float + cash_collected_total) against the latest
    row in Shift_Declarations for each booth shift.
    """
    cash_stats: dict[tuple[str, str, str], dict[str, Any]] = defaultdict(
        lambda: {"cash_transactions": 0, "cash_collected_total": 0.0}
    )
    active_shifts: set[tuple[str, str]] = set()
    found_plazas: set[str] = set()

    for event in clean_events:
        shift_date = event["shift_date"]
        shift = event["shift"]
        plaza = event["plaza_id"]
        active_shifts.add((shift_date, shift))
        found_plazas.add(plaza)

        cash_amt = float(event["cash_collected"])
        if cash_amt > 0:
            bucket = cash_stats[(shift_date, shift, plaza)]
            bucket["cash_transactions"] += 1
            bucket["cash_collected_total"] += cash_amt

    base_rows: list[dict[str, Any]] = []
    for shift_date, shift in active_shifts:
        for plaza in _ordered_plazas(found_plazas):
            bucket = cash_stats[(shift_date, shift, plaza)]
            base_rows.append(
                {
                    "shift_date": shift_date,
                    "shift": shift,
                    "plaza_id": plaza,
                    "opening_float": round(float(opening_float), 2),
                    "cash_transactions": int(bucket["cash_transactions"]),
                    "cash_collected_total": round(float(bucket["cash_collected_total"]), 2),
                }
            )

    return reconcile_base_shift_rows(
        base_rows=base_rows,
        declarations=declarations,
        opening_float=opening_float,
    )


def with_gspread_backoff(
    fn: Callable[[], T],
    max_retries: int = 5,
    base_delay: float = 1.0,
) -> T:
    """Execute a gspread API call with exponential backoff on HTTP 429 rate limits."""
    for attempt in range(max_retries):
        try:
            return fn()
        except Exception as exc:
            status_code = getattr(getattr(exc, "response", None), "status_code", None)
            msg = str(exc).lower()
            is_rate_limit = status_code == 429 or "429" in msg or "quota" in msg or "rate limit" in msg
            if not is_rate_limit or attempt == max_retries - 1:
                raise
            sleep_for = base_delay * (2**attempt) + random.uniform(0.0, 0.4)
            time.sleep(sleep_for)
    raise RuntimeError("Exhausted gspread retry attempts")
