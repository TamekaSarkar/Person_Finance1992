import sqlite3
from datetime import datetime

DB_PATH = "finance.db"

DEFAULT_CATEGORIES = [
    ("Food", "expense"),
    ("Rent", "expense"),
    ("Transport", "expense"),
    ("Utilities", "expense"),
    ("Health", "expense"),
    ("Entertainment", "expense"),
    ("Shopping", "expense"),
    ("Other Expense", "expense"),
    ("Salary", "income"),
    ("Freelance", "income"),
    ("Gift", "income"),
    ("Other Income", "income"),
]


def get_conn():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    conn = get_conn()
    cur = conn.cursor()

    cur.execute("""
        CREATE TABLE IF NOT EXISTS categories (
            id         INTEGER PRIMARY KEY AUTOINCREMENT,
            name       TEXT    NOT NULL UNIQUE,
            type       TEXT    NOT NULL CHECK(type IN ('income','expense')),
            is_default INTEGER NOT NULL DEFAULT 0
        )
    """)

    cur.execute("""
        CREATE TABLE IF NOT EXISTS transactions (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            type        TEXT    NOT NULL CHECK(type IN ('income','expense')),
            amount      REAL    NOT NULL,
            category_id INTEGER NOT NULL REFERENCES categories(id),
            date        TEXT    NOT NULL,
            note        TEXT,
            created_at  TEXT    NOT NULL
        )
    """)

    cur.execute("""
        CREATE TABLE IF NOT EXISTS budget (
            id         INTEGER PRIMARY KEY CHECK(id = 1),
            amount     REAL    NOT NULL DEFAULT 0,
            updated_at TEXT    NOT NULL
        )
    """)

    # Seed default categories only once
    for name, typ in DEFAULT_CATEGORIES:
        cur.execute(
            "INSERT OR IGNORE INTO categories (name, type, is_default) VALUES (?, ?, 1)",
            (name, typ),
        )

    # Seed default budget row
    cur.execute(
        "INSERT OR IGNORE INTO budget (id, amount, updated_at) VALUES (1, 0, ?)",
        (datetime.utcnow().isoformat(),),
    )

    conn.commit()
    conn.close()
