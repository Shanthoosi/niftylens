import sys

import pandas as pd

sys.path.insert(0, "src")
from clean import clean


def row(date="2026-12-01", close=100.0):
    return {"symbol": "TCS.NS", "date": date, "open": 100.0, "high": 101.0,
            "low": 99.0, "close": close, "volume": 10}


def test_duplicate_day_is_kept_once():
    assert len(clean(pd.DataFrame([row(), row()]))) == 1


def test_missing_price_is_removed():
    assert len(clean(pd.DataFrame([row(), row("2026-12-02", None)]))) == 1


def test_zero_price_is_removed():
    assert len(clean(pd.DataFrame([row(), row("2026-12-02", 0.0)]))) == 1


def test_holiday_row_is_removed():
    holiday = {"symbol": "TCS.NS", "date": "2026-01-15", "open": 100.0, "high": 100.0,
               "low": 100.0, "close": 100.0, "volume": 0}
    assert len(clean(pd.DataFrame([row(), holiday]))) == 1


def test_gap_is_reported():
    from check import find_missing
    rows = [("day 1", "A"), ("day 1", "B"), ("day 2", "A")]
    assert find_missing(rows, ["A", "B"]) == ["day 2 has no price for B"]


def test_storing_twice_changes_nothing():
    from sqlalchemy import text
    from db import create_tables, engine
    from store import store
    count = text("SELECT COUNT(*) FROM daily_prices")
    create_tables()
    day = clean(pd.DataFrame([row("2000-01-03")]))
    try:
        store(day)
        with engine.connect() as conn:
            first = conn.execute(count).scalar()
        store(day)
        with engine.connect() as conn:
            assert conn.execute(count).scalar() == first
    finally:  # remove the test row again
        with engine.begin() as conn:
            conn.execute(text("DELETE FROM daily_prices WHERE date = '2000-01-03'"))