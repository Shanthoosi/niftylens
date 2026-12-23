import os

from dotenv import load_dotenv
from sqlalchemy import create_engine, text

from stocks import STOCKS

load_dotenv()
url = os.environ["DATABASE_URL"].replace("postgresql://", "postgresql+psycopg://", 1)
engine = create_engine(url)


def create_tables():
    with open("sql/schema.sql") as f:
        schema = f.read()
    with engine.begin() as conn:
        conn.execute(text(schema))
        for symbol, name, sector in STOCKS:
            conn.execute(
                text("""INSERT INTO stocks VALUES (:s, :n, :c)
                        ON CONFLICT (symbol) DO UPDATE SET name = :n, sector = :c"""),
                {"s": symbol, "n": name, "c": sector},
            )


if __name__ == "__main__":
    create_tables()
    print("Tables are ready")