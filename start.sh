#!/usr/bin/env bash
# FoodPulse - one-click start (macOS / Linux). Needs Python 3.10+ ; Node.js only if you want to rebuild the UI.
set -e
cd "$(dirname "$0")/backend"
[ -d .venv ] || python3 -m venv .venv
source .venv/bin/activate
python -m pip install -q -r requirements.txt
echo; echo " FoodPulse is starting on http://localhost:8000  (first start builds the demo dataset, ~1 minute)"; echo
(sleep 4; (command -v xdg-open >/dev/null && xdg-open http://localhost:8000) || (command -v open >/dev/null && open http://localhost:8000) || true) &
python run.py
