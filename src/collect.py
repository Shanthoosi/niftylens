from datetime import timedelta

import pandas as pd
import yfinance as yf

from stocks import STOCKS


def download(symbol, **options):
    """Ask Yahoo for one stock and tidy the column names."""
    df = yf.download(symbol, auto_adjust=True, progress=False, **options)
    if df is None or df.empty:
        return None
    df.columns = df.columns.get_level_values(0).str.lower()
    df.index.name = "date"
    return df.dropna(subset=["close"])


def missing_days(df):
    """Weekdays in the last 7 days (before today) that have no price."""
    today = pd.Timestamp.now(tz="Asia/Kolkata").tz_localize(None).normalize()
    week = pd.bdate_range(today - timedelta(days=7), today - timedelta(days=1))
    return [day for day in week if day not in df.index]


def repair(symbol, df):
    """Build a missing day from its hourly prices."""
    days = missing_days(df)
    if not days:
        return df
    try:
        hourly = download(symbol, period="1mo", interval="60m")
    except Exception as error:  # a failed repair must not stop the pipeline
        print("Could not repair", symbol, error)
        return df
    if hourly is None:
        return df
    hourly.index = hourly.index.tz_convert("Asia/Kolkata").tz_localize(None).normalize()
    daily = hourly.groupby("date").agg(
        {"open": "first", "high": "max", "low": "min", "close": "last", "volume": "sum"})
    found = daily[daily.index.isin(days)]
    for day in found.index:
        print("Repaired", symbol, day.date())
    return pd.concat([df, found]).sort_index()


def collect(period="2y"):
    """Download daily prices for every stock and return one table."""
    parts = []
    for symbol, name, _ in STOCKS:
        df = download(symbol, period=period)
        if df is None:
            print("No data:", name)
            continue
        df = repair(symbol, df).reset_index()
        df["symbol"] = symbol
        parts.append(df)
        print("Collected", name, len(df), "days")
    if not parts:
        raise RuntimeError("Yahoo returned no data at all")
    return pd.concat(parts, ignore_index=True)


if __name__ == "__main__":
    print(collect("1mo").tail())