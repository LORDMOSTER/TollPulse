from __future__ import annotations

from datetime import date, datetime, timezone
import os
from pathlib import Path
import random
import time
from typing import Any
from zoneinfo import ZoneInfo

import gspread
import pandas as pd
import requests
import streamlit as st

from shift_pdf import generate_shift_report_pdf

BASE_DIR = Path(__file__).resolve().parent.parent
AIRFLOW_DIR = BASE_DIR / "airflow_app"
ENV_FILE_PATH = AIRFLOW_DIR / ".env"
GOOGLE_CREDS_PATH = AIRFLOW_DIR / "include" / "google_creds.json"

AIRFLOW_BASE_URL = os.getenv("AIRFLOW_API_URL", "http://127.0.0.1:8080")
DAG_ID = "toll_analytics_pipeline"

PLAZAS: list[str] = ["PLAZA_ERODE", "PLAZA_SALEM", "PLAZA_COIMBATORE"]
SHIFTS: list[str] = ["A", "B", "C"]
MAX_DECLARED_CASH: float = 500000.0

TAB_COLUMNS: dict[str, list[str]] = {
    "Summary": [
        "plaza_id",
        "total_vehicles",
        "total_revenue",
        "low_balance_count",
        "blacklisted_count",
        "fines_collected",
        "cash_collected",
        "generated_at_utc",
    ],
    "Hourly_Traffic": [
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
    ],
    "Shift_Reconciliation": [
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
    ],
    "Shift_Declarations": [
        "shift_date",
        "shift",
        "plaza_id",
        "declared_cash",
        "declared_by",
        "declared_at_utc",
        "note",
    ],
    "Cash_Fines": [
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
    ],
    "Low_Balance_Alerts": [
        "txn_id",
        "timestamp",
        "shift_date",
        "shift",
        "plaza_id",
        "vehicle_type",
        "vehicle_plate",
        "toll_fee",
        "fastag_status",
    ],
}

st.set_page_config(
    page_title="TollPulse Analytics Dashboard",
    layout="wide",
    initial_sidebar_state="expanded",
)

# Flat, high-contrast minimal styling using SRS tokens (strictly no gradients)
st.markdown(
    """
    <style>
    header[data-testid="stHeader"] {
        background-color: #FFFFFF !important;
        border-bottom: 1px solid #D0D5DD !important;
    }
    header[data-testid="stHeader"] * {
        color: #101828 !important;
    }

    .stApp,
    [data-testid="stAppViewContainer"] {
        background-color: #F4F5F7 !important;
        color: #101828 !important;
    }
    [data-testid="stMainBlockContainer"],
    .block-container {
        padding-top: 2.75rem !important;
        padding-bottom: 2.5rem !important;
    }
    .stApp h1 {
        font-size: 1.85rem !important;
        font-weight: 700 !important;
        line-height: 1.25 !important;
        margin-bottom: 0.25rem !important;
        color: #101828 !important;
    }
    .stApp h2, .stApp h3 {
        font-weight: 600 !important;
        color: #101828 !important;
    }
    .stApp p, .stApp label, .stApp span {
        color: #101828;
    }
    [data-testid="stCaptionContainer"] p {
        color: #475467 !important;
    }

    section[data-testid="stSidebar"] {
        background-color: #FFFFFF !important;
        border-right: 1px solid #D0D5DD !important;
    }
    section[data-testid="stSidebar"] h1,
    section[data-testid="stSidebar"] h2,
    section[data-testid="stSidebar"] h3,
    section[data-testid="stSidebar"] label,
    section[data-testid="stSidebar"] p,
    section[data-testid="stSidebar"] span {
        color: #101828 !important;
    }
    section[data-testid="stSidebar"] [data-testid="stCaptionContainer"] p {
        color: #475467 !important;
    }

    button[kind="primary"],
    button[data-testid="baseButton-primary"] {
        background-color: #1D4ED8 !important;
        border: 1px solid #1D4ED8 !important;
        color: #FFFFFF !important;
        border-radius: 4px !important;
        font-weight: 600 !important;
    }
    button[kind="primary"] p,
    button[data-testid="baseButton-primary"] p {
        color: #FFFFFF !important;
    }
    button[kind="primary"]:hover,
    button[data-testid="baseButton-primary"]:hover {
        background-color: #1E40AF !important;
        border-color: #1E40AF !important;
    }

    button[kind="secondary"],
    button[data-testid="baseButton-secondary"] {
        background-color: #EAECF0 !important;
        border: 1px solid #D0D5DD !important;
        color: #101828 !important;
        border-radius: 4px !important;
        font-weight: 600 !important;
    }
    button[kind="secondary"] p,
    button[data-testid="baseButton-secondary"] p {
        color: #101828 !important;
    }
    button[kind="secondary"]:hover,
    button[data-testid="baseButton-secondary"]:hover {
        background-color: #D0D5DD !important;
    }

    div[data-testid="stMetric"] {
        background-color: #FFFFFF !important;
        border: 1px solid #D0D5DD !important;
        border-top: 3px solid #1D4ED8 !important;
        border-radius: 6px !important;
        padding: 12px 14px !important;
    }
    div[data-testid="stMetricLabel"] p {
        color: #475467 !important;
        font-weight: 600 !important;
        font-size: 12.5px !important;
    }
    div[data-testid="stMetricValue"],
    div[data-testid="stMetricValue"] div {
        color: #101828 !important;
        font-weight: 700 !important;
        font-size: 1.35rem !important;
        line-height: 1.25 !important;
        white-space: normal !important;
        overflow: visible !important;
        text-overflow: unset !important;
    }

    /* Clean flat multiselect pill tags */
    span[data-baseweb="tag"] {
        background-color: #EFF6FF !important;
        border: 1px solid #93C5FD !important;
        border-radius: 4px !important;
        font-size: 11.5px !important;
        font-weight: 600 !important;
        padding: 1px 6px !important;
        max-width: 100% !important;
    }
    span[data-baseweb="tag"] span {
        color: #1E40AF !important;
        font-size: 11.5px !important;
    }
    span[data-baseweb="tag"] svg {
        fill: #1E40AF !important;
    }

    div[data-testid="stAlert"] {
        background-color: #FFFFFF !important;
        border: 1px solid #D0D5DD !important;
        border-radius: 6px !important;
        color: #101828 !important;
    }
    div[data-testid="stAlert"] p {
        color: #101828 !important;
    }

    /* Bordered flat containers */
    [data-testid="stVerticalBlockBorderWrapper"] {
        background-color: #FFFFFF !important;
        border: 1px solid #D0D5DD !important;
        border-radius: 6px !important;
    }

    /* Flat tabs styling */
    [data-testid="stTabs"] [data-baseweb="tab-list"] {
        gap: 8px !important;
        border-bottom: 1px solid #D0D5DD !important;
        padding-bottom: 8px !important;
        margin-bottom: 8px !important;
    }
    [data-testid="stTabs"] [data-baseweb="tab-highlight"] {
        display: none !important;
    }
    [data-testid="stTabs"] button[role="tab"] {
        background-color: #FFFFFF !important;
        border: 1px solid #D0D5DD !important;
        border-radius: 6px !important;
        padding: 6px 14px !important;
        color: #101828 !important;
        font-weight: 600 !important;
        font-size: 13.5px !important;
    }
    [data-testid="stTabs"] button[role="tab"]:hover {
        background-color: #EAECF0 !important;
    }
    [data-testid="stTabs"] button[role="tab"][aria-selected="true"] {
        background-color: #1D4ED8 !important;
        border-color: #1D4ED8 !important;
        color: #FFFFFF !important;
    }
    [data-testid="stTabs"] button[role="tab"][aria-selected="true"] p {
        color: #FFFFFF !important;
    }

    /* Flat status summary strip */
    .tp-pill-strip {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        margin: 8px 0 14px 0;
    }
    .tp-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 6px 12px;
        border-radius: 6px;
        font-size: 13px;
        font-weight: 600;
        border: 1px solid;
    }

    /* Discrete heatmap and flat cards */
    .tp-card {
        background-color: #FFFFFF;
        border: 1px solid #D0D5DD;
        border-radius: 4px;
        padding: 14px 16px;
        margin-bottom: 8px;
    }
    .tp-badge {
        display: inline-block;
        padding: 2px 8px;
        border-radius: 4px;
        font-size: 12px;
        font-weight: 700;
        border: 1px solid;
        font-family: monospace;
    }
    .tp-heatmap-wrap {
        background-color: #FFFFFF;
        border: 1px solid #D0D5DD;
        border-radius: 4px;
        padding: 12px;
        overflow-x: auto;
    }
    .tp-heatmap {
        width: 100%;
        border-collapse: collapse;
        font-size: 12px;
        font-family: monospace;
    }
    .tp-heatmap th, .tp-heatmap td {
        border: 1px solid #D0D5DD;
        text-align: center;
        padding: 6px 4px;
        min-width: 30px;
    }
    .tp-heatmap th.plaza-col, .tp-heatmap td.plaza-col {
        text-align: left;
        padding: 6px 10px;
        min-width: 145px;
        background-color: #FFFFFF;
        color: #101828;
        font-weight: 700;
    }
    .tp-legend {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        align-items: center;
        margin-top: 10px;
        font-size: 12px;
        color: #475467;
    }
    .tp-legend-item {
        display: inline-flex;
        align-items: center;
        gap: 5px;
    }
    .tp-swatch {
        display: inline-block;
        width: 14px;
        height: 14px;
        border: 1px solid #D0D5DD;
        border-radius: 2px;
    }
    </style>
    """,
    unsafe_allow_html=True,
)


def load_env_config() -> dict[str, str]:
    """Read TollPulse configuration from process env with ../airflow_app/.env fallback."""
    file_vals: dict[str, str] = {}
    if ENV_FILE_PATH.exists():
        for raw_line in ENV_FILE_PATH.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            file_vals[key.strip()] = value.strip().strip('"').strip("'")

    def _get(name: str, default: str = "") -> str:
        return (os.getenv(name) or file_vals.get(name) or default).strip()

    return {
        "sheet_id": _get("TOLLPULSE_SHEET_ID", ""),
        "tz": _get("TOLLPULSE_TZ", "Asia/Kolkata"),
        "shift_a": _get("SHIFT_A_START", "06:00"),
        "shift_b": _get("SHIFT_B_START", "14:00"),
        "shift_c": _get("SHIFT_C_START", "22:00"),
        "opening_float": _get("OPENING_FLOAT", "2000"),
    }


def _with_gspread_backoff(fn, max_retries: int = 5, base_delay: float = 1.0):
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
            time.sleep(base_delay * (2**attempt) + random.uniform(0.0, 0.35))
    raise RuntimeError("Exhausted Google Sheets retry attempts")


def _values_to_dataframe(values: list[list[Any]], fallback_cols: list[str]) -> pd.DataFrame:
    if not values or len(values) < 2:
        cols = [str(c).strip() for c in values[0]] if values and values[0] else fallback_cols
        return pd.DataFrame(columns=cols or fallback_cols)

    headers = [str(h).strip() for h in values[0]]
    width = len(headers)
    rows: list[list[Any]] = []
    for raw_row in values[1:]:
        padded = list(raw_row[:width]) + [""] * max(0, width - len(raw_row))
        if any(str(cell).strip() != "" for cell in padded):
            rows.append(padded)

    if not rows:
        return pd.DataFrame(columns=headers)
    return pd.DataFrame(rows, columns=headers)


def _coerce_tab_types(tabs: dict[str, pd.DataFrame]) -> dict[str, pd.DataFrame]:
    summary_df = tabs["Summary"]
    for col in ("total_vehicles", "low_balance_count", "blacklisted_count"):
        if col in summary_df.columns:
            summary_df[col] = pd.to_numeric(summary_df[col], errors="coerce").fillna(0).astype(int)
    for col in ("total_revenue", "fines_collected", "cash_collected"):
        if col in summary_df.columns:
            summary_df[col] = pd.to_numeric(summary_df[col], errors="coerce").fillna(0.0).astype(float)
        else:
            summary_df[col] = 0.0

    hourly_df = tabs["Hourly_Traffic"]
    for col in ("hour", "vehicles", "low_balance_count", "blacklisted_count"):
        if col in hourly_df.columns:
            hourly_df[col] = pd.to_numeric(hourly_df[col], errors="coerce").fillna(0).astype(int)
    for col in ("toll_revenue", "fines_collected", "cash_collected"):
        if col in hourly_df.columns:
            hourly_df[col] = pd.to_numeric(hourly_df[col], errors="coerce").fillna(0.0).astype(float)

    shift_df = tabs["Shift_Reconciliation"]
    if "cash_transactions" in shift_df.columns:
        shift_df["cash_transactions"] = (
            pd.to_numeric(shift_df["cash_transactions"], errors="coerce").fillna(0).astype(int)
        )
    for col in ("opening_float", "cash_collected_total", "expected_cash"):
        if col in shift_df.columns:
            shift_df[col] = pd.to_numeric(shift_df[col], errors="coerce").fillna(0.0).astype(float)
    for col in ("declared_cash", "variance"):
        if col in shift_df.columns:
            shift_df[col] = pd.to_numeric(shift_df[col], errors="coerce")

    decl_df = tabs["Shift_Declarations"]
    if "declared_cash" in decl_df.columns:
        decl_df["declared_cash"] = pd.to_numeric(decl_df["declared_cash"], errors="coerce")

    fines_df = tabs["Cash_Fines"]
    for col in ("toll_fee", "fine_amount", "cash_collected"):
        if col in fines_df.columns:
            fines_df[col] = pd.to_numeric(fines_df[col], errors="coerce").fillna(0.0).astype(float)

    low_df = tabs["Low_Balance_Alerts"]
    if "toll_fee" in low_df.columns:
        low_df["toll_fee"] = pd.to_numeric(low_df["toll_fee"], errors="coerce").fillna(0.0).astype(float)

    return tabs


@st.cache_data(ttl=10)
def fetch_all_tabs(sheet_id: str) -> dict[str, pd.DataFrame]:
    """Read all TollPulse Google Sheet tabs in a single batch API call with 429 backoff."""
    if not GOOGLE_CREDS_PATH.exists():
        raise FileNotFoundError(
            f"Google credentials file not found at {GOOGLE_CREDS_PATH}"
        )

    client = gspread.service_account(filename=str(GOOGLE_CREDS_PATH))
    spreadsheet = _with_gspread_backoff(lambda: client.open_by_key(sheet_id))
    metadata = _with_gspread_backoff(lambda: spreadsheet.fetch_sheet_metadata())

    existing_titles = [
        sheet.get("properties", {}).get("title", "")
        for sheet in metadata.get("sheets", [])
    ]
    target_tabs = [name for name in TAB_COLUMNS if name in existing_titles]

    tabs: dict[str, pd.DataFrame] = {
        name: pd.DataFrame(columns=cols) for name, cols in TAB_COLUMNS.items()
    }
    if not target_tabs:
        return tabs

    ranges = [f"'{name}'!A:Z" for name in target_tabs]
    batch_resp = _with_gspread_backoff(lambda: spreadsheet.values_batch_get(ranges=ranges))
    value_ranges = batch_resp.get("valueRanges", [])

    for tab_name, vr in zip(target_tabs, value_ranges):
        tabs[tab_name] = _values_to_dataframe(
            vr.get("values", []),
            TAB_COLUMNS[tab_name],
        )

    return _coerce_tab_types(tabs)


def append_shift_declaration(
    sheet_id: str,
    shift_date: str,
    shift: str,
    plaza_id: str,
    declared_cash: float,
    declared_by: str,
    note: str,
) -> str:
    """Append a cash count declaration row to Shift_Declarations (never clearing history)."""
    client = gspread.service_account(filename=str(GOOGLE_CREDS_PATH))
    spreadsheet = _with_gspread_backoff(lambda: client.open_by_key(sheet_id))
    headers = TAB_COLUMNS["Shift_Declarations"]

    try:
        ws = _with_gspread_backoff(lambda: spreadsheet.worksheet("Shift_Declarations"))
    except gspread.WorksheetNotFound:
        ws = _with_gspread_backoff(
            lambda: spreadsheet.add_worksheet(
                title="Shift_Declarations",
                rows=200,
                cols=len(headers),
            )
        )
        _with_gspread_backoff(lambda: ws.update(range_name="A1", values=[headers]))

    declared_at_utc = datetime.now(timezone.utc).isoformat()
    row = [
        shift_date,
        shift,
        plaza_id,
        round(float(declared_cash), 2),
        declared_by,
        declared_at_utc,
        note,
    ]
    _with_gspread_backoff(
        lambda: ws.append_row(row, value_input_option="USER_ENTERED")
    )
    return declared_at_utc


def trigger_airflow_dag(username: str, password: str) -> tuple[bool, str]:
    """Trigger toll_analytics_pipeline via Airflow 3.x REST API (with v1 fallback)."""
    logical_date = datetime.now(timezone.utc).isoformat()
    v2_url = f"{AIRFLOW_BASE_URL}/api/v2/dags/{DAG_ID}/dagRuns"
    auth_url = f"{AIRFLOW_BASE_URL}/auth/token"

    headers: dict[str, str] = {"Content-Type": "application/json"}

    try:
        token_resp = requests.post(
            auth_url,
            json={"username": username, "password": password},
            timeout=5,
        )
        if token_resp.ok:
            token = token_resp.json().get("access_token")
            if token:
                headers["Authorization"] = f"Bearer {token}"

        resp = requests.post(
            v2_url,
            json={"logical_date": logical_date},
            headers=headers,
            timeout=10,
        )
        if resp.status_code == 404:
            v1_url = f"{AIRFLOW_BASE_URL}/api/v1/dags/{DAG_ID}/dagRuns"
            resp = requests.post(
                v1_url,
                json={"conf": {}},
                auth=(username, password),
                timeout=10,
            )

        if resp.ok:
            data: dict[str, Any] = resp.json()
            run_id = data.get("dag_run_id", "triggered")
            state = data.get("state", "queued")
            return True, f"Triggered `{run_id}` (state: `{state}`)"

        return False, f"Airflow returned HTTP {resp.status_code}: {resp.text}"
    except requests.RequestException as exc:
        return False, f"Connection error reaching Airflow at {AIRFLOW_BASE_URL}: {exc}"


def _build_discrete_bins(max_count: int) -> list[tuple[int, int, str, str, str]]:
    """Build 6 discrete flat color bins: (low, high, label, bg_hex, text_hex)."""
    if max_count <= 5:
        step1, step2, step3, step4 = 1, 2, 3, 4
    else:
        step = max(1, (max_count + 4) // 5)
        step1 = step
        step2 = step * 2
        step3 = step * 3
        step4 = step * 4

    bins = [
        (0, 0, "0", "#F4F5F7", "#475467"),
        (1, step1, f"1-{step1}" if step1 > 1 else "1", "#EFF6FF", "#101828"),
        (step1 + 1, step2, f"{step1 + 1}-{step2}", "#DBEAFE", "#101828"),
        (step2 + 1, step3, f"{step2 + 1}-{step3}", "#93C5FD", "#101828"),
        (step3 + 1, step4, f"{step3 + 1}-{step4}", "#3B82F6", "#FFFFFF"),
        (step4 + 1, 10**9, f"{step4 + 1}+", "#1D4ED8", "#FFFFFF"),
    ]
    return bins


def _render_discrete_heatmap(filtered_df: pd.DataFrame, selected_plazas: list[str]) -> None:
    pivot = (
        filtered_df.groupby(["plaza_id", "hour"], as_index=False)["vehicles"]
        .sum()
        .pivot(index="plaza_id", columns="hour", values="vehicles")
        .reindex(index=selected_plazas, columns=list(range(24)), fill_value=0)
        .fillna(0)
        .astype(int)
    )
    max_val = int(pivot.to_numpy().max()) if not pivot.empty else 0
    bins = _build_discrete_bins(max_val)

    def _color_for(val: int) -> tuple[str, str]:
        for lo, hi, _, bg, fg in bins:
            if lo <= val <= hi:
                return bg, fg
        return bins[-1][3], bins[-1][4]

    header_cells = "".join(f"<th>{h:02d}</th>" for h in range(24))
    body_rows = []
    for plaza in pivot.index:
        cells = [f'<td class="plaza-col">{plaza}</td>']
        for hr in range(24):
            val = int(pivot.loc[plaza, hr])
            bg, fg = _color_for(val)
            cells.append(
                f'<td title="{plaza} @ {hr:02d}:00 = {val} vehicles" '
                f'style="background-color:{bg};color:{fg};font-weight:600;">{val}</td>'
            )
        body_rows.append("<tr>" + "".join(cells) + "</tr>")

    legend_items = "".join(
        f'<span class="tp-legend-item">'
        f'<span class="tp-swatch" style="background-color:{bg};"></span>'
        f"<span>{label}</span>"
        f"</span>"
        for _, _, label, bg, _ in bins
    )

    html = (
        '<div class="tp-heatmap-wrap">'
        '<table class="tp-heatmap">'
        f'<thead><tr><th class="plaza-col">Plaza \\ Hour (IST)</th>{header_cells}</tr></thead>'
        f'<tbody>{"".join(body_rows)}</tbody>'
        "</table>"
        f'<div class="tp-legend"><strong>Vehicles / Hour Bins:</strong>{legend_items}</div>'
        "</div>"
    )
    st.markdown(html, unsafe_allow_html=True)


def _status_badge_style(status: str) -> tuple[str, str, str]:
    status_upper = (status or "PENDING").upper()
    if status_upper == "BALANCED":
        return "#15803D", "#DCFCE7", "#15803D"
    if status_upper == "SHORT":
        return "#B91C1C", "#FEE2E2", "#B91C1C"
    if status_upper == "OVER":
        return "#B45309", "#FEF3C7", "#B45309"
    return "#475467", "#EAECF0", "#D0D5DD"


def _compute_shift_cards_data(
    shift_date_str: str,
    selected_shift: str,
    shift_df: pd.DataFrame,
    decl_df: pd.DataFrame,
    opening_float: float,
) -> list[dict[str, Any]]:
    """Build per-plaza reconciliation rows for the chosen shift, adding provisional UI overlay."""
    dag_map: dict[str, dict[str, Any]] = {}
    if not shift_df.empty:
        sub = shift_df[
            (shift_df["shift_date"].astype(str) == shift_date_str)
            & (shift_df["shift"].astype(str).str.upper() == selected_shift)
        ]
        for _, row in sub.iterrows():
            dag_map[str(row["plaza_id"]).upper()] = row.to_dict()

    latest_decl: dict[str, dict[str, Any]] = {}
    if not decl_df.empty:
        dsub = decl_df[
            (decl_df["shift_date"].astype(str) == shift_date_str)
            & (decl_df["shift"].astype(str).str.upper() == selected_shift)
        ]
        for _, row in dsub.iterrows():
            plaza = str(row["plaza_id"]).upper()
            ts = str(row.get("declared_at_utc") or "")
            prev = latest_decl.get(plaza)
            if prev is None or ts >= prev["declared_at_utc"]:
                latest_decl[plaza] = {
                    "declared_cash": float(row["declared_cash"])
                    if pd.notna(row.get("declared_cash"))
                    else None,
                    "declared_by": str(row.get("declared_by") or ""),
                    "declared_at_utc": ts,
                }

    rows: list[dict[str, Any]] = []
    for plaza in PLAZAS:
        base = dag_map.get(plaza, {})
        row_opening = float(base.get("opening_float", opening_float) or opening_float)
        cash_txns = int(base.get("cash_transactions", 0) or 0)
        cash_total = float(base.get("cash_collected_total", 0.0) or 0.0)
        expected_cash = round(float(base.get("expected_cash", row_opening + cash_total)), 2)

        dag_decl_raw = base.get("declared_cash")
        dag_decl = (
            float(dag_decl_raw)
            if dag_decl_raw not in (None, "") and not pd.isna(dag_decl_raw)
            else None
        )
        dag_decl_ts = str(base.get("declared_at_utc") or "")
        sheet_decl = latest_decl.get(plaza)

        is_provisional = False
        if sheet_decl and sheet_decl["declared_cash"] is not None and (
            dag_decl is None or sheet_decl["declared_at_utc"] > dag_decl_ts
        ):
            declared_cash: Any = round(sheet_decl["declared_cash"], 2)
            variance: Any = round(declared_cash - expected_cash, 2)
            if abs(variance) < 1e-9:
                variance = 0.0
                status = "BALANCED"
            elif variance < 0:
                status = "SHORT"
            else:
                status = "OVER"
            declared_by = sheet_decl["declared_by"]
            declared_at_utc = sheet_decl["declared_at_utc"]
            is_provisional = True
        elif dag_decl is not None:
            declared_cash = round(dag_decl, 2)
            variance_raw = base.get("variance")
            variance = (
                round(float(variance_raw), 2)
                if variance_raw not in (None, "") and not pd.isna(variance_raw)
                else round(declared_cash - expected_cash, 2)
            )
            status = str(base.get("status") or "PENDING").upper()
            declared_by = str(base.get("declared_by") or "")
            declared_at_utc = dag_decl_ts
        else:
            declared_cash = ""
            variance = ""
            status = "PENDING"
            declared_by = ""
            declared_at_utc = ""

        rows.append(
            {
                "shift_date": shift_date_str,
                "shift": selected_shift,
                "plaza_id": plaza,
                "opening_float": round(row_opening, 2),
                "cash_transactions": cash_txns,
                "cash_collected_total": round(cash_total, 2),
                "expected_cash": expected_cash,
                "declared_cash": declared_cash,
                "variance": variance,
                "status": status,
                "declared_by": declared_by,
                "declared_at_utc": declared_at_utc,
                "is_provisional": is_provisional,
            }
        )

    return rows


# --- Sidebar Controls (unchanged) ---
st.sidebar.title("TollPulse Controls")
st.sidebar.caption("Google Sheets + Apache Airflow 3.x")

if st.sidebar.button("Refresh Sheet Data", type="primary", use_container_width=True):
    st.cache_data.clear()
    st.rerun()

auto_refresh = st.sidebar.toggle("Auto-Refresh (10s)", value=False)

st.sidebar.divider()
st.sidebar.subheader("Orchestration Trigger")

airflow_user = os.getenv("AIRFLOW_USERNAME", "admin")
airflow_pass = os.getenv("AIRFLOW_PASSWORD", "admin")

if st.sidebar.button("Trigger Airflow DAG", use_container_width=True):
    with st.spinner("Triggering toll_analytics_pipeline..."):
        ok, msg = trigger_airflow_dag(airflow_user, airflow_pass)
    st.session_state["dag_trigger_status"] = (ok, msg)

if "dag_trigger_status" in st.session_state:
    ok, msg = st.session_state["dag_trigger_status"]
    if ok:
        st.sidebar.success(msg)
    else:
        st.sidebar.error(msg)


# --- Main Dashboard ---
st.title("TollPulse — Highway Revenue & Traffic Summary")
st.caption("Live batch analytics powered by Apache Kafka -> Airflow 3.x -> Google Sheets")

cfg = load_env_config()
sheet_id = cfg["sheet_id"]
opening_float = float(cfg["opening_float"] or "2000")

if not sheet_id or sheet_id == "YOUR_GOOGLE_SHEET_ID":
    st.warning(
        "Set `TOLLPULSE_SHEET_ID` in `airflow_app/.env` and ensure "
        "`airflow_app/include/google_creds.json` exists to load live Google Sheets data."
    )
    st.stop()

try:
    tabs_data = fetch_all_tabs(sheet_id)
except Exception as exc:
    st.error(f"Could not read Google Sheet `{sheet_id}`: {exc}")
    st.stop()

df = tabs_data["Summary"]
hourly_df = tabs_data["Hourly_Traffic"]
shift_df = tabs_data["Shift_Reconciliation"]
decl_df = tabs_data["Shift_Declarations"]
fines_df = tabs_data["Cash_Fines"]
low_balance_df = tabs_data["Low_Balance_Alerts"]

tab_overview, tab_traffic, tab_cash = st.tabs(
    ["Overview", "Traffic Analytics", "Cash & Shifts"]
)

# =========================================================================
# TAB 1: OVERVIEW (Preserves existing KPIs, Plaza Revenue chart, Summary table)
# =========================================================================
with tab_overview:
    if df.empty:
        st.info(
            "Connected to Google Sheets, but the `Summary` tab has no rows yet. "
            "Dispatch toll events and click **Trigger Airflow DAG** in the sidebar."
        )
    else:
        total_vehicles = int(df["total_vehicles"].sum())
        total_revenue = float(df["total_revenue"].sum())
        low_balance_count = int(df["low_balance_count"].sum())
        blacklisted_count = int(df["blacklisted_count"].sum())
        fines_collected = float(df["fines_collected"].sum())
        cash_collected = float(df["cash_collected"].sum())

        col1, col2, col3, col4 = st.columns(4)
        col1.metric("Total Vehicles", f"{total_vehicles:,}")
        col2.metric("Total Revenue", f"₹{total_revenue:,.2f}")
        col3.metric("Low Balance Alerts", f"{low_balance_count:,}")
        col4.metric("Blacklisted Vehicles", f"{blacklisted_count:,}")

        col5, col6 = st.columns(2)
        col5.metric("Fines Collected", f"₹{fines_collected:,.2f}")
        col6.metric("Cash Collected", f"₹{cash_collected:,.2f}")

        st.subheader("Plaza Revenue (₹)")
        chart_df = df.set_index("plaza_id")[["total_revenue"]]
        st.bar_chart(chart_df, color="#1D4ED8", use_container_width=True)

        st.subheader("Plaza Summary Table")
        st.dataframe(df, use_container_width=True, hide_index=True)

        if "generated_at_utc" in df.columns and not df["generated_at_utc"].empty:
            st.caption(f"Last generated (UTC): `{df['generated_at_utc'].iloc[0]}`")

        with st.expander("Recent Cash Fines & Low Balance Alerts", expanded=False):
            sub_col1, sub_col2 = st.columns(2)
            with sub_col1:
                st.markdown("**Cash Fines (`Cash_Fines`)**")
                if fines_df.empty:
                    st.info("No blacklisted cash fine events recorded yet.")
                else:
                    st.dataframe(fines_df, use_container_width=True, hide_index=True)
            with sub_col2:
                st.markdown("**Low Balance Alerts (`Low_Balance_Alerts`)**")
                if low_balance_df.empty:
                    st.info("No low balance alert events recorded yet.")
                else:
                    st.dataframe(low_balance_df, use_container_width=True, hide_index=True)


# =========================================================================
# TAB 2: TRAFFIC ANALYTICS
# =========================================================================
with tab_traffic:
    if hourly_df.empty:
        st.info(
            "No rows in `Hourly_Traffic` yet. Dispatch toll events (or run "
            "`scripts/seed_demo_events.py`) and trigger **Toll Analytics Pipeline**."
        )
    else:
        parsed_dates = pd.to_datetime(hourly_df["date"], errors="coerce").dropna()
        min_date = parsed_dates.min().date() if not parsed_dates.empty else date.today()
        max_date = parsed_dates.max().date() if not parsed_dates.empty else date.today()

        avail_plazas = sorted(hourly_df["plaza_id"].astype(str).unique().tolist())
        avail_vehicles = sorted(hourly_df["vehicle_type"].astype(str).unique().tolist())

        f1, f2, f3 = st.columns(3)
        with f1:
            date_range = st.date_input(
                "Date Range (IST)",
                value=(min_date, max_date),
                min_value=min_date,
                max_value=max_date,
                key="traffic_date_range",
            )
        with f2:
            selected_plazas = st.multiselect(
                "Toll Plazas",
                options=avail_plazas,
                default=avail_plazas,
                key="traffic_plazas",
            )
        with f3:
            selected_vehicles = st.multiselect(
                "Vehicle Types",
                options=avail_vehicles,
                default=avail_vehicles,
                key="traffic_vehicles",
            )

        if isinstance(date_range, tuple) and len(date_range) == 2:
            start_d, end_d = date_range
        elif isinstance(date_range, tuple) and len(date_range) == 1:
            start_d = end_d = date_range[0]
        else:
            start_d = end_d = date_range

        mask = (
            (hourly_df["date"].astype(str) >= start_d.isoformat())
            & (hourly_df["date"].astype(str) <= end_d.isoformat())
            & (hourly_df["plaza_id"].isin(selected_plazas))
            & (hourly_df["vehicle_type"].isin(selected_vehicles))
        )
        filtered = hourly_df[mask].copy()

        if filtered.empty:
            st.info("No traffic records match the current filters.")
        else:
            hour_totals = filtered.groupby("hour")["vehicles"].sum()
            peak_hour = int(hour_totals.idxmax())
            peak_count = int(hour_totals.max())

            plaza_totals = filtered.groupby("plaza_id")["vehicles"].sum()
            busiest_plaza = str(plaza_totals.idxmax())
            busiest_count = int(plaza_totals.max())

            tot_veh = int(filtered["vehicles"].sum())
            tot_toll = float(filtered["toll_revenue"].sum())
            avg_toll = (tot_toll / tot_veh) if tot_veh > 0 else 0.0

            k1, k2, k3 = st.columns(3)
            k1.metric("Peak Hour (IST)", f"{peak_hour:02d}:00–{peak_hour:02d}:59 ({peak_count:,})")
            k2.metric("Busiest Plaza", f"{busiest_plaza} ({busiest_count:,})")
            k3.metric("Avg Toll per Vehicle", f"₹{avg_toll:,.2f}")

            tot_fines = float(filtered["fines_collected"].sum())
            tot_cash = float(filtered["cash_collected"].sum())
            tot_lb = int(filtered["low_balance_count"].sum())
            tot_bl = int(filtered["blacklisted_count"].sum())
            st.markdown(
                f"""
                <div class="tp-pill-strip">
                  <span class="tp-pill" style="background:#EFF6FF;border-color:#93C5FD;color:#1E40AF;">
                    Filtered Vehicles: {tot_veh:,}
                  </span>
                  <span class="tp-pill" style="background:#ECFDF5;border-color:#86EFAC;color:#15803D;">
                    Toll Revenue: ₹{tot_toll:,.2f}
                  </span>
                  <span class="tp-pill" style="background:#FEF3C7;border-color:#FCD34D;color:#B45309;">
                    Low Balance: {tot_lb:,}
                  </span>
                  <span class="tp-pill" style="background:#FEE2E2;border-color:#FCA5A5;color:#B91C1C;">
                    Blacklisted: {tot_bl:,} | Fines: ₹{tot_fines:,.2f} | Cash: ₹{tot_cash:,.2f}
                  </span>
                </div>
                """,
                unsafe_allow_html=True,
            )

            st.subheader("Hourly Traffic Heatmap (Plaza x Hour IST)")
            _render_discrete_heatmap(filtered, selected_plazas)

            c1, c2 = st.columns(2)
            with c1:
                with st.container(border=True):
                    st.subheader("Vehicles per Hour")
                    by_hour = (
                        filtered.groupby("hour")["vehicles"]
                        .sum()
                        .reindex(range(24), fill_value=0)
                        .to_frame(name="vehicles")
                    )
                    st.bar_chart(by_hour, color="#1D4ED8", width="stretch")

            with c2:
                with st.container(border=True):
                    st.subheader("Revenue by Vehicle Type (₹)")
                    by_vtype = (
                        filtered.groupby("vehicle_type")["toll_revenue"]
                        .sum()
                        .sort_values(ascending=False)
                        .to_frame(name="toll_revenue")
                    )
                    st.bar_chart(by_vtype, color="#0D9488", width="stretch")

            c3, c4 = st.columns(2)
            with c3:
                with st.container(border=True):
                    st.subheader("FASTag Status Mix per Plaza")
                    mix_df = filtered.groupby("plaza_id", as_index=True)[
                        ["vehicles", "low_balance_count", "blacklisted_count"]
                    ].sum()
                    mix_df["OK"] = (
                        mix_df["vehicles"] - mix_df["low_balance_count"] - mix_df["blacklisted_count"]
                    ).clip(lower=0)
                    mix_df = mix_df.rename(
                        columns={
                            "low_balance_count": "LOW_BALANCE",
                            "blacklisted_count": "BLACKLISTED",
                        }
                    )[["OK", "LOW_BALANCE", "BLACKLISTED"]]
                    st.bar_chart(
                        mix_df,
                        color=["#15803D", "#B45309", "#B91C1C"],
                        stack=True,
                        width="stretch",
                    )

            with c4:
                with st.container(border=True):
                    st.subheader("Fines Collected by Plaza (₹)")
                    by_fines = (
                        filtered.groupby("plaza_id")["fines_collected"]
                        .sum()
                        .to_frame(name="fines_collected")
                    )
                    st.bar_chart(by_fines, color="#B91C1C", width="stretch")

            st.download_button(
                label="Download Filtered Traffic CSV",
                data=filtered.to_csv(index=False).encode("utf-8"),
                file_name=f"hourly_traffic_{start_d.isoformat()}_to_{end_d.isoformat()}.csv",
                mime="text/csv",
            )


# =========================================================================
# TAB 3: CASH & SHIFTS
# =========================================================================
with tab_cash:
    shift_labels = {
        "A": f"Shift A ({cfg['shift_a']}–{cfg['shift_b']} IST)",
        "B": f"Shift B ({cfg['shift_b']}–{cfg['shift_c']} IST)",
        "C": f"Shift C ({cfg['shift_c']}–{cfg['shift_a']} IST, overnight)",
    }

    today_ist = datetime.now(ZoneInfo(cfg["tz"])).date()
    default_shift_date = today_ist
    if not shift_df.empty and "shift_date" in shift_df.columns:
        valid_dates = pd.to_datetime(shift_df["shift_date"], errors="coerce").dropna()
        if not valid_dates.empty:
            default_shift_date = valid_dates.max().date()

    sp1, sp2 = st.columns(2)
    with sp1:
        selected_shift_date = st.date_input(
            "Shift Date (IST Start Date)",
            value=default_shift_date,
            key="shift_picker_date",
        )
    with sp2:
        selected_shift = st.selectbox(
            "Shift",
            options=SHIFTS,
            format_func=lambda s: shift_labels[s],
            key="shift_picker_code",
        )

    shift_date_str = selected_shift_date.isoformat()

    if "decl_feedback" in st.session_state:
        st.success(st.session_state.pop("decl_feedback"))

    if shift_df.empty and fines_df.empty:
        st.info(
            "No shift reconciliation data in Google Sheets yet. Run the Airflow DAG "
            "after ingesting events, or submit a cash declaration below."
        )

    card_rows = _compute_shift_cards_data(
        shift_date_str=shift_date_str,
        selected_shift=selected_shift,
        shift_df=shift_df,
        decl_df=decl_df,
        opening_float=opening_float,
    )

    st.subheader(f"Booth Reconciliation — {shift_labels[selected_shift]} on {shift_date_str}")
    card_cols = st.columns(len(card_rows))
    for col, row in zip(card_cols, card_rows):
        fg, bg, border = _status_badge_style(row["status"])
        decl_str = (
            f"₹{float(row['declared_cash']):,.2f}"
            if row["declared_cash"] != ""
            else "Not Declared"
        )
        var_str = (
            f"₹{float(row['variance']):+,.2f}" if row["variance"] != "" else "Pending"
        )
        provisional_note = (
            "<br/><span style='color:#B45309;font-size:11px;'>"
            "Provisional — run DAG to finalize</span>"
            if row["is_provisional"]
            else ""
        )
        by_str = row["declared_by"] or "—"
        with col:
            st.markdown(
                f"""
                <div class="tp-card">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                    <strong style="font-size:14px;color:#101828;">{row['plaza_id']}</strong>
                    <span class="tp-badge" style="color:{fg};background-color:{bg};border-color:{border};">
                      {row['status']}
                    </span>
                  </div>
                  <div style="font-size:13px;color:#475467;line-height:1.6;">
                    <div>Opening Float: <strong style="color:#101828;">₹{row['opening_float']:,.2f}</strong></div>
                    <div>Cash Collected ({row['cash_transactions']} txns): <strong style="color:#101828;">₹{row['cash_collected_total']:,.2f}</strong></div>
                    <div>Expected Cash: <strong style="color:#101828;">₹{row['expected_cash']:,.2f}</strong></div>
                    <div>Declared Cash: <strong style="color:#101828;">{decl_str}</strong></div>
                    <div>Variance: <strong style="color:{fg};">{var_str}</strong></div>
                    <div style="font-size:12px;margin-top:4px;">Attendant: {by_str}{provisional_note}</div>
                  </div>
                </div>
                """,
                unsafe_allow_html=True,
            )

    st.subheader("Declare Counted Cash")
    expected_lookup = {r["plaza_id"]: r["expected_cash"] for r in card_rows}
    with st.form("declare_cash_form", clear_on_submit=True):
        fcol1, fcol2 = st.columns(2)
        with fcol1:
            decl_plaza = st.selectbox("Toll Plaza", options=PLAZAS)
            decl_amount = st.number_input(
                "Counted Cash Amount (₹)",
                min_value=0.0,
                max_value=MAX_DECLARED_CASH,
                value=float(expected_lookup.get(PLAZAS[0], opening_float)),
                step=50.0,
                format="%.2f",
            )
        with fcol2:
            decl_name = st.text_input("Your Name *")
            decl_note = st.text_input("Optional Note", placeholder="e.g. Shift handover verified")

        submitted = st.form_submit_button("Submit Cash Declaration", type="primary")
        if submitted:
            clean_name = decl_name.strip()
            clean_note = decl_note.strip()
            if not clean_name:
                st.error("Attendant name is required.")
            elif decl_amount < 0 or decl_amount > MAX_DECLARED_CASH:
                st.error(f"Amount must be between ₹0 and ₹{MAX_DECLARED_CASH:,.0f}.")
            else:
                try:
                    append_shift_declaration(
                        sheet_id=sheet_id,
                        shift_date=shift_date_str,
                        shift=selected_shift,
                        plaza_id=decl_plaza,
                        declared_cash=float(decl_amount),
                        declared_by=clean_name,
                        note=clean_note,
                    )
                    expected_val = float(expected_lookup.get(decl_plaza, opening_float))
                    prov_var = round(float(decl_amount) - expected_val, 2)
                    prov_status = (
                        "BALANCED"
                        if abs(prov_var) < 1e-9
                        else ("SHORT" if prov_var < 0 else "OVER")
                    )
                    st.cache_data.clear()
                    st.session_state["decl_feedback"] = (
                        f"Saved. Variance is final after the next DAG run "
                        f"(Provisional for {decl_plaza}: {prov_status}, ₹{prov_var:+,.2f} vs "
                        f"expected ₹{expected_val:,.2f})."
                    )
                    st.rerun()
                except Exception as exc:
                    st.error(f"Failed to append declaration to Shift_Declarations: {exc}")

    st.subheader(f"Shift Cash Fines ({shift_date_str} | Shift {selected_shift})")
    if fines_df.empty or "shift_date" not in fines_df.columns or "shift" not in fines_df.columns:
        st.info("No cash fines recorded for this shift.")
    else:
        shift_fines = fines_df[
            (fines_df["shift_date"].astype(str) == shift_date_str)
            & (fines_df["shift"].astype(str).str.upper() == selected_shift)
        ]
        if shift_fines.empty:
            st.info(f"No cash fines occurred during Shift {selected_shift} on {shift_date_str}.")
        else:
            st.dataframe(shift_fines, use_container_width=True, hide_index=True)

    st.subheader("Shift Exports")
    clean_export_rows = [
        {k: v for k, v in row.items() if k != "is_provisional"} for row in card_rows
    ]
    shift_export_df = pd.DataFrame(clean_export_rows)
    pdf_bytes = generate_shift_report_pdf(
        shift_date=shift_date_str,
        shift=selected_shift,
        shift_window=shift_labels[selected_shift],
        reconciliation_rows=clean_export_rows,
    )

    dl1, dl2 = st.columns(2)
    with dl1:
        st.download_button(
            label="Download Shift CSV",
            data=shift_export_df.to_csv(index=False).encode("utf-8"),
            file_name=f"shift_reconciliation_{shift_date_str}_{selected_shift}.csv",
            mime="text/csv",
            use_container_width=True,
        )
    with dl2:
        st.download_button(
            label="Download Shift Report (PDF)",
            data=pdf_bytes,
            file_name=f"shift_report_{shift_date_str}_{selected_shift}.pdf",
            mime="application/pdf",
            use_container_width=True,
        )

if auto_refresh:
    time.sleep(10)
    st.cache_data.clear()
    st.rerun()
