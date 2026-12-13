"""Unit tests for TollPulse timezone, shift, reconciliation, and idempotency logic."""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
import sys
import unittest

INCLUDE_DIR = Path(__file__).resolve().parents[1] / "include"
if str(INCLUDE_DIR) not in sys.path:
    sys.path.insert(0, str(INCLUDE_DIR))

from toll_transforms import (  # noqa: E402
    build_cash_fines_rows,
    build_hourly_traffic_rows,
    build_low_balance_rows,
    build_plaza_vehicle_rows,
    build_shift_reconciliation_rows,
    build_summary_rows,
    normalize_events,
    parse_shift_config,
    utc_to_local_bucket,
)


class TestTollTransforms(unittest.TestCase):
    def setUp(self) -> None:
        self.shift_cfg = parse_shift_config("06:00", "14:00", "22:00")

    def test_ist_conversion_and_shift_boundaries(self) -> None:
        # 2026-12-12 00:30 UTC == 2026-12-12 06:00 IST -> Shift A starts
        b_a = utc_to_local_bucket("2026-12-12T00:30:00+00:00", "Asia/Kolkata", self.shift_cfg)
        self.assertEqual(b_a["local_date"], "2026-12-12")
        self.assertEqual(b_a["local_hour"], 6)
        self.assertEqual(b_a["shift"], "A")
        self.assertEqual(b_a["shift_date"], "2026-12-12")

        # 2026-12-12 08:30 UTC == 2026-12-12 14:00 IST -> Shift B starts
        b_b = utc_to_local_bucket("2026-12-12T08:30:00Z", "Asia/Kolkata", self.shift_cfg)
        self.assertEqual(b_b["local_hour"], 14)
        self.assertEqual(b_b["shift"], "B")
        self.assertEqual(b_b["shift_date"], "2026-12-12")

    def test_shift_c_midnight_crossing_attribution(self) -> None:
        # 2026-12-12 18:00 UTC == 2026-12-12 23:30 IST -> Shift C started on 2026-12-12
        c_before_mid = utc_to_local_bucket("2026-12-12T18:00:00+00:00", "Asia/Kolkata", self.shift_cfg)
        self.assertEqual(c_before_mid["local_date"], "2026-12-12")
        self.assertEqual(c_before_mid["local_hour"], 23)
        self.assertEqual(c_before_mid["shift"], "C")
        self.assertEqual(c_before_mid["shift_date"], "2026-12-12")

        # 2026-12-12 20:45 UTC == 2026-12-13 02:15 IST -> Still belongs to Shift C of 2026-12-12!
        c_after_mid = utc_to_local_bucket("2026-12-12T20:45:00+00:00", "Asia/Kolkata", self.shift_cfg)
        self.assertEqual(c_after_mid["local_date"], "2026-12-13")
        self.assertEqual(c_after_mid["local_hour"], 2)
        self.assertEqual(c_after_mid["shift"], "C")
        self.assertEqual(c_after_mid["shift_date"], "2026-12-12")

        # 2026-12-13 00:29 UTC == 2026-12-13 05:59 IST -> End of 2026-12-12 Shift C
        c_end = utc_to_local_bucket("2026-12-13T00:29:00+00:00", "Asia/Kolkata", self.shift_cfg)
        self.assertEqual(c_end["shift"], "C")
        self.assertEqual(c_end["shift_date"], "2026-12-12")

    def test_latest_wins_declaration_join_and_all_four_statuses(self) -> None:
        raw = [
            {
                "txn_id": "TXN-1",
                "plaza_id": "PLAZA_ERODE",
                "vehicle_type": "CAR",
                "toll_fee": 100.0,
                "fastag_status": "BLACKLISTED",
                "payment_mode": "CASH_FINE",
                "fine_amount": 100.0,
                "cash_collected": 200.0,
                "receipt_no": "RCPT-001",
                "timestamp": "2026-12-12T04:00:00+00:00",  # 09:30 IST -> Shift A
            },
            {
                "txn_id": "TXN-2",
                "plaza_id": "PLAZA_SALEM",
                "vehicle_type": "BUS",
                "toll_fee": 200.0,
                "fastag_status": "BLACKLISTED",
                "payment_mode": "CASH_FINE",
                "fine_amount": 200.0,
                "cash_collected": 400.0,
                "receipt_no": "RCPT-002",
                "timestamp": "2026-12-12T05:00:00+00:00",  # 10:30 IST -> Shift A
            },
            {
                "txn_id": "TXN-3",
                "plaza_id": "PLAZA_COIMBATORE",
                "vehicle_type": "TRUCK",
                "toll_fee": 250.0,
                "fastag_status": "BLACKLISTED",
                "payment_mode": "CASH_FINE",
                "fine_amount": 250.0,
                "cash_collected": 500.0,
                "receipt_no": "RCPT-003",
                "timestamp": "2026-12-12T06:00:00+00:00",  # 11:30 IST -> Shift A
            },
            {
                "txn_id": "TXN-4",
                "plaza_id": "PLAZA_ERODE",
                "vehicle_type": "CAR",
                "toll_fee": 100.0,
                "fastag_status": "OK",
                "timestamp": "2026-12-12T10:00:00+00:00",  # 15:30 IST -> Shift B (0 cash -> PENDING)
            },
        ]
        cleaned = normalize_events(raw, "Asia/Kolkata", self.shift_cfg)

        declarations = [
            # Older Erode declaration (would have been SHORT)
            {
                "shift_date": "2026-12-12",
                "shift": "A",
                "plaza_id": "PLAZA_ERODE",
                "declared_cash": 1900.0,
                "declared_by": "First Clerk",
                "declared_at_utc": "2026-12-12T09:00:00+00:00",
            },
            # Newer Erode declaration (exact BALANCED: 2000 + 200 = 2200) -> latest wins!
            {
                "shift_date": "2026-12-12",
                "shift": "A",
                "plaza_id": "PLAZA_ERODE",
                "declared_cash": 2200.0,
                "declared_by": "Final Clerk",
                "declared_at_utc": "2026-12-12T09:15:00+00:00",
            },
            # Salem SHORT (expected 2400, declared 2350 -> -50)
            {
                "shift_date": "2026-12-12",
                "shift": "A",
                "plaza_id": "PLAZA_SALEM",
                "declared_cash": 2350.0,
                "declared_by": "Salem Clerk",
                "declared_at_utc": "2026-12-12T09:20:00+00:00",
            },
            # Coimbatore OVER (expected 2500, declared 2575 -> +75)
            {
                "shift_date": "2026-12-12",
                "shift": "A",
                "plaza_id": "PLAZA_COIMBATORE",
                "declared_cash": 2575.0,
                "declared_by": "Cbe Clerk",
                "declared_at_utc": "2026-12-12T09:25:00+00:00",
            },
        ]

        rows = build_shift_reconciliation_rows(cleaned, declarations=declarations, opening_float=2000.0)
        by_key = {(r["shift"], r["plaza_id"]): r for r in rows}

        self.assertEqual(by_key[("A", "PLAZA_ERODE")]["status"], "BALANCED")
        self.assertEqual(by_key[("A", "PLAZA_ERODE")]["variance"], 0.0)
        self.assertEqual(by_key[("A", "PLAZA_ERODE")]["declared_by"], "Final Clerk")

        self.assertEqual(by_key[("A", "PLAZA_SALEM")]["status"], "SHORT")
        self.assertEqual(by_key[("A", "PLAZA_SALEM")]["variance"], -50.0)

        self.assertEqual(by_key[("A", "PLAZA_COIMBATORE")]["status"], "OVER")
        self.assertEqual(by_key[("A", "PLAZA_COIMBATORE")]["variance"], 75.0)

        self.assertEqual(by_key[("B", "PLAZA_ERODE")]["status"], "PENDING")
        self.assertEqual(by_key[("B", "PLAZA_ERODE")]["expected_cash"], 2000.0)
        self.assertEqual(by_key[("B", "PLAZA_ERODE")]["declared_cash"], "")

    def test_backward_compatible_old_format_and_idempotency(self) -> None:
        old_events = [
            {
                "txn_id": "TXN-OLD-OK",
                "plaza_id": "plaza_erode",
                "vehicle_type": "car",
                "toll_fee": 100.0,
                "fastag_status": "ok",
                "timestamp": "2026-12-12T10:00:00Z",
            },
            {
                "txn_id": "TXN-OLD-BL",
                "plaza_id": "PLAZA_SALEM",
                "vehicle_type": "TRUCK",
                "toll_fee": 250.0,
                "fastag_status": "BLACKLISTED",
                "timestamp": "2026-12-12T10:05:00Z",
            },
            # Duplicate txn_id should be ignored
            {
                "txn_id": "TXN-OLD-BL",
                "plaza_id": "PLAZA_SALEM",
                "vehicle_type": "TRUCK",
                "toll_fee": 250.0,
                "fastag_status": "BLACKLISTED",
                "timestamp": "2026-12-12T10:05:00Z",
            },
            {
                "txn_id": "TXN-OLD-LB",
                "plaza_id": "PLAZA_COIMBATORE",
                "vehicle_type": "LCV",
                "toll_fee": 150.0,
                "fastag_status": "LOW_BALANCE",
                "timestamp": "2026-12-12T10:10:00Z",
            },
        ]

        run1 = normalize_events(old_events, "Asia/Kolkata", self.shift_cfg)
        run2 = normalize_events(old_events, "Asia/Kolkata", self.shift_cfg)
        self.assertEqual(len(run1), 3)
        self.assertEqual(run1, run2)

        bl = [r for r in run1 if r["txn_id"] == "TXN-OLD-BL"][0]
        self.assertEqual(bl["vehicle_plate"], "UNKNOWN")
        self.assertEqual(bl["payment_mode"], "CASH_FINE")
        self.assertEqual(bl["fine_amount"], 250.0)
        self.assertEqual(bl["cash_collected"], 500.0)

        fixed_ts = datetime(2026, 12, 12, 12, 0, 0, tzinfo=timezone.utc).isoformat()
        sum1 = build_summary_rows(run1, generated_at_utc=fixed_ts)
        sum2 = build_summary_rows(run2, generated_at_utc=fixed_ts)
        self.assertEqual(sum1, sum2)

        hr1 = build_hourly_traffic_rows(run1)
        hr2 = build_hourly_traffic_rows(run2)
        self.assertEqual(hr1, hr2)
        self.assertEqual(len(build_cash_fines_rows(run1)), 1)
        self.assertEqual(len(build_low_balance_rows(run1)), 1)

    def test_plaza_wise_vehicle_rows_ordering_and_fields(self) -> None:
        events = [
            {
                "txn_id": "TXN-ER-1",
                "plaza_id": "PLAZA_ERODE",
                "vehicle_type": "CAR",
                "vehicle_plate": "TN33AA1111",
                "toll_fee": 100.0,
                "fastag_status": "OK",
                "timestamp": "2026-12-13T04:00:00+00:00",
            },
            {
                "txn_id": "TXN-SL-1",
                "plaza_id": "PLAZA_SALEM",
                "vehicle_type": "BUS",
                "vehicle_plate": "TN30BB2222",
                "toll_fee": 200.0,
                "fastag_status": "LOW_BALANCE",
                "timestamp": "2026-12-13T04:10:00+00:00",
            },
            {
                "txn_id": "TXN-ER-2",
                "plaza_id": "PLAZA_ERODE",
                "vehicle_type": "TRUCK",
                "vehicle_plate": "TN33CC3333",
                "toll_fee": 250.0,
                "fastag_status": "BLACKLISTED",
                "timestamp": "2026-12-13T04:30:00+00:00",
            },
        ]
        cleaned = normalize_events(events, "Asia/Kolkata", self.shift_cfg)
        erode_rows = build_plaza_vehicle_rows(cleaned, "PLAZA_ERODE")
        self.assertEqual([r["txn_id"] for r in erode_rows], ["TXN-ER-2", "TXN-ER-1"])
        self.assertEqual(erode_rows[0]["cash_collected"], 500.0)
        self.assertEqual(erode_rows[1]["payment_mode"], "FASTAG")
        self.assertEqual(len(build_plaza_vehicle_rows(cleaned, "PLAZA_SALEM")), 1)
        self.assertEqual(len(build_plaza_vehicle_rows(cleaned, "PLAZA_COIMBATORE")), 0)


if __name__ == "__main__":
    unittest.main()
