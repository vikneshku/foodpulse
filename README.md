# FoodPulse — Food Price Monitoring & Inflation Analytics Platform

A working full-stack application that follows the architecture in the project document
(**sources → ingestion → processing → storage → analytics/ML → application**) and the UI design from its last two slides.

| Layer | What is used |
|---|---|
| Frontend | React 18 + Vite, Recharts (2D), Three.js (3D produce scene, 3D bar charts), custom CSS design system, canvas particle bursts |
| Backend | Python 3.10+ · FastAPI · SQLAlchemy 2 · pandas · scikit-learn · XGBoost · statsmodels · ReportLab · openpyxl |
| Storage | Raw CSV (untouched) → cleaned **Parquet** (partitioned) → **SQLite** by default, **PostgreSQL** by setting `DATABASE_URL` |
| Big-data | Pandas pipeline by default; an equivalent **PySpark** implementation (`backend/pipeline/spark_pipeline.py`) selectable in the UI |

## Run it (fastest)

**Windows:** double-click `start.bat`  **macOS / Linux:** `./start.sh`

Then open **http://localhost:8000**. The first start runs the whole pipeline once (≈1–2 min; the browser shows progress).
The production UI is pre-built in `frontend/dist`, so Node.js is *not* required to run.

### Run it in VS Code (manual)
```bash
cd backend
python -m venv .venv
.venv\Scripts\activate            # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
python run.py                     # API + built UI on http://localhost:8000   (API docs: /docs)
```
Hot-reload UI development (optional, needs Node 18+):
```bash
cd frontend && npm install && npm run dev      # http://localhost:5173 (proxies /api to :8000)
npm run build                                   # refresh frontend/dist
```
Tests: `cd backend && pip install pytest && python -m pytest -q`

## IMPORTANT — about the data
Real market feeds need internet access, API keys and licence checks, so the app ships with a **reproducible simulated dataset,
labelled `SIMULATED` everywhere** (source column, dashboard badge, report banner, PDF/Excel notice). It is written as raw files in the
same layouts as the real sources and goes through the *identical* pipeline, including deliberately dirty rows (duplicates, missing and
negative prices, min>max, spelling variants, unmapped items) so you can see the cleaning and quarantine in action.

To use real data, open **Data Pipeline & Settings** (bottom rail icon):
* **Import a CSV** – Agmarknet layout (`State, District, Market, Commodity, Variety, Grade, Arrival_Date, Min_Price, Max_Price, Modal_Price`, Rs/quintal),
  DCA-style retail (`Centre, Commodity, Date, Retail_Price, Unit`) or weather (`location, date, rainfall_mm`). Choose *Replace simulated data* to switch fully to real data.
* **Fetch mandi prices** from data.gov.in (free API key → `DATAGOV_API_KEY` in `backend/.env`, or paste in the UI) and **weather** from Open-Meteo (no key).
  These two connectors need internet and were written against the public API formats but could not be exercised from the build sandbox — check them first with a small fetch.
* Unknown markets are added automatically; commodities not in the catalog are quarantined as `unmapped_commodity` (add them to `catalog.py` to track them).

## Commodity coverage (72 items)
| Category | Items |
|---|---|
| **Vegetables (34)** | Tomato, Onion, Small Onion (Sambar), Potato, Brinjal, Ladies Finger, Drumstick, Cabbage, Cauliflower, Carrot, Beans, Beetroot, Bitter Gourd, Bottle Gourd, Snake Gourd, Ridge Gourd, Pumpkin, Ash Gourd, Cucumber, Capsicum, Green Chilli, Raw Banana, Cluster Beans, Radish, Sweet Potato, Elephant Yam, Tapioca, Ginger, Garlic, Coriander Leaves, Spinach (Keerai), Lemon, Green Peas, Raw Mango |
| **Fruits (14)** | Banana, Apple, Mango, Orange, Sweet Lime, Grapes, Pomegranate, Papaya, Guava, Watermelon, Pineapple, Sapota, Jackfruit, Muskmelon |
| **Cereals & millets (11)** | Rice, Ponni Rice, Idli Rice, Wheat, Ragi, Bajra, Jowar, Maize, Foxtail Millet (Thinai), Little Millet (Samai), Kodo Millet (Varagu) |
| **Pulses (9)** | Tur Dal, Moong Dal, Urad Dal, Chana Dal, Masoor Dal, Horse Gram (Kollu), Cowpea (Karamani), Kabuli Chickpea, Green Gram Whole |
| Dairy, eggs & oils (4, retail only) | Milk, Egg, Groundnut Oil, Sunflower Oil |

Every item has wholesale (mandi) and retail prices, daily from 2024-01-01, in the same schema, with min / max / modal, arrivals (wholesale) and source tracking.
The original 12 items are reported by most markets; the 60 added items are reported by a stable subset of markets (7 wholesale, 5 retail), like real mandis.
Prices are **simulated at realistic Tamil Nadu levels** and labelled `SIMULATED` — import real Agmarknet/DCA files to replace them.
The 60 added items are tracked and analysed individually but carry **basket weight 0** so the headline basket index of the original 12 items is unchanged; edit `EXTENDED` / weights in `backend/app/catalog.py` to include them.
To add more items: add a row to `EXTENDED` in `catalog.py` (the simulator and UI pick it up automatically) or just import real data containing new names after adding aliases.

## What is in the app (module → page)
1. **Dashboard** – tracked markets, basket inflation, price spikes, records/day, spotlight commodity (3D scene), inflation breakdown dials, CPI-style index bars, market-volatility gauge, alerts, movers.
2. **Commodity Explorer** – search/filter, latest price per market, min/max/modal, original vs converted units, freshness chips, per-market history, CSV export.
3. **Price & Inflation Analytics** – trend + 7/30-day averages, MoM/YoY, monthly change, basket index, YoY by commodity, seasonality (2D heat-map + **3D**), price vs rainfall / arrivals associations.
4. **Price Prediction** – ARIMA, Random Forest, XGBoost vs naive & moving-average baselines; chronological train/validation/test; rolling-origin multi-step evaluation; empirical 95% intervals; runs stored with model version.
5. **Market Comparison** – ranked bars, **3D** bars, Tamil Nadu map, stale markets excluded, optional distance from a chosen market.
6. **Anomaly Alerts** – threshold, rolling z-score, Isolation Forest; severity; review / dismiss / reopen; source-record drill-down; adjustable settings.
7. **Reports & Export** – daily / weekly / monthly preview, **PDF** and **Excel** export (with coverage, missing-data notes, limitations).
8. **Data Pipeline & Settings** – live architecture, quality metrics, quarantine reasons, run history with stage timings, imports, connectors, pandas-vs-Spark benchmark, source register.

## Method notes & limitations (kept deliberately visible in the UI)
* The **basket index is project-specific** (12 items, illustrative weights in `app/catalog.py`) — it is **not** the official CPI.
* Wholesale and retail prices are never mixed. Wholesale quintal prices are converted to per-kg (original kept). Comparisons use only the same variety and recent observations.
* National figures are simple averages across reporting markets; market composition can change day to day.
* Forecasts are estimates. Weather/arrivals are not model inputs because their future values are unknown. When no model beats the naive baseline the UI says so.
* Alerts flag unusual patterns, not causes. Correlations are labelled "association only".
* Seasonality with fewer than 3 complete years is flagged as indicative.
* There is no user login/role system (not required for a single analyst workstation); add an auth layer (e.g. FastAPI OAuth2) before exposing it publicly.
* "Lottie-style" bursts are drawn natively on a canvas (no Lottie JSON files needed).
* PySpark is optional: `pip install pyspark` (needs Java 11+; Spark 4 prefers pandas<3 — `pip install "pandas<3"` if you see warnings). On this dataset Spark's start-up cost exceeds pandas; it pays off at much larger volumes.

## Project layout
```
backend/  app/{main.py, catalog.py, models.py, services/{pipeline,anomaly,analytics,forecasting,reports,data}.py}
          pipeline/{simulate.py, sources.py, spark_pipeline.py}   sql/schema_postgres.sql   tests/
frontend/ src/{App.jsx, pages/*, components/{Hero3D,Bars3D,TNMap,Gauges,Burst,ui}.jsx, styles.css}   dist/ (pre-built)
samples/  example PDF + Excel report, produced by the app
```
**PostgreSQL:** create an empty database, copy `backend/.env.example` to `.env`, set `DATABASE_URL=postgresql+psycopg2://…`, `pip install psycopg2-binary`, start the API (tables are created automatically; `sql/schema_postgres.sql` is provided for reference).
