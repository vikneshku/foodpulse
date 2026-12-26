"""Run:  python -m pytest -q   (from backend/)"""
import numpy as np, pandas as pd
from app.services.pipeline import clean_prices, detect_kind
from app.services.anomaly import detect, DEFAULTS


def raw(**over):
    base = dict(State="Tamil Nadu", District="Salem", Market="Salem", Commodity="Tomato", Variety="Local", Grade="FAQ", Arrival_Date="17/12/2026",
                Min_Price=2000.0, Max_Price=3000.0, Modal_Price=2500.0)
    base.update(over); return base


def clean(rows): return clean_prices(pd.DataFrame(rows), "wholesale", "TEST")


def test_unit_conversion_keeps_original_and_converts_quintal_to_kg():
    ok, bad, st = clean([raw()])
    assert st["valid"] == 1 and ok.iloc[0]["std_modal"] == 25.0 and ok.iloc[0]["modal"] == 2500.0 and ok.iloc[0]["std_unit"] == "kg"


def test_missing_negative_and_inverted_prices_are_quarantined_not_zero_filled():
    ok, bad, st = clean([raw(Modal_Price=np.nan), raw(Modal_Price=-5, Market="Madurai"), raw(Min_Price=4000, Max_Price=3000, Market="Erode")])
    assert st["valid"] == 0 and set(bad["reason"]) == {"missing_price", "non_positive_price", "min_gt_max"}


def test_duplicates_removed_on_project_key():
    ok, bad, st = clean([raw(), raw()])
    assert st["valid"] == 1 and st["duplicates"] == 1


def test_name_standardisation_and_unmapped_commodity():
    ok, bad, st = clean([raw(Commodity="TOMATOES "), raw(Commodity="Saffron", Market="Erode")])
    assert list(ok["commodity"]) == ["Tomato"] and list(bad["reason"]) == ["unmapped_commodity"]


def test_wholesale_and_retail_layouts_detected():
    assert detect_kind(pd.DataFrame([raw()])) == "wholesale"
    assert detect_kind(pd.DataFrame([dict(Centre="Salem", Commodity="Rice", Date="2026-12-01", Retail_Price=50, Unit="Rs/kg")])) == "retail"


def test_anomaly_flags_a_spike_and_ignores_a_flat_series():
    d = pd.date_range("2026-01-01", periods=80)
    def series(spike):
        p = np.full(80, 30.0) + np.random.default_rng(1).normal(0, .2, 80)
        if spike: p[60] *= 1.6
        return pd.DataFrame({"record_id": range(80), "commodity_id": 1, "market_id": 1, "price_type": "wholesale", "date": d, "std_modal": p, "source_name": "T", "source_record_id": [str(i) for i in range(80)]})
    p = {**DEFAULTS, "use_iforest": False}
    assert len(detect(series(False), p)) == 0
    A = detect(series(True), p); assert len(A) >= 1 and (A["direction"] == "up").any()
