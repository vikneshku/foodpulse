"""Ingestion -> cleaning -> Parquet -> database. Mirrors stages 2-4 of the project architecture.

Raw files are kept untouched (data/raw). Invalid rows go to data/quarantine with a reason.
Original value + unit are always retained next to the converted (per kg / litre / dozen) value.
"""
import json, re, time, threading
from datetime import datetime
from pathlib import Path
import numpy as np, pandas as pd
from sqlalchemy import text, select, func, delete
from sqlalchemy.orm import Session

from ..config import RAW, PROCESSED, QUARANTINE, SIM_SOURCE
from ..db import Base, engine, SessionLocal
from .. import models as M
from ..catalog import COMMODITIES, ALIASES, MARKETS, MARKET_ALIASES

STATE = {"status": "idle", "message": "", "progress": 0.0, "error": None}   # polled by the UI while bootstrapping
VERSION = {"v": 0}                                                           # bumped on every data change -> cache invalidation
_LOCK = threading.Lock()

CAT = {c[0]: c for c in COMMODITIES}
CANON_C = {**{k: v for k, v in ALIASES.items()}, **{c[0].lower(): c[0] for c in COMMODITIES}}
CANON_M = {**{k: v for k, v in MARKET_ALIASES.items()}, **{m[0].lower(): m[0] for m in MARKETS}}
GEO = {m[0]: m for m in MARKETS}
UNIT_FACTOR = {"rs/quintal": ("INR/quintal", 0.01, "kg"), "inr/quintal": ("INR/quintal", 0.01, "kg"), "rs/kg": ("INR/kg", 1, "kg"), "inr/kg": ("INR/kg", 1, "kg"),
               "rs/litre": ("INR/litre", 1, "litre"), "inr/litre": ("INR/litre", 1, "litre"), "rs/dozen": ("INR/dozen", 1, "dozen"), "inr/dozen": ("INR/dozen", 1, "dozen")}


def init_db():
    Base.metadata.create_all(engine)


def set_state(**kw):
    STATE.update(kw)


def _norm(s: pd.Series) -> pd.Series:
    return s.astype(str).str.strip().str.lower().str.replace(r"\s+", " ", regex=True)


# ---------------------------------------------------------------- schema detection
def detect_kind(df: pd.DataFrame) -> str:
    cols = {c.lower().strip() for c in df.columns}
    if {"modal_price", "market"} <= cols or {"modal price", "market"} <= cols: return "wholesale"
    if {"retail_price"} <= cols or {"retail price"} <= cols: return "retail"
    if {"rainfall_mm"} <= cols: return "weather"
    raise ValueError("Unrecognised file layout. Expected Agmarknet-style (Market, Commodity, Modal_Price...), "
                     "DCA-style retail (Centre, Commodity, Retail_Price...) or weather (location, date, rainfall_mm).")


def _std_cols(df):
    df = df.copy(); df.columns = [re.sub(r"[\s\-]+", "_", c.strip()).lower() for c in df.columns]
    return df.rename(columns={"arrival_date": "date", "centre": "market", "modal_price": "modal", "min_price": "min", "max_price": "max",
                              "retail_price": "modal", "arrivals_tonnes": "arrivals", "arrivals_in_tonnes": "arrivals", "arrivals_(tonnes)": "arrivals"})


# ---------------------------------------------------------------- cleaning (pandas engine)
def clean_prices(df_raw: pd.DataFrame, kind: str, source_name: str):
    """Returns (clean_df, quarantine_df, stats). Pure function -> also exercised by unit tests."""
    t0 = time.time(); stages = {}
    df = _std_cols(df_raw); n0 = len(df)
    df["_row"] = np.arange(n0)
    if "record_id" not in df: df["record_id"] = [f"{source_name}-{kind[0].upper()}-{i}" for i in range(n0)]
    for c in ("variety", "grade"):
        if c not in df: df[c] = ""
        df[c] = df[c].fillna("").astype(str).str.strip()
    if "unit" not in df: df["unit"] = "Rs/quintal" if kind == "wholesale" else "Rs/kg"
    if "min" not in df: df["min"] = np.nan
    if "max" not in df: df["max"] = np.nan
    if "arrivals" not in df: df["arrivals"] = np.nan
    stages["read_s"] = round(time.time() - t0, 3); t1 = time.time()

    reasons = pd.Series("", index=df.index, dtype=object)
    def flag(mask, why):
        nonlocal reasons
        m = mask & (reasons == ""); reasons[m] = why

    # standardise dates (day-first for Agmarknet dd/mm/yyyy, ISO otherwise)
    d = pd.to_datetime(df["date"], format="%Y-%m-%d", errors="coerce")
    d2 = pd.to_datetime(df["date"], dayfirst=True, errors="coerce")
    df["observation_date"] = d.fillna(d2).dt.normalize()
    for c in ("min", "max", "modal", "arrivals"): df[c] = pd.to_numeric(df[c], errors="coerce")
    df["commodity_src"] = df["commodity"].astype(str); df["market_src"] = df["market"].astype(str)
    df["commodity"] = _norm(df["commodity"]).map(CANON_C)
    nm = _norm(df["market"]); df["market"] = nm.map(CANON_M).fillna(df["market"].astype(str).str.strip().str.title().replace({"Nan": np.nan, "": np.nan}))
    df["unit_key"] = _norm(df["unit"]).str.replace("₹", "rs").str.replace("per", "/").str.replace(" ", "")
    flag(df["observation_date"].isna(), "invalid_date")
    flag(df["commodity"].isna(), "unmapped_commodity")
    flag(df["market"].isna(), "unmapped_market")
    flag(df["modal"].isna(), "missing_price")                       # never replaced by zero
    flag(df["modal"] <= 0, "non_positive_price")
    flag((df["min"].notna() & df["max"].notna()) & (df["min"] > df["max"]), "min_gt_max")
    flag(~df["unit_key"].isin(UNIT_FACTOR.keys()), "unknown_unit")
    flag(df["observation_date"] > pd.Timestamp.today().normalize() + pd.Timedelta(days=1), "future_date")
    stages["validate_s"] = round(time.time() - t1, 3); t1 = time.time()

    # type-safe unit conversion, keep originals
    uk = df["unit_key"].map(lambda k: UNIT_FACTOR.get(k, (None, np.nan, None)))
    df["unit_std_label"] = uk.map(lambda x: x[0]); df["factor"] = uk.map(lambda x: x[1]); df["std_unit"] = uk.map(lambda x: x[2])
    for c in ("min", "max", "modal"): df["std_" + c] = df[c] * df["factor"]
    # plausibility (domain range per std unit) - flagged, not silently dropped
    flag(df["std_modal"] > 5000, "implausible_price")
    bad = df[reasons != ""].copy(); bad["reason"] = reasons[reasons != ""]
    ok = df[reasons == ""].copy()
    # std_unit sanity: item's catalogue unit must match (e.g. egg per dozen)
    cat_unit = ok["commodity"].map(lambda c: CAT[c][3])
    mism = cat_unit != ok["std_unit"]
    if mism.any():
        b2 = ok[mism].copy(); b2["reason"] = "unit_mismatch_for_commodity"; bad = pd.concat([bad, b2]); ok = ok[~mism]
    stages["convert_s"] = round(time.time() - t1, 3); t1 = time.time()

    # dedupe on the project key
    key = ["market", "commodity", "variety", "observation_date"]
    dup = ok.duplicated(key, keep="first"); n_dup = int(dup.sum()); ok = ok[~dup]
    ok["price_type"] = kind; ok["source_name"] = source_name
    stages["dedupe_s"] = round(time.time() - t1, 3)
    # soft quality flag for suspicious values, recorded but kept (do not delete spikes)
    ok["quality_flag"] = np.where(ok["modal"].notna() & ok["min"].notna() & ((ok["modal"] < ok["min"]) | (ok["modal"] > ok["max"])), "modal_outside_range", "ok")
    stats = {"ingested": n0, "valid": int(len(ok)), "quarantined": int(len(bad)), "duplicates": n_dup,
             "reasons": bad["reason"].value_counts().to_dict() if len(bad) else {}, "stages": stages}
    return ok, bad, stats


def clean_weather(df_raw, source_name):
    df = df_raw.copy(); df.columns = [c.strip().lower() for c in df.columns]
    df["observation_date"] = pd.to_datetime(df["date"], errors="coerce").dt.normalize()
    df["rainfall_mm"] = pd.to_numeric(df["rainfall_mm"], errors="coerce").clip(lower=0)
    t = [c for c in df.columns if c.startswith("temperature")]
    df["temperature_c"] = pd.to_numeric(df[t[0]], errors="coerce") if t else np.nan
    n0 = len(df); df = df.dropna(subset=["observation_date", "location"]).drop_duplicates(["location", "observation_date"])
    df["source_name"] = source_name
    return df, {"ingested": n0, "valid": len(df), "quarantined": n0 - len(df), "duplicates": 0, "reasons": {}, "stages": {}}


# ---------------------------------------------------------------- loading
def _ensure_master(s: Session):
    if s.scalar(select(func.count(M.Commodity.commodity_id))) == 0:
        for n, cat, grp, unit, _w, _r, wt in COMMODITIES:
            s.add(M.Commodity(commodity_name=n, category=cat, grp=grp, std_unit=unit, basket_weight=wt))
    if s.scalar(select(func.count(M.Market.market_id))) == 0:
        for n, d, la, lo, *_ in MARKETS:
            s.add(M.Market(market_name=n, district=d, latitude=la, longitude=lo))
    s.commit()


def _load_prices(s: Session, ok: pd.DataFrame, kind: str) -> int:
    cmap = {c.commodity_name: c.commodity_id for c in s.scalars(select(M.Commodity))}
    mmap = {m.market_name: m.market_id for m in s.scalars(select(M.Market))}
    for name in sorted(set(ok["market"]) - set(mmap)):     # new markets from real files
        r0 = ok[ok["market"] == name].iloc[0]
        s.add(M.Market(market_name=name, district=r0.get("district"), state=(r0.get("state") if isinstance(r0.get("state"), str) else "Tamil Nadu")))
    s.commit(); mmap = {m.market_name: m.market_id for m in s.scalars(select(M.Market))}
    out = pd.DataFrame({
        "commodity_id": ok["commodity"].map(cmap), "market_id": ok["market"].map(mmap), "observation_date": ok["observation_date"].dt.date,
        "price_type": kind, "variety": ok["variety"], "min_price": ok["min"], "max_price": ok["max"], "modal_price": ok["modal"],
        "unit": ok["unit_std_label"], "std_min": ok["std_min"], "std_max": ok["std_max"], "std_modal": ok["std_modal"], "std_unit": ok["std_unit"],
        "arrival_quantity": ok["arrivals"], "source_name": ok["source_name"], "source_record_id": ok["record_id"].astype(str),
        "quality_flag": ok["quality_flag"], "collected_at": datetime.utcnow()})
    # incremental load: skip keys already stored for this source
    src = out["source_name"].iloc[0] if len(out) else None
    if src:
        ex = pd.read_sql(text("SELECT commodity_id, market_id, variety, observation_date FROM price_records WHERE source_name=:s AND price_type=:p"),
                         s.connection(), params={"s": src, "p": kind})
        if len(ex):
            ex["observation_date"] = pd.to_datetime(ex["observation_date"]).dt.date
            out = out.merge(ex.assign(_x=1), on=["commodity_id", "market_id", "variety", "observation_date"], how="left")
            out = out[out["_x"].isna()].drop(columns="_x")
    out.to_sql("price_records", s.connection(), if_exists="append", index=False, chunksize=20000)
    s.commit()
    return len(out)


def _write_parquet(ok: pd.DataFrame, kind: str, source: str):
    d = PROCESSED / f"price_type={kind}" / f"source={source}"; d.mkdir(parents=True, exist_ok=True)
    cols = ["observation_date", "market", "commodity", "variety", "unit", "min", "max", "modal", "std_min", "std_max", "std_modal", "std_unit", "arrivals",
            "record_id", "quality_flag", "commodity_src", "market_src"]
    ok[cols].assign(source_name=source).to_parquet(d / "part-0.parquet", index=False, compression="snappy")


def ingest_file(path: Path, source_name: str, replace_source: bool = False, engine_name: str = "pandas") -> dict:
    """Full pipeline for one raw file. Returns the PipelineRun summary."""
    t_all = time.time(); path = Path(path)
    raw = pd.read_csv(path)
    kind = detect_kind(raw)
    stage = {}
    with SessionLocal() as s:
        _ensure_master(s)
        if kind == "weather":
            clean, stats = clean_weather(raw, source_name)
            if replace_source: s.execute(delete(M.WeatherRecord).where(M.WeatherRecord.source_name == source_name)); s.commit()
            clean[["location", "observation_date", "rainfall_mm", "temperature_c", "source_name"]].assign(
                observation_date=lambda x: x.observation_date.dt.date).to_sql("weather_records", s.connection(), if_exists="append", index=False, chunksize=20000)
            s.commit(); loaded = len(clean); bad = pd.DataFrame()
        else:
            if engine_name == "spark":
                from pipeline.spark_pipeline import spark_clean
                ok, bad, stats = spark_clean(path, kind, source_name)
            else:
                ok, bad, stats = clean_prices(raw, kind, source_name)
            if engine_name != "spark":
                t = time.time(); _write_parquet(ok, kind, source_name); stats["stages"]["parquet_s"] = round(time.time() - t, 3)
            if len(bad):
                bad.drop(columns=[c for c in bad.columns if c.startswith("std_") or c in ("factor", "unit_key", "_row")], errors="ignore") \
                   .to_csv(QUARANTINE / f"{path.stem}_quarantine.csv", index=False)
            if replace_source:
                s.execute(delete(M.PriceRecord).where(M.PriceRecord.source_name == source_name, M.PriceRecord.price_type == kind)); s.commit()
            t = time.time(); loaded = _load_prices(s, ok, kind); stats["stages"]["db_load_s"] = round(time.time() - t, 3)
        dur = time.time() - t_all
        run = M.PipelineRun(source_name=source_name, file_name=path.name, engine=engine_name, records_ingested=stats["ingested"], records_valid=stats["valid"],
                            records_quarantined=stats["quarantined"], duplicates_removed=stats["duplicates"], records_loaded=loaded, duration_s=round(dur, 2),
                            throughput_rps=round(stats["ingested"] / max(dur, 1e-6), 1), stage_json=json.dumps(stats["stages"]),
                            quarantine_json=json.dumps(stats["reasons"]))
        s.add(run); s.commit()
        out = {"run_id": run.run_id, "kind": kind, "file": path.name, "ingested": stats["ingested"], "valid": stats["valid"], "quarantined": stats["quarantined"],
               "duplicates": stats["duplicates"], "loaded": loaded, "duration_s": round(dur, 2), "reasons": stats["reasons"]}
    VERSION["v"] += 1
    return out


def refresh_analytics():
    from . import anomaly
    anomaly.detect_and_store()
    VERSION["v"] += 1


def bootstrap_simulated(force=False):
    """Generate simulated raw files, run the pipeline on them, run anomaly detection."""
    with _LOCK:
        init_db()
        with SessionLocal() as s:
            if not force and s.scalar(select(func.count(M.PriceRecord.record_id))) > 0:
                set_state(status="ready", message="ready", progress=1.0); return
        try:
            from pipeline.simulate import generate
            set_state(status="running", message="Generating simulated raw files (clearly labelled SIMULATED)…", progress=.05, error=None)
            paths = generate(RAW)
            with SessionLocal() as s:
                for t in ("alerts", "forecasts", "model_runs", "price_records", "weather_records", "pipeline_runs"):
                    s.execute(text(f"DELETE FROM {t}"))
                s.commit()
            for i, (k, msg) in enumerate([("wholesale", "Cleaning & loading wholesale (mandi) prices…"), ("retail", "Cleaning & loading retail prices…"),
                                          ("weather", "Loading weather records…")]):
                set_state(message=msg, progress=.15 + i * .25)
                ingest_file(paths[k], SIM_SOURCE)
            set_state(message="Detecting price anomalies…", progress=.92)
            refresh_analytics()
            set_state(status="ready", message="ready", progress=1.0)
        except Exception as e:                      # surfaced in the UI
            import traceback; traceback.print_exc()
            set_state(status="error", message="Pipeline failed", error=str(e))
