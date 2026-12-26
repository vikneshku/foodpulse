"""Forecasting: naive / moving-average baselines vs ARIMA, Random Forest and XGBoost.

Honest evaluation:
  * chronological split  -> train | validation (45 d) | test (last 45 d), never shuffled
  * rolling-origin multi-step evaluation (forecast `horizon` days ahead from several origins)
  * model (ARIMA / RF / XGBoost) chosen on VALIDATION RMSE, reported on unseen TEST window, compared with the naive baseline
  * 95% interval = empirical forecast-error quantile per step from the rolling-origin errors (not assumed normal model output)
Forecasts are estimates, not guaranteed prices. Weather/arrivals are not used as features because their future values are unknown.
"""
import json, warnings
from datetime import datetime
import numpy as np, pandas as pd
from sklearn.ensemble import RandomForestRegressor
from xgboost import XGBRegressor
from statsmodels.tsa.arima.model import ARIMA
from sqlalchemy import text
from ..db import engine
from . import data as D

warnings.filterwarnings("ignore")
LAGS = (2, 3, 4, 7, 14, 21, 28)


def _feats(s: pd.Series) -> pd.DataFrame:
    f = pd.DataFrame(index=s.index)
    for k in LAGS: f[f"lag{k}"] = s.shift(k - 1) / s - 1
    for w in (7, 14, 28): f[f"ma{w}"] = s.rolling(w).mean() / s - 1
    f["std7"] = s.rolling(7).std() / s; f["std28"] = s.rolling(28).std() / s
    f["mom7"] = s / s.shift(7) - 1
    nxt = s.index + pd.Timedelta(days=1)
    f["dow"] = nxt.dayofweek; f["m_sin"] = np.sin(2 * np.pi * nxt.month / 12); f["m_cos"] = np.cos(2 * np.pi * nxt.month / 12)
    return f


def _tree_model(kind):
    def fit_predict(train: pd.Series, h: int):
        X = _feats(train); y = np.log(train.shift(-1) / train)
        m = X.notna().all(axis=1) & y.notna()
        mdl = (RandomForestRegressor(n_estimators=80, min_samples_leaf=3, max_features=.6, n_jobs=-1, random_state=1) if kind == "rf" else
               XGBRegressor(n_estimators=120, max_depth=3, learning_rate=.06, subsample=.85, colsample_bytree=.8, n_jobs=2, random_state=1, verbosity=0))
        mdl.fit(X[m].values, y[m].values)
        hist = train.copy(); out = []
        for _ in range(h):
            row = _feats(hist.tail(60)).iloc[[-1]]
            nxt = float(hist.iloc[-1] * np.exp(np.clip(mdl.predict(row.values)[0], -.15, .15)))
            out.append(max(nxt, 0.0)); hist.loc[hist.index[-1] + pd.Timedelta(days=1)] = nxt
        return np.array(out)
    return fit_predict


def _naive(train, h): return np.repeat(train.iloc[-1], h)
def _ma7(train, h): return np.repeat(train.tail(7).mean(), h)
def _arima(train, h):
    r = ARIMA(train.values, order=(2, 1, 2)).fit()
    return np.maximum(np.asarray(r.forecast(h)), 0)

MODELS = {"Naive (last price)": _naive, "Moving average (7d)": _ma7, "ARIMA(2,1,2)": _arima, "Random Forest": _tree_model("rf"), "XGBoost": _tree_model("xgb")}


def _rolling(fn, y: pd.Series, a: int, b: int, h: int, step=4):
    """Multi-step rolling-origin evaluation on y[a:b]. Returns (errors[step][...], rows)."""
    errs, rows = [[] for _ in range(h)], []
    for o in range(a, b - h + 1, step):
        pred = fn(y.iloc[:o], h); act = y.iloc[o:o + h].values
        for j in range(h): errs[j].append(pred[j] - act[j])
        rows.append((o, pred, act))
    return errs, rows


def _metrics(errs, rows):
    e = np.concatenate([np.array(x) for x in errs]); act = np.concatenate([r[2] for r in rows])
    return {"mae": float(np.mean(np.abs(e))), "rmse": float(np.sqrt(np.mean(e ** 2))), "mape": float(np.mean(np.abs(e) / np.maximum(act, 1e-6)) * 100)}


def run(commodity_id: int, price_type: str, market_id: int | None, horizon: int = 7) -> dict:
    horizon = int(max(1, min(14, horizon)))
    s = D.series(commodity_id, price_type, market_id)
    if len(s) < 200: raise ValueError("Not enough history for a reliable forecast (need at least 200 daily observations).")
    y = s.set_index("date")["price"].asfreq("D")
    gaps = int(y.isna().sum()); y = y.ffill(limit=3).dropna()           # only short gaps are bridged, for modelling only
    n = len(y); W = 45; test_a, val_a = n - W, n - 2 * W
    res = {}
    for name, fn in MODELS.items():
        ve, vr = _rolling(fn, y.iloc[:test_a], val_a, test_a, horizon)       # validation: model only sees data before test window
        te, tr = _rolling(fn, y, test_a, n, horizon)
        res[name] = {"val": _metrics(ve, vr), "test": _metrics(te, tr), "err_steps": [np.array(x) for x in te] , "val_err_steps": [np.array(x) for x in ve], "tr": tr}
    best = min([k for k in res if not k.startswith(("Naive", "Moving"))], key=lambda k: res[k]["val"]["rmse"])   # baselines are reference rows
    # final forecast: refit chosen model on ALL data
    pred = MODELS[best](y, horizon)
    pooled = [np.concatenate([res[best]["err_steps"][j], res[best]["val_err_steps"][j]]) for j in range(horizon)]
    sd = np.maximum.accumulate([np.sqrt(np.mean(p ** 2)) for p in pooled])
    lo, hi = np.maximum(pred - 1.96 * sd, 0), pred + 1.96 * sd
    dates = pd.date_range(y.index[-1] + pd.Timedelta(days=1), periods=horizon)
    # backtest of last test origin for the chart
    o, bp, ba = res[best]["tr"][-1]
    backtest = [{"date": y.index[o + j].date().isoformat(), "actual": round(float(ba[j]), 2), "pred": round(float(bp[j]), 2)} for j in range(horizon)]
    version = f"{datetime.utcnow():%Y%m%d%H%M}-{best.split(' ')[0].lower()}"
    cname = D.commodities().set_index("commodity_id").loc[commodity_id, "commodity_name"]
    models_out = [{"name": k, "val": {m: round(v, 3) for m, v in r["val"].items()}, "test": {m: round(v, 3) for m, v in r["test"].items()}, "selected": k == best,
                   "baseline": k.startswith("Naive")} for k, r in res.items()]
    nv = res["Naive (last price)"]["test"]["rmse"]
    verdict = ("beats" if (out_imp := (round((1 - res[best]["test"]["rmse"] / nv) * 100, 1) if nv else 0)) > 2 else "matches" if out_imp > -2 else "trails")
    out = {"verdict": verdict, "commodity_id": commodity_id, "commodity": cname, "price_type": price_type, "market_id": market_id, "horizon": horizon, "best_model": best, "model_version": version,
           "train_start": y.index[0].date().isoformat(), "train_end": y.index[-1].date().isoformat(), "n_obs": n, "gaps_bridged": gaps,
           "improvement_vs_naive_pct": round((1 - res[best]["test"]["rmse"] / nv) * 100, 1) if nv else None,
           "models": models_out, "backtest": backtest, "unit": D.commodities().set_index("commodity_id").loc[commodity_id, "std_unit"],
           "history": [{"date": d.date().isoformat(), "price": round(float(v), 2)} for d, v in y.tail(90).items()],
           "forecast": [{"date": d.date().isoformat(), "pred": round(float(p), 2), "lower": round(float(l), 2), "upper": round(float(u), 2)} for d, p, l, u in zip(dates, pred, lo, hi)],
           "notes": ["Estimate, not a guaranteed market price.",
                     "The selected model " + {"beats": "beat", "matches": "performed about the same as", "trails": "did not beat"}[verdict] + " the naive last-price baseline on unseen test days"
                     + ("; treat this forecast with extra caution." if verdict == "trails" else "."), "Interval = empirical 95% range of rolling-origin forecast errors.",
                     f"Selected on validation RMSE; test window = last 45 observed days. Short gaps (<=3 days) bridged by forward fill for modelling only ({gaps} missing days in series)."]}
    with engine.begin() as c:
        rid = c.execute(text("""INSERT INTO model_runs (commodity_id, market_id, price_type, horizon, best_model, model_version, train_start, train_end, metrics_json, created_at)
                                VALUES (:c,:m,:p,:h,:b,:v,:ts,:te,:j,:t)"""),
                        dict(c=commodity_id, m=market_id, p=price_type, h=horizon, b=best, v=version, ts=out["train_start"], te=out["train_end"],
                             j=json.dumps({"models": models_out, "improvement_vs_naive_pct": out["improvement_vs_naive_pct"]}), t=datetime.utcnow())).lastrowid
        for f in out["forecast"]:
            c.execute(text("""INSERT INTO forecasts (run_id, commodity_id, market_id, price_type, forecast_date, predicted_price, lower_bound, upper_bound, model_name, model_version)
                              VALUES (:r,:c,:m,:p,:d,:pp,:l,:u,:mn,:mv)"""), dict(r=rid, c=commodity_id, m=market_id, p=price_type, d=f["date"], pp=f["pred"], l=f["lower"], u=f["upper"], mn=best, mv=version))
    out["run_id"] = rid
    return out
