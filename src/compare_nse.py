"""Compare our closing prices with the official NSE end-of-day file (the bhavcopy)."""
import io
import os
import urllib.request

import pandas as pd
from sqlalchemy import text

from db import engine
from stocks import INDEX

DAYS = 10       # how many finished market days to compare
CLOSE = 0.1     # a difference up to this % counts as a match
SITE = "https://nsearchives.nseindia.com/content/cm/"


def nse_prices(day):
    """The official closing price of every share on one day."""
    name = f"BhavCopy_NSE_CM_0_0_0_{day:%Y%m%d}_F_0000.csv.zip"
    path = os.path.join("nse", name)
    if not os.path.exists(path):  # download it once and keep it
        request = urllib.request.Request(SITE + name, headers={"User-Agent": "Mozilla/5.0"})
        content = urllib.request.urlopen(request, timeout=30).read()
        with open(path, "wb") as f:
            f.write(content)
    df = pd.read_csv(path, compression="zip")
    df = df[df["SctySrs"].str.strip() == "EQ"]  # EQ = ordinary shares
    return pd.DataFrame({"symbol": df["TckrSymb"].str.strip() + ".NS", "nse": df["ClsPric"]})


def compare():
    os.makedirs("nse", exist_ok=True)
    ours = pd.read_sql(
        text("""SELECT symbol, date, close::float AS ours FROM daily_prices
                WHERE symbol <> :i AND date IN (SELECT DISTINCT date FROM daily_prices
                    WHERE date < (NOW() AT TIME ZONE 'Asia/Kolkata')::date
                    ORDER BY date DESC LIMIT :n)"""),
        engine, params={"i": INDEX, "n": DAYS})
    parts = []
    for day, rows in ours.groupby("date"):
        try:
            parts.append(rows.merge(nse_prices(day), on="symbol"))
            print("Compared", day)
        except Exception as error:
            print("Skipped", day, "-", error)
    if not parts:
        print("No NSE files could be read")
        return
    table = pd.concat(parts)
    table["difference_%"] = ((table["ours"] / table["nse"] - 1) * 100).round(3)
    table.to_csv("nse/comparison.csv", index=False)

    gap = table["difference_%"].abs()
    print(f"\nPrices compared: {len(table)}")
    print(f"Matching within {CLOSE}%: {(gap <= CLOSE).mean() * 100:.1f}%")
    print(f"Average difference: {gap.mean():.3f}%")
    print("\nBiggest differences:")
    print(table.sort_values("difference_%", key=abs, ascending=False).head(5).to_string(index=False))


if __name__ == "__main__":
    compare()