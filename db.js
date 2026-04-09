const initSqlJs = require("sql.js");
const fs        = require("fs");
const path      = require("path");

const DB_PATH = path.join(__dirname, "finance.db");

let db;

// ── Thin wrapper — mirrors better-sqlite3 API ───────────────────────────────

function save() {
  fs.writeFileSync(DB_PATH, Buffer.from(db.export()));
}

function exec(sql) {
  db.run(sql);
  save();
}

function run(sql, params = []) {
  db.run(sql, params);
  save();
  const rowid = db.exec("SELECT last_insert_rowid()")[0].values[0][0];
  return { lastInsertRowid: rowid };
}

function all(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

function get(sql, params = []) {
  return all(sql, params)[0] || null;
}

// ── Seed data ───────────────────────────────────────────────────────────────

const DEFAULT_CATEGORIES = [
  ["Food", "expense"],
  ["Rent", "expense"],
  ["Transport", "expense"],
  ["Utilities", "expense"],
  ["Health", "expense"],
  ["Entertainment", "expense"],
  ["Shopping", "expense"],
  ["Other Expense", "expense"],
  ["Salary", "income"],
  ["Freelance", "income"],
  ["Gift", "income"],
  ["Other Income", "income"],
];

// ── Init ────────────────────────────────────────────────────────────────────

async function initDb() {
  const SQL = await initSqlJs();

  if (fs.existsSync(DB_PATH)) {
    db = new SQL.Database(fs.readFileSync(DB_PATH));
  } else {
    db = new SQL.Database();
  }

  db.run(`
    CREATE TABLE IF NOT EXISTS categories (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      name       TEXT    NOT NULL UNIQUE,
      type       TEXT    NOT NULL CHECK(type IN ('income','expense')),
      is_default INTEGER NOT NULL DEFAULT 0
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS transactions (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      type        TEXT    NOT NULL CHECK(type IN ('income','expense')),
      amount      REAL    NOT NULL,
      category_id INTEGER NOT NULL REFERENCES categories(id),
      date        TEXT    NOT NULL,
      note        TEXT,
      created_at  TEXT    NOT NULL
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS budget (
      id         INTEGER PRIMARY KEY CHECK(id = 1),
      amount     REAL    NOT NULL DEFAULT 0,
      updated_at TEXT    NOT NULL
    )
  `);

  for (const [name, type] of DEFAULT_CATEGORIES) {
    db.run(
      "INSERT OR IGNORE INTO categories (name, type, is_default) VALUES (?, ?, 1)",
      [name, type]
    );
  }

  db.run(
    "INSERT OR IGNORE INTO budget (id, amount, updated_at) VALUES (1, 0, ?)",
    [new Date().toISOString()]
  );

  save();
}

module.exports = { initDb, exec, run, all, get };
