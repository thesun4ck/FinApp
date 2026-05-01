# этот модуль работает с базой данных SQLite

from __future__ import annotations

import os
import sqlite3
import sys
from contextlib import contextmanager
from datetime import datetime
from typing import Any, Iterable, Iterator

# имя файла базы
DB_FILENAME = "finsaas.db"


# эта функция возвращает путь к файлу базы
def get_db_path() -> str:
    # если приложение собрано через PyInstaller — кладём базу рядом с .exe
    if getattr(sys, "frozen", False):
        base = os.path.dirname(sys.executable)
    else:
        # иначе кладём базу рядом с этим файлом
        base = os.path.dirname(os.path.abspath(__file__))
    return os.path.join(base, DB_FILENAME)


# схема всех таблиц
SCHEMA = """
CREATE TABLE IF NOT EXISTS clients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT,
    phone TEXT,
    created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS invoices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_number TEXT UNIQUE,
    client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
    amount REAL,
    description TEXT,
    date TEXT,
    status TEXT DEFAULT 'pending',
    created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT,
    amount REAL,
    category TEXT,
    title TEXT,
    date TEXT,
    created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS reminders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT,
    date TEXT,
    type TEXT,
    done INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT
);
"""


# этот менеджер контекста открывает соединение и сам его коммитит/закрывает
@contextmanager
def get_connection() -> Iterator[sqlite3.Connection]:
    conn = sqlite3.connect(get_db_path())
    # хотим работать со строками как со словарями
    conn.row_factory = sqlite3.Row
    # включаем поддержку внешних ключей
    conn.execute("PRAGMA foreign_keys = ON;")
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


# превращает одну строку в обычный словарь
def _row_to_dict(row: sqlite3.Row | None) -> dict[str, Any] | None:
    return dict(row) if row is not None else None


# превращает все строки в список словарей
def _rows_to_dicts(rows: Iterable[sqlite3.Row]) -> list[dict[str, Any]]:
    return [dict(r) for r in rows]


# создаёт все таблицы и кладёт настройки по умолчанию
def init_db() -> None:
    with get_connection() as conn:
        conn.executescript(SCHEMA)
        # настройки по умолчанию
        defaults = {
            "language": "ru",
            "company_name": "FinSaaS",
            "currency": "€",
        }
        # этот цикл вставляет настройки только если их ещё нет
        for key, value in defaults.items():
            conn.execute(
                "INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)",
                (key, value),
            )


# --- КЛИЕНТЫ ---------------------------------------------------------------

# возвращает всех клиентов вместе с количеством счетов и суммой
def list_clients() -> list[dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT c.id, c.name, c.email, c.phone, c.created_at,
                   COUNT(i.id) AS invoice_count,
                   COALESCE(SUM(i.amount), 0) AS total
            FROM clients c
            LEFT JOIN invoices i ON i.client_id = c.id
            GROUP BY c.id
            ORDER BY c.name COLLATE NOCASE
            """
        ).fetchall()
        return _rows_to_dicts(rows)


# добавляет нового клиента и возвращает его
def insert_client(name: str, email: str | None, phone: str | None) -> dict[str, Any]:
    with get_connection() as conn:
        cur = conn.execute(
            "INSERT INTO clients (name, email, phone) VALUES (?, ?, ?)",
            (name, email, phone),
        )
        client_id = cur.lastrowid
        row = conn.execute(
            "SELECT id, name, email, phone, created_at FROM clients WHERE id = ?",
            (client_id,),
        ).fetchone()
        return _row_to_dict(row) or {}


# удаляет клиента по id
def remove_client(client_id: int) -> int:
    with get_connection() as conn:
        cur = conn.execute("DELETE FROM clients WHERE id = ?", (client_id,))
        return cur.rowcount


# --- СЧЕТА -----------------------------------------------------------------

# возвращает все счета вместе с именем клиента
def list_invoices() -> list[dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT i.id, i.invoice_number, i.client_id, c.name AS client_name,
                   i.amount, i.description, i.date, i.status, i.created_at
            FROM invoices i
            LEFT JOIN clients c ON c.id = i.client_id
            ORDER BY i.created_at DESC, i.id DESC
            """
        ).fetchall()
        return _rows_to_dicts(rows)


# возвращает один счёт по id (вместе с данными клиента)
def get_invoice(invoice_id: int) -> dict[str, Any] | None:
    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT i.id, i.invoice_number, i.client_id, c.name AS client_name,
                   c.email AS client_email, c.phone AS client_phone,
                   i.amount, i.description, i.date, i.status, i.created_at
            FROM invoices i
            LEFT JOIN clients c ON c.id = i.client_id
            WHERE i.id = ?
            """,
            (invoice_id,),
        ).fetchone()
        return _row_to_dict(row)


# эта функция придумывает следующий номер счёта вида INV-2026-001
def _next_invoice_number(conn: sqlite3.Connection) -> str:
    year = datetime.now().year
    prefix = f"INV-{year}-"
    row = conn.execute(
        """
        SELECT invoice_number FROM invoices
        WHERE invoice_number LIKE ?
        ORDER BY id DESC LIMIT 1
        """,
        (prefix + "%",),
    ).fetchone()
    # если уже есть счёт за этот год — берём следующий номер
    if row and row["invoice_number"]:
        try:
            seq = int(str(row["invoice_number"]).rsplit("-", 1)[-1]) + 1
        except ValueError:
            seq = 1
    else:
        seq = 1
    return f"{prefix}{seq:03d}"


# добавляет новый счёт и возвращает его (с именем клиента)
def insert_invoice(
    client_id: int,
    amount: float,
    description: str,
    date: str,
    status: str = "pending",
) -> dict[str, Any]:
    with get_connection() as conn:
        invoice_number = _next_invoice_number(conn)
        cur = conn.execute(
            """
            INSERT INTO invoices (invoice_number, client_id, amount, description, date, status)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (invoice_number, client_id, amount, description, date, status),
        )
        invoice_id = cur.lastrowid
        # читаем созданный счёт через тот же conn чтобы видеть незакоммиченные данные
        row = conn.execute(
            """
            SELECT i.id, i.invoice_number, i.client_id, c.name AS client_name,
                   c.email AS client_email, c.phone AS client_phone,
                   i.amount, i.description, i.date, i.status, i.created_at
            FROM invoices i
            LEFT JOIN clients c ON c.id = i.client_id
            WHERE i.id = ?
            """,
            (invoice_id,),
        ).fetchone()
        return _row_to_dict(row) or {}


# меняет статус счёта (paid / pending / overdue)
def set_invoice_status(invoice_id: int, status: str) -> int:
    with get_connection() as conn:
        cur = conn.execute(
            "UPDATE invoices SET status = ? WHERE id = ?",
            (status, invoice_id),
        )
        return cur.rowcount


# удаляет счёт по id
def remove_invoice(invoice_id: int) -> int:
    with get_connection() as conn:
        cur = conn.execute("DELETE FROM invoices WHERE id = ?", (invoice_id,))
        return cur.rowcount


# --- ТРАНЗАКЦИИ ------------------------------------------------------------

# возвращает все транзакции (доходы и расходы) от свежих к старым
def list_transactions() -> list[dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT id, type, amount, category, title, date, created_at
            FROM transactions
            ORDER BY date DESC, id DESC
            """
        ).fetchall()
        return _rows_to_dicts(rows)


# добавляет транзакцию (income или expense)
def insert_transaction(
    type_: str,
    amount: float,
    category: str,
    title: str,
    date: str,
) -> dict[str, Any]:
    with get_connection() as conn:
        cur = conn.execute(
            """
            INSERT INTO transactions (type, amount, category, title, date)
            VALUES (?, ?, ?, ?, ?)
            """,
            (type_, amount, category, title, date),
        )
        row = conn.execute(
            "SELECT * FROM transactions WHERE id = ?",
            (cur.lastrowid,),
        ).fetchone()
        return _row_to_dict(row) or {}


# --- НАПОМИНАНИЯ -----------------------------------------------------------

# возвращает все напоминания
def list_reminders() -> list[dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT id, title, date, type, done FROM reminders ORDER BY date ASC, id ASC"
        ).fetchall()
        return _rows_to_dicts(rows)


# добавляет новое напоминание
def insert_reminder(title: str, date: str, type_: str) -> dict[str, Any]:
    with get_connection() as conn:
        cur = conn.execute(
            "INSERT INTO reminders (title, date, type, done) VALUES (?, ?, ?, 0)",
            (title, date, type_),
        )
        row = conn.execute(
            "SELECT id, title, date, type, done FROM reminders WHERE id = ?",
            (cur.lastrowid,),
        ).fetchone()
        return _row_to_dict(row) or {}


# переключает done у напоминания (0 -> 1, 1 -> 0)
def flip_reminder(reminder_id: int) -> dict[str, Any] | None:
    with get_connection() as conn:
        conn.execute(
            "UPDATE reminders SET done = CASE done WHEN 1 THEN 0 ELSE 1 END WHERE id = ?",
            (reminder_id,),
        )
        row = conn.execute(
            "SELECT id, title, date, type, done FROM reminders WHERE id = ?",
            (reminder_id,),
        ).fetchone()
        return _row_to_dict(row)


# возвращает напоминания на сегодня (нужно для уведомлений)
def list_due_reminders(today: str) -> list[dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT id, title, date, type, done FROM reminders WHERE done = 0 AND date = ?",
            (today,),
        ).fetchall()
        return _rows_to_dicts(rows)


# --- НАСТРОЙКИ -------------------------------------------------------------

# возвращает все настройки в виде словаря
def get_all_settings() -> dict[str, str]:
    with get_connection() as conn:
        rows = conn.execute("SELECT key, value FROM settings").fetchall()
        return {r["key"]: r["value"] for r in rows}


# сохраняет одну настройку (создаёт или обновляет)
def upsert_setting(key: str, value: str) -> None:
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO settings (key, value) VALUES (?, ?)
            ON CONFLICT(key) DO UPDATE SET value = excluded.value
            """,
            (key, value),
        )


# --- ДАШБОРД ---------------------------------------------------------------

# считает все цифры для главного экрана
def dashboard_stats() -> dict[str, Any]:
    with get_connection() as conn:
        # сумма всех доходов
        income = conn.execute(
            "SELECT COALESCE(SUM(amount), 0) AS s FROM transactions WHERE type = 'income'"
        ).fetchone()["s"]
        # сумма всех расходов
        expense = conn.execute(
            "SELECT COALESCE(SUM(amount), 0) AS s FROM transactions WHERE type = 'expense'"
        ).fetchone()["s"]
        # сумма по неоплаченным счетам
        pending = conn.execute(
            "SELECT COALESCE(SUM(amount), 0) AS s FROM invoices WHERE status IN ('pending','overdue')"
        ).fetchone()["s"]
        # сколько всего счетов
        invoice_count = conn.execute(
            "SELECT COUNT(*) AS c FROM invoices"
        ).fetchone()["c"]
        # доходы по месяцам — нужны для графика
        monthly_rows = conn.execute(
            """
            SELECT substr(date, 1, 7) AS ym, COALESCE(SUM(amount), 0) AS total
            FROM transactions
            WHERE type = 'income' AND date IS NOT NULL AND date <> ''
            GROUP BY ym
            ORDER BY ym ASC
            """
        ).fetchall()
        monthly = [{"month": r["ym"], "total": r["total"]} for r in monthly_rows]
        return {
            "total_income": float(income or 0),
            "total_expense": float(expense or 0),
            "pending_amount": float(pending or 0),
            "invoice_count": int(invoice_count or 0),
            "monthly_income": monthly,
        }


# --- ЭКСПОРТ ---------------------------------------------------------------

# таблицы которые разрешено экспортировать
ALLOWED_EXPORT_TABLES = {"clients", "invoices", "transactions", "reminders"}


# возвращает (колонки, строки) для CSV экспорта
def fetch_table_rows(table: str) -> tuple[list[str], list[list[Any]]]:
    # проверяем что таблица в белом списке (защита от SQL-инъекции)
    if table not in ALLOWED_EXPORT_TABLES:
        raise ValueError(f"Экспорт запрещён для таблицы: {table}")
    with get_connection() as conn:
        cur = conn.execute(f"SELECT * FROM {table}")
        columns = [d[0] for d in cur.description]
        rows = [list(r) for r in cur.fetchall()]
        return columns, rows
