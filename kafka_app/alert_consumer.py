from __future__ import annotations

import json

from kafka import KafkaConsumer

BOOTSTRAP_SERVERS = "localhost:9092"
TOPIC_NAME = "toll_events"
GROUP_ID = "toll-alert-group"

ALERT_STATUSES = {"BLACKLISTED", "LOW_BALANCE"}


def main() -> None:
    print(
        f"Starting alert_consumer (group={GROUP_ID}, topic={TOPIC_NAME}, "
        f"broker={BOOTSTRAP_SERVERS})..."
    )
    print("Monitoring for BLACKLISTED and LOW_BALANCE tags...")

    consumer = KafkaConsumer(
        TOPIC_NAME,
        bootstrap_servers=BOOTSTRAP_SERVERS,
        group_id=GROUP_ID,
        auto_offset_reset="earliest",
        enable_auto_commit=True,
    )

    try:
        for message in consumer:
            raw_bytes = message.value

            try:
                decoded = raw_bytes.decode("utf-8") if isinstance(raw_bytes, (bytes, bytearray)) else str(raw_bytes)
                payload = json.loads(decoded)
            except (UnicodeDecodeError, json.JSONDecodeError, TypeError):
                continue

            if not isinstance(payload, dict):
                continue

            status = payload.get("fastag_status")
            if status not in ALERT_STATUSES:
                continue

            plaza_id = payload.get("plaza_id", "UNKNOWN")
            txn_id = payload.get("txn_id", "UNKNOWN")
            vehicle_type = payload.get("vehicle_type", "UNKNOWN")

            print("=" * 72)
            print(f"[ALERT: {status}]")
            print(
                f"  plaza_id     : {plaza_id}\n"
                f"  txn_id       : {txn_id}\n"
                f"  vehicle_type : {vehicle_type}\n"
                f"  partition    : {message.partition}\n"
                f"  offset       : {message.offset}"
            )
            print("=" * 72)
    except KeyboardInterrupt:
        print("\nStopping alert_consumer...")
    finally:
        consumer.close()


if __name__ == "__main__":
    main()
