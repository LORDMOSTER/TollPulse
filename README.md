# TollPulse — Real-Time Smart Highway Toll & Traffic Analytics Pipeline

End-to-end streaming and batch data engineering project simulating a 3-plaza smart highway toll network (`PLAZA_ERODE`, `PLAZA_SALEM`, `PLAZA_COIMBATORE`) using **React + Three.js**, **FastAPI**, **Apache Kafka 3.9.2**, **Apache Airflow 3.x (Astro CLI)**, and **Amazon S3**.

## Documentation
- [Full Engineering & Build SRS](docs/SRS_FULL.md)
- [Data Engineering Submission SRS](docs/SRS_SUBMISSION.md)

## Repository Layout
```text
TollPlus/
├── docs/
│   ├── SRS_FULL.md
│   └── SRS_SUBMISSION.md
├── frontend/                              # React (Vite) + Three.js 3D simulator
├── kafka_app/                             # FastAPI Producer + 2 Kafka Consumer Groups
│   ├── main.py
│   ├── lake_consumer.py                   # Group: toll-lake-group (Raw Lake + DLQ)
│   └── alert_consumer.py                  # Group: toll-alert-group (Real-Time Alerts)
└── airflow_app/                           # Astro CLI / Apache Airflow 3.x project
    ├── requirements.txt                   # apache-airflow-providers-amazon
    ├── dags/
    │   └── toll_analytics_dag.py          # DAG: toll_analytics_pipeline
    └── include/data/
        ├── raw/toll_events.jsonl          # Written by lake_consumer.py
        ├── dead_letter/bad_events.jsonl   # Invalid events isolated by lake_consumer.py
        └── processed/toll_summary.csv     # Written by Airflow DAG & uploaded to S3
```

---

## 7-Step Runbook

### Step 1: Start ZooKeeper (Ubuntu WSL — Terminal 1)
```bash
cd ~/kafka_2.13-3.9.2
bin/zookeeper-server-start.sh config/zookeeper.properties
```

### Step 2: Start Kafka Broker (Ubuntu WSL — Terminal 2)
```bash
cd ~/kafka_2.13-3.9.2
bin/kafka-server-start.sh config/server.properties
```

### Step 3: Create the `toll_events` Topic (Ubuntu WSL — Terminal 3, One-Time)
```bash
cd ~/kafka_2.13-3.9.2
bin/kafka-topics.sh --create --topic toll_events \
  --bootstrap-server localhost:9092 \
  --partitions 3 \
  --replication-factor 1

bin/kafka-topics.sh --describe --topic toll_events --bootstrap-server localhost:9092
```

### Step 4: Start Both Kafka Consumers (Ubuntu WSL — Terminals 3 & 4)
First-time environment setup inside `kafka_app/`:
```bash
cd /mnt/c/Users/hsri5/OneDrive/Desktop/TollPlus/kafka_app
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Run Consumer Group 1 (`toll-lake-group`) in Terminal 3:
```bash
cd /mnt/c/Users/hsri5/OneDrive/Desktop/TollPlus/kafka_app
source .venv/bin/activate
python lake_consumer.py
```

Run Consumer Group 2 (`toll-alert-group`) in Terminal 4:
```bash
cd /mnt/c/Users/hsri5/OneDrive/Desktop/TollPlus/kafka_app
source .venv/bin/activate
python alert_consumer.py
```

### Step 5: Start the FastAPI Producer (Ubuntu WSL — Terminal 5)
```bash
cd /mnt/c/Users/hsri5/OneDrive/Desktop/TollPlus/kafka_app
source .venv/bin/activate
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

### Step 6: Start the React + Three.js Simulator (Windows PowerShell — Terminal 6)
```powershell
cd C:\Users\hsri5\OneDrive\Desktop\TollPlus\frontend
npm install
npm run dev
```
Open `http://localhost:5173`, confirm **API Connected** is green, and dispatch vehicles in **Manual** or **Auto-Run** mode (or click **Send Corrupted Slip (DLQ Test)** to verify Dead-Letter Queue isolation in `airflow_app/include/data/dead_letter/bad_events.jsonl`).

### Step 7: Start Astro CLI, Configure AWS Connection & Trigger Airflow DAG (Terminal 7)
1. Ensure **Docker Desktop** is running, then initialize/start Astro inside `airflow_app/`:
   > **Note:** If `airflow_app/` has not been initialized with Astro yet and `astro dev init` warns about existing files (`dags/toll_analytics_dag.py` and `requirements.txt`), initialize Astro in an empty folder or run `astro dev init` with `--force` (if supported by your Astro CLI version) after backing up `dags/toll_analytics_dag.py` and `requirements.txt`, or simply copy those two files into a freshly initialized Astro directory.
   ```powershell
   cd C:\Users\hsri5\OneDrive\Desktop\TollPlus\airflow_app
   astro dev init
   # Set your target S3 bucket name for the container environment:
   # Add TOLLPULSE_S3_BUCKET=<your-bucket-name> to airflow_app/.env
   astro dev start
   ```
2. Open the Airflow UI at `http://localhost:8080`.
3. Configure AWS credentials securely (never hardcode keys in DAG files):
   - Go to **Admin → Connections → `+` Add a new record**.
   - **Connection Id:** `aws_default`
   - **Connection Type:** `Amazon Web Services`
   - **AWS Access Key ID:** `<your-iam-access-key>`
   - **AWS Secret Access Key:** `<your-iam-secret-key>`
   - **Extra:** `{"region_name": "<your-aws-region>"}`
4. Find `toll_analytics_pipeline` in the DAGs list, unpause it if needed, and click **Trigger DAG** (Play button) to run:
   `extract_raw_events` → `clean_and_deduplicate` → `aggregate_plaza_revenue` → `upload_to_s3`
5. Verify the processed CSV locally at `airflow_app/include/data/processed/toll_summary.csv` and in S3 at `s3://<your-bucket-name>/tollpulse/reports/toll_summary.csv`.
