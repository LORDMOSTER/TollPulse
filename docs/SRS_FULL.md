# Software Requirements Specification (SRS) — Complete Engineering & Build Edition
## Project: TollPulse — Real-Time Smart Highway Toll & Traffic Analytics Pipeline

| Metadata | Details |
| :--- | :--- |
| **Document ID** | `SRS_FULL.md` (Canonical Engineering Blueprint) |
| **Document Version** | 2.0 |
| **Project Name** | TollPulse |
| **Source of Truth** | Workspace implementation + original specification (`tollpulse_srs_documentation.md`) |
| **Companion Document** | `docs/SRS_SUBMISSION.md` (Data Engineering Submission Edition) |
| **Target Environment** | Ubuntu WSL 2 (Kafka + Python 3.12), Astro CLI / Airflow 3.4 (`astro local`), Google Sheets API, Streamlit |
| **Frontend Stack** | React 19 (Vite) + Three.js (`three`) |
| **Backend & Data Stack** | Python 3.12+, FastAPI, Pydantic, `kafka-python`, Apache Kafka 3.9.2, Apache Airflow 3.4, `gspread`, Streamlit, Pandas |
| **Design Style** | Flat, Minimalist, High-Contrast Structured UI (**Strictly No Gradients**) |

---

## 1. Introduction

### 1.1 Purpose
This Software Requirements Specification (SRS) defines the complete functional, architectural, UI/UX, 3D rendering, streaming, batch orchestration, Google Sheets reporting, and dashboard requirements for **TollPulse**. It serves as the full end-to-end engineering blueprint for building, running, and verifying the entire application.

### 1.2 Project Scope
TollPulse simulates a three-plaza smart highway toll network (FASTag) using an interactive 3D web interface connected to an end-to-end streaming, batch orchestration, and analytics dashboard pipeline:

* **Real-Time Ingestion (Streaming):** A React + Three.js 3D highway simulator sends vehicle crossing events via HTTP to a FastAPI backend, which validates the payload and publishes keyed JSON events to an Apache Kafka topic (`toll_events`).
* **Parallel Stream Processing:** Two independent Kafka consumer groups process the live stream simultaneously:
  * `toll-lake-group` (`lake_consumer.py`) persists validated records to a local JSONL data lake and isolates malformed/invalid records in a Dead-Letter Queue (`bad_events.jsonl`).
  * `toll-alert-group` (`alert_consumer.py`) monitors the stream in real time and prints high-visibility alerts for `BLACKLISTED` or `LOW_BALANCE` tags.
* **Scheduled Batch Analytics (Orchestration):** Apache Airflow 3.4 (via Astro CLI `astro local`) executes a scheduled TaskFlow DAG (`toll_analytics_pipeline`) that reads raw JSONL events, deduplicates transactions by `txn_id` for idempotency, aggregates plaza revenue into `toll_summary.csv`, and writes the `Summary` tab in Google Sheets via a Google Service Account.
* **Analytics Dashboard (Presentation):** A flat, light-themed Streamlit dashboard (`dashboard/app.py`) reads live data from the Google Sheet `Summary` tab, displays KPI metrics, a plaza revenue bar chart, and summary table, and provides controls to refresh data, auto-refresh every 10s, or trigger `toll_analytics_pipeline` via Airflow's REST API.

### 1.3 Key Differentiators
* **Key-Based Partitioning:** Uses `plaza_id` as the Kafka message key across 3 partitions so events from the same toll plaza maintain strict ordering.
* **Multi-Consumer Fan-Out:** Demonstrates two independent consumer groups (`toll-lake-group` and `toll-alert-group`) reading the same `toll_events` topic concurrently without interfering with each other's offsets.
* **Dead-Letter Isolation:** Prevents consumer crashes by routing malformed JSON or invalid business records to `airflow_app/include/data/dead_letter/bad_events.jsonl` with an `error_reason` field.
* **Streaming-to-Batch Bridge:** Cleanly separates Apache Kafka (continuous, low-latency event transport) from Apache Airflow (scheduled, retry-safe batch transformation, Google Sheets publishing, and Streamlit analytics).

---

## 2. System Architecture & Workspace Structure

### 2.1 End-to-End Architecture

```text
+-----------------------------------------------------------------------+
|                FRONTEND: React (Vite) + Three.js                      |
|  3-Lane HD 3D Highway | 16 Vehicle Variants | Rush Hour | Telemetry   |
+-----------------------------------+-----------------------------------+
                                    | HTTP POST /api/toll-event
                                    | HTTP POST /api/toll-event/corrupt
                                    v
+-----------------------------------------------------------------------+
|               BACKEND: FastAPI Producer (kafka_app/main.py)           |
|         Pydantic Validation -> Keyed JSON Serialization               |
+-----------------------------------+-----------------------------------+
                                    | key = plaza_id (UTF-8 bytes)
                                    v
+-----------------------------------------------------------------------+
|          APACHE KAFKA 3.9.2 (Ubuntu WSL | ZooKeeper Mode)             |
|              Topic: toll_events (3 Partitions, RF = 1)                |
|         [ Partition 0 ]     [ Partition 1 ]     [ Partition 2 ]       |
+-------------------+-------------------------------+-------------------+
                    |                               |
                    v                               v
+-------------------------------------+  +------------------------------+
| Consumer Group 1: toll-lake-group   |  | Consumer Group 2:            |
| (kafka_app/lake_consumer.py)        |  | toll-alert-group             |
|  - Valid -> raw/toll_events.jsonl   |  | (kafka_app/alert_consumer.py)|
|  - Bad   -> dead_letter/            |  |  - Flags BLACKLISTED /       |
|             bad_events.jsonl        |  |    LOW_BALANCE live          |
+-------------------+-----------------+  +------------------------------+
                    |
                    | Shared Volume: airflow_app/include/data/
                    | (Host <-> /usr/local/airflow/include/data/)
                    v
+-----------------------------------------------------------------------+
|            APACHE AIRFLOW 3.4 (Astro CLI | astro local)               |
|  DAG: toll_analytics_pipeline (retries=2, retry_delay=2m, @hourly)    |
|  extract_raw_events >> clean_and_deduplicate >>                       |
|  aggregate_plaza_revenue >> update_google_sheet                       |
+-------------------+-----------------------------------+---------------+
                    | gspread (google_creds.json)       ^
                    v                                   | POST /api/v2/
+-----------------------------------------------+       | dags/.../dagRuns
|           GOOGLE SHEETS (Summary Tab)         |       |
|    Sheet ID: TOLLPULSE_SHEET_ID (.env)        |       |
+-------------------+---------------------------+       |
                    | gspread + Pandas                  |
                    v                                   |
+-------------------------------------------------------+---------------+
|          STREAMLIT DASHBOARD (dashboard/app.py | :8501)               |
|  KPI Cards | Revenue Bar Chart | Summary Table | Refresh & DAG Trigger|
+-----------------------------------------------------------------------+
```

### 2.2 Repository Folder Structure

```text
TollPlus/
├── README.md                              # 7-step setup & runbook
├── start.bat                              # One-click Windows + Ubuntu WSL full-stack launcher
├── tollpulse_srs_documentation.md         # Original baseline SRS
├── docs/
│   ├── SRS_FULL.md                        # Complete Engineering & Build SRS (this file)
│   └── SRS_SUBMISSION.md                  # Data Engineering Submission SRS
├── frontend/                              # React 19 (Vite) + Three.js application
│   ├── package.json
│   ├── vite.config.js
│   ├── index.html
│   └── src/
│       ├── main.jsx
│       ├── App.jsx                        # Header + 2-column workspace + Rush Hour batching
│       ├── index.css                      # Flat design tokens & utility styles (no gradients)
│       ├── components/
│       │   ├── HighwayScene.jsx           # Three.js HD 3D highway, gantry, booths & lane queues
│       │   ├── vehicleModels.js           # Variant factory & shared texture cleanup export
│       │   ├── vehicles/
│       │   │   ├── vehicleGraphics.js     # Cached CanvasTexture rims, decals, fascia & liveries
│       │   │   ├── vehicleParts.js        # Shared mirrors, FASTag/wipers, bumpers, mudflaps
│       │   │   ├── carVariants.js         # 4 detailed CAR variants
│       │   │   ├── lcvVariants.js         # 4 detailed LCV variants
│       │   │   ├── busVariants.js         # 4 detailed BUS variants
│       │   │   └── truckVariants.js       # 4 detailed TRUCK variants
│       │   ├── ControlPanel.jsx           # Manual, Auto-Run (Interval + Density), DLQ test
│       │   └── TelemetryFeed.jsx          # Live Kafka ack log (Partition, Offset, Status)
│       └── services/
│           └── api.js                     # Fetch wrapper for FastAPI endpoints
│
├── kafka_app/                             # Python FastAPI Producer & Consumers
│   ├── requirements.txt                   # fastapi, uvicorn, pydantic, kafka-python, gspread, google-auth
│   ├── main.py                            # FastAPI app + CORS + KafkaProducer
│   ├── lake_consumer.py                   # Consumer Group 1 (JSONL Lake + DLQ + Live Per-Plaza Sheet Sync)
│   └── alert_consumer.py                  # Consumer Group 2 (Real-Time Security Alerts)
│
├── airflow_app/                           # Astro CLI / Apache Airflow 3.4 project
│   ├── .env                               # TOLLPULSE_SHEET_ID, TOLLPULSE_TZ, SHIFT_*_START, OPENING_FLOAT
│   ├── pyproject.toml                     # apache-airflow==3.4.*, gspread, google-auth
│   ├── requirements.txt                   # gspread, google-auth
│   ├── dags/
│   │   └── toll_analytics_dag.py          # Airflow 3.x 4-task TaskFlow DAG (toll_analytics_pipeline)
│   ├── tests/
│   │   └── test_toll_transforms.py        # Unit tests: IST conversion, Shift C midnight, reconciliation, idempotency
│   └── include/
│       ├── toll_transforms.py             # Pure ETL, IST hour/shift bucketing & reconciliation helpers
│       ├── google_creds.json              # Google Service Account JSON key (uncommitted)
│       └── data/
│           ├── raw/                       # lake_consumer.py writes toll_events.jsonl here
│           ├── dead_letter/               # lake_consumer.py writes bad_events.jsonl here
│           └── processed/                 # Airflow writes toll_summary.csv, hourly_traffic.csv, shift_reconciliation.csv, cash_fines.csv, low_balance_alerts.csv, plaza_*_vehicles.csv
│
├── scripts/
│   └── seed_demo_events.py                # Seeds ~2 days of realistic DEMO- events (--purge removes only DEMO- rows)
│
└── dashboard/                             # Streamlit Analytics Dashboard
    ├── .streamlit/
    │   └── config.toml                    # Forced light theme matching flat palette
    ├── requirements.txt                   # streamlit, pandas, gspread, google-auth, requests, fpdf2
    ├── shift_pdf.py                       # In-memory flat 1-page PDF Shift Report generator
    └── app.py                             # 3-tab Dashboard (Overview, Traffic Analytics, Cash & Shifts) + Sidebar Triggers
```

---

## 3. Technology Stack & Environment

| Layer | Technology | Version / Notes |
| :--- | :--- | :--- |
| **OS / Runtime** | Ubuntu on WSL 2 + Windows Host | Java 17 (`openjdk-17-jdk`), Python 3.12 / 3.13+, Node.js 20+ |
| **Frontend** | React 19 + Vite 6 + Three.js (`three`) | Vanilla `three` inside a clean `useEffect` canvas ref + modular vehicle builders |
| **API / Producer** | FastAPI + Uvicorn + Pydantic + `kafka-python` | REST API on `http://localhost:8000` with CORS enabled for Vite (`http://localhost:5173`) |
| **Message Broker** | Apache Kafka (ZooKeeper mode) | Kafka `2.13-3.9.2` on `localhost:9092`, ZooKeeper on `localhost:2181` |
| **Orchestration** | Apache Airflow 3.4 via Astro CLI | Managed via `astro local start`, UI & REST API at `http://localhost:8080` |
| **Cloud Sheet Sink** | Google Sheets (`gspread` + `google-auth`) | Service Account auth (`google_creds.json`), 9 tabs (`Summary`, `Hourly_Traffic`, `Shift_Reconciliation`, `Shift_Declarations`, `Cash_Fines`, `Low_Balance_Alerts`, `PLAZA_ERODE`, `PLAZA_SALEM`, `PLAZA_COIMBATORE`) |
| **Analytics Dashboard** | Streamlit + Pandas + `requests` + `fpdf2` | Served at `http://localhost:8501`, single-batch Sheets read (`ttl=10s`), 3 tabs (`Overview`, `Traffic Analytics`, `Cash & Shifts`), Airflow REST API trigger (`127.0.0.1:8080`) |

---

## 4. UI/UX Design System & 3D Scene Specifications

### 4.1 Core Design Principles (Strict Rules)
1. **Strictly No Gradients:** Do not use `linear-gradient`, `radial-gradient`, `conic-gradient`, or glowing/neon shadows anywhere in CSS, Streamlit styling, or Three.js materials.
2. **Flat, Structured Hierarchy:** Use crisp `1px solid` borders, consistent spacing, clear typographic scale, and solid surface contrast.
3. **Functional Color Coding:** Colors communicate operational state only (Green = `OK`/Pass, Amber = `LOW_BALANCE`, Red = `BLACKLISTED`/Alert, Slate = Neutral UI).
4. **Clutter-Free Layout:** No decorative animations, floating particles, or unnecessary modals.

### 4.2 Flat Color Palette

| Token | Hex Code | Usage |
| :--- | :--- | :--- |
| `--bg-canvas` | `#F4F5F7` | Main application background / Streamlit canvas |
| `--bg-surface` | `#FFFFFF` | Cards, header, legend bar, control panel, telemetry panel, sidebar |
| `--bg-subtle` | `#EAECF0` | Secondary buttons, table headers, input backgrounds |
| `--border-default` | `#D0D5DD` | 1px crisp structural dividers and card borders |
| `--text-primary` | `#101828` | Headings, primary labels, metric values |
| `--text-secondary` | `#475467` | Subtitles, metadata, timestamps |
| `--accent-primary` | `#1D4ED8` | Primary action button ("Dispatch Vehicle" / "Refresh Sheet Data"), active tabs |
| `--status-ok` | `#15803D` | `OK` FASTag badge, lifted barrier indicator, API Connected badge |
| `--status-warn` | `#B45309` | `LOW_BALANCE` badge |
| `--status-error` | `#B91C1C` | `BLACKLISTED` badge, "Send Corrupted Slip" button, Offline badge |

### 4.3 Screen Layout (React Simulator + Streamlit Dashboard)
* **React Simulator (`http://localhost:5173`):**
  * **Top Header Bar (`56px`, solid `#FFFFFF`, bottom border `1px solid #D0D5DD`):**
    * Left: Project title **TollPulse** + subtitle `Real-Time Highway Telemetry`.
    * Right: Total Events Dispatched counter + Live Backend Health Pill (`API Connected` / `Offline`).
  * **Main Workspace (2-Column Split, height `100vh - 56px`):**
    * **Left Column (~65% width):** Vertical flex layout with a non-overlapping `40px` docked **Toll Plazas** legend bar (`Lane 1 PLAZA_ERODE`, `Lane 2 PLAZA_SALEM`, `Lane 3 PLAZA_COIMBATORE`) above the full-bleed **3D Highway Canvas** (`HighwayScene.jsx`).
    * **Right Column (~35% width, min `360px`, max `440px`, solid `#FFFFFF`, left border `1px solid #D0D5DD`):**
      * **Top Section (`ControlPanel.jsx`):** Mode switch (`Manual` / `Auto-Run`), Manual selectors, Auto-Run Interval (`1s`/`2s`/`3s`) & **Traffic Density** (`Normal` / `Rush Hour`), **Dispatch Vehicle**, and **Send Corrupted Slip (DLQ Test)**.
      * **Bottom Section (`TelemetryFeed.jsx`):** Scrollable monospaced live feed of the latest 20 Kafka acknowledgements (`txn_id`, `plaza_id`, `partition`, `offset`, `status`).
* **Streamlit Dashboard (`http://localhost:8501`):**
  * Light theme locked via `dashboard/.streamlit/config.toml` + high-contrast CSS (`#F4F5F7` background, `#FFFFFF` cards & sidebar, `#1D4ED8` primary button).
  * **Sidebar:** `Refresh Sheet Data` button, `Auto-Refresh (10s)` toggle, and `Trigger Airflow DAG` button.
  * **Main View:** 4 KPI metric cards (`Total Vehicles`, `Total Revenue (₹)`, `Low Balance Count`, `Blacklisted Count`), Plaza Revenue bar chart (`#1D4ED8`), and Summary table.

### 4.4 Three.js 3D Scene Specifications (`HighwayScene.jsx` & `vehicles/`)
* **Camera, Renderer & Lighting:**
  * 3/4 architectural perspective (`PerspectiveCamera(38, w/h, 0.1, 300)` at `(6.4, 10.6, 21.8)` looking at `(-0.4, 1.85, 0.4)`).
  * `SRGBColorSpace`, `NoToneMapping`, `antialias: true`, `devicePixelRatio` up to `2`, `maxAnisotropy` up to `8`, `PCFSoftShadowMap` (`2048×2048`) with `AmbientLight` + single `DirectionalLight` and tuned bias/normalBias; booth hazard bases (`1.18` wide), island curbs (`1.12` wide), bullnose blocks, and barrier pedestals use non-overlapping offsets to eliminate Z-fighting.
* **HD Highway & Plaza Environment:**
  * Horizon-extended 3-lane asphalt (`260` units long, `#334155`), solid shoulders (`#94A3B8`), outer concrete curbs and metal guardrails, highway light poles, sage-green roadside verges (`#9AB89C`), low-poly roadside trees, and a toll control building.
  * Yellow-and-black striped bullnose splitter islands (`CanvasTexture` hazard stripes + reflector bollards) on all 4 plaza dividers (`x = -7.5, -2.5, +2.5, +7.5`).
  * `CanvasTexture` road decals (`FASTag` gate badges, directional lane chevrons, stop lines) and canopy lane number plates (`01`, `02`, `03`).
  * Trussed overhead highway gantry supporting high-res (`1024×256`) `CanvasTexture` plaza signboards (`LANE 1 | ERODE`, `LANE 2 | SALEM`, `LANE 3 | COIMBATORE`).
  * Toll booths with framed dark windows (`#0F172A`), canopy-mounted RFID scanners, enlarged traffic signal housings, and pivoted red/white segmented barrier arms (`75deg` lift).
* **Detailed Vehicle Models (16 Variants across 4 Categories):**

| Category | 4 Graphic-Detailed Variants | Toll Fee |
| :--- | :--- | :--- |
| `CAR` | Executive Sedan (`ExtrudeGeometry`), Urban SUV (roof rails + spare wheel), Sport Coupe GT (`GT-SPORT` stripe + wing), Hatchback Taxi (`TAXI` sign + checkered doors) | `100.0` |
| `LCV` | Express Parcel Van (`SWIFT PARCEL`), Cold-Chain Reefer (`COOLCHAIN -18°C` + condenser pod), Dropside Cargo Pickup (strapped crates/drum), Passenger Shuttle Van | `150.0` |
| `BUS` | Intercity AC Coach (`KPN INTERCITY` + LED board), Double-Decker Express, City Transit Bus (`HIGHWAY TRANSIT`), Sleeper Tour Coach | `200.0` |
| `TRUCK` | Container Semi (`TOLLPULSE CARGO` + exhaust stacks), Fuel Tanker (`FLAMMABLE 1203` + catwalk), Heavy Tipper Dumper (bullbar + gravel load), Flatbed Pipe & Crate Hauler | `250.0` |

* **Simultaneous Traffic, Queueing & Disposal:**
  * Multiple vehicles flow across all 3 lanes concurrently and maintain safe following distance (`SAFE_FOLLOW_GAP = 1.65`) when queuing behind a vehicle stopped at the booth scanner.
  * Despawned vehicle geometries and per-vehicle materials are disposed via `disposeObject3D`; shared `CanvasTexture` instances (`userData.shared = true`) are preserved across spawns and freed via `disposeSharedVehicleTextures()` on component unmount.

---

## 5. Functional Requirements

### 5.1 Frontend Simulator (`frontend/`)
* **FR-01 (Manual Dispatch):** User selects Plaza (`PLAZA_ERODE`, `PLAZA_SALEM`, `PLAZA_COIMBATORE`), Vehicle Type (`CAR`, `LCV`, `BUS`, `TRUCK`), and FASTag Status (`OK`, `LOW_BALANCE`, `BLACKLISTED`), and clicks **Dispatch Vehicle** to trigger both the 3D animation and `POST /api/toll-event`.
* **FR-02 (Auto-Run & Rush Hour Traffic):** User toggles **Auto-Run**, chooses an interval (`1s`, `2s`, `3s`), and selects **Traffic Density** (`Normal: 1 / tick` or `Rush Hour: 1–3 simultaneous vehicles across lanes / tick`), generating realistic randomized traffic (~80% `OK`, 12% `LOW_BALANCE`, 8% `BLACKLISTED`).
* **FR-03 (Dead-Letter Queue Test Trigger):** Clicking **Send Corrupted Slip (DLQ Test)** calls `POST /api/toll-event/corrupt` to dispatch an invalid payload (`toll_fee: -50.0`, `vehicle_type: "UNKNOWN"`).
* **FR-04 (Kafka Acknowledgement Display):** `TelemetryFeed.jsx` prepends each event's `txn_id`, `plaza_id`, Kafka `partition`, `offset`, and status (retaining the latest 20 entries).

### 5.2 FastAPI Producer (`kafka_app/main.py`)
* **FR-05 (Health Endpoint):** `GET /api/health` checks `bool(producer.partitions_for(TOPIC_NAME))` inside `try/except` and returns `{"status": "ok", "kafka_connected": true}` when Kafka responds (or `false` gracefully if unreachable).
* **FR-06 (Event Ingestion & Keyed Publishing):** `POST /api/toll-event` validates with Pydantic, assigns `toll_fee` (`CAR=100.0`, `LCV=150.0`, `BUS=200.0`, `TRUCK=250.0`), generates `txn_id` (`TXN-YYYYMMDD-<6-char-hex>`) and UTC ISO-8601 `timestamp`, and publishes JSON to `toll_events` with `key=plaza_id.encode("utf-8")`.
* **FR-07 (Synchronous Broker Ack):** Calls `future.get(timeout=10)` and returns `topic`, `partition`, and `offset`.
* **FR-08 (Corrupt Event Endpoint):** `POST /api/toll-event/corrupt` publishes an invalid/negative-fee JSON record directly to `toll_events` for DLQ testing.

### 5.3 Apache Kafka Layer (Ubuntu WSL)
* **FR-09 (Topic Configuration):** Topic `toll_events` created with `--partitions 3 --replication-factor 1` on `localhost:9092`.
* **FR-10 (Key-Based Ordering):** Keying by `plaza_id` routes all messages for the same plaza to the same partition consistently, preserving FIFO order per plaza.

### 5.4 Consumer Group 1: Data Lake & DLQ (`kafka_app/lake_consumer.py`)
* **FR-11 (Independent Group):** Connects to `toll_events` with `group_id="toll-lake-group"` and `auto_offset_reset="earliest"`.
* **FR-12 (Validation & Routing):**
  * Validates required fields (`txn_id`, `plaza_id`, `vehicle_type`, `toll_fee`, `fastag_status`, `timestamp`), `toll_fee > 0`, valid `vehicle_type`, `plaza_id`, and `fastag_status`.
  * **Valid records:** Appended as JSONL to `../airflow_app/include/data/raw/toll_events.jsonl`, and normalized + live-inserted at **Row 2** of the matching plaza Google Sheet tab (`PLAZA_ERODE`, `PLAZA_SALEM`, or `PLAZA_COIMBATORE`) via `PlazaSheetLiveSync` (skipping duplicate `txn_id`s and failing softly on quota/network issues).
  * **Invalid / unparseable records:** Appended with `error_reason`, `kafka_partition`, `kafka_offset`, and `ingested_at_utc` to `../airflow_app/include/data/dead_letter/bad_events.jsonl` without crashing.

### 5.5 Consumer Group 2: Real-Time Security Alerts (`kafka_app/alert_consumer.py`)
* **FR-13 (Parallel Fan-Out):** Connects to `toll_events` with `group_id="toll-alert-group"` and `auto_offset_reset="earliest"`.
* **FR-14 (Instant Alerting):** Ignores `OK` and malformed records; prints structured terminal alerts whenever `fastag_status` is `BLACKLISTED` or `LOW_BALANCE`.

### 5.6 Apache Airflow 3.4 Batch DAG (`airflow_app/dags/toll_analytics_dag.py`)
* **FR-15 (4-Task TaskFlow DAG & Retries):** Uses `from airflow.sdk import dag, task` with `dag_id="toll_analytics_pipeline"`, `schedule="@hourly"`, `catchup=False`, `retries=2`, `retry_delay=timedelta(minutes=2)`. Strictly maintains 4 tasks: `extract_raw_events >> clean_and_deduplicate >> aggregate_plaza_revenue >> update_google_sheet`.
* **FR-16 (Task 1 — `extract_raw_events`):** Reads `INCLUDE_DIR / "data/raw/toll_events.jsonl"` (`Path(__file__).resolve().parents[1] / "include"`, supporting both `/usr/local/airflow/include` in Docker and native standalone Astro) and raises `FileNotFoundError` if missing or empty.
* **FR-17 (Task 2 — `clean_and_deduplicate`):** Uses `toll_transforms.normalize_events` to deduplicate by `txn_id` for idempotency, normalize `plaza_id`/`vehicle_type`/`fastag_status`, backfill legacy 6-field events missing cash/fine/plate fields, and convert UTC timestamps into `Asia/Kolkata` (`TOLLPULSE_TZ`) dates, hours (`0–23`), and shifts (`A` `06:00-14:00`, `B` `14:00-22:00`, `C` `22:00-06:00` attributed to the start date).
* **FR-18 (Task 3 — `aggregate_plaza_revenue`):** Writes 8 deterministic CSVs under `INCLUDE_DIR / "data/processed/"`: `toll_summary.csv`, `hourly_traffic.csv`, `cash_fines.csv`, `low_balance_alerts.csv`, base `shift_reconciliation.csv`, `plaza_erode_vehicles.csv`, `plaza_salem_vehicles.csv`, and `plaza_coimbatore_vehicles.csv`.
* **FR-19 (Task 4 — `update_google_sheet`):** Authenticates via `gspread.service_account` (`INCLUDE_DIR / "google_creds.json"`) with HTTP 429 exponential backoff. Ensures human-entered `Shift_Declarations` exists (header-only if missing, **NEVER cleared**), reads its declarations, joins the latest declaration per `(shift_date, shift, plaza_id)` against expected cash (`OPENING_FLOAT + cash_collected_total`, default ₹2000), assigns status (`PENDING`, `BALANCED`, `SHORT`, `OVER`), writes finalized `shift_reconciliation.csv`, and performs an idempotent clear + full rewrite on all 8 DAG-managed tabs (`Summary`, `Hourly_Traffic`, `Shift_Reconciliation`, `Cash_Fines`, `Low_Balance_Alerts`, `PLAZA_ERODE`, `PLAZA_SALEM`, `PLAZA_COIMBATORE`).

### 5.7 Streamlit Analytics Dashboard (`dashboard/app.py`)
* **FR-20 (Single-Batch Google Sheets Sync & Backoff):** Loads `TOLLPULSE_SHEET_ID`, timezone, shift bounds, and `OPENING_FLOAT` from `../airflow_app/.env`; authenticates via `../airflow_app/include/google_creds.json`; fetches all existing tabs in a single `values_batch_get` call cached under `@st.cache_data(ttl=10)` with HTTP 429 exponential backoff and graceful empty states for missing/empty tabs.
* **FR-21 (`Overview` Tab):** Preserves the existing 4 KPIs (`Total Vehicles`, `Total Revenue`, `Low Balance Alerts`, `Blacklisted Vehicles`), the 2 cash/fine KPIs (`Fines Collected`, `Cash Collected`), the Plaza Revenue bar chart, the Summary table, and expandable `Cash_Fines` / `Low_Balance_Alerts` views.
* **FR-22 (`Traffic Analytics` Tab):** Provides IST date-range, plaza, and vehicle-type filters; displays `Peak Hour (IST)`, `Busiest Plaza`, and `Avg Toll per Vehicle` KPIs; renders a 6-bin **discrete flat-color** hourly heatmap (`plaza x hour` with bin-range legend, no continuous gradients), Vehicles per Hour, Revenue by Vehicle Type, stacked FASTag Status Mix per Plaza (`#15803D` OK, `#B45309` LOW_BALANCE, `#B91C1C` BLACKLISTED), Fines Collected by Plaza, and filtered CSV download.
* **FR-23 (`Cash & Shifts` Tab):** Provides a shift date + Shift `A/B/C` picker, per-plaza reconciliation cards (`opening_float`, `cash_collected`, `expected_cash`, `declared_cash`, `variance`, badge), a `"Declare Counted Cash"` form (validating required attendant name and `0 <= amount <= 500000`, appending to `Shift_Declarations`, showing `"Saved. Variance is final after the next DAG run"` plus immediate provisional variance), shift-filtered `Cash_Fines` table, Shift CSV export, and in-memory flat 1-page PDF `"Shift Report"` download (`dashboard/shift_pdf.py` via `fpdf2`).
* **FR-24 (Sidebar Controls & Airflow Trigger):** Keeps `Refresh Sheet Data`, `Auto-Refresh (10s)`, and `Trigger Airflow DAG` (calling Airflow 3.x `http://127.0.0.1:8080/auth/token` + `/api/v2/dags/toll_analytics_pipeline/dagRuns`, with `/api/v1` fallback).
* **FR-27 (Unified Root Launcher `start.bat`):** Resolves Windows + Ubuntu WSL paths, checks `:2181`/`:9092`, clears orphaned `/brokers/ids/0` ZooKeeper locks before broker startup, ensures `toll_events` topic exists, starts `lake_consumer.py`, `alert_consumer.py`, `uvicorn main:app`, React frontend, Streamlit dashboard, and starts Docker Desktop (if stopped) + `astro local start`.

### 5.8 `.env` Configuration & Demo Data Seeding
* **FR-25 (`airflow_app/.env` Variables):**
  * `TOLLPULSE_SHEET_ID`: Target Google Spreadsheet ID.
  * `TOLLPULSE_TZ`: Default `Asia/Kolkata` (used for hour & shift bucketing).
  * `SHIFT_A_START`, `SHIFT_B_START`, `SHIFT_C_START`: Defaults `06:00`, `14:00`, `22:00`.
  * `OPENING_FLOAT`: Default `2000` (₹2000 cash float per booth per shift).
* **FR-26 (Demo Seeder `scripts/seed_demo_events.py`):** Generates ~2 days of realistic IST traffic with morning/evening peaks and 80/12/8 status mix (`DEMO-`-prefixed `txn_id`) into `toll_events.jsonl` while preserving live `TXN-` rows; `--purge` deletes only `DEMO-` events.

---

## 6. Data Schemas & API Contracts

### 6.1 Health Check (`GET /api/health`)
```json
{
  "status": "ok",
  "kafka_connected": true
}
```

### 6.2 FastAPI Request (`POST /api/toll-event`)
```json
{
  "plaza_id": "PLAZA_ERODE",
  "vehicle_type": "TRUCK",
  "fastag_status": "OK",
  "vehicle_plate": "TN33AB1234"
}
```
(`vehicle_plate` is optional; auto-generated if omitted.)

### 6.3 Kafka Event Payload (`toll_events` topic)
* **Key:** `"PLAZA_ERODE"` (UTF-8 bytes)
* **Value (for `OK` / `LOW_BALANCE` vs `BLACKLISTED`):**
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
*(Legacy 6-field events lacking `vehicle_plate`, `payment_mode`, `fine_amount`, `cash_collected`, or `receipt_no` are automatically normalized and backfilled during Airflow Task 2.)*

### 6.4 FastAPI Response (`200 OK`)
```json
{
  "status": "PUBLISHED",
  "event": {
    "txn_id": "TXN-20261212-A9F31C",
    "plaza_id": "PLAZA_ERODE",
    "vehicle_type": "TRUCK",
    "toll_fee": 250.0,
    "fastag_status": "OK",
    "timestamp": "2026-12-12T14:20:05.123456+00:00"
  },
  "kafka": {
    "topic": "toll_events",
    "partition": 1,
    "offset": 14
  }
}
```

### 6.5 Dead-Letter Record (`airflow_app/include/data/dead_letter/bad_events.jsonl`)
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

### 6.6 Airflow Output CSVs & Google Sheet Tabs (9 Tabs)
1. **`Summary` (`processed/toll_summary.csv` — DAG-managed, cleared & rewritten):**
   Columns: `plaza_id,total_vehicles,total_revenue,low_balance_count,blacklisted_count,fines_collected,cash_collected,generated_at_utc`
2. **`Hourly_Traffic` (`processed/hourly_traffic.csv` — DAG-managed, cleared & rewritten):**
   Columns: `date,hour,plaza_id,vehicle_type,vehicles,toll_revenue,low_balance_count,blacklisted_count,fines_collected,cash_collected` (`date` & `hour` 0–23 in `TOLLPULSE_TZ` = `Asia/Kolkata`)
3. **`Shift_Reconciliation` (`processed/shift_reconciliation.csv` — DAG-managed, cleared & rewritten):**
   Columns: `shift_date,shift,plaza_id,opening_float,cash_transactions,cash_collected_total,expected_cash,declared_cash,variance,status,declared_by,declared_at_utc`
   * **Shift Rules (IST):** Shift `A` = `06:00–14:00`, Shift `B` = `14:00–22:00`, Shift `C` = `22:00–06:00` (attributed to the `shift_date` on which Shift `C` started).
   * **Reconciliation Rules:** `expected_cash = opening_float + cash_collected_total` (default `OPENING_FLOAT=2000`); joined against the latest declaration per `(shift_date, shift, plaza_id)` ordered by `declared_at_utc`; `variance = declared_cash - expected_cash`; `status` in `{PENDING, BALANCED, SHORT, OVER}`.
4. **`Shift_Declarations` (Streamlit-written append-only — NEVER cleared by DAG):**
   Columns: `shift_date,shift,plaza_id,declared_cash,declared_by,declared_at_utc,note`
5. **`Cash_Fines` (`processed/cash_fines.csv` — DAG-managed, cleared & rewritten):**
   Columns: `txn_id,timestamp,shift_date,shift,plaza_id,vehicle_type,vehicle_plate,toll_fee,fine_amount,cash_collected,payment_mode,receipt_no,fastag_status`
6. **`Low_Balance_Alerts` (`processed/low_balance_alerts.csv` — DAG-managed, cleared & rewritten):**
   Columns: `txn_id,timestamp,shift_date,shift,plaza_id,vehicle_type,vehicle_plate,toll_fee,fastag_status`
7. **`PLAZA_ERODE`, `PLAZA_SALEM`, `PLAZA_COIMBATORE` (`processed/plaza_*_vehicles.csv` — Live Row-2 insert by `lake_consumer.py` + DAG-managed idempotent rewrite):**
   Columns: `txn_id,timestamp,local_date,local_hour,shift_date,shift,plaza_id,vehicle_type,vehicle_plate,toll_fee,fastag_status,payment_mode,fine_amount,cash_collected,receipt_no`

---

## 7. Non-Functional Requirements

* **NFR-01 (Idempotency):** Re-running `toll_analytics_pipeline` on the same `toll_events.jsonl` file produces identical revenue totals without double-counting transactions, enforced by `txn_id` deduplication and `worksheet.clear()` + full overwrite on Google Sheets.
* **NFR-02 (Fault Isolation):** A malformed JSON message or negative toll fee never terminates `lake_consumer.py` or `alert_consumer.py`.
* **NFR-03 (Credential Security):** `google_creds.json` and `.env` must never be committed to Git; credentials live outside DAG source code in `airflow_app/include/google_creds.json` and `airflow_app/.env`.
* **NFR-04 (Performance & Memory Safety):** Despawned Three.js vehicle geometries/materials are disposed immediately while shared `CanvasTexture` atlases are cached during the session and disposed on unmount.

---

## 8. Setup, Runbook & Acceptance Criteria

### 8.1 Startup Sequence
1. **Ubuntu WSL — Terminal 1 (ZooKeeper):**
   ```bash
   cd ~/kafka_2.13-3.9.2
   bin/zookeeper-server-start.sh config/zookeeper.properties
   ```
2. **Ubuntu WSL — Terminal 2 (Kafka Broker):**
   ```bash
   cd ~/kafka_2.13-3.9.2
   bin/kafka-server-start.sh config/server.properties
   ```
3. **Ubuntu WSL — One-Time Topic Creation:**
   ```bash
   cd ~/kafka_2.13-3.9.2
   bin/kafka-topics.sh --create --topic toll_events \
     --bootstrap-server localhost:9092 --partitions 3 --replication-factor 1
   ```
4. **Ubuntu WSL — Terminals 3 & 4 (Consumers):**
   Activate `.venv` in `kafka_app/` and run:
   ```bash
   python lake_consumer.py
   python alert_consumer.py
   ```
5. **Ubuntu WSL — Terminal 5 (FastAPI Producer):**
   Activate `.venv` in `kafka_app/` and run:
   ```bash
   uvicorn main:app --host 0.0.0.0 --port 8000 --reload
   ```
6. **Frontend — Terminal 6 (React + Three.js):**
   In `frontend/`:
   ```powershell
   npm install
   npm run dev
   ```
   Open `http://localhost:5173`.
7. **Airflow — Terminal 7 (Astro Local):**
   Ensure `airflow_app/include/google_creds.json` is present and `TOLLPULSE_SHEET_ID` is set in `airflow_app/.env`, then in `airflow_app/`:
   ```powershell
   astro local start
   ```
   Open `http://localhost:8080` and unpause/trigger `toll_analytics_pipeline`.
8. **Streamlit Dashboard — Terminal 8:**
   In `dashboard/`:
   ```powershell
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   streamlit run app.py
   ```
   Open `http://localhost:8501`.

### 8.2 Acceptance Checklist
- [ ] React UI and Streamlit Dashboard render with flat solid colors, crisp borders, and zero CSS gradients.
- [ ] All 3 toll booths (`PLAZA_ERODE`, `PLAZA_SALEM`, `PLAZA_COIMBATORE`) animate all 16 vehicle variants cleanly in Manual, Normal Auto-Run, and Rush Hour modes with safe lane queueing.
- [ ] Despawned Three.js vehicle meshes/geometries and unmount textures are disposed with zero memory leaks.
- [ ] Events with the same `plaza_id` consistently return the same Kafka `partition` number.
- [ ] `lake_consumer.py` (`toll-lake-group`) writes valid records to `airflow_app/include/data/raw/toll_events.jsonl`.
- [ ] Clicking **Send Corrupted Slip (DLQ Test)** routes the record to `airflow_app/include/data/dead_letter/bad_events.jsonl` without crashing either consumer.
- [ ] `alert_consumer.py` (`toll-alert-group`) prints instant alerts for `BLACKLISTED` and `LOW_BALANCE` vehicles.
- [ ] `toll_analytics_pipeline` completes all 4 tasks (`extract_raw_events >> clean_and_deduplicate >> aggregate_plaza_revenue >> update_google_sheet`) and populates the Google Sheet `Summary` tab idempotently.
- [ ] Streamlit dashboard (`http://localhost:8501`) displays KPIs, revenue chart, summary table, refreshes live from Google Sheets, and triggers `toll_analytics_pipeline` via Airflow's API.
