from __future__ import annotations

import json
import threading
import uuid
from datetime import datetime, timezone
from typing import Literal

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from kafka import KafkaProducer
from kafka.errors import KafkaError
from pydantic import BaseModel

BOOTSTRAP_SERVERS = "localhost:9092"
TOPIC_NAME = "toll_events"

TOLL_FEES: dict[str, float] = {
    "CAR": 100.0,
    "LCV": 150.0,
    "BUS": 200.0,
    "TRUCK": 250.0,
}

PlazaId = Literal["PLAZA_ERODE", "PLAZA_SALEM", "PLAZA_COIMBATORE"]
VehicleType = Literal["CAR", "LCV", "BUS", "TRUCK"]
FastagStatus = Literal["OK", "LOW_BALANCE", "BLACKLISTED"]


class TollEventRequest(BaseModel):
    plaza_id: PlazaId
    vehicle_type: VehicleType
    fastag_status: FastagStatus
    vehicle_plate: str | None = None


app = FastAPI(
    title="TollPulse Producer API",
    description="FastAPI HTTP-to-Kafka producer for smart highway toll crossing events.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

_producer_lock = threading.Lock()
_producer: KafkaProducer | None = None


def get_producer() -> KafkaProducer:
    """Return a shared KafkaProducer instance, reconnecting if needed."""
    global _producer
    with _producer_lock:
        if _producer is None:
            _producer = KafkaProducer(
                bootstrap_servers=BOOTSTRAP_SERVERS,
                key_serializer=lambda k: k.encode("utf-8"),
                value_serializer=lambda v: json.dumps(v).encode("utf-8"),
                acks="all",
                request_timeout_ms=10000,
            )
        return _producer


def reset_producer() -> None:
    """Close and clear the cached producer after a broker failure."""
    global _producer
    with _producer_lock:
        if _producer is not None:
            try:
                _producer.close(timeout=2)
            except Exception:
                pass
            _producer = None


def generate_txn_id(now: datetime) -> str:
    return f"TXN-{now.strftime('%Y%m%d')}-{uuid.uuid4().hex[:6].upper()}"


def generate_plate(plaza_id: str) -> str:
    rto_map = {
        "PLAZA_ERODE": "TN-33",
        "PLAZA_SALEM": "TN-30",
        "PLAZA_COIMBATORE": "TN-38",
    }
    prefix = rto_map.get(plaza_id, "TN-33")
    suffix = uuid.uuid4().hex[:4].upper()
    return f"{prefix}-TP-{suffix}"


def publish_event(event: dict, key: str) -> dict:
    """Publish an event to Kafka synchronously and return broker metadata."""
    try:
        producer = get_producer()
        future = producer.send(TOPIC_NAME, key=key, value=event)
        metadata = future.get(timeout=10)
        return {
            "topic": metadata.topic,
            "partition": metadata.partition,
            "offset": metadata.offset,
        }
    except (NoBrokersAvailable, KafkaError) as exc:
        reset_producer()
        raise HTTPException(
            status_code=503,
            detail=f"Kafka broker unavailable at {BOOTSTRAP_SERVERS}: {exc}",
        ) from exc


@app.on_event("shutdown")
def shutdown_event() -> None:
    reset_producer()


@app.get("/api/health")
def health_check() -> dict:
    """Report API health and whether the Kafka broker is reachable."""
    try:
        producer = get_producer()
        kafka_connected = bool(producer.partitions_for(TOPIC_NAME))
    except (NoBrokersAvailable, KafkaError, Exception):
        reset_producer()
        kafka_connected = False

    return {
        "status": "ok",
        "kafka_connected": kafka_connected,
    }


@app.post("/api/toll-event")
def create_toll_event(request: TollEventRequest) -> dict:
    """Validate, enrich, and publish a keyed toll crossing event to Kafka."""
    now = datetime.now(timezone.utc)
    toll_fee = TOLL_FEES[request.vehicle_type]
    txn_id = generate_txn_id(now)
    plate = (request.vehicle_plate or "").strip().upper() or generate_plate(request.plaza_id)

    if request.fastag_status == "BLACKLISTED":
        payment_mode = "CASH_FINE"
        fine_amount = toll_fee
        cash_collected = toll_fee + fine_amount
        receipt_no = f"RCPT-{txn_id[-6:]}"
    elif request.fastag_status == "LOW_BALANCE":
        payment_mode = "FASTAG_LOW"
        fine_amount = 0.0
        cash_collected = 0.0
        receipt_no = ""
    else:
        payment_mode = "FASTAG"
        fine_amount = 0.0
        cash_collected = 0.0
        receipt_no = ""

    event = {
        "txn_id": txn_id,
        "plaza_id": request.plaza_id,
        "vehicle_type": request.vehicle_type,
        "vehicle_plate": plate,
        "toll_fee": toll_fee,
        "fastag_status": request.fastag_status,
        "payment_mode": payment_mode,
        "fine_amount": fine_amount,
        "cash_collected": cash_collected,
        "receipt_no": receipt_no,
        "timestamp": now.isoformat(),
    }
    kafka_meta = publish_event(event, key=request.plaza_id)
    return {
        "status": "PUBLISHED",
        "event": event,
        "kafka": kafka_meta,
    }


@app.post("/api/toll-event/corrupt")
def create_corrupt_event() -> dict:
    """Publish an intentionally invalid event to test Dead-Letter Queue isolation."""
    now = datetime.now(timezone.utc)
    corrupt_event = {
        "txn_id": generate_txn_id(now),
        "plaza_id": "PLAZA_ERODE",
        "vehicle_type": "UNKNOWN",
        "toll_fee": -50.0,
        "fastag_status": "OK",
        "timestamp": now.isoformat(),
    }
    kafka_meta = publish_event(corrupt_event, key=corrupt_event["plaza_id"])
    return {
        "status": "PUBLISHED_CORRUPT",
        "event": corrupt_event,
        "kafka": kafka_meta,
    }
