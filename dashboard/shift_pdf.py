"""In-memory one-page flat PDF generator for TollPulse Shift Reports."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from fpdf import FPDF


def _ascii_safe(value: Any) -> str:
    text = str(value if value is not None else "")
    # Core PDF Helvetica font supports Latin-1; replace rupee symbol with "Rs."
    text = text.replace("\u20b9", "Rs. ")
    return text.encode("latin-1", errors="replace").decode("latin-1")


def _fmt_money(value: Any) -> str:
    if value in (None, ""):
        return "-"
    try:
        return f"Rs. {float(value):,.2f}"
    except (TypeError, ValueError):
        return _ascii_safe(value)


def generate_shift_report_pdf(
    shift_date: str,
    shift: str,
    shift_window: str,
    reconciliation_rows: list[dict[str, Any]],
) -> bytes:
    """Build a crisp, flat, single-page PDF Shift Reconciliation Report in memory."""
    pdf = FPDF(orientation="P", unit="mm", format="A4")
    pdf.set_auto_page_break(auto=False)
    pdf.add_page()

    # Outer header band (flat solid slate border, no gradients)
    pdf.set_fill_color(244, 245, 247)
    pdf.set_draw_color(208, 213, 221)
    pdf.rect(12, 12, 186, 26, style="DF")

    pdf.set_xy(16, 16)
    pdf.set_font("Helvetica", "B", 16)
    pdf.set_text_color(16, 24, 40)
    pdf.cell(120, 7, "TollPulse - Shift Cash Reconciliation Report", ln=0)

    pdf.set_font("Helvetica", "B", 10)
    pdf.set_text_color(29, 78, 216)
    pdf.cell(58, 7, f"SHIFT {shift} | {shift_date}", align="R", ln=1)

    pdf.set_x(16)
    pdf.set_font("Helvetica", "", 9)
    pdf.set_text_color(71, 84, 103)
    generated_utc = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    pdf.cell(110, 6, _ascii_safe(f"Shift Window (IST): {shift_window}"), ln=0)
    pdf.cell(68, 6, f"Generated: {generated_utc}", align="R", ln=1)

    # Reconciliation table
    pdf.set_xy(12, 46)
    pdf.set_font("Helvetica", "B", 11)
    pdf.set_text_color(16, 24, 40)
    pdf.cell(186, 7, "Per-Plaza Cash Reconciliation", ln=1)

    col_widths = [34, 24, 14, 24, 26, 26, 20, 18]
    headers = [
        "Plaza",
        "Opening",
        "Txns",
        "Cash Coll.",
        "Expected",
        "Declared",
        "Variance",
        "Status",
    ]

    pdf.set_x(12)
    pdf.set_fill_color(234, 236, 240)
    pdf.set_draw_color(208, 213, 221)
    pdf.set_font("Helvetica", "B", 8)
    pdf.set_text_color(16, 24, 40)
    for width, title in zip(col_widths, headers):
        align = "L" if title in ("Plaza", "Status") else "R"
        pdf.cell(width, 8, title, border=1, align=align, fill=True)
    pdf.ln()

    tot_opening = 0.0
    tot_txns = 0
    tot_cash = 0.0
    tot_expected = 0.0
    tot_declared = 0.0
    has_declared = False

    pdf.set_font("Helvetica", "", 8)
    for row in reconciliation_rows:
        opening = float(row.get("opening_float") or 0.0)
        txns = int(float(row.get("cash_transactions") or 0))
        cash = float(row.get("cash_collected_total") or 0.0)
        expected = float(row.get("expected_cash") or 0.0)
        declared_raw = row.get("declared_cash")
        variance_raw = row.get("variance")
        status = str(row.get("status") or "PENDING").upper()

        tot_opening += opening
        tot_txns += txns
        tot_cash += cash
        tot_expected += expected
        if declared_raw not in (None, ""):
            tot_declared += float(declared_raw)
            has_declared = True

        pdf.set_x(12)
        pdf.set_fill_color(255, 255, 255)
        pdf.set_text_color(16, 24, 40)

        vals = [
            _ascii_safe(row.get("plaza_id", "")),
            _fmt_money(opening),
            str(txns),
            _fmt_money(cash),
            _fmt_money(expected),
            _fmt_money(declared_raw),
            _fmt_money(variance_raw),
            _ascii_safe(status),
        ]
        for idx, (width, val) in enumerate(zip(col_widths, vals)):
            align = "L" if idx in (0, 7) else "R"
            if idx == 7:
                if status == "BALANCED":
                    pdf.set_text_color(21, 128, 61)
                elif status == "SHORT":
                    pdf.set_text_color(185, 28, 28)
                elif status == "OVER":
                    pdf.set_text_color(180, 83, 9)
                else:
                    pdf.set_text_color(71, 84, 103)
                pdf.set_font("Helvetica", "B", 8)
            else:
                pdf.set_text_color(16, 24, 40)
                pdf.set_font("Helvetica", "", 8)
            pdf.cell(width, 8, val, border=1, align=align, fill=True)
        pdf.ln()

    # Totals row
    tot_variance = round(tot_declared - tot_expected, 2) if has_declared else ""
    pdf.set_x(12)
    pdf.set_fill_color(244, 245, 247)
    pdf.set_font("Helvetica", "B", 8)
    pdf.set_text_color(16, 24, 40)
    total_vals = [
        "TOTAL",
        _fmt_money(tot_opening),
        str(tot_txns),
        _fmt_money(tot_cash),
        _fmt_money(tot_expected),
        _fmt_money(tot_declared if has_declared else ""),
        _fmt_money(tot_variance),
        "-",
    ]
    for idx, (width, val) in enumerate(zip(col_widths, total_vals)):
        align = "L" if idx in (0, 7) else "R"
        pdf.cell(width, 8, val, border=1, align=align, fill=True)
    pdf.ln(14)

    # Declarations metadata summary
    pdf.set_x(12)
    pdf.set_font("Helvetica", "B", 10)
    pdf.set_text_color(16, 24, 40)
    pdf.cell(186, 6, "Declaration Audit Log", ln=1)
    pdf.set_font("Helvetica", "", 8)
    pdf.set_text_color(71, 84, 103)
    for row in reconciliation_rows:
        plaza = _ascii_safe(row.get("plaza_id", ""))
        declared_by = _ascii_safe(row.get("declared_by") or "Not yet declared")
        declared_at = _ascii_safe(row.get("declared_at_utc") or "-")
        pdf.set_x(12)
        pdf.cell(186, 5, f"{plaza}: Attendant = {declared_by} | Timestamp (UTC) = {declared_at}", ln=1)

    # Signature lines near bottom of page
    sig_y = 248
    pdf.set_draw_color(16, 24, 40)
    pdf.line(18, sig_y, 88, sig_y)
    pdf.line(122, sig_y, 192, sig_y)

    pdf.set_font("Helvetica", "B", 9)
    pdf.set_text_color(16, 24, 40)
    pdf.set_xy(18, sig_y + 2)
    pdf.cell(70, 5, "Attendant Signature", align="C")
    pdf.set_xy(122, sig_y + 2)
    pdf.cell(70, 5, "Supervisor Signature", align="C")

    pdf.set_font("Helvetica", "", 8)
    pdf.set_text_color(71, 84, 103)
    pdf.set_xy(18, sig_y + 7)
    pdf.cell(70, 5, f"Shift {shift} - {shift_date}", align="C")
    pdf.set_xy(122, sig_y + 7)
    pdf.cell(70, 5, "Verified & Reconciled", align="C")

    raw_output = pdf.output()
    if isinstance(raw_output, (bytes, bytearray)):
        return bytes(raw_output)
    return str(raw_output).encode("latin-1")
