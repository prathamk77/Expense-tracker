# Ledger — Personal Expense Tracker

A full-stack expense tracker with a sleek dark UI, built with HTML/CSS/JS frontend and a Python (Flask) + SQLite backend.

## Features
- ✅ Add, edit, delete expenses with categories & tags
- 📊 Charts: spending by category (donut), monthly trend (line), history (bar)
- 💰 Monthly budget limits per category with progress bars
- 📥 Export any month's expenses to CSV
- 🔍 Filter by category and search by title/note/tags

## Setup

### 1. Install dependencies
```bash
pip install flask
```
Or with the requirements file:
```bash
pip install -r requirements.txt
```

### 2. Run
```bash
cd expense-tracker
python app.py
```

### 3. Open
Visit **http://localhost:5000** in your browser.

The SQLite database (`expenses.db`) is created automatically on first run.

## Project Structure
```
expense-tracker/
├── app.py                  # Flask backend + SQLite API
├── expenses.db             # Auto-created SQLite database
├── requirements.txt
├── templates/
│   └── index.html          # Single-page app shell
└── static/
    ├── css/style.css       # Dark editorial styles
    └── js/app.js           # Frontend logic + Chart.js
```

## API Endpoints
| Method | Route | Description |
|--------|-------|-------------|
| GET | `/api/expenses?month=YYYY-MM` | List expenses for a month |
| POST | `/api/expenses` | Add new expense |
| PUT | `/api/expenses/:id` | Update expense |
| DELETE | `/api/expenses/:id` | Delete expense |
| GET | `/api/summary?month=YYYY-MM` | Category totals & counts |
| GET | `/api/trend` | Last 6 months totals |
| GET | `/api/budgets?month=YYYY-MM` | Budget limits |
| POST | `/api/budgets` | Set budget limit |
| GET | `/api/export?month=YYYY-MM` | Download CSV |
| GET | `/api/categories` | All known categories |

## Switching to MySQL
Replace the `get_db()` context manager in `app.py` with a MySQL connector (e.g. `mysql-connector-python` or `PyMySQL`), and update the SQL syntax for `ON CONFLICT` → `ON DUPLICATE KEY UPDATE`.
