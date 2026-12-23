from sqlalchemy import text

from db import engine

SAVE = text("""
    INSERT INTO daily_prices (symbol, date, open, high, low, close, volume)
    VALUES (:symbol, :date, :open, :high, :low, :close, :volume)
    ON CONFLICT (symbol, date) DO UPDATE SET
        open = EXCLUDED.open, high = EXCLUDED.high, low = EXCLUDED.low,
        close = EXCLUDED.close, volume = EXCLUDED.volume
""")


def store(df):
    """Add new days and update old ones. Nothing is ever deleted."""
    with engine.begin() as conn:
        conn.execute(SAVE, df.to_dict("records"))