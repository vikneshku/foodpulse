"""Anomaly detection: transparent rules first (pct threshold, rolling z-score), Isolation Forest as an ML comparison.
A flag marks an unusual pattern, not a cause. Original observation stays inspectable via source_record_id."""
from datetime import datetime
import numpy as np, pandas as pd
from sklearn.ensemble import IsolationForest
from sqlalchemy import text
from ..db import engine
from .data import q

DEFAULTS = {"threshold_pct": 25.0, "z_threshold": 3.5, "z_min_pct": 10.0, "contamination": 0.003, "use_iforest": True}


def detect(df: pd.DataFrame, p: dict) -> pd.DataFrame:
    out = []
    df = df.sort_values(["commodity_id", "market_id", "price_type", "date"]).copy()
    df["date"] = pd.to_datetime(df["date"])
    for _, g in df.groupby(["commodity_id", "market_id", "price_type"], sort=False):
        g = g.copy(); pr = g["std_modal"]
        gap = g["date"].diff().dt.days
        prev = pr.shift(1).where(gap <= 3)
        g["pct"] = (pr / prev - 1) * 100
        base = pr.shift(1).rolling(30, min_periods=10).mean(); sd = pr.shift(1).rolling(30, min_periods=10).std()
        g["base30"] = base; g["z"] = (pr - base) / sd.replace(0, np.nan)
        g["ma7r"] = pr / pr.shift(1).rolling(7, min_periods=4).mean()
        out.append(g)
    A = pd.concat(out)
    A["f_thr"] = A["pct"].abs() >= p["threshold_pct"]
    A["f_z"] = (A["z"].abs() >= p["z_threshold"]) & (A["pct"].abs() >= p["z_min_pct"])
    A["f_if"] = False
    if p["use_iforest"]:
        for (c, pt), g in A.groupby(["commodity_id", "price_type"]):
            X = g[["pct", "z", "ma7r"]].replace([np.inf, -np.inf], np.nan).dropna()
            if len(X) < 200: continue
            m = IsolationForest(n_estimators=60, max_samples=256, contamination=p["contamination"], random_state=7, n_jobs=1).fit(X)
            flagged = X.index[m.predict(X) == -1]
            ok = A.loc[flagged, "pct"].abs() >= 8                                   # ignore tiny moves the forest calls odd
            A.loc[flagged[ok.values], "f_if"] = True
    A = A[A.f_thr | A.f_z | A.f_if].copy()
    if A.empty: return A
    def methods(r):
        m = []
        if r.f_thr: m.append("threshold")
        if r.f_z: m.append("zscore")
        if r.f_if: m.append("isolation_forest")
        return "+".join(m)
    A["alert_type"] = A.apply(methods, axis=1)
    A["direction"] = np.where(A["pct"].fillna(0) >= 0, "up", "down")
    A["severity"] = np.where((A["pct"].abs() >= 40) | (A["z"].abs() >= 5), "high", "medium")
    return A


def detect_and_store(params: dict | None = None) -> dict:
    p = {**DEFAULTS, **(params or {})}
    df = q("""SELECT record_id, commodity_id, market_id, price_type, observation_date AS date, std_modal, source_name, source_record_id
              FROM price_records WHERE std_modal IS NOT NULL""")
    A = detect(df, p) if len(df) else pd.DataFrame()
    with engine.begin() as c:
        old = pd.read_sql(text("SELECT commodity_id, market_id, price_type, observation_date, status FROM alerts WHERE status != 'new'"), c)
        c.execute(text("DELETE FROM alerts"))
        if len(A):
            rows = pd.DataFrame({
                "commodity_id": A["commodity_id"].values, "market_id": A["market_id"].values, "price_type": A["price_type"].values,
                "observation_date": A["date"].dt.date.values, "alert_type": A["alert_type"].values, "direction": A["direction"].values,
                "observed_value": A["std_modal"].round(2).values, "baseline": A["base30"].fillna(A["std_modal"] / (1 + A["pct"].fillna(0) / 100)).round(2).values,
                "pct_change": A["pct"].round(1).values, "zscore": A["z"].round(2).values, "severity": A["severity"].values, "status": "new",
                "source_name": A["source_name"].values, "source_record_id": A["source_record_id"].values, "created_at": datetime.utcnow()})
            if len(old):                                   # keep analyst review decisions across re-runs
                old["observation_date"] = pd.to_datetime(old["observation_date"]).dt.date
                rows = rows.merge(old.rename(columns={"status": "st"}), on=["commodity_id", "market_id", "price_type", "observation_date"], how="left")
                rows["status"] = rows["st"].fillna("new"); rows = rows.drop(columns="st")
            rows.to_sql("alerts", c, if_exists="append", index=False, chunksize=5000)
    from .pipeline import VERSION; VERSION["v"] += 1
    return {"alerts": int(len(A)), "params": p, "scanned": int(len(df))}
