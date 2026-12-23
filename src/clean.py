import pandas as pd

PRICES = ["open", "high", "low", "close"]


def clean(df):
    """Keep only rows we can trust."""
    df = df.copy()
    df["date"] = pd.to_datetime(df["date"]).dt.date
    df = df.drop_duplicates(["symbol", "date"], keep="last")
    df = df.dropna(subset=PRICES)
    df = df[(df[PRICES] > 0).all(axis=1)]
    df[PRICES] = df[PRICES].round(2)
    df["volume"] = df["volume"].fillna(0).astype(int)
    # on a market holiday Yahoo can repeat one price all day, with nothing traded
    holiday = (df["high"] == df["low"]) & (df["volume"] == 0)
    df = df[~holiday]
    return df[["symbol", "date", *PRICES, "volume"]]