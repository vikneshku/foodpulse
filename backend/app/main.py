import csv, io, threading, time
from datetime import date
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, HTTPException, UploadFile, File, Form, Query, Body, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
import pandas as pd
from sqlalchemy import text

from .config import RAW, SIM_SOURCE, DATAGOV_API_KEY, BASE
from .db import engine
from .services import pipeline as P, analytics as A, anomaly, forecasting, reports, data as D

app = FastAPI(title="FoodPulse API", version="1.0.0", description="Food Price Monitoring and Inflation Analytics Platform")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
PT = Query("retail", pattern="^(retail|wholesale)$")


@app.on_event("startup")
def startup():
    P.init_db()
    threading.Thread(target=P.bootstrap_simulated, daemon=True).start()     # first run: build the demo dataset automatically


def need_ready():
    if P.STATE["status"] != "ready": raise HTTPException(503, "Data pipeline is still preparing the dataset")


# ------------------------------------------------------------------ system
@app.get("/api/health")
def health():
    return {"ready": P.STATE["status"] == "ready", **P.STATE}


@app.get("/api/meta")
def meta():
    need_ready()
    a, b, n = D.data_range(); cm, mk = D.commodities(), D.markets()
    src = D.q("SELECT source_name, price_type, COUNT(*) n, MIN(observation_date) first_d, MAX(observation_date) last_d FROM price_records GROUP BY source_name, price_type")
    return {"commodities": cm.to_dict("records"), "markets": mk.to_dict("records"), "districts": sorted(mk["district"].dropna().unique().tolist()), "start": str(a), "end": str(b),
            "records": n, "sources": src.to_dict("records"), "simulated": bool((src["source_name"] == SIM_SOURCE).any()),
            "price_types": [{"id": "retail", "label": "Retail"}, {"id": "wholesale", "label": "Wholesale (mandi)"}]}


@app.get("/api/search")
def search(q: str = ""):
    need_ready(); ql = q.strip().lower()
    if not ql: return {"commodities": [], "markets": []}
    cm, mk = D.commodities(), D.markets()
    return {"commodities": cm[cm.commodity_name.str.lower().str.contains(ql) | cm.category.str.lower().str.contains(ql)][["commodity_id", "commodity_name", "category"]].to_dict("records"),
            "markets": mk[mk.market_name.str.lower().str.contains(ql) | mk.district.str.lower().str.contains(ql)][["market_id", "market_name", "district"]].to_dict("records")}


# ------------------------------------------------------------------ dashboard & analytics
@app.get("/api/dashboard")
def dashboard(price_type: str = PT):
    need_ready(); return A.dashboard(price_type)


@app.get("/api/commodities/cards")
def cards(price_type: str = PT):
    need_ready(); return A.commodity_cards(price_type)


@app.get("/api/explorer")
def explorer(commodity_id: int, price_type: str = PT, date: Optional[str] = None, district: Optional[str] = None):
    need_ready()
    d = A.latest_by_market(commodity_id, price_type, date)
    if district and len(d): d = d[d["district"] == district]
    ref = pd.Timestamp(date) if date else pd.Timestamp(D.data_range()[1])
    rows = [{"record_id": int(r.record_id), "market": r.market_name, "district": r.district, "variety": r.variety, "date": r.observation_date.date().isoformat(),
             "age_days": int((ref - r.observation_date).days), "min": A._f(r.min_price), "max": A._f(r.max_price), "modal": A._f(r.modal_price), "unit": r.unit,
             "std_modal": A._f(r.std_modal), "std_unit": r.std_unit, "arrivals": A._f(r.arrival_quantity, 1), "source": r.source_name, "source_record_id": r.source_record_id,
             "quality": r.quality_flag} for r in d.sort_values("std_modal").itertuples()] if len(d) else []
    return {"rows": rows, "price_type": price_type, "reference_date": ref.date().isoformat()}


@app.get("/api/analytics/trend")
def trend(commodity_id: int, price_type: str = PT, market_id: Optional[int] = None, start: Optional[str] = None, end: Optional[str] = None):
    need_ready(); return A.trend(commodity_id, price_type, market_id, start, end)


@app.get("/api/analytics/seasonality")
def seasonality(commodity_id: int, price_type: str = PT, market_id: Optional[int] = None):
    need_ready(); return A.seasonality(commodity_id, price_type, market_id)


@app.get("/api/analytics/associations")
def associations(commodity_id: int, price_type: str = "wholesale"):
    need_ready(); return A.associations(commodity_id, price_type)


@app.get("/api/analytics/index")
def basket_index(price_type: str = PT, freq: str = Query("M", pattern="^(M|W)$"), n: int = 40):
    need_ready(); return A.basket_index(price_type, freq, min(n, 120))


@app.get("/api/analytics/inflation")
def inflation(price_type: str = PT):
    need_ready(); return A.inflation(price_type)


@app.get("/api/compare")
def compare(commodity_id: int, price_type: str = PT, date: Optional[str] = None, district: Optional[str] = None, fresh_days: int = 3):
    need_ready(); return A.compare(commodity_id, price_type, date, district, fresh_days)


# ------------------------------------------------------------------ alerts
@app.get("/api/alerts")
def alerts(price_type: Optional[str] = None, status: Optional[str] = None, severity: Optional[str] = None, commodity_id: Optional[int] = None, days: Optional[int] = None,
           limit: int = 200):
    need_ready()
    w, p = ["1=1"], {"limit": limit}
    if price_type: w.append("a.price_type=:pt"); p["pt"] = price_type
    if status: w.append("a.status=:st"); p["st"] = status
    if severity: w.append("a.severity=:sv"); p["sv"] = severity
    if commodity_id: w.append("a.commodity_id=:c"); p["c"] = commodity_id
    if days: w.append("a.observation_date >= :since"); p["since"] = (pd.Timestamp(D.data_range()[1]) - pd.Timedelta(days=days)).date().isoformat()
    d = D.q(f"""SELECT a.*, c.commodity_name, m.market_name, m.district, c.std_unit FROM alerts a JOIN commodities c USING(commodity_id) JOIN markets m USING(market_id)
               WHERE {' AND '.join(w)} ORDER BY a.observation_date DESC, ABS(a.pct_change) DESC LIMIT :limit""", **p)
    tot = D.q(f"SELECT COUNT(*) n, SUM(CASE WHEN severity='high' THEN 1 ELSE 0 END) high, SUM(CASE WHEN status='new' THEN 1 ELSE 0 END) new FROM alerts a WHERE {' AND '.join(w)}", **{k: v for k, v in p.items() if k != "limit"}).iloc[0]
    return {"rows": d.assign(observation_date=d["observation_date"].astype(str), created_at=d["created_at"].astype(str)).where(d.notna(), None).to_dict("records"),
            "total": int(tot.n), "high": int(tot.high or 0), "new": int(tot.new or 0)}


@app.get("/api/alerts/{alert_id}")
def alert_detail(alert_id: int):
    need_ready()
    a = D.q("""SELECT a.*, c.commodity_name, m.market_name, m.district FROM alerts a JOIN commodities c USING(commodity_id) JOIN markets m USING(market_id) WHERE alert_id=:i""", i=alert_id)
    if a.empty: raise HTTPException(404, "Alert not found")
    a = a.iloc[0]; d0 = pd.Timestamp(a.observation_date)
    s = D.q("""SELECT observation_date AS date, std_modal AS price FROM price_records WHERE commodity_id=:c AND market_id=:m AND price_type=:p AND observation_date BETWEEN :a AND :b ORDER BY 1""",
            c=int(a.commodity_id), m=int(a.market_id), p=a.price_type, a=(d0 - pd.Timedelta(days=45)).date().isoformat(), b=(d0 + pd.Timedelta(days=15)).date().isoformat())
    src = D.q("""SELECT p.*, m.market_name FROM price_records p JOIN markets m USING(market_id) WHERE p.commodity_id=:c AND p.market_id=:m AND p.price_type=:p AND p.observation_date=:d LIMIT 1""",
              c=int(a.commodity_id), m=int(a.market_id), p=a.price_type, d=d0.date().isoformat())
    clean = lambda df: df.astype(object).where(df.notna(), None).to_dict("records")
    return {"alert": {k: (None if pd.isna(v) else (str(v) if k in ("observation_date", "created_at") else (v.item() if hasattr(v, "item") else v))) for k, v in a.items()},
            "series": [{"date": str(r.date), "price": A._f(r.price)} for r in s.itertuples()], "source_record": clean(src.astype({"observation_date": str, "collected_at": str}))[0] if len(src) else None}


@app.patch("/api/alerts/{alert_id}")
def alert_update(alert_id: int, body: dict = Body(...)):
    st = body.get("status")
    if st not in ("new", "reviewed", "dismissed"): raise HTTPException(400, "status must be new, reviewed or dismissed")
    with engine.begin() as c: c.execute(text("UPDATE alerts SET status=:s WHERE alert_id=:i"), {"s": st, "i": alert_id})
    P.VERSION["v"] += 1
    return {"ok": True, "status": st}


@app.post("/api/alerts/detect")
def alerts_detect(body: dict = Body(default={})):
    need_ready()
    params = {k: body[k] for k in ("threshold_pct", "z_threshold", "z_min_pct", "contamination", "use_iforest") if k in body}
    return anomaly.detect_and_store(params)


# ------------------------------------------------------------------ forecasting
@app.post("/api/forecast/run")
def forecast_run(body: dict = Body(...)):
    need_ready()
    try:
        return forecasting.run(int(body["commodity_id"]), body.get("price_type", "wholesale"), body.get("market_id") or None, int(body.get("horizon", 7)))
    except ValueError as e:
        raise HTTPException(422, str(e))


@app.get("/api/forecast/runs")
def forecast_runs(commodity_id: Optional[int] = None, limit: int = 15):
    need_ready()
    d = D.q("""SELECT r.run_id, r.commodity_id, c.commodity_name, r.market_id, r.price_type, r.horizon, r.best_model, r.model_version, r.train_start, r.train_end, r.created_at, r.metrics_json
               FROM model_runs r JOIN commodities c USING(commodity_id) WHERE (:c IS NULL OR r.commodity_id=:c) ORDER BY r.run_id DESC LIMIT :l""", c=commodity_id, l=limit)
    return d.astype({"train_start": str, "train_end": str, "created_at": str}).where(d.notna(), None).to_dict("records")


# ------------------------------------------------------------------ reports & exports
@app.get("/api/report")
def report(period: str = Query("weekly", pattern="^(daily|weekly|monthly)$"), price_type: str = PT, end: Optional[str] = None):
    need_ready(); return reports.build(period, price_type, end)


@app.get("/api/report/export")
def report_export(format: str = Query("pdf", pattern="^(pdf|xlsx)$"), period: str = "weekly", price_type: str = PT, end: Optional[str] = None):
    need_ready(); r = reports.build(period, price_type, end)
    name = f"foodpulse_{period}_{price_type}_{r['end']}.{format}"
    if format == "pdf": body, mt = reports.to_pdf(r), "application/pdf"
    else: body, mt = reports.to_xlsx(r), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    return Response(body, media_type=mt, headers={"Content-Disposition": f'attachment; filename="{name}"', "Access-Control-Expose-Headers": "Content-Disposition"})


@app.get("/api/export/prices.csv")
def export_prices(commodity_id: int, price_type: str = PT, market_id: Optional[int] = None, start: Optional[str] = None, end: Optional[str] = None):
    need_ready()
    d = D.q("""SELECT p.observation_date, c.commodity_name AS commodity, m.market_name AS market, m.district, p.price_type, p.variety, p.min_price, p.max_price, p.modal_price, p.unit,
                      p.std_modal AS price_per_std_unit, p.std_unit, p.arrival_quantity AS arrivals_tonnes, p.source_name, p.source_record_id, p.quality_flag
               FROM price_records p JOIN commodities c USING(commodity_id) JOIN markets m USING(market_id)
               WHERE p.commodity_id=:c AND p.price_type=:p AND (:m IS NULL OR p.market_id=:m) AND (:s IS NULL OR p.observation_date >= :s) AND (:e IS NULL OR p.observation_date <= :e)
               ORDER BY p.observation_date, m.market_name""", c=commodity_id, p=price_type, m=market_id, s=start, e=end)
    return Response(d.to_csv(index=False), media_type="text/csv", headers={"Content-Disposition": f'attachment; filename="foodpulse_prices_{commodity_id}_{price_type}.csv"'})


# ------------------------------------------------------------------ pipeline
SOURCE_REGISTER = [
    {"name": "AGMARKNET", "url": "https://agmarknet.gov.in/", "use": "Wholesale mandi prices & arrivals", "unit": "INR/quintal", "update": "Daily (as reported by markets)", "access": "CSV import or data.gov.in API"},
    {"name": "Open Government Data (data.gov.in)", "url": "https://data.gov.in/", "use": "API access to Agmarknet daily prices", "unit": "INR/quintal", "update": "Daily", "access": "Free API key"},
    {"name": "DCA Price Monitoring System", "url": "https://fcainfoweb.nic.in/", "use": "Retail & wholesale essential commodity prices", "unit": "INR/kg", "update": "Daily", "access": "Permitted download -> CSV import"},
    {"name": "Open-Meteo", "url": "https://open-meteo.com/", "use": "Historical rainfall & temperature", "unit": "mm / °C", "update": "Daily", "access": "Free API (no key)"},
    {"name": SIM_SOURCE, "url": "", "use": "Reproducible demo data in the same layouts (clearly labelled)", "unit": "mixed", "update": "n/a", "access": "Built in"}]


@app.get("/api/pipeline/status")
def pipeline_status():
    need_ready()
    runs = D.q("SELECT * FROM pipeline_runs ORDER BY run_id DESC LIMIT 20")
    tot = D.q("""SELECT price_type, COUNT(*) n, MIN(observation_date) a, MAX(observation_date) b, COUNT(DISTINCT market_id) markets, COUNT(DISTINCT commodity_id) commodities
                 FROM price_records GROUP BY price_type""")
    qual = D.q("SELECT quality_flag, COUNT(*) n FROM price_records GROUP BY quality_flag")
    ing = int(runs["records_ingested"].sum()) if len(runs) else 0; val = int(runs["records_valid"].sum()) if len(runs) else 0
    dup = int(runs["duplicates_removed"].sum()) if len(runs) else 0
    reasons = {}
    import json
    for j in runs["quarantine_json"]:
        for k, v in json.loads(j or "{}").items(): reasons[k] = reasons.get(k, 0) + v
    wx = D.q("SELECT COUNT(*) n FROM weather_records").iloc[0]["n"]
    return {"runs": [{**{k: (None if pd.isna(v) else v) for k, v in r.items() if k not in ("stage_json", "quarantine_json")}, "started_at": str(r["started_at"]),
                      "stages": json.loads(r["stage_json"]), "reasons": json.loads(r["quarantine_json"])} for r in runs.to_dict("records")],
            "totals": tot.astype({"a": str, "b": str}).to_dict("records"), "quality": qual.to_dict("records"), "weather_records": int(wx),
            "rates": {"ingested": ing, "valid": val, "valid_rate": round(100 * val / ing, 2) if ing else None, "duplicate_rate": round(100 * dup / ing, 2) if ing else None, "quarantine_reasons": reasons},
            "freshness_days": (pd.Timestamp.today().normalize() - pd.Timestamp(D.data_range()[1])).days, "sources": SOURCE_REGISTER,
            "raw_files": sorted([f.name for f in RAW.glob("*.csv")]), "spark": _spark_available(), "datagov_key_set": bool(DATAGOV_API_KEY),
            "database": engine.dialect.name, "forecast_runs": int(D.q("SELECT COUNT(*) n FROM model_runs").iloc[0]["n"]), "alerts": int(D.q("SELECT COUNT(*) n FROM alerts").iloc[0]["n"])}


def _spark_available():
    try:
        import pyspark  # noqa
        return True
    except Exception:
        return False


@app.post("/api/pipeline/import")
async def pipeline_import(file: UploadFile = File(...), source_name: str = Form("USER_UPLOAD"), mode: str = Form("add"), engine_name: str = Form("pandas")):
    need_ready()
    if not file.filename.lower().endswith(".csv"): raise HTTPException(400, "Please upload a .csv file")
    dest = RAW / Path(file.filename).name
    dest.write_bytes(await file.read())
    try:
        if mode == "replace_simulated":
            with engine.begin() as c:
                for t in ("alerts", "forecasts", "model_runs"): c.execute(text(f"DELETE FROM {t}"))
                c.execute(text("DELETE FROM price_records WHERE source_name=:s"), {"s": SIM_SOURCE}); c.execute(text("DELETE FROM weather_records WHERE source_name=:s"), {"s": SIM_SOURCE})
        res = P.ingest_file(dest, source_name.strip() or "USER_UPLOAD", engine_name=engine_name if engine_name in ("pandas", "spark") else "pandas")
        if res["kind"] != "weather": P.refresh_analytics()
        return res
    except ValueError as e:
        raise HTTPException(422, str(e))


@app.post("/api/pipeline/fetch")
def pipeline_fetch(body: dict = Body(...)):
    need_ready()
    from pipeline import sources
    try:
        if body.get("source") == "datagov":
            path, n = sources.fetch_datagov(body.get("api_key"), body.get("state", "Tamil Nadu")); src = "AGMARKNET (data.gov.in)"
        else:
            path, n = sources.fetch_openmeteo(body.get("start", "2024-01-01")); src = "Open-Meteo"
        res = P.ingest_file(path, src)
        if res["kind"] != "weather": P.refresh_analytics()
        return {**res, "fetched": n}
    except Exception as e:
        raise HTTPException(502, f"Could not fetch from the source: {e}")


@app.post("/api/pipeline/reseed")
def pipeline_reseed():
    if P.STATE["status"] == "running": raise HTTPException(409, "Pipeline already running")
    P.set_state(status="running", message="Re-running the full pipeline…", progress=.02)
    threading.Thread(target=lambda: P.bootstrap_simulated(force=True), daemon=True).start()
    return {"started": True}


@app.post("/api/pipeline/benchmark")
def pipeline_benchmark():
    need_ready()
    f = RAW / "agmarknet_wholesale_SIMULATED.csv"
    if not f.exists(): raise HTTPException(404, "Wholesale raw file not found. Re-run the pipeline first.")
    raw = pd.read_csv(f); out = []
    t = time.time(); ok, bad, st = P.clean_prices(raw, "wholesale", "BENCH"); dt = time.time() - t
    out.append({"engine": "pandas (local)", "records": len(raw), "seconds": round(dt, 2), "records_per_s": round(len(raw) / dt), "valid": st["valid"]})
    if _spark_available():
        try:
            from pipeline.spark_pipeline import spark_clean
            t = time.time(); ok2, bad2, st2 = spark_clean(f, "wholesale", "BENCH"); dt2 = time.time() - t
            out.append({"engine": "PySpark (local[*])", "records": len(raw), "seconds": round(dt2, 2), "records_per_s": round(len(raw) / dt2), "valid": st2["valid"]})
        except Exception as e:
            out.append({"engine": "PySpark (local[*])", "error": str(e)[:200]})
    else:
        out.append({"engine": "PySpark (local[*])", "error": "PySpark not installed (pip install pyspark; needs Java 11+)"})
    return {"results": out, "note": "On a few hundred thousand rows, Spark start-up overhead can exceed pandas. Spark pays off on much larger datasets or a cluster."}


@app.get("/api/quarantine")
def quarantine(limit: int = 50):
    from .config import QUARANTINE
    frames = [pd.read_csv(f).assign(file=f.name).head(limit) for f in QUARANTINE.glob("*.csv")]
    if not frames: return []
    d = pd.concat(frames).head(limit)
    keep = [c for c in ("file", "reason", "commodity_src", "market_src", "date", "modal", "unit", "record_id") if c in d.columns]
    return d[keep].astype(object).where(d[keep].notna(), None).to_dict("records")


# ------------------------------------------------------------------ static frontend (production build)
DIST = BASE.parent / "frontend" / "dist"
if DIST.exists():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @app.get("/{path:path}")
    def spa(path: str):
        f = DIST / path
        return FileResponse(f if f.is_file() else DIST / "index.html")
