// ── State ────────────────────────────────────────────────────────────────────
let categories = [];

// ── Bootstrap ─────────────────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("txn-date").value     = today();
  document.getElementById("month-picker").value = today().slice(0, 7);
  loadCategories();
  loadTransactions();
  loadSummary();
  loadBudgetInput();
});

function today() {
  return new Date().toISOString().slice(0, 10);
}

// ── Categories ─────────────────────────────────────────────────────────────────
async function loadCategories() {
  const res = await fetch("/api/categories");
  categories = await res.json();
  renderCategories();
}

function renderCategories() {
  const expenseList = document.getElementById("list-expense-categories");
  const incomeList  = document.getElementById("list-income-categories");

  expenseList.innerHTML = "";
  incomeList.innerHTML  = "";

  filterCategoriesByType();

  for (const cat of categories) {
    const li = document.createElement("li");
    li.innerHTML = `
      <span>
        ${cat.name}
        ${cat.is_default ? '<span class="default-badge">default</span>' : ""}
      </span>
      ${!cat.is_default
        ? `<button class="danger" onclick="deleteCategory(${cat.id})">✕</button>`
        : ""}
    `;
    (cat.type === "expense" ? expenseList : incomeList).appendChild(li);
  }
}

async function addCategory() {
  const name = document.getElementById("cat-name").value.trim();
  const type = document.getElementById("cat-type").value;
  const err  = document.getElementById("cat-error");
  err.textContent = "";

  if (!name) { err.textContent = "Name is required."; return; }

  const res  = await fetch("/api/categories", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, type }),
  });
  const data = await res.json();

  if (!res.ok) { err.textContent = data.error; return; }

  document.getElementById("cat-name").value = "";
  await loadCategories();
}

// ── Budget ─────────────────────────────────────────────────────────────────────
async function loadBudgetInput() {
  const res  = await fetch("/api/budget");
  const data = await res.json();
  if (data.amount > 0) {
    document.getElementById("budget-input").value = data.amount.toFixed(2);
  }
}

async function saveBudget() {
  const amount = parseFloat(document.getElementById("budget-input").value);
  if (isNaN(amount) || amount < 0) return;

  await fetch("/api/budget", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ amount }),
  });
  await loadSummary();
}

// ── Summary ────────────────────────────────────────────────────────────────────
async function loadSummary() {
  const month = document.getElementById("month-picker").value;
  const res   = await fetch(`/api/summary?month=${month}`);
  const data  = await res.json();
  renderSummary(data);
}

function renderSummary(data) {
  document.getElementById("sum-income").textContent   = `$${data.income.toFixed(2)}`;
  document.getElementById("sum-expenses").textContent = `$${data.expenses.toFixed(2)}`;

  const balEl = document.getElementById("sum-balance");
  balEl.textContent = (data.balance < 0 ? "-" : "") + `$${Math.abs(data.balance).toFixed(2)}`;
  balEl.style.color = data.balance < 0 ? "#c62828" : "#1a237e";

  // Budget strip
  const meta    = document.getElementById("budget-meta");
  const badge   = document.getElementById("budget-status-badge");
  const track   = document.getElementById("budget-bar-track");
  const fill    = document.getElementById("budget-bar-fill");

  if (data.status === "no_budget") {
    meta.textContent     = "No budget set for this month.";
    badge.innerHTML      = "";
    track.style.display  = "none";
  } else {
    const pct = Math.min((data.expenses / data.budget) * 100, 100);
    meta.textContent = `Spent $${data.expenses.toFixed(2)} of $${data.budget.toFixed(2)} budget — ` +
      (data.remaining >= 0 ? `$${data.remaining.toFixed(2)} remaining` : `$${Math.abs(data.remaining).toFixed(2)} over`);

    const labelMap  = { ok: "OK", warning: "Warning", over: "Over Budget" };
    badge.innerHTML = `<span class="status-badge ${data.status}">${labelMap[data.status]}</span>`;

    track.style.display = "block";
    fill.style.width    = `${pct}%`;
    fill.className      = `budget-bar-fill ${data.status === "ok" ? "" : data.status}`;
  }

  const list  = document.getElementById("breakdown-list");
  const empty = document.getElementById("breakdown-empty");
  list.innerHTML = "";

  if (!data.breakdown.length) {
    empty.style.display = "block";
    return;
  }
  empty.style.display = "none";

  for (const item of data.breakdown) {
    const li = document.createElement("li");
    li.innerHTML = `<span>${item.category}</span><strong>$${item.total.toFixed(2)}</strong>`;
    list.appendChild(li);
  }
}

function filterCategoriesByType() {
  const type = document.getElementById("txn-type").value;
  const sel  = document.getElementById("txn-category");
  sel.innerHTML = "";
  for (const cat of categories.filter(c => c.type === type)) {
    const opt = document.createElement("option");
    opt.value       = cat.id;
    opt.textContent = cat.name;
    sel.appendChild(opt);
  }
}

// ── Transactions ───────────────────────────────────────────────────────────────
async function loadTransactions() {
  const res  = await fetch("/api/transactions");
  const txns = await res.json();
  renderTransactions(txns);
}

function renderTransactions(txns) {
  const body  = document.getElementById("txn-body");
  const empty = document.getElementById("txn-empty");
  body.innerHTML = "";

  if (!txns.length) {
    empty.style.display = "block";
    return;
  }
  empty.style.display = "none";

  for (const t of txns) {
    const tr = document.createElement("tr");
    const sign = t.type === "income" ? "+" : "-";
    tr.innerHTML = `
      <td>${t.date}</td>
      <td><span class="badge ${t.type}">${t.type}</span></td>
      <td>${t.category}</td>
      <td class="amount ${t.type}">${sign}$${t.amount.toFixed(2)}</td>
      <td>${t.note || "<span class='muted'>—</span>"}</td>
      <td><button class="danger" onclick="deleteTransaction(${t.id})">✕</button></td>
    `;
    body.appendChild(tr);
  }
}

async function addTransaction() {
  const type        = document.getElementById("txn-type").value;
  const amount      = document.getElementById("txn-amount").value;
  const category_id = document.getElementById("txn-category").value;
  const date        = document.getElementById("txn-date").value;
  const note        = document.getElementById("txn-note").value;
  const err         = document.getElementById("txn-error");
  err.textContent   = "";

  if (!amount || parseFloat(amount) <= 0) { err.textContent = "Enter a valid amount."; return; }
  if (!category_id) { err.textContent = "Select a category."; return; }
  if (!date)        { err.textContent = "Select a date."; return; }

  const res  = await fetch("/api/transactions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type, amount: parseFloat(amount), category_id: parseInt(category_id), date, note }),
  });
  const data = await res.json();

  if (!res.ok) { err.textContent = data.error; return; }

  document.getElementById("txn-amount").value = "";
  document.getElementById("txn-note").value   = "";
  document.getElementById("txn-date").value   = today();
  await loadTransactions();
  await loadSummary();
}

async function deleteTransaction(id) {
  const res = await fetch(`/api/transactions/${id}`, { method: "DELETE" });
  if (res.ok) {
    await loadTransactions();
    await loadSummary();
  }
}

async function deleteCategory(id) {
  const err = document.getElementById("cat-error");
  err.textContent = "";

  const res  = await fetch(`/api/categories/${id}`, { method: "DELETE" });
  const data = await res.json();

  if (!res.ok) { err.textContent = data.error; return; }

  await loadCategories();
}
