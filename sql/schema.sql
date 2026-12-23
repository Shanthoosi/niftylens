CREATE TABLE IF NOT EXISTS stocks (
    symbol TEXT PRIMARY KEY,
    name   TEXT NOT NULL,
    sector TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS daily_prices (
    symbol TEXT REFERENCES stocks(symbol),
    date   DATE,
    open   NUMERIC(12,2) NOT NULL,
    high   NUMERIC(12,2) NOT NULL,
    low    NUMERIC(12,2) NOT NULL,
    close  NUMERIC(12,2) NOT NULL CHECK (close > 0),
    volume BIGINT,
    PRIMARY KEY (symbol, date)
);

CREATE TABLE IF NOT EXISTS pipeline_runs (
    run_id      SERIAL PRIMARY KEY,
    run_time    TIMESTAMPTZ DEFAULT NOW(),
    status      TEXT,
    rows_in_db  BIGINT,
    latest_date DATE,
    message     TEXT
);