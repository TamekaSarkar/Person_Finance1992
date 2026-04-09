# Personal Finance App — Requirements Document

**Version:** 1.0  
**Date:** 2026-04-09  
**Platform:** Web Browser  
**Database:** SQLite  

---

## 1. Overview

A simple, browser-based personal finance tracker to log income/expenses, organize by category, view a monthly summary, and set a spending budget. No login, no cloud sync — runs locally.

---

## 2. Tech Stack

| Layer     | Technology                        |
|-----------|-----------------------------------|
| Frontend  | Plain HTML + CSS + Vanilla JS     |
| Backend   | Python (Flask)                    |
| Database  | SQLite (via Python `sqlite3`)     |

No frontend framework — keeps it fast to build and easy to understand.

---

## 3. Features (In Scope)

### 3.1 Transactions
- Add a new transaction with:
  - Type: Income or Expense
  - Amount (number, required)
  - Category (select from list, required)
  - Date (date picker, defaults to today)
  - Note (text, optional)
- View all transactions in a table (newest first)
- Delete a transaction

### 3.2 Categories
- Predefined defaults:
  - Expense: Food, Rent, Transport, Utilities, Health, Entertainment, Shopping, Other
  - Income: Salary, Freelance, Gift, Other
- User can add a custom category (name + type: income/expense)
- User can delete a custom category (only if no transactions use it)

### 3.3 Dashboard / Monthly Summary
- Shown at top of the page
- Current month filter (default), switchable by month/year
- Displays:
  - Total Income
  - Total Expenses
  - Net Balance (Income − Expenses)
  - Expense breakdown by category (simple text list with amounts)

### 3.4 Budget
- User sets one monthly expense budget (a single dollar amount)
- Dashboard shows:
  - Budget amount
  - Amount spent so far this month
  - Remaining budget
  - Simple status: OK / Warning (>80%) / Over Budget

---

## 4. Out of Scope

- User authentication / multi-user support
- Bank import / CSV import
- Recurring/scheduled transactions
- Charts or graphs
- Mobile responsiveness (desktop browser only)
- Edit transaction (delete + re-add is sufficient)
- Per-category budgets

---

## 5. Data Model

### `transactions` table
| Column      | Type    | Notes                        |
|-------------|---------|------------------------------|
| id          | INTEGER | Primary key, autoincrement   |
| type        | TEXT    | 'income' or 'expense'        |
| amount      | REAL    | Positive number              |
| category_id | INTEGER | Foreign key → categories.id  |
| date        | TEXT    | ISO format: YYYY-MM-DD       |
| note        | TEXT    | Optional, nullable           |
| created_at  | TEXT    | ISO datetime, auto-set       |

### `categories` table
| Column    | Type    | Notes                                   |
|-----------|---------|-----------------------------------------|
| id        | INTEGER | Primary key, autoincrement              |
| name      | TEXT    | Unique                                  |
| type      | TEXT    | 'income' or 'expense'                   |
| is_default| INTEGER | 1 = predefined, 0 = user-created        |

### `budget` table
| Column  | Type  | Notes                              |
|---------|-------|------------------------------------|
| id      | INTEGER | Always 1 row                     |
| amount  | REAL    | Monthly expense budget             |
| updated_at | TEXT | ISO datetime                    |

---

## 6. API Endpoints (Flask)

| Method | Endpoint                  | Description                        |
|--------|---------------------------|------------------------------------|
| GET    | /api/transactions         | List all transactions               |
| POST   | /api/transactions         | Add a transaction                   |
| DELETE | /api/transactions/:id     | Delete a transaction                |
| GET    | /api/categories           | List all categories                 |
| POST   | /api/categories           | Add a custom category               |
| DELETE | /api/categories/:id       | Delete a custom category            |
| GET    | /api/summary?month=YYYY-MM| Get monthly summary + budget status |
| GET    | /api/budget               | Get current budget                  |
| PUT    | /api/budget               | Set/update budget                   |

---

## 7. UI Layout (Single Page)

```
+---------------------------------------------+
|  Personal Finance Tracker                    |
+---------------------------------------------+
|  [Month Selector]                            |
|                                              |
|  SUMMARY                                     |
|  Income: $X   Expenses: $X   Balance: $X     |
|  Budget: $X   Spent: $X   Remaining: $X      |
|  Status: OK / Warning / Over Budget          |
|                                              |
|  Category Breakdown:                         |
|  Food: $X   Rent: $X   ...                   |
+---------------------------------------------+
|  ADD TRANSACTION          |  MANAGE          |
|  Type: [Income|Expense]   |  [Set Budget]    |
|  Amount: [____]           |  [Add Category]  |
|  Category: [dropdown]     |                  |
|  Date: [date]             |                  |
|  Note: [____]             |                  |
|  [Add]                    |                  |
+---------------------------------------------+
|  TRANSACTIONS (table)                        |
|  Date | Type | Category | Amount | Note | X  |
|  ...                                         |
+---------------------------------------------+
```

---

## 8. File Structure

```
c:/Person-Finance/
├── app.py              # Flask app + all routes
├── database.py         # DB init + helper functions
├── finance.db          # SQLite database (auto-created)
├── requirements.txt    # Python dependencies
└── static/
    ├── index.html      # Single page UI
    ├── style.css       # Basic styling
    └── app.js          # Frontend logic (fetch API calls)
```

---

## 9. Setup & Run

```bash
pip install flask
python app.py
# Open http://localhost:5000
```
