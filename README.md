# 🌾 FoodPulse — Food Price Monitoring & Inflation Analytics Platform

> A full-stack big-data analytics application that collects, cleans, stores and analyses daily food prices from Tamil Nadu markets. It detects abnormal price spikes, forecasts short-term prices, compares markets, tracks inflation, and exports reports.

**Live demo:** `<your-render-url>`  |  **Author:** Viknesh Kumar (`@vikneshku`)

> ⚠️ **Data notice:** the app ships with a reproducible **simulated** dataset, labelled `SIMULATED` everywhere in the UI and exports. Real Agmarknet / DCA / Open-Meteo data can be imported from the Data Pipeline page.

---

## 📸 Screenshots
<!-- Add images to a docs/ folder, then uncomment -->
<!-- ![Dashboard](docs/dashboard.png) -->
<!-- ![Market comparison 3D](docs/compare-3d.png) -->
<!-- ![Price prediction](docs/prediction.png) -->

---

## ✨ Features

| Module | What it does |
|---|---|
| **Dashboard** | Tracked markets, basket inflation, price spikes, records/day, 3D spotlight scene, inflation-breakdown dials, CPI-style index bars, market-volatility gauge, recent alerts, commodity movers |
| **Commodity Explorer** | Search and filter 72 commodities, latest price per market, min / max / modal, original vs converted units, freshness chips, per-market history, CSV export |
| **Price & Inflation Analytics** | Trend with 7/30-day averages, MoM / YoY change, monthly averages, food-basket index, YoY by commodity, seasonality (2D heat-map and 3D), price vs rainfall / arrivals associations |
| **Price Prediction** | ARIMA, Random Forest and XGBoost vs naive and moving-average baselines. Chronological train / validation / test split, rolling-origin evaluation, 95% intervals, stored model versions |
| **Market Comparison** | Ranked bars, 3D bars, Tamil Nadu map, stale markets excluded, optional distance from a chosen market |
| **Anomaly Alerts** | Day-over-day threshold, rolling z-score and Isolation Forest. Severity levels, review / dismiss / reopen, source-record drill-down, adjustable settings |
| **Reports & Export** | Daily / weekly / monthly reports with coverage and limitation notes, exported as **PDF** and **Excel** |
| **Data Pipeline & Settings** | Live architecture view, data-quality metrics, quarantine reasons, run history, CSV import, API connectors, pandas-vs-Spark benchmark, source register |

### 🥕 Commodity coverage (72 items)
- **Vegetables (34):** Tomato, Onion, Small Onion, Potato, Brinjal, Ladies Finger, Drumstick, Cabbage, Cauliflower, Carrot, Beans, Beetroot, Bitter / Bottle / Snake / Ridge / Ash Gourd, Pumpkin, Cucumber, Capsicum, Green Chilli, Raw Banana, Cluster Beans, Radish, Sweet Potato, Elephant Yam, Tapioca, Ginger, Garlic, Coriander Leaves, Spinach, Lemon, Green Peas, Raw Mango
- **Fruits (14):** Banana, Apple, Mango, Orange, Sweet Lime, Grapes, Pomegranate, Papaya, Guava, Watermelon, Pineapple, Sapota, Jackfruit, Muskmelon
- **Cereals & millets (11):** Rice, Ponni Rice, Idli Rice, Wheat, Ragi, Bajra, Jowar, Maize, Foxtail / Little / Kodo Millet
- **Pulses (9):** Tur, Moong, Urad, Chana, Masoor Dal, Horse Gram, Cowpea, Kabuli Chickpea, Green Gram
- **Dairy, eggs & oils (4, retail only):** Milk, Egg, Groundnut Oil, Sunflower Oil

Every item has wholesale (mandi) and retail prices, daily from 2024-01-01, across 12 Tamil Nadu markets.

---

## 🏗️ Architecture

```mermaid
flowchart LR
    A[Data sources<br/>Agmarknet · DCA · Open-Meteo] --> B[Ingestion<br/>CSV / API · raw files kept]
    B --> C[Processing<br/>validate · dedupe · standardise · unit conversion]
    C --> D[(Storage<br/>Parquet + SQLite / PostgreSQL)]
    C --> Q[Quarantine<br/>rejected rows with reasons]
    D --> E[Analytics & ML<br/>anomaly detection · forecasting · inflation]
    E --> F[FastAPI]
    F --> G[React dashboard<br/>2D + 3D visuals · PDF / Excel export]
```

### Data-quality rules
- Wholesale and retail prices are **never mixed**.
- Wholesale quintal prices are converted to per-kg; the **original value and unit are always kept**.
- Missing prices are **never replaced with zero**. Invalid rows go to quarantine with a reason.
- Duplicates are removed on market + commodity + variety + date.
- Comparisons use only the same variety and recent observations; stale markets are shown but never ranked.

---

## 🧰 Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, Recharts (2D), Three.js (3D), custom CSS design system, canvas particle effects |
| Backend | Python 3.10+, FastAPI, SQLAlchemy 2, pandas, NumPy |
| Machine learning | scikit-learn (Random Forest, Isolation Forest), XGBoost, statsmodels (ARIMA) |
| Storage | Raw CSV → Parquet (pyarrow) → SQLite by default, PostgreSQL via `DATABASE_URL` |
| Big data | pandas pipeline by default, optional equivalent **PySpark** pipeline |
| Reports | ReportLab (PDF), openpyxl (Excel) |
| Testing | pytest |

---

## 📁 Project structure

```
foodpulse/
├── start.bat / start.sh          # one-click start (Windows / macOS-Linux)
├── backend/
│   ├── run.py                    # starts the API + built UI
│   ├── requirements.txt
│   ├── .env.example
│   ├── app/
│   │   ├── main.py               # FastAPI routes
│   │   ├── catalog.py            # commodities, categories, aliases, basket weights
│   │   ├── models.py             # database tables
│   │   └── services/
│   │       ├── pipeline.py       # ingest → clean → Parquet → database
│   │       ├── anomaly.py        # threshold, z-score, Isolation Forest
│   │       ├── analytics.py      # index, inflation, trends, seasonality, comparison
│   │       ├── forecasting.py    # ARIMA, Random Forest, XGBoost evaluation
│   │       └── reports.py        # PDF and Excel generation
│   ├── pipeline/
│   │   ├── simulate.py           # reproducible SIMULATED data generator
│   │   ├── sources.py            # data.gov.in and Open-Meteo connectors
│   │   └── spark_pipeline.py     # optional PySpark cleaning
│   ├── sql/schema_postgres.sql
│   └── tests/
├── frontend/
│   ├── src/                      # React pages and components
│   └── dist/                     # pre-built UI (Node.js not needed to run)
└── samples/                      # example PDF and Excel reports
```

---

## 🚀 Quick start

**Requirements:** Python 3.10+ (Node.js is only needed to edit the UI)

### Option 1 — one command
```bash
# Windows
start.bat

# macOS / Linux
chmod +x start.sh
./start.sh
```

### Option 2 — manual
```bash
git clone https://github.com/vikneshku/foodpulse.git
cd foodpulse/backend

python -m venv .venv
.venv\Scripts\activate          # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
python run.py
```

Open **http://localhost:8000** (not `0.0.0.0`). The first start builds the dataset in about a minute and shows progress in the browser. API docs are at `/docs`.

### Edit the UI (optional, Node 18+)
```bash
cd frontend
npm install
npm run dev        # http://localhost:5173, proxies /api to :8000
npm run build      # refresh frontend/dist
```

### Run the tests
```bash
cd backend
pip install pytest
python -m pytest -q
```

---

## 🔌 Using real data

Open **Data Pipeline & Settings** in the app:

1. **Import a CSV** in one of these layouts:
   - Agmarknet: `State, District, Market, Commodity, Variety, Grade, Arrival_Date, Min_Price, Max_Price, Modal_Price` (Rs / quintal)
   - DCA retail: `Centre, Commodity, Date, Retail_Price, Unit`
   - Weather: `location, date, rainfall_mm`
2. Choose **Replace simulated data** to switch fully to real data.
3. Or use the **data.gov.in** (free API key) and **Open-Meteo** (no key) fetch buttons. Set `DATAGOV_API_KEY` in `backend/.env`.

Unknown markets are added automatically. Commodities not in the catalog are quarantined as `unmapped_commodity`. Add them to `backend/app/catalog.py` to track them.

---

## 🌐 REST API (selected)

| Endpoint | Purpose |
|---|---|
| `GET /api/dashboard` | Dashboard KPIs, inflation, volatility |
| `GET /api/commodities/cards` | Commodity cards with latest price and change |
| `GET /api/explorer` | Latest price per market for a commodity |
| `GET /api/analytics/trend` · `/seasonality` · `/inflation` · `/index` · `/associations` | Analytics |
| `GET /api/compare` | Market comparison |
| `GET /api/alerts` · `PATCH /api/alerts/{id}` · `POST /api/alerts/detect` | Anomaly alerts |
| `POST /api/forecast/run` · `GET /api/forecast/runs` | Forecasting |
| `GET /api/report` · `/report/export?format=pdf\|xlsx` | Reports |
| `GET /api/export/prices.csv` | Raw price export |
| `GET /api/pipeline/status` · `POST /api/pipeline/import` · `/fetch` · `/benchmark` | Data pipeline |

Full interactive documentation is at `/docs` when the server is running.

---

## ☁️ Deploy on Render

| Setting | Value |
|---|---|
| Build Command | `pip install -r backend/requirements.txt` |
| Start Command | `cd backend && uvicorn app.main:app --host 0.0.0.0 --port $PORT` |
| Instance | **Standard (2 GB)**; the first data build peaks near 1 GB, so 512 MB plans will crash |
| Environment | `PYTHON_VERSION=3.12.3` |
| Health check path | `/api/health` |
| Persistent disk | mount at `/opt/render/project/src/backend/data` |

**PostgreSQL:** set `DATABASE_URL=postgresql+psycopg2://user:pass@host:5432/foodpulse` and add `psycopg2-binary` to the requirements.

---

## ⚠️ Methodology & limitations

- The **basket index is project-specific**, using illustrative weights in `catalog.py`. It is **not** the official CPI.
- The 60 added commodities carry basket weight 0, so the headline index covers the original 12 items. They are analysed individually.
- National figures are simple averages across reporting markets; market composition can change day to day.
- **Forecasts are estimates, not guaranteed prices.** Weather and arrivals are not model inputs because their future values are unknown. The UI says so when no model beats the naive baseline.
- Alerts flag unusual patterns, **not causes**. Correlations are labelled "association only".
- Seasonality from fewer than 3 complete years is flagged as indicative.
- There is **no login system**. Add authentication before exposing the app publicly.
- The data.gov.in and Open-Meteo connectors need internet access and were written against the public API formats; test with a small fetch first.
- PySpark is optional (`pip install pyspark`, Java 11+). At this data size its start-up cost exceeds pandas; it pays off at much larger volumes.

---

## 🗺️ Roadmap
- [ ] User authentication and roles
- [ ] Scheduled daily ingestion
- [ ] Email / SMS alerts for high-severity spikes
- [ ] More states and markets

---

## 🙌 Acknowledgements
Data sources referenced: [AGMARKNET](https://agmarknet.gov.in/), [data.gov.in](https://data.gov.in/), [DCA Price Monitoring](https://fcainfoweb.nic.in/), [Open-Meteo](https://open-meteo.com/).

## 📄 License
`<Choose a license, e.g. MIT, or remove this section>`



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
