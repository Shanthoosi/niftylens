from sqlalchemy import text

from db import engine
from stocks import STOCKS

LAST_DAYS = text("""
    SELECT date, symbol FROM daily_prices
    WHERE date IN (SELECT DISTINCT date FROM daily_prices ORDER BY date DESC LIMIT 5)
""")


def find_missing(rows, symbols):
    """rows = (date, symbol) pairs. Returns one message for each day with a gap."""
    days = {}
    for date, symbol in rows:
        days.setdefault(date, set()).add(symbol)
    messages = []
    for date in sorted(days, reverse=True):
        missing = [s for s in symbols if s not in days[date]]
        if missing:
            messages.append(f"{date} has no price for {', '.join(missing)}")
    return messages


def check():
    """Check the last 5 market days and save the result of this run."""
    with engine.begin() as conn:
        rows = [tuple(r) for r in conn.execute(LAST_DAYS)]
        problems = find_missing(rows, [s[0] for s in STOCKS])
        status = "Warning" if problems else "Success"
        message = "; ".join(problems) or "All checks passed"
        conn.execute(
            text("""INSERT INTO pipeline_runs (status, rows_in_db, latest_date, message)
                    SELECT :s, COUNT(*), MAX(date), :m FROM daily_prices"""),
            {"s": status, "m": message},
        )
    return status, message