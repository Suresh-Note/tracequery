"""Persistent accounts and expiring sessions. Only token digests are stored."""
import hashlib
import secrets
import sqlite3
import time
from contextlib import closing


def database(folder):
    return sqlite3.connect(folder / "accounts.sqlite3", timeout=5)


def initialize(folder):
    with closing(database(folder)) as db, db:
        db.executescript("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, password_hash BLOB NOT NULL
            );
            CREATE TABLE IF NOT EXISTS sessions (
                digest TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
                expires INTEGER NOT NULL
            );
        """)


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def new_session(db, user_id):
    token = secrets.token_urlsafe(32)
    now = int(time.time())
    db.execute("DELETE FROM sessions WHERE expires <= ?", (now,))
    db.execute("INSERT INTO sessions VALUES (?, ?, ?)", (digest(token), user_id, now + 3600))
    return token


def register(folder, email, password_hash):
    with closing(database(folder)) as db, db:
        user_id = db.execute("INSERT INTO users(email,password_hash) VALUES (?,?)",
                             (email, password_hash)).lastrowid
        return new_session(db, user_id)


def credentials(folder, email):
    with closing(database(folder)) as db:
        return db.execute("SELECT id,password_hash FROM users WHERE email=?", (email,)).fetchone()


def has_accounts(folder):
    with closing(database(folder)) as db:
        return db.execute("SELECT 1 FROM users LIMIT 1").fetchone() is not None


def login(folder, user_id):
    with closing(database(folder)) as db, db:
        return new_session(db, user_id)


def account(folder, token):
    with closing(database(folder)) as db:
        return db.execute("""
            SELECT u.id,u.email FROM users u JOIN sessions s ON u.id=s.user_id
            WHERE s.digest=? AND s.expires>?
        """, (digest(token), int(time.time()))).fetchone()


def revoke(folder, token):
    with closing(database(folder)) as db, db:
        db.execute("DELETE FROM sessions WHERE digest=?", (digest(token),))
