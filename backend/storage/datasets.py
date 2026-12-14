"""Publish records and their catalog entry together in one SQLite transaction."""
import json
import sqlite3
from contextlib import contextmanager

from fastapi import HTTPException


@contextmanager
def connection(folder):
    db = sqlite3.connect(folder / "datasets.sqlite3", timeout=15)
    try:
        db.execute("""CREATE TABLE IF NOT EXISTS catalog
                     (name TEXT PRIMARY KEY, row_count INTEGER NOT NULL, fields TEXT NOT NULL)""")
        db.execute("""CREATE TABLE IF NOT EXISTS documentation
                     (dataset TEXT, kind TEXT, term TEXT, description TEXT NOT NULL,
                      PRIMARY KEY(dataset, kind, term))""")
        with db:
            yield db
    finally:
        db.close()


def quoted(name):
    return '"' + name.replace('"', '""') + '"'


def table(name):
    return quoted("dataset_" + name)


def publish(folder, name, columns, kinds, rows, *, note=None):
    types = {"text": "TEXT", "date": "TEXT", "integer": "INTEGER", "number": "REAL"}
    definition = ", ".join(f"{quoted(c)} {types[k]}" for c,k in zip(columns,kinds))
    placeholders = ", ".join("?" for _ in columns)
    with connection(folder) as db:
        db.execute("BEGIN IMMEDIATE")
        db.execute("DELETE FROM documentation WHERE dataset=?", (name,))
        if note:
            db.execute("INSERT INTO documentation VALUES (?, ?, ?, ?)", (name, *note))
        db.execute(f"DROP TABLE IF EXISTS {table(name)}")
        db.execute(f"CREATE TABLE {table(name)} ({definition})")
        db.executemany(f"INSERT INTO {table(name)} VALUES ({placeholders})", rows)
        db.execute("INSERT OR REPLACE INTO catalog VALUES (?, ?, ?)",
                   (name, len(rows), json.dumps(dict(zip(columns,kinds)))))


def datasets(folder):
    with connection(folder) as db:
        return [{"table_name": name, "row_count": n, "column_types": json.loads(fields)}
                for name,n,fields in db.execute("SELECT * FROM catalog ORDER BY name")]


def require(db, name):
    if not db.execute("SELECT 1 FROM catalog WHERE name=?", (name,)).fetchone():
        raise HTTPException(404, "Dataset not found.")


def preview(folder, name, offset):
    with connection(folder) as db:
        db.execute("BEGIN")
        require(db, name)
        cursor = db.execute(f"SELECT * FROM {table(name)} LIMIT 26 OFFSET ?", (offset,))
        rows = cursor.fetchall()
        return {"columns": [c[0] for c in cursor.description], "rows": rows[:25],
                "has_more": len(rows) > 25}


def delete(folder, name):
    with connection(folder) as db:
        db.execute("BEGIN IMMEDIATE")
        require(db, name)
        db.execute("DELETE FROM documentation WHERE dataset=?", (name,))
        db.execute(f"DROP TABLE {table(name)}")
        db.execute("DELETE FROM catalog WHERE name=?", (name,))
