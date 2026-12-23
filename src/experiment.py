import pandas as pd
from sqlalchemy import text

from db import engine
from stocks import INDEX

HOLD = 10  # how many trading days later we look


def label_days(close):
    """For one stock: was each day an uptrend, and was the price higher HOLD days later?"""
    ma7, ma30 = close.rolling(7).mean(), close.rolling(30).mean()
    table = pd.DataFrame({
        "uptrend": (close > ma30) & (ma7 > ma30),
        "rose": close.shift(-HOLD) > close,
    })
    return table.iloc[29:-HOLD]  # drop days without a 30-day average or without a future


def experiment():
    prices = pd.read_sql(
        text("""SELECT symbol, close::float AS close FROM daily_prices
                WHERE symbol <> :i ORDER BY symbol, date"""), engine, params={"i": INDEX})
    days = pd.concat([label_days(g["close"]) for _, g in prices.groupby("symbol")])
    up = days[days["uptrend"]]
    return {
        "hold": HOLD,
        "uptrend": round(float(up["rose"].mean()) * 100, 1),
        "normal": round(float(days["rose"].mean()) * 100, 1),
        "uptrend_days": len(up),
        "all_days": len(days),
    }


if __name__ == "__main__":
    print(experiment())