"""Analytics: basket index, inflation, volatility, trends, seasonality, market comparison, associations.
Project-specific basket index only -- NOT the official CPI. Weights are illustrative and documented in catalog.py."""
import numpy as np, pandas as pd
from ..config import STALE_DAYS, SIM_SOURCE
from ..catalog import CAT_ORDER
from . import data as D

DISPLAY_CAT = {"Vegetables": "Veg & Fruits", "Fruits": "Veg & Fruits", "Cereals": "Cereals & Pulses", "Pulses": "Cereals & Pulses",
               "Dairy & Eggs": "Dairy & Eggs", "Oils & Spices": "Oils & Spices"}


def _f(x, nd=2):
    return None if x is None or (isinstance(x, float) and (np.isnan(x) or np.isinf(x))) else round(float(x), nd)


def _wide(price_type):
    n = D.daily_national(); n = n[n.price_type == price_type]
    return n.pivot(index="date", columns="commodity_id", values="price").sort_index()


def _weights():
    c = D.commodities(); return c.set_index("commodity_id")["basket_weight"]


def _win(w, end, days):
    return w.loc[end - pd.Timedelta(days=days - 1): end].mean()


def momentum(price_type):
    w = _wide(price_type)
    if w.empty: return pd.DataFrame()
    end = w.index.max()
    now, prev = _win(w, end, 30), _win(w, end - pd.Timedelta(days=30), 30)
    ago = _win(w, end - pd.Timedelta(days=365), 30)
    wk, wk0 = _win(w, end, 7), _win(w, end - pd.Timedelta(days=7), 7)
    df = pd.DataFrame({"now": now, "mom": (now / prev - 1) * 100, "yoy": (now / ago - 1) * 100, "wow": (wk / wk0 - 1) * 100})
    return df.join(D.commodities().set_index("commodity_id")[["commodity_name", "category", "grp", "std_unit", "basket_weight"]])


def _wavg(rel, wt):
    m = rel.notna() & wt.reindex(rel.index).notna()
    return float((rel[m] * wt[m.index][m]).sum() / wt[m.index][m].sum()) if m.any() else np.nan


def inflation(price_type):
    mo = momentum(price_type); wt = _weights()
    if mo.empty: return {"basket_yoy": None, "categories": [], "by_commodity": []}
    basket = (_wavg(1 + mo["yoy"] / 100, wt) - 1) * 100
    cats = []
    mo["disp"] = mo["category"].map(DISPLAY_CAT)
    for name in ["Veg & Fruits", "Dairy & Eggs", "Cereals & Pulses", "Oils & Spices"]:
        s = mo[mo.disp == name]
        v = (_wavg(1 + s["yoy"] / 100, wt) - 1) * 100 if len(s) and s["yoy"].notna().any() else np.nan
        cats.append({"label": name, "value": _f(v, 1), "n": int(len(s))})
    return {"basket_yoy": _f(basket, 1), "categories": cats,
            "by_commodity": [{"id": int(i), "name": r.commodity_name, "grp": r.grp, "category": r.category, "yoy": _f(r.yoy, 1), "mom": _f(r.mom, 1), "now": _f(r.now)} for i, r in mo.iterrows()]}


def basket_index(price_type, freq="M", n=10):
    w = _wide(price_type); wt = _weights()
    if w.empty: return {"points": []}
    base = w.loc[: w.index.min() + pd.Timedelta(days=29)].mean()
    rs = w.resample("MS" if freq == "M" else "W-SUN", label="left" if freq == "M" else "right", closed="left" if freq == "M" else "right").mean()
    rel = rs / base
    wm = rel.notna().mul(wt.reindex(rel.columns), axis=1)
    idx = (rel.mul(wt.reindex(rel.columns), axis=1)).sum(axis=1, min_count=1) / wm.sum(axis=1) * 100
    idx = idx.dropna().tail(n); last = w.index.max()
    pts = []
    for d, v in idx.items():
        partial = (d.to_period("M") == last.to_period("M") and last.day < last.days_in_month) if freq == "M" else (d > last)
        pts.append({"label": d.strftime("%b %y") if freq == "M" else d.strftime("%d %b"), "value": _f(v, 1), "partial": bool(partial)})
    return {"points": pts, "base": f"Base = first 30 days of data = 100 ({w.index.min():%d %b %Y})"}


def volatility(price_type):
    w = _wide(price_type)
    if w.empty: return {"index": None, "low": 0, "moderate": 0, "high": 0, "items": []}
    ret = w.pct_change(); vol = ret.rolling(30, min_periods=20).std()
    cur = vol.iloc[-1]; score = {c: float((vol[c].dropna() <= cur[c]).mean() * 100) for c in vol.columns if pd.notna(cur[c])}
    names = D.commodities().set_index("commodity_id")["commodity_name"]
    items = [{"name": names[c], "score": round(s), "daily_vol_pct": _f(cur[c] * 100, 2)} for c, s in score.items()]
    cls = lambda s: "low" if s < 34 else "moderate" if s < 67 else "high"
    cnt = {"low": 0, "moderate": 0, "high": 0}
    for it in items: cnt[cls(it["score"])] += 1
    return {"index": round(np.mean(list(score.values()))) if score else None, **cnt, "items": sorted(items, key=lambda x: -x["score"])}


def coverage():
    latest = D.q("SELECT MAX(observation_date) d FROM price_records").iloc[0]["d"]
    if latest is None: return {"pct": 0, "latest": None}
    latest = pd.Timestamp(latest); cut = (latest - pd.Timedelta(days=STALE_DAYS)).date().isoformat()
    r = D.q("""SELECT COUNT(*) total, SUM(CASE WHEN last_d >= :cut THEN 1 ELSE 0 END) fresh FROM
               (SELECT MAX(observation_date) last_d FROM price_records GROUP BY commodity_id, market_id, price_type) t""", cut=cut).iloc[0]
    return {"pct": round(100 * float(r.fresh) / max(float(r.total), 1)), "latest": latest.date().isoformat(), "series": int(r.total), "fresh": int(r.fresh)}


def dashboard(price_type="retail"):
    cm = D.commodities(); mk = D.markets()
    mo = momentum(price_type); inf = inflation(price_type); cov = coverage()
    latest = cov["latest"]
    recent = D.q("SELECT COUNT(DISTINCT market_id) n FROM price_records WHERE price_type=:p AND observation_date >= :c", p=price_type,
                 c=(pd.Timestamp(latest) - pd.Timedelta(days=STALE_DAYS)).date().isoformat()).iloc[0]["n"] if latest else 0
    since = (pd.Timestamp(latest) - pd.Timedelta(days=30)).date().isoformat() if latest else "2000-01-01"
    spikes = D.q("SELECT COUNT(*) n FROM alerts WHERE price_type=:p AND observation_date >= :s AND status != 'dismissed'", p=price_type, s=since).iloc[0]["n"]
    ppd = D.q("SELECT COUNT(*)*1.0/30 n FROM price_records WHERE observation_date >= :s", s=since).iloc[0]["n"]
    total = D.data_range()
    top = mo.sort_values("mom", ascending=False).iloc[0] if len(mo) else None
    hero = None
    if top is not None:
        cid = int(top.name); s = D.series(cid, price_type).tail(90)
        hero = {"commodity_id": cid, "name": top.commodity_name, "category": top.category, "mom": _f(top.mom, 1), "now": _f(top.now), "unit": top.std_unit,
                "spark": [{"d": d.strftime("%d %b"), "v": _f(v)} for d, v in zip(s["date"], s["price"])]}
    al = D.q("""SELECT a.alert_id, a.observation_date, a.severity, a.direction, a.pct_change, a.observed_value, a.price_type, c.commodity_name, m.market_name
                FROM alerts a JOIN commodities c USING(commodity_id) JOIN markets m USING(market_id)
                WHERE a.price_type=:p AND a.status != 'dismissed' ORDER BY a.observation_date DESC, ABS(a.pct_change) DESC LIMIT 6""", p=price_type)
    groups = {}
    for g in ["Grains", "Produce", "Dairy", "Oils"]:
        items = [x for x in inf["by_commodity"] if x["grp"] == g]
        groups[g] = sorted(items, key=lambda x: -(x["yoy"] if x["yoy"] is not None else -999))[:5]
    sim = bool(D.q("SELECT COUNT(*) n FROM price_records WHERE source_name=:s", s=SIM_SOURCE).iloc[0]["n"])
    return {
        "price_type": price_type, "latest_date": latest, "simulated": sim, "sources": D.q("SELECT DISTINCT source_name FROM price_records")["source_name"].tolist(),
        "kpis": {"tracked_markets": int(recent), "markets_total": int(len(mk)), "avg_inflation": inf["basket_yoy"], "spikes": int(spikes), "points_per_day": round(float(ppd)),
                 "records_total": total[2], "commodities": int(len(cm))},
        "hero": hero, "coverage": cov, "breakdown": {"All": inf["categories"], **groups},
        "group_counts": {g: int(sum(1 for x in inf["by_commodity"] if x["grp"] == g)) for g in ["Grains", "Produce", "Dairy", "Oils"]},
        "cpi": {"yoy": inf["basket_yoy"], "monthly": basket_index(price_type, "M", 10), "weekly": basket_index(price_type, "W", 10)},
        "volatility": volatility(price_type), "alerts": al.assign(observation_date=al["observation_date"].astype(str)).to_dict("records"),
    }


def commodity_cards(price_type):
    mo = momentum(price_type); out = []
    mo = mo.assign(_o=mo["category"].map(lambda c: CAT_ORDER.index(c) if c in CAT_ORDER else 99)).sort_values(["_o"], kind="stable")   # grouped by category, id order inside
    for cid, r in mo.iterrows():
        s = D.series(int(cid), price_type).tail(60)
        out.append({"id": int(cid), "name": r.commodity_name, "category": r.category, "unit": r.std_unit, "now": _f(r.now), "mom": _f(r.mom, 1), "yoy": _f(r.yoy, 1),
                    "spark": [_f(v) for v in s["price"]]})
    return out


def latest_by_market(cid, price_type, date=None):
    """Latest observation per market (and variety) on/before `date`."""
    ref = pd.Timestamp(date) if date else None
    sql = """SELECT p.record_id, p.market_id, m.market_name, m.district, m.latitude, m.longitude, p.variety, p.observation_date, p.min_price, p.max_price, p.modal_price,
                    p.unit, p.std_min, p.std_max, p.std_modal, p.std_unit, p.arrival_quantity, p.source_name, p.source_record_id, p.quality_flag
             FROM price_records p JOIN markets m USING(market_id) WHERE p.commodity_id=:c AND p.price_type=:p AND p.std_modal IS NOT NULL"""
    prm = {"c": cid, "p": price_type}
    if ref is not None: sql += " AND p.observation_date <= :d"; prm["d"] = ref.date().isoformat()
    sql += " AND p.observation_date >= :lo"; prm["lo"] = ((ref or pd.Timestamp(D.data_range()[1])) - pd.Timedelta(days=60)).date().isoformat()
    d = D.q(sql, **prm)
    if d.empty: return d
    d["observation_date"] = pd.to_datetime(d["observation_date"])
    return d.sort_values("observation_date").groupby(["market_id", "variety"], as_index=False).tail(1)


def compare(cid, price_type, date=None, district=None, fresh_days=3):
    d = latest_by_market(cid, price_type, date)
    if d.empty: return {"rows": [], "summary": None}
    ref = pd.Timestamp(date) if date else pd.Timestamp(D.data_range()[1])
    variety = d["variety"].mode().iloc[0]; d = d[d["variety"] == variety]       # compare like with like (same variety)
    if district: d = d[d["district"] == district]
    d["age"] = (ref - d["observation_date"]).dt.days
    d["comparable"] = d["age"] <= fresh_days
    ok = d[d.comparable].sort_values("std_modal"); avg = ok["std_modal"].mean() if len(ok) else np.nan
    rank = {m: i + 1 for i, m in enumerate(ok["market_id"])}
    rows = []
    for _, r in d.sort_values(["comparable", "std_modal"], ascending=[False, True]).iterrows():
        rows.append({"market_id": int(r.market_id), "market": r.market_name, "district": r.district, "lat": _f(r.latitude, 4), "lon": _f(r.longitude, 4),
                     "price": _f(r.std_modal), "min": _f(r.std_min), "max": _f(r.std_max), "unit": r.std_unit, "original": _f(r.modal_price), "original_unit": r.unit,
                     "date": r.observation_date.date().isoformat(), "age_days": int(r.age), "comparable": bool(r.comparable), "rank": rank.get(r.market_id),
                     "vs_avg_pct": _f((r.std_modal / avg - 1) * 100, 1) if r.comparable and pd.notna(avg) else None, "variety": r.variety,
                     "arrivals": _f(r.arrival_quantity, 1), "source": r.source_name, "source_record_id": r.source_record_id})
    summ = None
    if len(ok):
        lo, hi = ok.iloc[0], ok.iloc[-1]
        summ = {"lowest": {"market": lo.market_name, "price": _f(lo.std_modal)}, "highest": {"market": hi.market_name, "price": _f(hi.std_modal)},
                "spread": _f(hi.std_modal - lo.std_modal), "spread_pct": _f((hi.std_modal / lo.std_modal - 1) * 100, 1), "average": _f(avg), "n": int(len(ok)),
                "excluded_stale": int((~d.comparable).sum()), "variety": variety, "reference_date": ref.date().isoformat(), "fresh_days": fresh_days}
    return {"rows": rows, "summary": summ}


def trend(cid, price_type, market_id=None, start=None, end=None):
    s = D.series(cid, price_type, market_id)
    if s.empty: return {"points": [], "monthly": [], "stats": None}
    full = s.set_index("date")["price"]
    ma7, ma30 = full.rolling(7, min_periods=3).mean(), full.rolling(30, min_periods=10).mean()
    s = s.assign(ma7=ma7.values, ma30=ma30.values)
    if start: s = s[s["date"] >= pd.Timestamp(start)]
    if end: s = s[s["date"] <= pd.Timestamp(end)]
    if s.empty: return {"points": [], "monthly": [], "stats": None}
    step = max(1, len(s) // 700)                              # keep payload light
    pts = [{"date": r.date.date().isoformat(), "price": _f(r.price), "ma7": _f(r.ma7), "ma30": _f(r.ma30), "arrivals": _f(r.arrivals, 1)} for r in s.iloc[::step].itertuples()]
    if len(s) and (len(s) - 1) % step: r = s.iloc[-1]; pts.append({"date": r.date.date().isoformat(), "price": _f(r.price), "ma7": _f(r.ma7), "ma30": _f(r.ma30), "arrivals": _f(r.arrivals, 1)})
    m = s.set_index("date")["price"].resample("MS").mean().dropna()
    monthly = [{"month": d.strftime("%b %Y"), "avg": _f(v), "pct": _f((v / m.iloc[i - 1] - 1) * 100, 1) if i else None} for i, (d, v) in enumerate(m.items())]
    last, first = s.iloc[-1], s.iloc[0]
    def chg(days):
        ref = s[s["date"] <= last["date"] - pd.Timedelta(days=days)]
        return _f((last["price"] / ref.iloc[-1]["price"] - 1) * 100, 1) if len(ref) else None
    al = D.q("""SELECT a.alert_id, a.observation_date, a.observed_value, a.pct_change, a.severity FROM alerts a WHERE a.commodity_id=:c AND a.price_type=:p
                AND (:m IS NULL OR a.market_id=:m) AND a.observation_date >= :s AND a.status != 'dismissed'""",
             c=cid, p=price_type, m=market_id, s=s["date"].min().date().isoformat())
    return {"points": pts, "monthly": monthly, "alerts": al.assign(observation_date=al["observation_date"].astype(str)).to_dict("records"),
            "stats": {"latest": _f(last["price"]), "latest_date": last["date"].date().isoformat(), "min": _f(s["price"].min()), "max": _f(s["price"].max()),
                      "mean": _f(s["price"].mean()), "period_change_pct": _f((last["price"] / first["price"] - 1) * 100, 1), "wow": chg(7), "mom": chg(30), "yoy": chg(365),
                      "volatility_pct": _f(s["price"].pct_change().std() * 100, 2), "n": int(len(s))}}


def seasonality(cid, price_type, market_id=None):
    s = D.series(cid, price_type, market_id)
    if s.empty: return {"matrix": [], "index": [], "years": []}
    m = s.set_index("date")["price"].resample("MS").mean().dropna().to_frame("p")
    m["y"], m["m"] = m.index.year, m.index.month
    mat = m.pivot(index="y", columns="m", values="p").reindex(columns=range(1, 13))
    yearly = mat.mean(axis=1); rel = mat.div(yearly, axis=0)
    full_years = [y for y in mat.index if mat.loc[y].notna().sum() >= 11]
    idx = rel.mean(axis=0)
    mn = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    hi, lo = idx.idxmax(), idx.idxmin()
    return {"years": [int(y) for y in mat.index], "months": mn, "matrix": [[_f(v) for v in mat.loc[y]] for y in mat.index],
            "index": [{"month": mn[i], "index": _f(idx.iloc[i] * 100, 1), "n": int(rel.iloc[:, i].notna().sum())} for i in range(12)],
            "high_month": mn[hi - 1], "low_month": mn[lo - 1], "amplitude_pct": _f((idx.max() / idx.min() - 1) * 100, 1), "full_years": len(full_years),
            "caution": "Fewer than 3 complete years: treat the pattern as indicative, a single year may reflect a one-off disruption." if len(full_years) < 3 else None}


def associations(cid, price_type="wholesale"):
    s = D.series(cid, price_type)
    if len(s) < 120: return {"available": False}
    s = s.set_index("date")
    w = D.q("SELECT observation_date AS date, AVG(rainfall_mm) rain FROM weather_records GROUP BY observation_date"); w["date"] = pd.to_datetime(w["date"])
    w = w.set_index("date")["rain"]
    rel = s["price"] / s["price"].rolling(90, min_periods=30, center=True).mean()      # price relative to local level (removes trend)
    out = {"available": True, "wording": "Associations only. A correlation does not show that one variable caused the other.", "n": int(len(s))}
    df = pd.DataFrame({"rel": rel}).join(w.rolling(7, min_periods=3).mean().rename("rain7")).dropna()
    lag = []
    for L in (0, 7, 14, 21):
        x = df.join(w.rolling(7, min_periods=3).mean().shift(L).rename("r"), how="inner")[["rel", "r"]].dropna()
        lag.append({"lag_days": L, "r": _f(x["rel"].corr(x["r"]), 2), "n": int(len(x))})
    out["rain_lags"] = lag
    smp = df.iloc[:: max(1, len(df) // 350)]
    out["rain_points"] = [{"x": _f(r.rain7, 1), "y": _f(r.rel, 3)} for r in smp.itertuples()]
    if s["arrivals"].notna().sum() > 60:
        arel = s["arrivals"] / s["arrivals"].rolling(90, min_periods=30, center=True).mean()
        a = pd.DataFrame({"x": arel, "y": rel}).dropna(); sm = a.iloc[:: max(1, len(a) // 350)]
        out["arrival_r"] = _f(a["x"].corr(a["y"]), 2); out["arrival_n"] = int(len(a))
        out["arrival_points"] = [{"x": _f(r.x, 3), "y": _f(r.y, 3)} for r in sm.itertuples()]
    return out
