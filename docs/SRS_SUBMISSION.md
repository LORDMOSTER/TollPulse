# Software Requirements Specification (SRS) — Data Engineering Submission Edition
## Project: TollPulse — Real-Time Smart Highway Toll & Traffic Analytics Pipeline

| Metadata | Details |
| :--- | :--- |
| **Document ID** | `SRS_SUBMISSION.md` (Data Engineering Evaluation Edition) |
| **Document Version** | 2.0 |
| **Project Name** | TollPulse |
| **Primary Focus** | Apache Kafka 3.9.2, Apache Airflow 3.4, Python 3.12+, Ubuntu WSL 2, Google Sheets API, Streamlit |
| **Companion Document** | `docs/SRS_FULL.md` (Full Engineering & UI/3D Build Specification) |
| **Target Audience** | Data Engineering Trainers, Reviewers, and Technical Evaluators |
| **Runtime Stack** | Java 17, ZooKeeper + Kafka 3.9.2 (Ubuntu WSL), Python (`fastapi`, `pydantic`, `kafka-python`), Astro CLI / Airflow 3.4 (`astro local`), Google Sheets (`gspread`), Streamlit |

---

## 1. Executive Summary & Scope

**TollPulse** is an end-to-end Data Engineering pipeline that models a three-plaza smart highway toll network (`PLAZA_ERODE`, `PLAZA_SALEM`, `PLAZA_COIMBATORE`). It demonstrates production-aligned patterns for:

1. **Real-Time Event Streaming (Apache Kafka 3.9.2):** Partitioned, key-ordered ingestion of toll crossing events into the `toll_events` topic with synchronous broker acknowledgments.
2. **Parallel Multi-Consumer Processing (Python):** Two independent consumer groups reading the same topic concurrently—one building a local JSONL raw data lake with Dead-Letter Queue (DLQ) fault isolation, and another emitting real-time security alerts for `BLACKLISTED` and `LOW_BALANCE` tags.
3. **Scheduled Batch Orchestration (Apache Airflow 3.4):** A retry-safe, idempotent TaskFlow DAG (`toll_analytics_pipeline`) managed via Astro CLI (`astro local`) that deduplicates raw JSONL records, aggregates plaza revenue into CSV, and publishes the `Summary` tab to Google Sheets.
4. **Live Reporting & Orchestration Control (Streamlit):** A lightweight Python analytics dashboard (`dashboard/app.py`) reading the Google Sheet `Summary` tab and triggering `toll_analytics_pipeline` via Airflow's REST API.

### 1.1 Simulated Toll Booth Event Generator (Client Layer)
To produce realistic streaming events without hand-crafting `curl` payloads during live demonstrations, a React + Three.js web app (`frontend/`) acts strictly as a **Simulated Toll Booth Event Generator**. It supports manual dispatch, interval-based traffic (`1s`–`3s`) in Normal or Rush Hour density across `PLAZA_ERODE`, `PLAZA_SALEM`, and `PLAZA_COIMBATORE`, and a single button to emit an intentionally malformed record for Dead-Letter testing. All requests flow through the FastAPI producer via:

* `POST http://localhost:8000/api/toll-event` — Dispatches a valid crossing event (`{"plaza_id", "vehicle_type", "fastag_status"}`).
* `POST http://localhost:8000/api/toll-event/corrupt` — Dispatches an invalid payload (e.g., negative `toll_fee` and `"UNKNOWN"` vehicle type) to verify downstream DLQ isolation.
* `GET http://localhost:8000/api/health` — Verifies topic/broker connectivity (`producer.partitions_for("toll_events")`).

---

## 2. Streaming Architecture & Apache Kafka (Ubuntu WSL | Java 17 | Kafka 3.9.2)

### 2.1 End-to-End Streaming-to-Batch Architecture

```text
+-----------------------------------------------------------------------+
|              SIMULATED TOLL BOOTH EVENT GENERATOR (HTTP)              |
|        POST /api/toll-event   |   POST /api/toll-event/corrupt        |
+-----------------------------------+-----------------------------------+
                                    |
                                    v
+-----------------------------------------------------------------------+
|             FASTAPI PRODUCER (kafka_app/main.py | Python)             |
|    Pydantic Validation -> Assign Fee/UUID/Timestamp -> UTF-8 JSON     |
|    key = plaza_id.encode("utf-8")   |   future.get(timeout=10)        |
+-----------------------------------+-----------------------------------+
                                    | TCP :9092
                                    v
+-----------------------------------------------------------------------+
|          APACHE KAFKA 3.9.2 BROKER (Ubuntu WSL | Java 17)             |
|          Coordinated by Apache ZooKeeper (:2181)                      |
|          Topic: toll_events  |  Partitions: 3  |  RF: 1               |
|                                                                       |
|   [ Partition 0 ]        [ Partition 1 ]        [ Partition 2 ]       |
|   offset 0, 1, 2...      offset 0, 1, 2...      offset 0, 1, 2...     |
+------------------+--------------------------------+-------------------+
                   |                                |
        Fan-out    |                                |   Fan-out
     (independent  |                                |  (independent
        offsets)   v                                v     offsets)
+-------------------------------------+  +------------------------------+
| CONSUMER GROUP: toll-lake-group     |  | CONSUMER GROUP:              |
| (kafka_app/lake_consumer.py)        |  | toll-alert-group             |
|  1. Validate schema & fee > 0       |  | (kafka_app/alert_consumer.py)|
|  2. Valid -> raw/toll_events.jsonl  |  |  - Ignore fastag_status=OK   |
|  3. Bad   -> dead_letter/           |  |  - Print instant alert for   |
|              bad_events.jsonl       |  |    BLACKLISTED / LOW_BALANCE |
+------------------+------------------+  +------------------------------+
                   |
                   | Shared Volume: airflow_app/include/data/
                   | (Host <-> /usr/local/airflow/include/data/)
                   v
+-----------------------------------------------------------------------+
|          APACHE AIRFLOW 3.4 (Astro CLI | astro local | :8080)         |
|       DAG: toll_analytics_pipeline (@hourly | retries=2 | delay=2m)   |
|                                                                       |
|  [extract_raw_events] >> [clean_and_deduplicate] >>                   |
|  [aggregate_plaza_revenue] >> [update_google_sheet]                   |
+-------------------+-----------------------------------+---------------+
                    | gspread (google_creds.json)       ^
                    v                                   | POST /api/v2/
+-----------------------------------------------+       | dags/.../dagRuns
|           GOOGLE SHEETS (Summary Tab)         |       |
|         Sheet ID: TOLLPULSE_SHEET_ID          |       |
+-------------------+---------------------------+       |
                    | gspread + Pandas                  |
                    v                                   |
+-------------------------------------------------------+---------------+
|          STREAMLIT DASHBOARD (dashboard/app.py | :8501)               |
|   KPIs | Revenue Chart | Summary Table | Refresh & Airflow Trigger    |
+-----------------------------------------------------------------------+
```

### 2.2 Core Kafka Mechanics Implemented

| Kafka Concept | Implementation in TollPulse | Why It Matters |
| :--- | :--- | :--- |
| **Broker** | Single-node Kafka `2.13-3.9.2` running on `localhost:9092` in Ubuntu WSL (Java 17) | Durable append-only commit log decoupling ingestion from downstream processing. |
| **ZooKeeper Coordination** | `zookeeper-server-start.sh` on `localhost:2181` | Tracks broker metadata, leader election, and cluster state in ZooKeeper mode. |
| **Topic** | `toll_events` | Logical event stream isolating smart-highway toll crossing events. |
| **Partitions** | `3` partitions (`0`, `1`, `2`), replication factor `1` | Enables parallel consumption and horizontal scalability across consumer instances. |
| **Offsets** | Monotonically increasing integer per partition, committed per consumer group | Allows independent replay (`--from-beginning` / `auto_offset_reset="earliest"`) and crash recovery. |
| **Key-Based Partitioning** | Message key set to `plaza_id` (`PLAZA_ERODE`, `PLAZA_SALEM`, `PLAZA_COIMBATORE`) | Guarantees deterministic routing: all events for the same plaza land in the same partition, preserving strict FIFO order per plaza. |
| **Serialization / Deserialization** | Producer encodes UTF-8 JSON value + UTF-8 string key; consumers decode JSON safely inside `try/except` | Language-agnostic wire format with defensive deserialization to survive corrupt payloads. |
| **Consumer Groups (Fan-Out)** | `toll-lake-group` (`lake_consumer.py`) vs. `toll-alert-group` (`alert_consumer.py`) | Both groups receive **every** message independently without competing for partitions or sharing offsets. |
| **Consumer Lag** | Inspected via `kafka-consumer-groups.sh --describe` | Measures `LOG-END-OFFSET - CURRENT-OFFSET` per partition to detect slow or stalled consumers. |
| **Dead-Letter Queue (DLQ)** | `lake_consumer.py` routes invalid/unparseable payloads to `bad_events.jsonl` | Prevents "poison pill" records from stalling or crashing the consumer loop. |

### 2.3 Exact Ubuntu WSL CLI Commands

#### Start ZooKeeper and Kafka Broker (Separate WSL Terminals)
```bash
# Terminal 1: Start ZooKeeper
cd ~/kafka_2.13-3.9.2
bin/zookeeper-server-start.sh config/zookeeper.properties

# Terminal 2: Start Kafka Broker
cd ~/kafka_2.13-3.9.2
bin/kafka-server-start.sh config/server.properties
```

#### Create and Describe the `toll_events` Topic
```bash
cd ~/kafka_2.13-3.9.2

# Create topic with 3 partitions and replication factor 1
bin/kafka-topics.sh --create --topic toll_events \
  --bootstrap-server localhost:9092 \
  --partitions 3 \
  --replication-factor 1

# Verify topic list and partition metadata
bin/kafka-topics.sh --list --bootstrap-server localhost:9092
bin/kafka-topics.sh --describe --topic toll_events --bootstrap-server localhost:9092
```

#### Verify Keys, Partitions, and Offsets via Console Consumer
```bash
cd ~/kafka_2.13-3.9.2

bin/kafka-console-consumer.sh \
  --bootstrap-server localhost:9092 \
  --topic toll_events \
  --from-beginning \
  --property print.key=true \
  --property key.separator=" | " \
  --property print.partition=true \
  --property print.offset=true
```

#### Inspect Consumer Groups and Consumer Lag
```bash
cd ~/kafka_2.13-3.9.2

# List active consumer groups
bin/kafka-consumer-groups.sh --list --bootstrap-server localhost:9092

# Check partition assignment, CURRENT-OFFSET, LOG-END-OFFSET, and LAG
bin/kafka-consumer-groups.sh --describe \
  --bootstrap-server localhost:9092 \
  --group toll-lake-group

bin/kafka-consumer-groups.sh --describe \
  --bootstrap-server localhost:9092 \
  --group toll-alert-group
```

---

## 3. Python Data Pipeline Implementation (`kafka_app/`)

### 3.1 Repository Layout (Data Pipeline & Analytics Focus)
```text
TollPlus/
├── start.bat                        # Automated Windows + Ubuntu WSL 8-tab startup launcher
├── kafka_app/
│   ├── requirements.txt             # fastapi, uvicorn, pydantic, kafka-python, gspread, google-auth
│   ├── main.py                      # FastAPI Producer + Pydantic + KafkaProducer
│   ├── lake_consumer.py             # Consumer Group: toll-lake-group (JSONL Lake + DLQ + Live Sheet Sync)
│   └── alert_consumer.py            # Consumer Group: toll-alert-group (Real-Time Alerts)
├── airflow_app/
│   ├── .env                         # TOLLPULSE_SHEET_ID, TOLLPULSE_TZ, SHIFT_*_START, OPENING_FLOAT
│   ├── pyproject.toml               # apache-airflow==3.4.*, gspread, google-auth
│   ├── requirements.txt             # gspread, google-auth
│   ├── dags/
│   │   └── toll_analytics_dag.py    # 4-task DAG ID: toll_analytics_pipeline
│   ├── tests/
│   │   └── test_toll_transforms.py  # IST, Shift C crossing, reconciliation & idempotency tests
│   └── include/
│       ├── toll_transforms.py       # Pure transforms, shift bucketing, reconciliation & 429 backoff
│       ├── google_creds.json        # Service Account JSON key (uncommitted)
│       └── data/
│           ├── raw/toll_events.jsonl
│           ├── dead_letter/bad_events.jsonl
│           └── processed/           # toll_summary.csv, hourly_traffic.csv, shift_reconciliation.csv, cash_fines.csv, low_balance_alerts.csv, plaza_*_vehicles.csv
├── scripts/
│   └── seed_demo_events.py          # ~2-day realistic traffic seeder (DEMO- txn_id, --purge safe)
└── dashboard/
    ├── .streamlit/config.toml
    ├── requirements.txt             # streamlit, pandas, gspread, google-auth, requests, fpdf2
    ├── shift_pdf.py                 # In-memory 1-page PDF Shift Report builder
    └── app.py                       # 3-tab Dashboard (Overview, Traffic Analytics, Cash & Shifts)
```

### 3.2 Component Specifications

#### 3.2.1 `kafka_app/main.py` — FastAPI Producer
* **Validation:** Uses Pydantic models to enforce allowed values:
  * `plaza_id`: `PLAZA_ERODE`, `PLAZA_SALEM`, `PLAZA_COIMBATORE`
  * `vehicle_type`: `CAR` (`100.0`), `LCV` (`150.0`), `BUS` (`200.0`), `TRUCK` (`250.0`)
  * `fastag_status`: `OK`, `LOW_BALANCE`, `BLACKLISTED`
* **Enrichment:** Generates `txn_id` (`TXN-YYYYMMDD-<6-char-upper-hex>`), UTC ISO-8601 `timestamp`, optional `vehicle_plate`, authoritative `toll_fee`, and cash fine fields (`BLACKLISTED` -> `payment_mode="CASH_FINE"`, `fine_amount=toll_fee`, `cash_collected=toll_fee * 2`, `receipt_no="RCPT-<6hex>"`; otherwise `payment_mode="FASTAG"`, `fine_amount=0.0`, `cash_collected=0.0`).
* **Keyed Publishing & Synchronous Ack:**
  ```python
  future = producer.send(TOPIC_NAME, key=key, value=event)
  metadata = future.get(timeout=10)
  ```
  Returns exact `topic`, `partition`, and `offset` from Kafka to the caller.
* **Endpoints:**
  * `GET /api/health` — Checks `bool(producer.partitions_for(TOPIC_NAME))` inside `try/except` and returns `{"status": "ok", "kafka_connected": true}` when Kafka responds cleanly.
  * `POST /api/toll-event` — Standard validated publish.
  * `POST /api/toll-event/corrupt` — Bypasses strict validation and sends an invalid payload (`vehicle_type="UNKNOWN"`, `toll_fee=-50.0`) to `toll_events` for DLQ testing.

#### 3.2.2 `kafka_app/lake_consumer.py` — Raw Data Lake & Dead-Letter Consumer
* **Consumer Configuration:** `group_id="toll-lake-group"`, `auto_offset_reset="earliest"`, `bootstrap_servers="localhost:9092"`.
* **Validation Rules:**
  1. Payload must parse as valid JSON object.
  2. Required keys must be present: `txn_id`, `plaza_id`, `vehicle_type`, `toll_fee`, `fastag_status`, `timestamp`.
  3. `toll_fee` must be numeric (not `bool`) and strictly `> 0`.
  4. `vehicle_type` must be in `{"CAR", "LCV", "BUS", "TRUCK"}`.
  5. `plaza_id` must be in `{"PLAZA_ERODE", "PLAZA_SALEM", "PLAZA_COIMBATORE"}`.
  6. `fastag_status` must be in `{"OK", "LOW_BALANCE", "BLACKLISTED"}`.
* **Routing & Live Sheet Sync:**
  * **Valid event:** Appended as one JSON line to `../airflow_app/include/data/raw/toll_events.jsonl` and flushed immediately. Additionally, `PlazaSheetLiveSync` normalizes the record using `toll_transforms` and inserts it at **Row 2** of the matching per-plaza Google Sheet tab (`PLAZA_ERODE`, `PLAZA_SALEM`, or `PLAZA_COIMBATORE`), skipping duplicate `txn_id`s and degrading gracefully on API throttling.
  * **Invalid / unparseable event:** Wrapped with `raw_payload`, `error_reason`, `kafka_partition`, `kafka_offset`, and `ingested_at_utc`, then appended to `../airflow_app/include/data/dead_letter/bad_events.jsonl`.
* **Fault Isolation:** Decode, validation, and file writes run inside exception handling so a bad record never terminates the consumer loop.

#### 3.2.3 `kafka_app/alert_consumer.py` — Real-Time Alert Consumer
* **Consumer Configuration:** `group_id="toll-alert-group"`, `auto_offset_reset="earliest"`, `bootstrap_servers="localhost:9092"`.
* **Filtering Logic:**
  * Safely deserializes incoming records (ignoring malformed records without crashing).
  * Skips records where `fastag_status == "OK"`.
  * Emits a high-visibility structured terminal alert for `LOW_BALANCE` and `BLACKLISTED` events, displaying `fastag_status`, `plaza_id`, `txn_id`, `vehicle_type`, `partition`, and `offset`.

### 3.3 Data Schemas

#### Valid Event JSON (`toll_events` topic & `raw/toll_events.jsonl`)
* **Kafka Key:** `"PLAZA_ERODE"` (UTF-8)
* **Kafka Value / JSONL Line:**
```json
{
  "txn_id": "TXN-20261212-A9F31C",
  "plaza_id": "PLAZA_ERODE",
  "vehicle_type": "TRUCK",
  "vehicle_plate": "TN33AB1234",
  "toll_fee": 250.0,
  "fastag_status": "BLACKLISTED",
  "payment_mode": "CASH_FINE",
  "fine_amount": 250.0,
  "cash_collected": 500.0,
  "receipt_no": "RCPT-7F12B4",
  "timestamp": "2026-12-12T14:20:05.123456+00:00"
}
```
*(Backward compatibility: legacy 6-field events lacking `vehicle_plate`, `payment_mode`, `fine_amount`, `cash_collected`, or `receipt_no` are backfilled deterministically during `clean_and_deduplicate`.)*

#### Dead-Letter Record JSON (`dead_letter/bad_events.jsonl`)
```json
{
  "raw_payload": {
    "txn_id": "TXN-20261212-BAD001",
    "plaza_id": "PLAZA_ERODE",
    "vehicle_type": "UNKNOWN",
    "toll_fee": -50.0,
    "fastag_status": "OK",
    "timestamp": "2026-12-12T14:25:10.004120+00:00"
  },
  "error_reason": "Invalid vehicle_type 'UNKNOWN'; toll_fee must be > 0 (got -50.0)",
  "kafka_partition": 1,
  "kafka_offset": 15,
  "ingested_at_utc": "2026-12-12T14:25:10.089000+00:00"
}
```

#### Aggregated Output CSVs & Google Sheet Tab Schemas (9 Tabs)
1. **`Summary` (`processed/toll_summary.csv` — cleared & rewritten):** `plaza_id, total_vehicles, total_revenue, low_balance_count, blacklisted_count, fines_collected, cash_collected, generated_at_utc`
2. **`Hourly_Traffic` (`processed/hourly_traffic.csv` — cleared & rewritten):** `date, hour, plaza_id, vehicle_type, vehicles, toll_revenue, low_balance_count, blacklisted_count, fines_collected, cash_collected`
3. **`Shift_Reconciliation` (`processed/shift_reconciliation.csv` — cleared & rewritten):** `shift_date, shift, plaza_id, opening_float, cash_transactions, cash_collected_total, expected_cash, declared_cash, variance, status, declared_by, declared_at_utc`
4. **`Shift_Declarations` (append-only from Streamlit — NEVER cleared by Airflow):** `shift_date, shift, plaza_id, declared_cash, declared_by, declared_at_utc, note`
5. **`Cash_Fines` (`processed/cash_fines.csv` — cleared & rewritten):** `txn_id, timestamp, shift_date, shift, plaza_id, vehicle_type, vehicle_plate, toll_fee, fine_amount, cash_collected, payment_mode, receipt_no, fastag_status`
6. **`Low_Balance_Alerts` (`processed/low_balance_alerts.csv` — cleared & rewritten):** `txn_id, timestamp, shift_date, shift, plaza_id, vehicle_type, vehicle_plate, toll_fee, fastag_status`
7. **`PLAZA_ERODE`, `PLAZA_SALEM`, `PLAZA_COIMBATORE` (`processed/plaza_*_vehicles.csv` — live Row-2 insert by `lake_consumer.py` + DAG idempotent rewrite):** `txn_id, timestamp, local_date, local_hour, shift_date, shift, plaza_id, vehicle_type, vehicle_plate, toll_fee, fastag_status, payment_mode, fine_amount, cash_collected, receipt_no`

---

## 4. Workflow Orchestration with Apache Airflow 3.4 (Astro CLI `astro local`)

### 4.1 Streaming vs. Batch Separation
TollPulse intentionally separates **streaming transport** from **batch orchestration**:

| Dimension | Apache Kafka (Streaming) | Apache Airflow 3.4 (Batch Orchestration) |
| :--- | :--- | :--- |
| **Responsibility** | Continuous, real-time transport & fan-out of individual toll events | Scheduled hourly ETL, deduplication, aggregation, and Google Sheets publishing |
| **Latency** | Milliseconds | Minutes / hourly (`schedule="@hourly"`) |
| **Unit of Work** | Single JSON event (`txn_id`) | Full batch file (`toll_events.jsonl`) → summary CSV (`toll_summary.csv`) |
| **Failure Handling** | DLQ isolation (`bad_events.jsonl`) keeps consumers running | Task-level retries (`retries=2`, `retry_delay=timedelta(minutes=2)`) + DAG Run history |
| **Output Target** | `raw/toll_events.jsonl` + real-time terminal alerts | Local CSV + Google Sheets (`Summary` worksheet) → Streamlit Dashboard |

### 4.2 Airflow 3.x Core Components & Storage Boundaries

| Component | Role in TollPulse |
| :--- | :--- |
| **DAG** | `toll_analytics_pipeline` defined in `airflow_app/dags/toll_analytics_dag.py` using `from airflow.sdk import dag, task`. |
| **Task** | 4 discrete Python `@task` units (`extract_raw_events`, `clean_and_deduplicate`, `aggregate_plaza_revenue`, `update_google_sheet`). |
| **DAG Run** | One execution instance of `toll_analytics_pipeline` for a scheduled interval or manual/API trigger. |
| **Task Instance (TI)** | A specific `(dag_id, task_id, run_id)` execution tracking state (`queued`, `running`, `up_for_retry`, `success`, `failed`), attempt count, and logs. |
| **DAG Processor** | Parses Python files in `airflow_app/dags/` and serializes DAG structure into the Metadata Database. |
| **Scheduler** | Monitors DAG schedules/triggers and queues ready Task Instances for execution. |
| **Executor (`LocalExecutor`)** | Runs task subprocesses in the Astro local Airflow environment. |
| **Metadata Database** | Stores DAG metadata, DAG Runs, Task Instance states, XCom values, and Variables. |

**Explicit Storage Separation:**
* **DAG Folder (`airflow_app/dags/`):** Stores Python orchestration code only (`toll_analytics_dag.py`). Zero raw data or credentials.
* **Metadata Database:** Stores orchestration state (DAG Runs, Task Instances, retries, serialized DAGs, XCom). Not used as a data lake.
* **Shared Data & Config Volume (`airflow_app/include/`):** Mounted at `/usr/local/airflow/include/`, holding raw JSONL input (`data/raw/`), DLQ records (`data/dead_letter/`), processed CSV (`data/processed/`), and the Service Account JSON key (`google_creds.json`).
* **Google Sheets (`Summary` Tab):** Cloud spreadsheet sink consumed live by the Streamlit dashboard.

### 4.3 TaskFlow DAG Pipeline (`toll_analytics_pipeline`)

**Configuration:** `dag_id="toll_analytics_pipeline"`, `schedule="@hourly"`, `catchup=False`, `default_args={"owner": "data-team", "retries": 2, "retry_delay": timedelta(minutes=2)}`.

```text
[extract_raw_events]
        |
        v
[clean_and_deduplicate]
        |
        v
[aggregate_plaza_revenue]
        |
        v
[update_google_sheet]
```

1. **`extract_raw_events`:** Opens `INCLUDE_DIR / "data/raw/toll_events.jsonl"` (`Path(__file__).resolve().parents[1] / "include"`) and parses each JSON line. Raises `FileNotFoundError` if missing or empty so Airflow triggers its configured retry policy.
2. **`clean_and_deduplicate`:** Uses `toll_transforms.normalize_events` to deduplicate strictly by `txn_id`, normalize casing, backfill legacy 6-field records, and map UTC timestamps to `TOLLPULSE_TZ` (`Asia/Kolkata`) local date, hour (`0–23`), shift (`A` `06:00-14:00`, `B` `14:00-22:00`, `C` `22:00-06:00`), and `shift_date` (with Shift `C` crossing midnight attributed to the date it started).
3. **`aggregate_plaza_revenue`:** Writes `toll_summary.csv`, `hourly_traffic.csv`, `cash_fines.csv`, `low_balance_alerts.csv`, base `shift_reconciliation.csv`, `plaza_erode_vehicles.csv`, `plaza_salem_vehicles.csv`, and `plaza_coimbatore_vehicles.csv` under `INCLUDE_DIR / "data/processed/"`.
4. **`update_google_sheet`:** Authenticates via `gspread.service_account` (`INCLUDE_DIR / "google_creds.json"`) with HTTP 429 exponential backoff. Creates `Shift_Declarations` with header only if missing (**never clears it**), joins its latest row per `(shift_date, shift, plaza_id)` against `expected_cash = opening_float + cash_collected_total` (`OPENING_FLOAT=2000`, `variance = declared_cash - expected_cash`, status `PENDING`/`BALANCED`/`SHORT`/`OVER`), finalizes `shift_reconciliation.csv`, and clears + rewrites all 8 DAG-managed worksheets (`Summary`, `Hourly_Traffic`, `Shift_Reconciliation`, `Cash_Fines`, `Low_Balance_Alerts`, `PLAZA_ERODE`, `PLAZA_SALEM`, `PLAZA_COIMBATORE`).

### 4.4 Reliability: Retries & Idempotency Guarantees
* **Retry Policy:** `retries=2` with `retry_delay=timedelta(minutes=2)` protects against transient failures (e.g., temporary missing input file or network blip during Google Sheets API writes), paired with HTTP 429 exponential backoff in `with_gspread_backoff`.
* **Idempotency & Human-Data Preservation:**
  1. Deduplicating by `txn_id` guarantees that duplicate lines or task retries never double-count vehicles, fines, or revenue.
  2. Clearing (`worksheet.clear()`) and rewriting all 8 DAG-managed tabs guarantees identical output on repeated runs without duplicate rows (including reconciling any live Row-2 inserts from `lake_consumer.py`).
  3. `Shift_Declarations` is strictly append-only (written only by Streamlit) and **never** cleared by Airflow; latest-wins join (`declared_at_utc`) ensures deterministic reconciliation across retries.

---

## 5. Google Sheets Integration, Streamlit Dashboard & Security

### 5.1 Dependencies & Configuration
* **Airflow (`airflow_app/pyproject.toml` & `requirements.txt`):** `gspread`, `google-auth` alongside `apache-airflow==3.4.*`.
* **Environment (`airflow_app/.env`):**
  * `TOLLPULSE_SHEET_ID=<google-sheet-id>`
  * `TOLLPULSE_TZ=Asia/Kolkata`
  * `SHIFT_A_START=06:00`, `SHIFT_B_START=14:00`, `SHIFT_C_START=22:00`
  * `OPENING_FLOAT=2000`
* **Service Account Key:** Stored at `airflow_app/include/google_creds.json` (mounted in Airflow at `/usr/local/airflow/include/google_creds.json` and read by `dashboard/app.py` at `../airflow_app/include/google_creds.json`).
* **Sheet Permissions:** Only the dedicated Service Account email (`client_email` inside `google_creds.json`) is granted **Editor** access to the target spreadsheet—Google Sheets API enabled on the GCP project.

### 5.2 Streamlit Analytics Dashboard (`dashboard/app.py`)
* **Requirements (`dashboard/requirements.txt`):** `streamlit`, `pandas`, `gspread`, `google-auth`, `requests`, `fpdf2`.
* **Single-Batch Data Loading:** Calls `spreadsheet.fetch_sheet_metadata()` + one `spreadsheet.values_batch_get()` across all existing tabs inside `@st.cache_data(ttl=10)` with 429 exponential backoff and graceful empty states for missing/empty tabs.
* **Three Flat Light-Theme Tabs:**
  1. `Overview` — Preserves top 4 KPIs + Prompt 6 Fines/Cash KPIs, Plaza Revenue bar chart, Plaza Summary table, and `Cash_Fines` / `Low_Balance_Alerts` views.
  2. `Traffic Analytics` — IST date range, plaza, and vehicle-type filters; Peak Hour / Busiest Plaza / Avg Toll KPIs; 6-bin **discrete flat-color** hourly heatmap (`plaza x hour` with bin-range legend), hourly bar chart, revenue by vehicle type, stacked FASTag status mix (`#15803D`, `#B45309`, `#B91C1C`), fines by plaza, and filtered CSV download.
  3. `Cash & Shifts` — Date & Shift `A/B/C` picker, per-plaza reconciliation cards (`BALANCED`/`SHORT`/`OVER`/`PENDING` badges), validated `"Declare Counted Cash"` form appending to `Shift_Declarations` with immediate provisional variance, shift cash fines table, CSV export, and in-memory 1-page flat PDF `"Shift Report"` (`dashboard/shift_pdf.py`).
* **Sidebar Controls:**
  1. `Refresh Sheet Data` — Clears Streamlit cache and reloads live from Google Sheets.
  2. `Auto-Refresh (10s)` — Hands-free 10-second polling loop.
  3. `Trigger Airflow DAG` — Authenticates against Airflow 3.x (`POST http://127.0.0.1:8080/auth/token`) and triggers `POST /api/v2/dags/toll_analytics_pipeline/dagRuns` with `{"logical_date": <utc-iso>}` (with `/api/v1` Basic Auth fallback).

### 5.3 Credential Hygiene
* Never hardcode private keys, JSON credentials, or Sheet IDs inside `toll_analytics_dag.py` or `dashboard/app.py`.
* Keep `google_creds.json` and `.env` excluded from version control (`.gitignore`).

---

## 6. End-to-End Verification, Testing Checklist & Troubleshooting Matrix

### 6.1 Step-by-Step Verification Procedure

1. **Verify Kafka Broker & Topic:**
   Start ZooKeeper and Kafka in WSL, then run `kafka-topics.sh --describe --topic toll_events` and confirm `PartitionCount: 3` and `ReplicationFactor: 1`.
2. **Start Producer & Both Consumers:**
   Run `lake_consumer.py` (`toll-lake-group`), `alert_consumer.py` (`toll-alert-group`), and `uvicorn main:app --host 0.0.0.0 --port 8000 --reload`. Verify `GET http://localhost:8000/api/health` returns `{"status": "ok", "kafka_connected": true}`.
3. **Test Key-Based Partition Ordering:**
   Send 5 events for `PLAZA_ERODE` and 5 for `PLAZA_SALEM` via the event generator or `POST /api/toll-event`. Confirm every event for the same `plaza_id` returns the exact same `partition` number and monotonically increasing `offset`.
4. **Verify Parallel Consumer Fan-Out & Lag:**
   Confirm `lake_consumer.py` appended valid events to `airflow_app/include/data/raw/toll_events.jsonl`, `alert_consumer.py` printed alerts only for `LOW_BALANCE`/`BLACKLISTED` events, and `kafka-consumer-groups.sh --describe` reports `LAG = 0` for both `toll-lake-group` and `toll-alert-group`.
5. **Test Dead-Letter Queue (DLQ) Isolation:**
   Trigger `POST /api/toll-event/corrupt` (or click **Send Corrupted Slip**). Confirm:
   * Neither `lake_consumer.py` nor `alert_consumer.py` crashes.
   * The invalid record appears in `airflow_app/include/data/dead_letter/bad_events.jsonl` with a descriptive `error_reason`.
   * Subsequent valid events continue flowing into `raw/toll_events.jsonl`.
6. **Test Airflow Retry Behavior (Intentional Failure):**
   Temporarily rename `airflow_app/include/data/raw/toll_events.jsonl` to `toll_events.jsonl.bak` and trigger `toll_analytics_pipeline`. Confirm `extract_raw_events` enters `up_for_retry` (with `retries=2`). Restore the filename before the retry executes and verify the task recovers and turns `success`.
7. **Verify Batch Aggregation, Idempotency & Google Sheets Sync:**
   Confirm all 4 tasks succeed (`extract_raw_events >> clean_and_deduplicate >> aggregate_plaza_revenue >> update_google_sheet`), inspect `airflow_app/include/data/processed/toll_summary.csv`, and confirm the `Summary` tab in Google Sheets matches. Re-trigger `toll_analytics_pipeline` on unchanged input and confirm no duplicate rows are appended.
8. **Verify Streamlit Dashboard (`http://localhost:8501`):**
   Launch `streamlit run app.py` inside `dashboard/`, verify KPIs, bar chart, and table match the Google Sheet, test `Refresh Sheet Data` and `Auto-Refresh (10s)`, and click `Trigger Airflow DAG` to confirm a new DAG run is queued in Airflow.

9. **Verify Demo Seeder, Unit Tests & Shift Declarations (Manual E2E):**
   * Run `python -m unittest discover -s airflow_app/tests -v` to confirm IST conversion, midnight-crossing Shift C attribution, latest-wins declaration join, all 4 statuses, idempotent reruns, and backward compatibility pass.
   * Seed 2 days of realistic history via `python scripts/seed_demo_events.py`, trigger `toll_analytics_pipeline`, and confirm `Summary`, `Hourly_Traffic`, `Shift_Reconciliation`, `Cash_Fines`, `Low_Balance_Alerts`, and `Shift_Declarations` appear cleanly.
   * Submit a cash count in the `Cash & Shifts` tab, re-trigger `toll_analytics_pipeline`, verify variance/status update and that `Shift_Declarations` persists across DAG runs, and test `python scripts/seed_demo_events.py --purge` (confirming only `DEMO-` events are deleted).

### 6.2 Submission Testing Checklist
- [ ] `toll_events` topic created with 3 partitions and RF=1.
- [ ] Same `plaza_id` consistently maps to the same Kafka partition.
- [ ] Both `toll-lake-group` and `toll-alert-group` consume all events independently (`LAG = 0` after catch-up).
- [ ] Valid events written to `airflow_app/include/data/raw/toll_events.jsonl`.
- [ ] Corrupt/negative-fee events isolated to `airflow_app/include/data/dead_letter/bad_events.jsonl` without crashing consumers.
- [ ] `alert_consumer.py` flags `BLACKLISTED` and `LOW_BALANCE` events in real time.
- [ ] Unit tests (`airflow_app/tests/test_toll_transforms.py`) pass cleanly.
- [ ] `toll_analytics_pipeline` keeps exactly 4 tasks and executes cleanly in Airflow 3.4 UI (`http://localhost:8080`).
- [ ] Intentional missing-file test demonstrates Airflow `up_for_retry` state.
- [ ] Re-running DAG produces identical metrics without duplicate rows while preserving `Shift_Declarations`.
- [ ] Streamlit dashboard (`http://localhost:8501`) renders `Overview`, `Traffic Analytics` (discrete heatmap), and `Cash & Shifts` (declaration form + flat PDF Shift Report).

### 6.3 Troubleshooting Matrix

| Symptom / Error | Likely Cause | Resolution |
| :--- | :--- | :--- |
| `NoBrokersAvailable` in FastAPI or consumers | Kafka broker or ZooKeeper is not running, or wrong port | Start ZooKeeper first (`:2181`), wait ~5s, then start Kafka (`:9092`). Verify with `kafka-topics.sh --list`. |
| `GET /api/health` returns `kafka_connected: false` | Broker down or `toll_events` topic not created yet | Ensure Kafka is running and `toll_events` exists (`kafka-topics.sh --describe --topic toll_events`). |
| `Address already in use` on `:2181` or `:9092` | Previous ZooKeeper/Kafka process still running in WSL | Find and stop the stale process (`ps aux \| grep kafka`), then restart cleanly. |
| `FileNotFoundError` in `extract_raw_events` | `lake_consumer.py` not writing to `airflow_app/include/data/raw/toll_events.jsonl`, or empty file | Send at least one valid toll event and verify `raw/toll_events.jsonl` is non-empty. |
| DAG `toll_analytics_pipeline` missing in Airflow UI | Python syntax/import error in `toll_analytics_dag.py` or missing `gspread` | Ensure `gspread` & `google-auth` are in `pyproject.toml`/`requirements.txt` and restart via `astro local stop` then `astro local start`. |
| `SpreadsheetNotFound` or `APIError: 403` in `update_google_sheet` / Streamlit | Sheet not shared with service account email, wrong `TOLLPULSE_SHEET_ID`, or Google Sheets API disabled | Share the Google Sheet as **Editor** with `client_email` in `google_creds.json`, verify `TOLLPULSE_SHEET_ID` in `airflow_app/.env`, and enable Google Sheets API in GCP. |
| `WorksheetNotFound: Summary` in Streamlit | `toll_analytics_pipeline` has not run yet on a fresh sheet | Run `toll_analytics_pipeline` once (from Airflow UI or **Trigger Airflow DAG** button); `update_google_sheet` creates the `Summary` tab automatically. |
| `KeeperErrorCode = NodeExists` on Kafka startup | Stale `/brokers/ids/0` ephemeral znode left in ZooKeeper after an ungraceful Kafka stop | Wait ~18s for ZooKeeper session expiry or run `bin/zookeeper-shell.sh localhost:2181 delete /brokers/ids/0` (automated in root `start.bat`). |
| `ConnectionResetError(10054)` / `WinError 10061` reaching `:8080` | Docker Desktop stopped, Airflow API still booting, or `localhost` IPv6 resolution | Start Docker Desktop + run `astro local start`, wait ~30–60s for boot, and point `AIRFLOW_API_URL` at `http://127.0.0.1:8080`. |
| `Trigger Airflow DAG` fails with `401` / `403` | Non-default Airflow credentials | Set `$env:AIRFLOW_USERNAME` and `$env:AIRFLOW_PASSWORD` before running `streamlit run app.py`. |
