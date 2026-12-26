import os
from pathlib import Path
from dotenv import load_dotenv

BASE = Path(__file__).resolve().parent.parent
load_dotenv(BASE / ".env")

DATA = BASE / "data"
RAW = DATA / "raw"
PROCESSED = DATA / "processed"
QUARANTINE = DATA / "quarantine"
REPORTS = DATA / "reports"
for p in (DATA, RAW, PROCESSED, QUARANTINE, REPORTS):
    p.mkdir(parents=True, exist_ok=True)

DATABASE_URL = os.getenv("DATABASE_URL") or f"sqlite:///{(DATA / 'foodpulse.db').as_posix()}"
DATAGOV_API_KEY = os.getenv("DATAGOV_API_KEY", "")
DATAGOV_RESOURCE_ID = os.getenv("DATAGOV_RESOURCE_ID", "9ef84268-d588-465a-a308-a864a43d0070")

SIM_SOURCE = "SIMULATED"          # every generated record carries this source name
STALE_DAYS = 7                    # observations older than this are flagged stale
