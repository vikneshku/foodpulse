"""Daily / weekly / monthly analytical reports with PDF and Excel export.
Every report states period, price type, unit, source coverage and missing-data notes."""
import io
import numpy as np, pandas as pd
from . import data as D, analytics as A
from ..config import SIM_SOURCE

DAYS = {"daily": 1, "weekly": 7, "monthly": 30}


def build(period="weekly", price_type="retail", end=None) -> dict:
    days = DAYS[period]
    n = D.daily_national(); n = n[n.price_type == price_type]
    if n.empty: raise ValueError("No data for this price type")
    end = pd.Timestamp(end) if end else n["date"].max()
    cur0, prv1, prv0 = end - pd.Timedelta(days=days - 1), end - pd.Timedelta(days=days), end - pd.Timedelta(days=2 * days - 1)
    cm = D.commodities().set_index("commodity_id"); rows = []
    for cid, g in n.groupby("commodity_id"):
        cur = g[(g.date >= cur0) & (g.date <= end)]; prv = g[(g.date >= prv0) & (g.date <= prv1)]
        if cur.empty: continue
        c, p = cur["price"].mean(), prv["price"].mean() if len(prv) else np.nan
        rows.append({"commodity_id": int(cid), "commodity": cm.loc[cid, "commodity_name"], "category": cm.loc[cid, "category"], "unit": cm.loc[cid, "std_unit"],
                     "previous": A._f(p), "current": A._f(c), "change_pct": A._f((c / p - 1) * 100, 1) if pd.notna(p) else None, "days_with_data": int(cur["date"].nunique()),
                     "missing_days": int(days - cur["date"].nunique()), "last_obs": cur["date"].max().date().isoformat()})
    summ = pd.DataFrame(rows).sort_values("change_pct", ascending=False, na_position="last")
    comp = []
    for r in rows:
        c = A.compare(r["commodity_id"], price_type, end.date().isoformat())
        if c["summary"]:
            s = c["summary"]; comp.append({"commodity": r["commodity"], "unit": r["unit"], "lowest_market": s["lowest"]["market"], "lowest_price": s["lowest"]["price"],
                                           "highest_market": s["highest"]["market"], "highest_price": s["highest"]["price"], "spread": s["spread"], "markets": s["n"], "stale_excluded": s["excluded_stale"]})
    al = D.q("""SELECT a.observation_date AS date, c.commodity_name AS commodity, m.market_name AS market, a.alert_type AS method, a.baseline, a.observed_value AS observed,
                       a.pct_change, a.severity, a.status FROM alerts a JOIN commodities c USING(commodity_id) JOIN markets m USING(market_id)
                WHERE a.price_type=:p AND a.observation_date BETWEEN :a AND :b ORDER BY ABS(a.pct_change) DESC LIMIT 60""", p=price_type, a=cur0.date().isoformat(), b=end.date().isoformat())
    fc = D.q("""SELECT c.commodity_name AS commodity, f.model_name AS model, f.model_version AS version, MIN(f.forecast_date) AS from_date, MAX(f.forecast_date) AS to_date,
                       AVG(f.predicted_price) AS avg_pred, AVG(f.lower_bound) AS avg_low, AVG(f.upper_bound) AS avg_high, f.run_id
                FROM forecasts f JOIN commodities c USING(commodity_id) WHERE f.price_type=:p AND f.market_id IS NULL
                  AND f.run_id IN (SELECT MAX(run_id) FROM forecasts WHERE price_type=:p AND market_id IS NULL GROUP BY commodity_id)
                GROUP BY c.commodity_name, f.model_name, f.model_version, f.run_id""", p=price_type)
    src = D.q("""SELECT source_name, COUNT(*) n, COUNT(DISTINCT market_id) markets FROM price_records WHERE price_type=:p AND observation_date BETWEEN :a AND :b GROUP BY source_name""",
              p=price_type, a=cur0.date().isoformat(), b=end.date().isoformat())
    sim = (src["source_name"] == SIM_SOURCE).any() if len(src) else False
    inf = A.inflation(price_type)
    notes = [f"Prices are {price_type} modal prices converted to a common unit (INR per kg / litre / dozen). Wholesale and retail are never combined.",
             "National figures are simple averages across reporting markets; market composition can change day to day.",
             "Percentage change compares the current window with the immediately preceding window of the same length.",
             "Alerts mark unusual movements relative to a baseline; they do not prove shortage, fraud or any specific cause.",
             "Forecasts are estimates with uncertainty ranges, not guaranteed prices.",
             "The basket index is a project-specific demonstration (illustrative weights), not the official Consumer Price Index."]
    if sim: notes.insert(0, "DATA NOTICE: records in this report are SIMULATED demonstration data, clearly labelled as such, not real market quotations.")
    miss = int(summ["missing_days"].sum()) if len(summ) else 0
    if miss: notes.append(f"Missing data: {miss} commodity-days had no national observation in the window; missing values were not replaced by zero.")
    return {"period": period, "price_type": price_type, "start": cur0.date().isoformat(), "end": end.date().isoformat(), "days": days, "basket_yoy": inf["basket_yoy"],
            "summary": summ.where(summ.notna(), None).to_dict("records"), "comparison": comp, "alerts": al.assign(date=al["date"].astype(str)).where(al.notna(), None).to_dict("records"),
            "forecasts": fc.assign(from_date=fc["from_date"].astype(str), to_date=fc["to_date"].astype(str)).round(2).where(fc.notna(), None).to_dict("records"),
            "sources": src.to_dict("records"), "simulated": bool(sim), "notes": notes, "generated": pd.Timestamp.utcnow().strftime("%d %b %Y %H:%M UTC")}


# ------------------------------------------------------------------ PDF
def to_pdf(r: dict) -> bytes:
    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.lib import colors
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib.units import mm
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak
    from reportlab.graphics.shapes import Drawing
    from reportlab.graphics.charts.barcharts import VerticalBarChart
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=landscape(A4), leftMargin=14 * mm, rightMargin=14 * mm, topMargin=14 * mm, bottomMargin=14 * mm,
                            title=f"FoodPulse {r['period']} report", author="FoodPulse")
    ss = getSampleStyleSheet(); INK = colors.HexColor("#0b0b0c"); YEL = colors.HexColor("#fbe9a0"); BLUE = colors.HexColor("#cddcf3")
    h1 = ParagraphStyle("h1", parent=ss["Title"], fontName="Helvetica-Bold", fontSize=22, textColor=INK, alignment=0, spaceAfter=2)
    h2 = ParagraphStyle("h2", parent=ss["Heading2"], fontName="Helvetica-Bold", fontSize=13, textColor=INK, spaceBefore=10, spaceAfter=5)
    sm = ParagraphStyle("sm", parent=ss["BodyText"], fontSize=8.2, leading=10.5, textColor=colors.HexColor("#444"))
    cell = ParagraphStyle("cell", parent=sm, fontSize=8, leading=9.6, textColor=INK)

    def table(head, data, widths=None, align_right=()):
        t = Table([[Paragraph(f"<b>{h}</b>", ParagraphStyle("th", parent=cell, textColor=colors.white)) for h in head]] +
                  [[Paragraph(str(c if c is not None else "–"), cell) for c in row] for row in data], colWidths=widths, repeatRows=1)
        t.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, 0), INK), ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f5f6f7")]),
                               ("LINEBELOW", (0, 0), (-1, -1), .25, colors.HexColor("#dcdfe3")), ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                               ("TOPPADDING", (0, 0), (-1, -1), 3.5), ("BOTTOMPADDING", (0, 0), (-1, -1), 3.5)]))
        return t
    S = []
    S += [Paragraph("FoodPulse", ParagraphStyle("b", parent=sm, fontName="Helvetica-Bold", fontSize=10, textColor=colors.HexColor("#ee6a45"))),
          Paragraph(f"{r['period'].capitalize()} Food Price Report", h1),
          Paragraph(f"Period {r['start']} to {r['end']} &nbsp;•&nbsp; Price type: <b>{r['price_type']}</b> &nbsp;•&nbsp; Generated {r['generated']}", sm), Spacer(1, 6)]
    if r["simulated"]:
        t = Table([[Paragraph("<b>SIMULATED DEMONSTRATION DATA</b> – values below are generated for testing and are not real market quotations.", cell)]], colWidths=[262 * mm])
        t.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), YEL), ("BOX", (0, 0), (-1, -1), .5, INK), ("TOPPADDING", (0, 0), (-1, -1), 5), ("BOTTOMPADDING", (0, 0), (-1, -1), 5)])); S += [t, Spacer(1, 6)]
    if r["basket_yoy"] is not None:
        S += [Paragraph(f"Project food-basket index, year-on-year: <b>{r['basket_yoy']:+.1f}%</b> (project-specific basket, not the official CPI)", sm)]
    S += [Paragraph("1. Price summary", h2)]
    S += [table(["Commodity", "Category", "Unit", "Previous avg (INR)", "Current avg (INR)", "Change %", "Days with data", "Missing days", "Last observation"],
                [[x["commodity"], x["category"], x["unit"], x["previous"], x["current"], (f"{x['change_pct']:+.1f}%" if x["change_pct"] is not None else "–"), x["days_with_data"], x["missing_days"], x["last_obs"]] for x in r["summary"]],
                [38 * mm, 34 * mm, 18 * mm, 32 * mm, 30 * mm, 24 * mm, 26 * mm, 24 * mm, 36 * mm])]
    top = sorted(r["summary"], key=lambda x: -abs(x["change_pct"] or 0))[:20]          # chart shows the 20 biggest movers
    vals = [x["change_pct"] or 0 for x in top]
    if vals:
        d = Drawing(260 * mm, 62 * mm); bc = VerticalBarChart(); bc.x, bc.y, bc.width, bc.height = 20, 18, 730, 120
        bc.data = [vals]; bc.categoryAxis.categoryNames = [x["commodity"] for x in top]; bc.categoryAxis.labels.fontSize = 6.5; bc.categoryAxis.labels.angle = 30; bc.categoryAxis.labels.boxAnchor = "ne"; bc.valueAxis.labels.fontSize = 7
        bc.bars[0].fillColor = INK; bc.categoryAxis.labelAxisMode = "low"; bc.categoryAxis.labels.boxAnchor = "n"; bc.valueAxis.valueMin = min(min(vals) - 2, -2); bc.valueAxis.valueMax = max(vals) + 2
        for i, v in enumerate(vals): bc.bars[(0, i)].fillColor = colors.HexColor("#ee6a45") if v >= 0 else colors.HexColor("#5b86c7")
        d.add(bc); S += [Spacer(1, 6), Paragraph("Change vs previous period (%) – 20 largest movers", sm), d]
    S += [PageBreak(), Paragraph("2. Market comparison (comparable, recent observations only)", h2)]
    S += [table(["Commodity", "Unit", "Lowest market", "Lowest (INR)", "Highest market", "Highest (INR)", "Spread (INR)", "Markets compared", "Stale excluded"],
                [[x["commodity"], x["unit"], x["lowest_market"], x["lowest_price"], x["highest_market"], x["highest_price"], x["spread"], x["markets"], x["stale_excluded"]] for x in r["comparison"]],
                [34 * mm, 16 * mm, 44 * mm, 24 * mm, 44 * mm, 24 * mm, 22 * mm, 28 * mm, 26 * mm])]
    S += [Paragraph("3. Flagged price anomalies", h2)]
    S += [table(["Date", "Commodity", "Market", "Method", "Baseline (INR)", "Observed (INR)", "Change %", "Severity", "Status"],
                [[a["date"], a["commodity"], a["market"], a["method"].replace("+", " + "), a["baseline"], a["observed"], f"{a['pct_change']:+.1f}%" if a["pct_change"] is not None else "–", a["severity"], a["status"]] for a in r["alerts"][:25]] or [["–"] * 9],
                [22 * mm, 28 * mm, 38 * mm, 52 * mm, 22 * mm, 22 * mm, 20 * mm, 18 * mm, 18 * mm])]
    if r["forecasts"]:
        S += [Paragraph("4. Latest stored forecasts (national average)", h2),
              table(["Commodity", "Model", "Version", "From", "To", "Avg forecast (INR)", "Avg low (INR)", "Avg high (INR)"],
                    [[f["commodity"], f["model"], f["version"], f["from_date"], f["to_date"], f["avg_pred"], f["avg_low"], f["avg_high"]] for f in r["forecasts"]],
                    [32 * mm, 40 * mm, 40 * mm, 24 * mm, 24 * mm, 32 * mm, 28 * mm, 28 * mm])]
    S += [Paragraph("Source coverage", h2), table(["Source", "Records in period", "Markets"], [[s["source_name"], s["n"], s["markets"]] for s in r["sources"]], [80 * mm, 50 * mm, 40 * mm])]
    S += [Paragraph("Notes and limitations", h2)] + [Paragraph("• " + n, sm) for n in r["notes"]]
    def foot(c, d):
        c.saveState(); c.setFont("Helvetica", 7); c.setFillColor(colors.HexColor("#777"))
        c.drawString(14 * mm, 8 * mm, f"FoodPulse – Food Price Monitoring & Inflation Analytics  |  {r['period']} report {r['start']} – {r['end']}"); c.drawRightString(283 * mm, 8 * mm, f"Page {d.page}"); c.restoreState()
    doc.build(S, onFirstPage=foot, onLaterPages=foot)
    return buf.getvalue()


# ------------------------------------------------------------------ Excel
def to_xlsx(r: dict) -> bytes:
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
    from openpyxl.chart import BarChart, Reference
    from openpyxl.formatting.rule import CellIsRule
    wb = Workbook(); HEAD = PatternFill("solid", fgColor="0B0B0C"); thin = Side(style="thin", color="DDDDDD")

    def sheet(ws, title, head, rows, widths, numfmt=None):
        ws.title = title; ws.append(head)
        for c in ws[1]: c.fill = HEAD; c.font = Font(bold=True, color="FFFFFF", name="Calibri"); c.alignment = Alignment(vertical="center", wrap_text=True)
        for row in rows: ws.append(row)
        for i, w in enumerate(widths): ws.column_dimensions[chr(65 + i)].width = w
        ws.freeze_panes = "A2"; ws.row_dimensions[1].height = 24
        for row in ws.iter_rows(min_row=2):
            for c in row: c.border = Border(bottom=thin)
        for col, fmt in (numfmt or {}).items():
            for c in ws[col][1:]: c.number_format = fmt
    ws = wb.active
    ws["A1"] = "FoodPulse – " + r["period"].capitalize() + " Food Price Report"; ws["A1"].font = Font(bold=True, size=16)
    ws["A2"] = f"Period: {r['start']} to {r['end']}   |   Price type: {r['price_type']}   |   Generated: {r['generated']}"
    if r["simulated"]:
        ws["A3"] = "SIMULATED DEMONSTRATION DATA – not real market quotations."; ws["A3"].font = Font(bold=True, color="B3261E")
    ws["A4"] = f"Project food-basket index YoY (project-specific, not official CPI): {r['basket_yoy']}%" if r["basket_yoy"] is not None else ""
    ws["A6"] = "Notes and limitations"; ws["A6"].font = Font(bold=True)
    for i, n in enumerate(r["notes"]): ws.cell(row=7 + i, column=1, value="• " + n)
    ws.column_dimensions["A"].width = 150; ws.title = "Overview"
    s = wb.create_sheet(); sheet(s, "Price summary", ["Commodity", "Category", "Unit", "Previous avg (INR)", "Current avg (INR)", "Change %", "Days with data", "Missing days", "Last observation"],
                                 [[x["commodity"], x["category"], x["unit"], x["previous"], x["current"], x["change_pct"], x["days_with_data"], x["missing_days"], x["last_obs"]] for x in r["summary"]],
                                 [20, 18, 10, 18, 18, 12, 14, 13, 16], {"D": "#,##0.00", "E": "#,##0.00", "F": '+0.0;-0.0;0.0'})
    s.conditional_formatting.add(f"F2:F{len(r['summary']) + 1}", CellIsRule(operator="greaterThan", formula=["10"], font=Font(color="B3261E", bold=True)))
    if r["summary"]:
        ch = BarChart(); ch.type = "col"; ch.title = "Change vs previous period (%)"; ch.height, ch.width = 8, 20
        ch.add_data(Reference(s, min_col=6, min_row=1, max_row=len(r["summary"]) + 1), titles_from_data=True); ch.set_categories(Reference(s, min_col=1, min_row=2, max_row=len(r["summary"]) + 1)); ch.legend = None
        s.add_chart(ch, "K2")
    s = wb.create_sheet(); sheet(s, "Market comparison", ["Commodity", "Unit", "Lowest market", "Lowest (INR)", "Highest market", "Highest (INR)", "Spread (INR)", "Markets compared", "Stale excluded"],
                                 [[x["commodity"], x["unit"], x["lowest_market"], x["lowest_price"], x["highest_market"], x["highest_price"], x["spread"], x["markets"], x["stale_excluded"]] for x in r["comparison"]],
                                 [18, 9, 24, 14, 24, 14, 13, 16, 14])
    s = wb.create_sheet(); sheet(s, "Anomalies", ["Date", "Commodity", "Market", "Method", "Baseline (INR)", "Observed (INR)", "Change %", "Severity", "Status"],
                                 [[a["date"], a["commodity"], a["market"], a["method"], a["baseline"], a["observed"], a["pct_change"], a["severity"], a["status"]] for a in r["alerts"]], [12, 16, 24, 34, 14, 14, 11, 10, 11])
    s = wb.create_sheet(); sheet(s, "Forecasts", ["Commodity", "Model", "Version", "From", "To", "Avg forecast", "Avg lower", "Avg upper"],
                                 [[f["commodity"], f["model"], f["version"], f["from_date"], f["to_date"], f["avg_pred"], f["avg_low"], f["avg_high"]] for f in r["forecasts"]], [18, 20, 24, 12, 12, 14, 12, 12])
    s = wb.create_sheet(); sheet(s, "Sources", ["Source", "Records in period", "Markets"], [[x["source_name"], x["n"], x["markets"]] for x in r["sources"]], [26, 18, 12])
    b = io.BytesIO(); wb.save(b); return b.getvalue()
