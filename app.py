from flask import Flask, jsonify, request, send_from_directory
from database import init_db, get_conn

app = Flask(__name__, static_folder="static", static_url_path="")


@app.route("/")
def index():
    return send_from_directory("static", "index.html")


# ── Categories ─────────────────────────────────────────────────────────────────

@app.route("/api/categories", methods=["GET"])
def list_categories():
    conn = get_conn()
    rows = conn.execute("SELECT * FROM categories ORDER BY type, name").fetchall()
    conn.close()
    return jsonify([dict(r) for r in rows])


@app.route("/api/categories", methods=["POST"])
def add_category():
    data = request.get_json()
    name = (data.get("name") or "").strip()
    typ  = data.get("type")

    if not name:
        return jsonify({"error": "Name is required"}), 400
    if typ not in ("income", "expense"):
        return jsonify({"error": "Type must be income or expense"}), 400

    conn = get_conn()
    try:
        cur = conn.execute(
            "INSERT INTO categories (name, type, is_default) VALUES (?, ?, 0)",
            (name, typ),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM categories WHERE id = ?", (cur.lastrowid,)).fetchone()
        conn.close()
        return jsonify(dict(row)), 201
    except Exception:
        conn.close()
        return jsonify({"error": "Category name already exists"}), 409


@app.route("/api/categories/<int:cat_id>", methods=["DELETE"])
def delete_category(cat_id):
    conn = get_conn()

    row = conn.execute("SELECT * FROM categories WHERE id = ?", (cat_id,)).fetchone()
    if not row:
        conn.close()
        return jsonify({"error": "Category not found"}), 404
    if row["is_default"]:
        conn.close()
        return jsonify({"error": "Cannot delete a default category"}), 403

    in_use = conn.execute(
        "SELECT 1 FROM transactions WHERE category_id = ? LIMIT 1", (cat_id,)
    ).fetchone()
    if in_use:
        conn.close()
        return jsonify({"error": "Category is used by existing transactions"}), 409

    conn.execute("DELETE FROM categories WHERE id = ?", (cat_id,))
    conn.commit()
    conn.close()
    return jsonify({"deleted": cat_id})


# ── Transactions ───────────────────────────────────────────────────────────────

@app.route("/api/transactions", methods=["GET"])
def list_transactions():
    conn = get_conn()
    rows = conn.execute("""
        SELECT t.id, t.type, t.amount, t.date, t.note,
               c.name AS category, t.category_id
        FROM transactions t
        JOIN categories c ON c.id = t.category_id
        ORDER BY t.date DESC, t.created_at DESC
    """).fetchall()
    conn.close()
    return jsonify([dict(r) for r in rows])


@app.route("/api/transactions", methods=["POST"])
def add_transaction():
    data   = request.get_json()
    typ    = data.get("type")
    amount = data.get("amount")
    cat_id = data.get("category_id")
    date   = (data.get("date") or "").strip()
    note   = (data.get("note") or "").strip() or None

    if typ not in ("income", "expense"):
        return jsonify({"error": "Type must be income or expense"}), 400
    if not amount or float(amount) <= 0:
        return jsonify({"error": "Amount must be a positive number"}), 400
    if not cat_id:
        return jsonify({"error": "Category is required"}), 400
    if not date:
        return jsonify({"error": "Date is required"}), 400

    from datetime import datetime
    conn = get_conn()

    cat = conn.execute("SELECT * FROM categories WHERE id = ?", (cat_id,)).fetchone()
    if not cat:
        conn.close()
        return jsonify({"error": "Category not found"}), 404
    if cat["type"] != typ:
        conn.close()
        return jsonify({"error": f"Category is for {cat['type']}, not {typ}"}), 400

    cur = conn.execute(
        "INSERT INTO transactions (type, amount, category_id, date, note, created_at) VALUES (?,?,?,?,?,?)",
        (typ, float(amount), cat_id, date, note, datetime.utcnow().isoformat()),
    )
    conn.commit()
    row = conn.execute("""
        SELECT t.id, t.type, t.amount, t.date, t.note, c.name AS category, t.category_id
        FROM transactions t JOIN categories c ON c.id = t.category_id
        WHERE t.id = ?
    """, (cur.lastrowid,)).fetchone()
    conn.close()
    return jsonify(dict(row)), 201


@app.route("/api/transactions/<int:txn_id>", methods=["DELETE"])
def delete_transaction(txn_id):
    conn = get_conn()
    row = conn.execute("SELECT id FROM transactions WHERE id = ?", (txn_id,)).fetchone()
    if not row:
        conn.close()
        return jsonify({"error": "Transaction not found"}), 404
    conn.execute("DELETE FROM transactions WHERE id = ?", (txn_id,))
    conn.commit()
    conn.close()
    return jsonify({"deleted": txn_id})


# ── Summary ────────────────────────────────────────────────────────────────────

@app.route("/api/summary", methods=["GET"])
def get_summary():
    month = request.args.get("month")  # expects YYYY-MM
    if not month:
        from datetime import date
        month = date.today().strftime("%Y-%m")

    prefix = month + "-%"
    conn   = get_conn()

    income = conn.execute(
        "SELECT COALESCE(SUM(amount),0) FROM transactions WHERE type='income' AND date LIKE ?",
        (prefix,)
    ).fetchone()[0]

    expenses = conn.execute(
        "SELECT COALESCE(SUM(amount),0) FROM transactions WHERE type='expense' AND date LIKE ?",
        (prefix,)
    ).fetchone()[0]

    breakdown = conn.execute("""
        SELECT c.name, SUM(t.amount) AS total
        FROM transactions t
        JOIN categories c ON c.id = t.category_id
        WHERE t.type='expense' AND t.date LIKE ?
        GROUP BY c.name
        ORDER BY total DESC
    """, (prefix,)).fetchall()

    budget_row = conn.execute("SELECT amount FROM budget WHERE id=1").fetchone()
    budget     = budget_row["amount"] if budget_row else 0

    conn.close()

    remaining = budget - expenses
    if budget == 0:
        status = "no_budget"
    elif expenses >= budget:
        status = "over"
    elif expenses >= budget * 0.8:
        status = "warning"
    else:
        status = "ok"

    return jsonify({
        "month":     month,
        "income":    round(income, 2),
        "expenses":  round(expenses, 2),
        "balance":   round(income - expenses, 2),
        "budget":    round(budget, 2),
        "remaining": round(remaining, 2),
        "status":    status,
        "breakdown": [{"category": r["name"], "total": round(r["total"], 2)} for r in breakdown],
    })


# ── Budget ─────────────────────────────────────────────────────────────────────

@app.route("/api/budget", methods=["GET"])
def get_budget():
    conn = get_conn()
    row  = conn.execute("SELECT * FROM budget WHERE id=1").fetchone()
    conn.close()
    return jsonify(dict(row))


@app.route("/api/budget", methods=["PUT"])
def set_budget():
    data   = request.get_json()
    amount = data.get("amount")

    if amount is None or float(amount) < 0:
        return jsonify({"error": "Amount must be 0 or more"}), 400

    from datetime import datetime
    conn = get_conn()
    conn.execute(
        "UPDATE budget SET amount=?, updated_at=? WHERE id=1",
        (float(amount), datetime.utcnow().isoformat()),
    )
    conn.commit()
    row = conn.execute("SELECT * FROM budget WHERE id=1").fetchone()
    conn.close()
    return jsonify(dict(row))


if __name__ == "__main__":
    init_db()
    print("Database ready. Starting server at http://localhost:5000")
    app.run(debug=True)
