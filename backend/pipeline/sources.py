"""Real-data connectors (need internet; run from the Pipeline page or via scripts). Respect each source's terms of use.
 * data.gov.in  -> Agmarknet daily mandi prices (needs a free API key)
 * Open-Meteo   -> historical daily rainfall / temperature archive (no key)
Each connector saves an unchanged-layout raw CSV in data/raw and returns its path; the normal pipeline then cleans/loads it."""
import time
from datetime import date
import pandas as pd, requests
from app.config import RAW, DATAGOV_API_KEY, DATAGOV_RESOURCE_ID
from app.catalog import COMMODITIES, MARKETS


def fetch_datagov(api_key: str | None = None, state="Tamil Nadu", max_pages=20, page_size=500) -> tuple:
    key = api_key or DATAGOV_API_KEY
    if not key: raise ValueError("A data.gov.in API key is required (set DATAGOV_API_KEY or paste it in the UI).")
    rows = []
    for c in COMMODITIES:
        cname, has_w = c[0], c[4]
        if not has_w: continue
        for page in range(max_pages):
            r = requests.get(f"https://api.data.gov.in/resource/{DATAGOV_RESOURCE_ID}", timeout=40,
                             params={"api-key": key, "format": "json", "limit": page_size, "offset": page * page_size,
                                     "filters[state]": state, "filters[commodity]": cname})
            r.raise_for_status(); recs = r.json().get("records", [])
            rows += recs
            if len(recs) < page_size: break
            time.sleep(.3)
    if not rows: raise ValueError("data.gov.in returned no records for the selected state/commodities (check the key and resource id).")
    df = pd.DataFrame(rows).rename(columns={"state": "State", "district": "District", "market": "Market", "commodity": "Commodity", "variety": "Variety", "grade": "Grade",
                                            "arrival_date": "Arrival_Date", "min_price": "Min_Price", "max_price": "Max_Price", "modal_price": "Modal_Price"})
    df["Record_ID"] = [f"DATAGOV-{i}" for i in range(len(df))]
    df["Unit"] = "Rs/quintal"
    path = RAW / f"agmarknet_datagov_{date.today():%Y%m%d}.csv"; df.to_csv(path, index=False)
    return path, len(df)


def fetch_openmeteo(start="2024-01-01", end=None) -> tuple:
    end = end or date.today().isoformat(); seen, out = set(), []
    for _n, district, lat, lon, *_ in MARKETS:
        if district in seen: continue
        seen.add(district)
        r = requests.get("https://archive-api.open-meteo.com/v1/archive", timeout=60,
                         params={"latitude": lat, "longitude": lon, "start_date": start, "end_date": end, "daily": "precipitation_sum,temperature_2m_max", "timezone": "Asia/Kolkata"})
        r.raise_for_status(); d = r.json()["daily"]
        out.append(pd.DataFrame({"location": district, "date": d["time"], "rainfall_mm": d["precipitation_sum"], "temperature_max_c": d["temperature_2m_max"]}))
    df = pd.concat(out); path = RAW / f"openmeteo_weather_{date.today():%Y%m%d}.csv"; df.to_csv(path, index=False)
    return path, len(df)
