from check import check
from clean import clean
from collect import collect
from db import create_tables
from export import export
from store import store

create_tables()
store(clean(collect()))
print(*check(), sep=": ")
export()