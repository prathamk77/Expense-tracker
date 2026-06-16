const COLORS = ['#c8a96e','#5dbe8a','#6ba0e0','#e06b6b','#a78de0','#e0a84a','#6bc9c4','#e07aa0','#9db05f'];

let state = {
  month: new Date().toISOString().slice(0,7),
  expenses: [],
  summary: null,
  budgets: [],
  categories: [],
  editId: null,
  donutChart: null,
  trendChart: null,
  barChart: null
};

// --- INIT ---
document.addEventListener('DOMContentLoaded', async () => {
  const m = document.getElementById('globalMonth');
  m.value = state.month;
  m.addEventListener('change', e => { state.month = e.target.value; loadAll(); });

  document.querySelectorAll('.nav-item').forEach(el => {
    el.addEventListener('click', e => {
      e.preventDefault();
      switchView(el.dataset.view);
    });
  });

  document.querySelectorAll('[data-view]').forEach(el => {
    if (!el.classList.contains('nav-item')) {
      el.addEventListener('click', e => { e.preventDefault(); switchView(el.dataset.view); });
    }
  });

  document.getElementById('openAddModal').addEventListener('click', () => openModal());
  document.getElementById('openAddModal2').addEventListener('click', () => openModal());
  document.getElementById('closeModal').addEventListener('click', closeModal);
  document.getElementById('cancelModal').addEventListener('click', closeModal);
  document.getElementById('saveExpense').addEventListener('click', saveExpense);
  document.getElementById('exportBtn').addEventListener('click', exportCSV);
  document.getElementById('saveBudget').addEventListener('click', saveBudget);
  document.getElementById('filterCategory').addEventListener('change', renderExpensesView);
  document.getElementById('filterSearch').addEventListener('input', renderExpensesView);
  document.getElementById('modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });

  await loadCategories();
  await loadAll();
});

function switchView(view) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.getElementById('view-' + view).classList.add('active');
  document.querySelector(`[data-view="${view}"]`).classList.add('active');
  if (view === 'analytics') renderAnalytics();
  if (view === 'budgets') renderBudgets();
}

async function loadAll() {
  await Promise.all([loadExpenses(), loadSummary(), loadBudgets()]);
  renderDashboard();
  renderExpensesView();
}

async function loadExpenses() {
  const r = await fetch(`/api/expenses?month=${state.month}`);
  state.expenses = await r.json();
}

async function loadSummary() {
  const r = await fetch(`/api/summary?month=${state.month}`);
  state.summary = await r.json();
}

async function loadBudgets() {
  const r = await fetch(`/api/budgets?month=${state.month}`);
  state.budgets = await r.json();
}

async function loadCategories() {
  const r = await fetch('/api/categories');
  state.categories = await r.json();
  const selectors = ['fCategory','filterCategory','budgetCategory'];
  selectors.forEach(id => {
    const el = document.getElementById(id);
    const hasAll = id === 'filterCategory';
    el.innerHTML = (hasAll ? '<option value="">All categories</option>' : '') +
      state.categories.map(c => `<option value="${c}">${c}</option>`).join('');
  });
}

// --- DASHBOARD ---
function renderDashboard() {
  const s = state.summary;
  if (!s) return;

  const total = s.total || 0;
  const count = s.by_category.reduce((a,c) => a + c.count, 0);
  const daysInMonth = new Date(state.month + '-01');
  const today = new Date();
  const daysPassed = state.month === today.toISOString().slice(0,7)
    ? today.getDate() : new Date(state.month.slice(0,4), parseInt(state.month.slice(5,7)), 0).getDate();

  document.getElementById('dash-subtitle').textContent = formatMonth(state.month);
  document.getElementById('stat-total').textContent = fmt(total);
  document.getElementById('stat-count').textContent = `${count} transaction${count!==1?'s':''}`;
  document.getElementById('stat-daily').textContent = fmt(daysPassed > 0 ? total / daysPassed : 0);

  const top = s.by_category[0];
  document.getElementById('stat-top-cat').textContent = top ? top.category : '—';
  document.getElementById('stat-top-amount').textContent = top ? fmt(top.total) : '—';

  const budgeted = state.budgets.length;
  const overBudget = state.budgets.filter(b => {
    const cat = s.by_category.find(c => c.category === b.category);
    return cat && cat.total > b.monthly_limit;
  }).length;
  document.getElementById('stat-budget-status').textContent = budgeted ? `${budgeted - overBudget}/${budgeted}` : '—';
  document.getElementById('stat-budget-sub').textContent = budgeted ? `categories on track` : 'no budgets set';

  renderDonutChart();
  renderTrendChart();
  renderRecentList();
}

function renderDonutChart() {
  const cats = state.summary?.by_category || [];
  const ctx = document.getElementById('donutChart').getContext('2d');
  if (state.donutChart) state.donutChart.destroy();
  if (!cats.length) return;

  state.donutChart = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: cats.map(c => c.category),
      datasets: [{
        data: cats.map(c => c.total),
        backgroundColor: cats.map((_,i) => COLORS[i % COLORS.length]),
        borderWidth: 0,
        hoverOffset: 4
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false, cutout: '68%',
      plugins: { legend: { display: false }, tooltip: {
        callbacks: { label: ctx => ` ${ctx.label}: ${fmt(ctx.raw)}` }
      }}
    }
  });

  const legend = document.getElementById('donutLegend');
  legend.innerHTML = cats.map((c,i) =>
    `<span class="legend-item"><span class="legend-dot" style="background:${COLORS[i%COLORS.length]}"></span>${c.category}</span>`
  ).join('');
}

function renderTrendChart() {
  fetch('/api/trend').then(r => r.json()).then(data => {
    const ctx = document.getElementById('trendChart').getContext('2d');
    if (state.trendChart) state.trendChart.destroy();
    if (!data.length) return;

    state.trendChart = new Chart(ctx, {
      type: 'line',
      data: {
        labels: data.map(d => formatMonth(d.month, true)),
        datasets: [{
          label: 'Spending',
          data: data.map(d => d.total),
          borderColor: '#c8a96e',
          backgroundColor: 'rgba(200,169,110,0.08)',
          borderWidth: 2,
          tension: 0.4,
          fill: true,
          pointBackgroundColor: '#c8a96e',
          pointRadius: 4,
          pointHoverRadius: 6
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: {
          callbacks: { label: ctx => ` ${fmt(ctx.raw)}` }
        }},
        scales: {
          x: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#666460', font: { size: 11 } } },
          y: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#666460', font: { size: 11 },
            callback: v => '₹' + (v >= 1000 ? (v/1000).toFixed(1) + 'k' : v) }}
        }
      }
    });
  });
}

function renderRecentList() {
  const list = document.getElementById('recent-list');
  const recent = state.expenses.slice(0, 6);
  if (!recent.length) { list.innerHTML = '<p class="empty-state">No expenses yet this month.</p>'; return; }
  list.innerHTML = recent.map(e => expenseRow(e)).join('');
  attachRowActions(list);
}

// --- EXPENSES VIEW ---
function renderExpensesView() {
  const cat = document.getElementById('filterCategory').value;
  const q = document.getElementById('filterSearch').value.toLowerCase();
  const month = state.month;
  document.getElementById('exp-subtitle').textContent = formatMonth(month) + ' · ' + state.expenses.length + ' entries';

  let filtered = state.expenses.filter(e => {
    if (cat && e.category !== cat) return false;
    if (q && !e.title.toLowerCase().includes(q) && !e.note.toLowerCase().includes(q) && !e.tags.toLowerCase().includes(q)) return false;
    return true;
  });

  const list = document.getElementById('expenses-list');
  const empty = document.getElementById('no-expenses');
  if (!filtered.length) {
    list.innerHTML = '';
    empty.style.display = '';
  } else {
    empty.style.display = 'none';
    list.innerHTML = filtered.map(e => expenseRow(e)).join('');
    attachRowActions(list);
  }
}

function expenseRow(e) {
  const tags = e.tags ? e.tags.split(',').filter(t=>t.trim()).map(t=>`<span class="tag-pill">${t.trim()}</span>`).join('') : '';
  return `<div class="expense-row" data-id="${e.id}">
    <div>
      <div class="exp-title">${escHtml(e.title)}</div>
      ${e.note ? `<div class="exp-note">${escHtml(e.note)}</div>` : ''}
      ${tags ? `<div class="exp-tags" style="margin-top:4px">${tags}</div>` : ''}
    </div>
    <div class="exp-cat"><span class="cat-badge">${escHtml(e.category)}</span></div>
    <div class="exp-date">${formatDate(e.date)}</div>
    <div class="exp-amount">${fmt(e.amount)}</div>
    <div class="exp-actions">
      <button class="action-btn edit" data-id="${e.id}" title="Edit">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
      </button>
      <button class="action-btn del" data-id="${e.id}" title="Delete">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a1 1 0 011-1h4a1 1 0 011 1v2"/></svg>
      </button>
    </div>
  </div>`;
}

function attachRowActions(container) {
  container.querySelectorAll('.action-btn.edit').forEach(btn => {
    btn.addEventListener('click', () => openModal(parseInt(btn.dataset.id)));
  });
  container.querySelectorAll('.action-btn.del').forEach(btn => {
    btn.addEventListener('click', () => deleteExpense(parseInt(btn.dataset.id)));
  });
}

// --- ANALYTICS ---
function renderAnalytics() {
  fetch('/api/trend').then(r => r.json()).then(data => {
    const ctx = document.getElementById('barChart').getContext('2d');
    if (state.barChart) state.barChart.destroy();
    if (!data.length) return;

    state.barChart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: data.map(d => formatMonth(d.month, true)),
        datasets: [{
          label: 'Total Spending',
          data: data.map(d => d.total),
          backgroundColor: data.map((_,i,a) => i === a.length-1 ? '#c8a96e' : 'rgba(200,169,110,0.35)'),
          borderRadius: 6,
          borderSkipped: false
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ` ${fmt(c.raw)}` } } },
        scales: {
          x: { grid: { display: false }, ticks: { color: '#666460', autoSkip: false } },
          y: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#666460',
            callback: v => '₹' + (v >= 1000 ? (v/1000).toFixed(1)+'k' : v) } }
        }
      }
    });
  });

  const s = state.summary;
  if (!s) return;
  const maxTotal = Math.max(...s.by_category.map(c => c.total), 1);

  document.getElementById('cat-breakdown').innerHTML = s.by_category.map((c,i) => `
    <div class="breakdown-item">
      <span class="breakdown-label">${escHtml(c.category)}</span>
      <div class="breakdown-bar-outer"><div class="breakdown-bar-inner" style="width:${(c.total/maxTotal*100).toFixed(1)}%;background:${COLORS[i%COLORS.length]}"></div></div>
      <span class="breakdown-amount">${fmt(c.total)}</span>
    </div>`).join('') || '<p class="empty-state">No data</p>';

  const sorted = [...state.expenses].sort((a,b) => b.amount - a.amount).slice(0, 8);
  const maxAmt = sorted[0]?.amount || 1;
  document.getElementById('top-expenses').innerHTML = sorted.map((e,i) => `
    <div class="breakdown-item">
      <span class="breakdown-label">${escHtml(e.title)}</span>
      <div class="breakdown-bar-outer"><div class="breakdown-bar-inner" style="width:${(e.amount/maxAmt*100).toFixed(1)}%;background:${COLORS[i%COLORS.length]}"></div></div>
      <span class="breakdown-amount">${fmt(e.amount)}</span>
    </div>`).join('') || '<p class="empty-state">No data</p>';
}

// --- BUDGETS ---
function renderBudgets() {
  const s = state.summary;
  const grid = document.getElementById('budget-grid');

  const cats = state.categories;
  const budgetMap = {};
  state.budgets.forEach(b => budgetMap[b.category] = b.monthly_limit);
  const spentMap = {};
  (s?.by_category || []).forEach(c => spentMap[c.category] = c.total);

  const budgeted = cats.filter(c => budgetMap[c]);
  if (!budgeted.length) {
    grid.innerHTML = '<p class="empty-state" style="grid-column:1/-1">No budgets set yet. Add one below.</p>';
    return;
  }

  grid.innerHTML = budgeted.map(cat => {
    const limit = budgetMap[cat];
    const spent = spentMap[cat] || 0;
    const pct = Math.min(spent / limit * 100, 100).toFixed(1);
    const over = spent > limit;
    const warn = !over && pct > 75;
    const barClass = over ? 'over' : warn ? 'warn' : '';
    return `<div class="budget-card">
      <div class="budget-cat">${escHtml(cat)}</div>
      <div class="budget-bar-wrap"><div class="budget-bar ${barClass}" style="width:${pct}%"></div></div>
      <div class="budget-nums">
        <span>${fmt(spent)} spent</span>
        <span style="color:${over?'var(--red)':warn?'var(--amber)':'var(--text3)'}">${fmt(limit)} limit</span>
      </div>
    </div>`;
  }).join('');
}

async function saveBudget() {
  const cat = document.getElementById('budgetCategory').value;
  const lim = parseFloat(document.getElementById('budgetAmount').value);
  if (!cat || !lim || lim <= 0) { toast('Enter a valid category and amount', 'error'); return; }
  await fetch('/api/budgets', {
    method: 'POST',
    headers: {'Content-Type':'application/json'},
    body: JSON.stringify({ category: cat, limit: lim, month: state.month })
  });
  document.getElementById('budgetAmount').value = '';
  await loadBudgets();
  renderBudgets();
  toast('Budget saved');
}

// --- MODAL ---
function openModal(id = null) {
  state.editId = id;
  document.getElementById('modal-title').textContent = id ? 'Edit Expense' : 'Add Expense';
  document.getElementById('editId').value = id || '';

  if (id) {
    const e = state.expenses.find(x => x.id === id);
    if (!e) return;
    document.getElementById('fTitle').value = e.title;
    document.getElementById('fAmount').value = e.amount;
    document.getElementById('fCategory').value = e.category;
    document.getElementById('fDate').value = e.date;
    document.getElementById('fTags').value = e.tags;
    document.getElementById('fNote').value = e.note;
  } else {
    document.getElementById('fTitle').value = '';
    document.getElementById('fAmount').value = '';
    document.getElementById('fDate').value = new Date().toISOString().slice(0,10);
    document.getElementById('fTags').value = '';
    document.getElementById('fNote').value = '';
  }
  document.getElementById('modal').style.display = 'flex';
  setTimeout(() => document.getElementById('fTitle').focus(), 50);
}

function closeModal() {
  document.getElementById('modal').style.display = 'none';
}

async function saveExpense() {
  const title = document.getElementById('fTitle').value.trim();
  const amount = parseFloat(document.getElementById('fAmount').value);
  const category = document.getElementById('fCategory').value;
  const date = document.getElementById('fDate').value;

  if (!title || !amount || !category || !date) { toast('Please fill all required fields', 'error'); return; }
  if (amount <= 0) { toast('Amount must be positive', 'error'); return; }

  const payload = {
    title, amount, category, date,
    tags: document.getElementById('fTags').value.trim(),
    note: document.getElementById('fNote').value.trim()
  };

  const id = state.editId;
  const method = id ? 'PUT' : 'POST';
  const url = id ? `/api/expenses/${id}` : '/api/expenses';

  const r = await fetch(url, { method, headers: {'Content-Type':'application/json'}, body: JSON.stringify(payload) });
  if (!r.ok) { toast('Failed to save', 'error'); return; }

  closeModal();
  await loadAll();
  toast(id ? 'Expense updated' : 'Expense added', 'success');
}

async function deleteExpense(id) {
  if (!confirm('Delete this expense?')) return;
  await fetch(`/api/expenses/${id}`, { method: 'DELETE' });
  await loadAll();
  toast('Expense deleted');
}

function exportCSV() {
  window.location.href = `/api/export?month=${state.month}`;
}

// --- HELPERS ---
function fmt(n) {
  return '₹' + (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

function formatDate(d) {
  return new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function formatMonth(m, short = false) {
  const [y, mo] = m.split('-');
  return new Date(parseInt(y), parseInt(mo)-1, 1).toLocaleDateString('en-IN', {
    month: short ? 'short' : 'long', year: 'numeric'
  });
}

function escHtml(s) {
  return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

let toastTimer;
function toast(msg, type = 'success') {
  let el = document.querySelector('.toast');
  if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.appendChild(el); }
  el.textContent = msg;
  el.className = `toast ${type}`;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
}
