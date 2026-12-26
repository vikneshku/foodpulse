"""Shared data access with an in-memory cache keyed on the pipeline data version."""
import pandas as pd
from sqlalchemy import text
from ..db import engine
from .pipeline import VERSION

_CACHE = {}


def cached(name, builder):
    key = (name, VERSION["v"])
    if key not in _CACHE:
        for k in [k for k in _CACHE if k[0] == name]: _CACHE.pop(k)
        _CACHE[key] = builder()
    return _CACHE[key]


def q(sql, **params) -> pd.DataFrame:
    with engine.connect() as c:
        return pd.read_sql(text(sql), c, params=params)


def commodities() -> pd.DataFrame:
    return cached("commodities", lambda: q("SELECT * FROM commodities ORDER BY commodity_id"))


def markets() -> pd.DataFrame:
    return cached("markets", lambda: q("SELECT * FROM markets ORDER BY market_id"))


def daily_national() -> pd.DataFrame:
    """Daily average across reporting markets, per commodity and price type (comparable std unit)."""
    def b():
        d = q("""SELECT observation_date AS date, commodity_id, price_type, AVG(std_modal) AS price, SUM(arrival_quantity) AS arrivals,
                        COUNT(*) AS n_markets FROM price_records WHERE std_modal IS NOT NULL
                 GROUP BY observation_date, commodity_id, price_type""")
        d["date"] = pd.to_datetime(d["date"]); return d.sort_values(["commodity_id", "price_type", "date"]).reset_index(drop=True)
    return cached("daily_national", b)


def series(commodity_id: int, price_type: str, market_id: int | None = None, start=None, end=None) -> pd.DataFrame:
    """Daily series [date, price, arrivals, n_markets]; national average when market_id is None."""
    if market_id:
        d = q("""SELECT observation_date AS date, std_modal AS price, arrival_quantity AS arrivals, 1 AS n_markets, source_name, source_record_id, record_id
                 FROM price_records WHERE commodity_id=:c AND price_type=:p AND market_id=:m AND std_modal IS NOT NULL ORDER BY observation_date""",
              c=commodity_id, p=price_type, m=market_id)
        d["date"] = pd.to_datetime(d["date"])
    else:
        n = daily_national(); d = n[(n.commodity_id == commodity_id) & (n.price_type == price_type)][["date", "price", "arrivals", "n_markets"]].copy()
    if start is not None: d = d[d["date"] >= pd.Timestamp(start)]
    if end is not None: d = d[d["date"] <= pd.Timestamp(end)]
    return d.reset_index(drop=True)


def data_range():
    r = q("SELECT MIN(observation_date) AS a, MAX(observation_date) AS b, COUNT(*) AS n FROM price_records").iloc[0]
    return (r["a"], r["b"], int(r["n"]))
