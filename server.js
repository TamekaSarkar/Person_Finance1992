const express    = require("express");
const path       = require("path");
const { initDb, run, all, get } = require("./db");

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "static")));

// ── Categories ──────────────────────────────────────────────────────────────

app.get("/api/categories", (req, res) => {
  res.json(all("SELECT * FROM categories ORDER BY type, name"));
});

app.post("/api/categories", (req, res) => {
  const { name = "", type } = req.body;
  const trimmed = name.trim();

  if (!trimmed)                             return res.status(400).json({ error: "Name is required" });
  if (!["income","expense"].includes(type)) return res.status(400).json({ error: "Type must be income or expense" });

  try {
    const info = run("INSERT INTO categories (name, type, is_default) VALUES (?, ?, 0)", [trimmed, type]);
    res.status(201).json(get("SELECT * FROM categories WHERE id = ?", [info.lastInsertRowid]));
  } catch {
    res.status(409).json({ error: "Category name already exists" });
  }
});

app.delete("/api/categories/:id", (req, res) => {
  const id  = parseInt(req.params.id);
  const row = get("SELECT * FROM categories WHERE id = ?", [id]);

  if (!row)           return res.status(404).json({ error: "Category not found" });
  if (row.is_default) return res.status(403).json({ error: "Cannot delete a default category" });

  const inUse = get("SELECT 1 AS v FROM transactions WHERE category_id = ? LIMIT 1", [id]);
  if (inUse)          return res.status(409).json({ error: "Category is used by existing transactions" });

  run("DELETE FROM categories WHERE id = ?", [id]);
  res.json({ deleted: id });
});

// ── Transactions ────────────────────────────────────────────────────────────

app.get("/api/transactions", (req, res) => {
  res.json(all(`
    SELECT t.id, t.type, t.amount, t.date, t.note,
           c.name AS category, t.category_id
    FROM transactions t
    JOIN categories c ON c.id = t.category_id
    ORDER BY t.date DESC, t.created_at DESC
  `));
});

app.post("/api/transactions", (req, res) => {
  const { type, amount, category_id, date = "", note = "" } = req.body;

  if (!["income","expense"].includes(type)) return res.status(400).json({ error: "Type must be income or expense" });
  if (!amount || parseFloat(amount) <= 0)   return res.status(400).json({ error: "Amount must be a positive number" });
  if (!category_id)                         return res.status(400).json({ error: "Category is required" });
  if (!date.trim())                         return res.status(400).json({ error: "Date is required" });

  const cat = get("SELECT * FROM categories WHERE id = ?", [category_id]);
  if (!cat)             return res.status(404).json({ error: "Category not found" });
  if (cat.type !== type) return res.status(400).json({ error: `Category is for ${cat.type}, not ${type}` });

  const info = run(
    "INSERT INTO transactions (type, amount, category_id, date, note, created_at) VALUES (?,?,?,?,?,?)",
    [type, parseFloat(amount), category_id, date.trim(), note.trim() || null, new Date().toISOString()]
  );

  res.status(201).json(get(`
    SELECT t.id, t.type, t.amount, t.date, t.note, c.name AS category, t.category_id
    FROM transactions t JOIN categories c ON c.id = t.category_id
    WHERE t.id = ?
  `, [info.lastInsertRowid]));
});

app.delete("/api/transactions/:id", (req, res) => {
  const id = parseInt(req.params.id);
  if (!get("SELECT id FROM transactions WHERE id = ?", [id]))
    return res.status(404).json({ error: "Transaction not found" });

  run("DELETE FROM transactions WHERE id = ?", [id]);
  res.json({ deleted: id });
});

// ── Summary ─────────────────────────────────────────────────────────────────

app.get("/api/summary", (req, res) => {
  const month  = req.query.month || new Date().toISOString().slice(0, 7);
  const prefix = month + "-%";

  const income   = get("SELECT COALESCE(SUM(amount),0) AS v FROM transactions WHERE type='income'  AND date LIKE ?", [prefix]).v;
  const expenses = get("SELECT COALESCE(SUM(amount),0) AS v FROM transactions WHERE type='expense' AND date LIKE ?", [prefix]).v;

  const breakdown = all(`
    SELECT c.name, SUM(t.amount) AS total
    FROM transactions t JOIN categories c ON c.id = t.category_id
    WHERE t.type='expense' AND t.date LIKE ?
    GROUP BY c.name ORDER BY total DESC
  `, [prefix]);

  const budget    = get("SELECT amount FROM budget WHERE id=1").amount;
  const remaining = budget - expenses;

  let status;
  if (budget === 0)                  status = "no_budget";
  else if (expenses >= budget)       status = "over";
  else if (expenses >= budget * 0.8) status = "warning";
  else                               status = "ok";

  res.json({
    month,
    income:    +income.toFixed(2),
    expenses:  +expenses.toFixed(2),
    balance:   +(income - expenses).toFixed(2),
    budget:    +budget.toFixed(2),
    remaining: +remaining.toFixed(2),
    status,
    breakdown: breakdown.map(r => ({ category: r.name, total: +r.total.toFixed(2) })),
  });
});

// ── Budget ──────────────────────────────────────────────────────────────────

app.get("/api/budget", (req, res) => {
  res.json(get("SELECT * FROM budget WHERE id=1"));
});

app.put("/api/budget", (req, res) => {
  const { amount } = req.body;
  if (amount === undefined || parseFloat(amount) < 0)
    return res.status(400).json({ error: "Amount must be 0 or more" });

  run("UPDATE budget SET amount=?, updated_at=? WHERE id=1",
    [parseFloat(amount), new Date().toISOString()]);

  res.json(get("SELECT * FROM budget WHERE id=1"));
});

// ── Start ────────────────────────────────────────────────────────────────────

initDb().then(() => {
  app.listen(5000, () => {
    console.log("Database ready. Starting server at http://localhost:5000");
  });
}).catch(err => {
  console.error("Failed to initialize database:", err);
  process.exit(1);
});
