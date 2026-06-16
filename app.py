from flask import Flask, request, jsonify, send_from_directory
import sqlite3, csv, io, os
from datetime import datetime, date
from contextlib import contextmanager

app = Flask(__name__, static_folder='static', template_folder='templates')
DB = 'expenses.db'

@contextmanager
def get_db():
    conn = sqlite3.connect(DB)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()

def init_db():
    with get_db() as conn:
        conn.executescript('''
            CREATE TABLE IF NOT EXISTS expenses (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                amount REAL NOT NULL,
                category TEXT NOT NULL,
                tags TEXT DEFAULT '',
                date TEXT NOT NULL,
                note TEXT DEFAULT '',
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS budgets (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                category TEXT NOT NULL UNIQUE,
                monthly_limit REAL NOT NULL,
                month TEXT NOT NULL
            );
        ''')

init_db()

@app.route('/')
def index():
    return send_from_directory('templates', 'index.html')

@app.route('/api/expenses', methods=['GET'])
def get_expenses():
    month = request.args.get('month', date.today().strftime('%Y-%m'))
    category = request.args.get('category', '')
    with get_db() as conn:
        query = "SELECT * FROM expenses WHERE strftime('%Y-%m', date) = ?"
        params = [month]
        if category:
            query += " AND category = ?"
            params.append(category)
        query += " ORDER BY date DESC, id DESC"
        rows = conn.execute(query, params).fetchall()
        return jsonify([dict(r) for r in rows])

@app.route('/api/expenses', methods=['POST'])
def add_expense():
    d = request.json
    with get_db() as conn:
        cur = conn.execute(
            "INSERT INTO expenses (title, amount, category, tags, date, note) VALUES (?,?,?,?,?,?)",
            (d['title'], float(d['amount']), d['category'], d.get('tags',''), d['date'], d.get('note',''))
        )
        row = conn.execute("SELECT * FROM expenses WHERE id=?", (cur.lastrowid,)).fetchone()
        return jsonify(dict(row)), 201

@app.route('/api/expenses/<int:eid>', methods=['PUT'])
def update_expense(eid):
    d = request.json
    with get_db() as conn:
        conn.execute(
            "UPDATE expenses SET title=?, amount=?, category=?, tags=?, date=?, note=? WHERE id=?",
            (d['title'], float(d['amount']), d['category'], d.get('tags',''), d['date'], d.get('note',''), eid)
        )
        row = conn.execute("SELECT * FROM expenses WHERE id=?", (eid,)).fetchone()
        return jsonify(dict(row))

@app.route('/api/expenses/<int:eid>', methods=['DELETE'])
def delete_expense(eid):
    with get_db() as conn:
        conn.execute("DELETE FROM expenses WHERE id=?", (eid,))
        return jsonify({'deleted': eid})

@app.route('/api/summary', methods=['GET'])
def get_summary():
    month = request.args.get('month', date.today().strftime('%Y-%m'))
    with get_db() as conn:
        rows = conn.execute(
            "SELECT category, SUM(amount) as total, COUNT(*) as count FROM expenses "
            "WHERE strftime('%Y-%m', date)=? GROUP BY category ORDER BY total DESC", [month]
        ).fetchall()
        budgets = conn.execute(
            "SELECT category, monthly_limit FROM budgets WHERE month=?", [month]
        ).fetchall()
        budget_map = {b['category']: b['monthly_limit'] for b in budgets}
        total = sum(r['total'] for r in rows)
        return jsonify({
            'total': total,
            'by_category': [{'category': r['category'], 'total': r['total'],
                             'count': r['count'], 'budget': budget_map.get(r['category'])} for r in rows]
        })

@app.route('/api/trend', methods=['GET'])
def get_trend():
    with get_db() as conn:
        rows = conn.execute(
            "SELECT strftime('%Y-%m', date) as month, SUM(amount) as total "
            "FROM expenses GROUP BY month ORDER BY month DESC LIMIT 6"
        ).fetchall()
        return jsonify([dict(r) for r in reversed(rows)])

@app.route('/api/budgets', methods=['GET'])
def get_budgets():
    month = request.args.get('month', date.today().strftime('%Y-%m'))
    with get_db() as conn:
        rows = conn.execute("SELECT * FROM budgets WHERE month=?", [month]).fetchall()
        return jsonify([dict(r) for r in rows])

@app.route('/api/budgets', methods=['POST'])
def set_budget():
    d = request.json
    month = d.get('month', date.today().strftime('%Y-%m'))
    with get_db() as conn:
        conn.execute(
            "INSERT INTO budgets (category, monthly_limit, month) VALUES (?,?,?) "
            "ON CONFLICT(category) DO UPDATE SET monthly_limit=?, month=?",
            (d['category'], float(d['limit']), month, float(d['limit']), month)
        )
        return jsonify({'ok': True})

@app.route('/api/export', methods=['GET'])
def export_csv():
    month = request.args.get('month', date.today().strftime('%Y-%m'))
    with get_db() as conn:
        rows = conn.execute(
            "SELECT date, title, category, tags, amount, note FROM expenses "
            "WHERE strftime('%Y-%m', date)=? ORDER BY date", [month]
        ).fetchall()
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(['Date', 'Title', 'Category', 'Tags', 'Amount', 'Note'])
    writer.writerows([tuple(r) for r in rows])
    from flask import Response
    return Response(
        output.getvalue(),
        mimetype='text/csv',
        headers={'Content-Disposition': f'attachment; filename=expenses_{month}.csv'}
    )

@app.route('/api/categories', methods=['GET'])
def get_categories():
    with get_db() as conn:
        rows = conn.execute("SELECT DISTINCT category FROM expenses ORDER BY category").fetchall()
        cats = [r['category'] for r in rows]
        defaults = ['Food & Drink','Transport','Shopping','Health','Entertainment','Housing','Education','Travel','Other']
        for c in defaults:
            if c not in cats:
                cats.append(c)
        return jsonify(sorted(cats))

if __name__ == '__main__':
    app.run(debug=True, port=5000)
