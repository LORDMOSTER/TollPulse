"""Seed or purge ~2 days of realistic TollPulse DEMO events in the raw lake.

Usage:
    python scripts/seed_demo_events.py          # Purge old DEMO- events and seed fresh ~2 days
    python scripts/seed_demo_events.py --purge  # Remove only DEMO- events (preserves real TXN-*)
"""

from __future__ import annotations

import argparse
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import random
from zoneinfo import ZoneInfo

RAW_LAKE_PATH = (
    Path(__file__).resolve().parents[1]
    / "airflow_app"
    / "include"
    / "data"
    / "raw"
    / "toll_events.jsonl"
)

IST = ZoneInfo("Asia/Kolkata")
PLAZAS = ["PLAZA_ERODE", "PLAZA_SALEM", "PLAZA_COIMBATORE"]
RTO_PREFIXES = {
    "PLAZA_ERODE": "TN33",
    "PLAZA_SALEM": "TN30",
    "PLAZA_COIMBATORE": "TN38",
}
VEHICLE_FEES = {
    "CAR": 100.0,
    "LCV": 150.0,
    "BUS": 200.0,
    "TRUCK": 250.0,
}

# Realistic hourly weights in IST (morning peak 8-11, evening peak 17-21, light overnight)
HOURLY_WEIGHTS = {
    0: 2, 1: 2, 2: 2, 3: 2, 4: 3, 5: 4,
    6: 6, 7: 9, 8: 14, 9: 16, 10: 14, 11: 10,
    12: 8, 13: 8, 14: 9, 15: 9, 16: 11, 17: 15,
    18: 18, 19: 17, 20: 13, 21: 9, 22: 5, 23: 3,
}


def _read_existing_non_demo(path: Path) -> list[str]:
    if not path.exists():
        return []
    preserved: list[str] = []
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        stripped = raw_line.strip()
        if not stripped:
            continue
        try:
            obj = json.loads(stripped)
            txn_id = str(obj.get("txn_id") or "")
            if txn_id.startswith("DEMO-"):
                continue
        except json.JSONDecodeError:
            pass
        preserved.append(stripped)
    return preserved


def purge_demo_events(path: Path = RAW_LAKE_PATH) -> tuple[int, int]:
    """Remove only DEMO- prefixed events from toll_events.jsonl.

    Returns (removed_count, remaining_count).
    """
    if not path.exists():
        return 0, 0

    lines = [line.strip() for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]
    preserved = _read_existing_non_demo(path)
    removed = len(lines) - len(preserved)

    path.parent.mkdir(parents=True, exist_ok=True)
    content = "\n".join(preserved) + ("\n" if preserved else "")
    path.write_text(content, encoding="utf-8")
    return removed, len(preserved)


def generate_demo_events(days: int = 2, seed: int = 42, end_date_ist=None) -> list[dict]:
    """Generate ~2 days of realistic IST toll events with 80/12/8 status mix."""
    rng = random.Random(seed)
    today_ist = end_date_ist or datetime.now(IST).date()
    start_date_ist = today_ist - timedelta(days=max(1, days) - 1)

    events: list[dict] = []
    seq = 1
    plaza_weights = [0.35, 0.38, 0.27]
    vehicle_choices = ["CAR", "LCV", "BUS", "TRUCK"]
    vehicle_weights = [0.46, 0.22, 0.14, 0.18]
    status_choices = ["OK", "LOW_BALANCE", "BLACKLISTED"]
    status_weights = [0.80, 0.12, 0.08]

    for day_offset in range(days):
        curr_date = start_date_ist + timedelta(days=day_offset)
        for hour in range(24):
            count = HOURLY_WEIGHTS[hour] + rng.randint(0, 2)
            for _ in range(count):
                minute = rng.randint(0, 59)
                second = rng.randint(0, 59)
                local_dt = datetime(
                    curr_date.year,
                    curr_date.month,
                    curr_date.day,
                    hour,
                    minute,
                    second,
                    tzinfo=IST,
                )
                utc_dt = local_dt.astimezone(timezone.utc)

                plaza = rng.choices(PLAZAS, weights=plaza_weights, k=1)[0]
                vtype = rng.choices(vehicle_choices, weights=vehicle_weights, k=1)[0]
                status = rng.choices(status_choices, weights=status_weights, k=1)[0]

                toll_fee = VEHICLE_FEES[vtype]
                plate_letters = "".join(rng.choices("ABCDEFGHJKLMNPQRSTUVWXYZ", k=2))
                plate_num = rng.randint(1000, 9999)
                vehicle_plate = f"{RTO_PREFIXES[plaza]}{plate_letters}{plate_num}"

                if status == "BLACKLISTED":
                    payment_mode = "CASH_FINE"
                    fine_amount = toll_fee
                    cash_collected = round(toll_fee + fine_amount, 2)
                    receipt_no = f"RCPT-{seq:06X}"
                else:
                    payment_mode = "FASTAG"
                    fine_amount = 0.0
                    cash_collected = 0.0
                    receipt_no = ""

                txn_id = f"DEMO-{curr_date.strftime('%Y%m%d')}-{seq:04d}"
                seq += 1

                events.append(
                    {
                        "txn_id": txn_id,
                        "plaza_id": plaza,
                        "vehicle_type": vtype,
                        "vehicle_plate": vehicle_plate,
                        "toll_fee": toll_fee,
                        "fastag_status": status,
                        "payment_mode": payment_mode,
                        "fine_amount": fine_amount,
                        "cash_collected": cash_collected,
                        "receipt_no": receipt_no,
                        "timestamp": utc_dt.isoformat(),
                    }
                )

    events.sort(key=lambda item: item["timestamp"])
    return events


def seed_demo_events(
    path: Path = RAW_LAKE_PATH,
    days: int = 2,
    seed: int = 42,
) -> tuple[int, int]:
    """Replace any existing DEMO- rows while preserving real events, then append fresh demo rows."""
    preserved = _read_existing_non_demo(path)
    demo_events = generate_demo_events(days=days, seed=seed)
    demo_lines = [json.dumps(evt) for evt in demo_events]

    all_lines = preserved + demo_lines
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("\n".join(all_lines) + "\n", encoding="utf-8")
    return len(demo_lines), len(preserved)


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed or purge TollPulse DEMO- events")
    parser.add_argument(
        "--purge",
        action="store_true",
        help="Remove only DEMO- prefixed events and exit",
    )
    parser.add_argument("--days", type=int, default=2, help="Number of IST days to seed (default: 2)")
    parser.add_argument("--seed", type=int, default=42, help="Random seed (default: 42)")
    args = parser.parse_args()

    if args.purge:
        removed, remaining = purge_demo_events()
        print(f"Purged {removed} DEMO- event(s). Preserved {remaining} non-DEMO event(s) in {RAW_LAKE_PATH}.")
        return

    seeded, preserved = seed_demo_events(days=args.days, seed=args.seed)
    print(f"Seeded {seeded} DEMO- event(s) into {RAW_LAKE_PATH} (preserved {preserved} existing event(s)).")


if __name__ == "__main__":
    main()
