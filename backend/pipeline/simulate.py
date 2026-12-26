"""Reproducible SIMULATED data generator (clearly labelled SIMULATED everywhere).

Why it exists: real Agmarknet / DCA / Open-Meteo data needs internet access, API keys and licence
checks. This generator writes raw files in the *same layouts* those sources use, so the full pipeline
(ingest -> clean -> Parquet -> DB -> analytics) runs end to end out of the box. Import real files
from the Pipeline page and the same code path processes them.

Model: log-price = trend + seasonality + weather (rain) effect + national AR(1) + market AR(1) + market offset,
arrivals move inversely to price, plus injected single-market spikes. Dirty rows are injected on purpose
(duplicates, missing, negative, min>max, spelling variants, unmapped items) to exercise the cleaning rules.
"""
import zlib
import numpy as np, pandas as pd
from pathlib import Path
from scipy.signal import lfilter
from app.catalog import MARKETS, COMMODITIES, EXTENDED

START, END = "2024-01-01", "2026-12-17"

# base ₹/std-unit (Jan-2024), annual drift, seasonal amp, peak day-of-year, daily vol, rain sensitivity, retail markup, variety
PARAMS = {
    "Tomato":        (28, .04, .28, 185, .034, .30, 1.45, "Hybrid"),
    "Onion":         (30, .06, .20, 285, .020, .10, 1.40, "Onion"),
    "Potato":        (26, .05, .12,  60, .012, .04, 1.35, "Potato"),
    "Banana":        (38, .04, .06, 150, .008, .02, 1.30, "Other"),
    "Apple":         (120, .05, .10, 200, .006, .00, 1.25, "Shimla"),
    "Rice":          (38, .07, .02, 330, .003, .00, 1.18, "Raw"),
    "Wheat":         (28, .06, .03, 120, .003, .00, 1.20, "Dara"),
    "Tur Dal":       (125, .09, .04, 300, .004, .00, 1.15, "Tur Dal"),
    "Milk":          (50, .05, .02, 90, .002, .00, 1.0, ""),
    "Egg":           (78, .05, .06, 340, .010, .00, 1.0, ""),
    "Groundnut Oil": (190, .04, .03, 200, .004, .00, 1.0, ""),
    "Sunflower Oil": (145, .03, .03, 150, .004, .00, 1.0, ""),
}
for _e in EXTENDED:
    PARAMS[_e[0]] = (_e[3], _e[4], _e[5], _e[6], _e[7], _e[8], _e[9], _e[10])
RETAIL_UNIT = {"kg": "Rs/kg", "litre": "Rs/litre", "dozen": "Rs/dozen"}
ARR_BASE = {"Tomato": 55, "Onion": 120, "Potato": 90, "Banana": 40, "Apple": 25, "Rice": 150, "Wheat": 110, "Tur Dal": 30}
for _e in EXTENDED:
    ARR_BASE[_e[0]] = _e[11]
GRADE = "FAQ"


def _ar(noise, phi):
    return lfilter([1.0], [1.0, -phi], noise, axis=0)


def _weather(dates, districts, rng):
    doy = dates.dayofyear.values
    ne = np.clip((doy - 288) / 60, 0, 1) * np.clip((365 - doy) / 30 + .3, 0, 1)      # NE monsoon Oct15-Dec
    sw = np.exp(-((doy - 200) / 45) ** 2) * .35                                       # SW monsoon (weak in TN)
    inten = np.clip(ne + sw, 0, 1)[:, None]
    p = 0.06 + .55 * inten
    wet = rng.random((len(dates), len(districts))) < p
    amt = rng.gamma(1.1, 10 + 28 * inten, size=wet.shape)
    rain = np.where(wet, amt, 0.0)
    temp = 31 + 4.5 * np.sin(2 * np.pi * (doy - 100) / 365)[:, None] - 0.05 * rain + rng.normal(0, .8, rain.shape)
    return rain, temp


def generate(raw_dir: Path, seed: int = 42) -> dict:
    rng = np.random.default_rng(seed)
    dates = pd.date_range(START, END, freq="D")
    n, doy, tyr = len(dates), dates.dayofyear.values, np.arange(len(dates)) / 365.0
    districts = sorted({m[1] for m in MARKETS})
    rain, temp = _weather(dates, districts, rng)
    d_idx = {d: i for i, d in enumerate(districts)}
    rain7 = pd.DataFrame(rain).rolling(7, min_periods=1).mean().values

    w_rows, r_rows = [], []
    cat = {c[0]: c for c in COMMODITIES}
    NEW = {e[0] for e in EXTENDED}
    def reporters(cname, retail):
        # extended items are reported by a stable subset of markets (like real mandis, not every market trades every item)
        pool = [m[0] for m in MARKETS if m[0] != "Koyambedu (Chennai)" and (m[5] if retail else m[4])]
        pick = sorted(pool, key=lambda n: zlib.crc32(f"{cname}|{n}|{int(retail)}".encode()))[: (4 if retail else 6)]
        return set(pick) | {"Koyambedu (Chennai)"}
    for cname, (base, g, A, peak, vol, k, markup, variety) in PARAMS.items():
        _, category, grp, std_unit, has_w, has_r, _w = cat[cname]
        nm = len(MARKETS)
        nat = _ar(rng.normal(0, vol, n), .96)
        season = A * np.cos(2 * np.pi * (doy - peak) / 365)
        mk_off = rng.normal(0, .05, nm)
        mk_ar = _ar(rng.normal(0, vol * .6, (n, nm)), .6)
        d_of_m = np.array([d_idx[m[1]] for m in MARKETS])
        rain_eff = k * np.tanh(rain7[:, d_of_m] / 12)
        lp = np.log(base) + g * tyr[:, None] + season[:, None] + nat[:, None] + mk_off[None, :] + mk_ar + rain_eff
        if cname == "Tomato":                                    # a national supply shock in the last 3 weeks
            ramp = np.clip((np.arange(n) - (n - 21)) / 21, 0, 1) ** 1.3
            lp += 0.20 * ramp[:, None]
        price = np.exp(lp)
        # single-market spikes (simulated events)
        if cname in ("Tomato", "Onion", "Potato", "Banana", "Small Onion", "Green Chilli", "Drumstick", "Beans", "Brinjal", "Lemon"):
            for _ in range(14):
                m, s, L = rng.integers(nm), rng.integers(30, n - 10), rng.integers(1, 5)
                price[s:s + L, m] *= rng.uniform(1.4, 1.75)
        arr = ARR_BASE.get(cname, 0) * np.exp(-1.1 * (season[:, None] + rain_eff + mk_ar) + rng.normal(0, .15, (n, nm)))
        arr *= rng.uniform(.5, 1.5, nm)[None, :]

        for j, (mname, dist, lat, lon, mw, mr) in enumerate(MARKETS):
            # ---- wholesale (mandi) in Rs/quintal, Agmarknet style
            if has_w and mw and ((mname in reporters(cname, False)) if cname in NEW else (zlib.crc32(f'{cname}|{mname}'.encode()) % 7 != 0 or cname in ("Tomato", "Onion", "Rice"))):
                keep = rng.random(n) > .04
                keep &= ~((dates.dayofweek.values == 6) & (rng.random(n) < .4))
                if mname == "Thanjavur": keep &= dates <= "2026-12-09"        # stale market (demo of freshness flag)
                if mname == "Dindigul":  keep &= dates <= "2026-12-12"
                p = price[keep, j]
                spread = rng.uniform(.06, .16, keep.sum())
                w_rows.append(pd.DataFrame({
                    "State": "Tamil Nadu", "District": dist, "Market": mname, "Commodity": cname, "Variety": variety, "Grade": GRADE,
                    "Arrival_Date": dates[keep], "Min_Price": np.round(p * (1 - spread) * 100), "Max_Price": np.round(p * (1 + spread) * 100),
                    "Modal_Price": np.round(p * 100), "Arrivals_Tonnes": np.round(arr[keep, j], 1)}))
            # ---- retail (DCA style) in Rs per kg / litre / dozen
            if has_r and mr and (cname not in NEW or mname in reporters(cname, True)):
                keep = rng.random(n) > .03
                if mname == "Cuddalore": keep &= dates <= "2026-12-11"
                lagp = pd.Series(price[:, j]).rolling(3, min_periods=1).mean().values       # retail lags wholesale
                rp = lagp * markup * np.exp(rng.normal(0, .01, n))
                r_rows.append(pd.DataFrame({"Centre": mname, "District": dist, "Commodity": cname, "Date": dates[keep].strftime("%Y-%m-%d"),
                                            "Retail_Price": np.round(rp[keep], 2), "Unit": RETAIL_UNIT[std_unit]}))

    W = pd.concat(w_rows, ignore_index=True); R = pd.concat(r_rows, ignore_index=True)
    W["Arrival_Date"] = W["Arrival_Date"].dt.strftime("%d/%m/%Y")
    W["Record_ID"] = [f"SIM-W-{i:07d}" for i in range(len(W))]
    R["Record_ID"] = [f"SIM-R-{i:07d}" for i in range(len(R))]

    def dirty(df, name_col, mkt_col, price_cols, frac=1.0):
        df = df.copy(); N = len(df)
        # spelling variants (kept as source labels; cleaning must map them back)
        idx = rng.choice(N, int(N * .06), replace=False); df.loc[idx, name_col] = df.loc[idx, name_col].str.upper()
        idx = rng.choice(N, int(N * .02), replace=False); df.loc[idx, name_col] = df.loc[idx, name_col] + " "
        idx = rng.choice(N, int(N * .03), replace=False); df.loc[idx, mkt_col] = df.loc[idx, mkt_col].str.replace(" (Chennai)", "", regex=False).str.replace("Tiruchirappalli", "Trichy").str.replace("Tiruppur", "Tirupur")
        # invalid rows
        idx = rng.choice(N, int(N * .003), replace=False); df.loc[idx, price_cols[-1]] = np.nan          # missing price
        idx = rng.choice(N, int(N * .001), replace=False); df.loc[idx, price_cols[-1]] = -abs(df.loc[idx, price_cols[-1]].fillna(10))  # negative
        extra = df.sample(int(N * .004), random_state=1)                                                   # duplicates
        alien = df.sample(max(20, int(N * .0008)), random_state=2).copy(); alien[name_col] = "Saffron"       # unmapped commodity
        return pd.concat([df, extra, alien], ignore_index=True).sample(frac=1, random_state=3).sort_index()

    W = dirty(W, "Commodity", "Market", ["Min_Price", "Max_Price", "Modal_Price"])
    bad = W.sample(int(len(W) * .001), random_state=5).index
    W.loc[bad, ["Min_Price", "Max_Price"]] = W.loc[bad, ["Max_Price", "Min_Price"]].values          # min > max
    R = dirty(R, "Commodity", "Centre", ["Retail_Price"])

    Wx = pd.DataFrame([(districts[i], dates[t].strftime("%Y-%m-%d"), round(float(rain[t, i]), 1), round(float(temp[t, i]), 1))
                       for i in range(len(districts)) for t in range(n)], columns=["location", "date", "rainfall_mm", "temperature_max_c"])
    raw_dir.mkdir(parents=True, exist_ok=True)
    paths = {"wholesale": raw_dir / "agmarknet_wholesale_SIMULATED.csv", "retail": raw_dir / "dca_retail_SIMULATED.csv",
             "weather": raw_dir / "openmeteo_weather_SIMULATED.csv"}
    W.to_csv(paths["wholesale"], index=False); R.to_csv(paths["retail"], index=False); Wx.to_csv(paths["weather"], index=False)
    return paths
