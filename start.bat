@echo off
REM FoodPulse - one-click start (Windows). Needs Python 3.10+ ; Node.js only if you want to rebuild the UI.
cd /d "%~dp0backend"
if not exist .venv ( python -m venv .venv )
call .venv\Scripts\activate
python -m pip install -q -r requirements.txt
echo.
echo  FoodPulse is starting on http://localhost:8000  (first start builds the demo dataset, ~1 minute)
echo.
start "" http://localhost:8000
python run.py
