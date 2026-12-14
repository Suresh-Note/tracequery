"""Owner-maintained documentation, stored with the owner's dataset catalog."""
import json
from backend.storage.datasets import connection, require


def context(folder, name):
    with connection(folder) as db:
        db.execute("BEGIN")
        require(db, name)
        fields, = db.execute("SELECT fields FROM catalog WHERE name=?", (name,)).fetchone()
        notes = db.execute("SELECT kind,term,description FROM documentation WHERE dataset=? ORDER BY term",
                           (name,)).fetchall()
    return json.loads(fields), [dict(zip(("kind","term","description"), row)) for row in notes]


def save(folder, name, kind, term, description):
    with connection(folder) as db:
        db.execute("BEGIN IMMEDIATE")
        require(db, name)
        db.execute("""INSERT INTO documentation VALUES (?, ?, ?, ?)
                      ON CONFLICT(dataset, kind, term) DO UPDATE SET description=excluded.description""",
                   (name, kind, term.casefold(), description))
