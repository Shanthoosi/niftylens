import json
from datetime import datetime, timezone

import pandas as pd
from sqlalchemy import text

from db import engine
from experiment import experiment
from stocks import INDEX, STOCKS

PRICES = ["open", "high", "low", "close"]


def export():
    """Write everything the website needs into site/data.json."""
    prices = pd.read_sql(
        text("""SELECT symbol, date, open::float AS open, high::float AS high,
                       low::float AS low, close::float AS close, volume FROM daily_prices"""), engine)
    with engine.connect() as conn:
        runs = conn.execute(text("""SELECT run_time, status, rows_in_db, message
                                    FROM pipeline_runs ORDER BY run_id DESC LIMIT 8""")).all()

    dates = sorted(prices["date"].unique())[-250:]
    items = {}
    for symbol, name, sector in STOCKS:
        table = prices[prices["symbol"] == symbol].set_index("date")[PRICES]
        have = [i for i, d in enumerate(dates) if d in table.index]
        if len(have) < 41:
            print("Not enough days for", name)
            continue
        table = table.reindex(dates).ffill()  # a gap repeats the last known price
        items[symbol] = {
            "symbol": symbol.replace(".NS", ""), "name": name, "sector": sector,
            "last": have[-1], "volume_before": int(prices.loc[(prices["symbol"] == symbol) & (prices["date"] == dates[have[-2]]), "volume"].iloc[0]), "volume": int(prices.loc[(prices["symbol"] == symbol) & (prices["date"] == dates[have[-1]]), "volume"].iloc[0]),
            "prices": [None if pd.isna(r[3]) else list(r) for r in table.values.tolist()],
        }

    data = {
        "updated": datetime.now(timezone.utc).isoformat(timespec="minutes"),
        "status": runs[0].status, "message": runs[0].message,
        "runs": [{"time": r.run_time.isoformat(), "status": r.status,
                  "rows": r.rows_in_db, "message": r.message} for r in runs],
        "dates": [str(d) for d in dates],
        "index": items.pop(INDEX),
        "stocks": sorted(items.values(), key=lambda s: s["name"]),
        "experiment": experiment(),
    }
    with open("site/data.json", "w", encoding="utf-8") as f:
        json.dump(data, f)
    print("Saved site/data.json with", len(data["stocks"]), "stocks")