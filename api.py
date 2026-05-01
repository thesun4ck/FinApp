# этот модуль содержит класс Api — все методы которого зовёт фронтенд через window.pywebview.api.*

from __future__ import annotations

import csv
import logging
import os
from datetime import datetime
from typing import Any

import database
import notifier
import pdf_generator

log = logging.getLogger("finsaas.api")


# обёртка чтобы все ответы были одинакового формата при успехе
def _ok(data: Any = None) -> dict[str, Any]:
    return {"success": True, "data": data}


# обёртка чтобы все ответы были одинакового формата при ошибке
def _err(message: str) -> dict[str, Any]:
    log.warning("API error: %s", message)
    return {"success": False, "error": message}


# декоратор который ловит ошибки в методах Api и возвращает {success:False, error:...}
def _safe(fn):
    def wrapper(*args, **kwargs):
        try:
            return fn(*args, **kwargs)
        except Exception as exc:
            log.exception("Ошибка в %s: %s", fn.__name__, exc)
            return _err(str(exc))
    wrapper.__name__ = fn.__name__
    return wrapper


# главный класс — pywebview прокидывает его экземпляр в JS
class Api:
    # --- КЛИЕНТЫ ---

    # возвращает список клиентов
    @_safe
    def get_clients(self) -> dict[str, Any]:
        return _ok(database.list_clients())

    # добавляет нового клиента
    @_safe
    def add_client(self, name: str, email: str = "", phone: str = "") -> dict[str, Any]:
        # имя обязательно
        if not name or not str(name).strip():
            return _err("Имя клиента не может быть пустым")
        client = database.insert_client(str(name).strip(), email or None, phone or None)
        return _ok(client)

    # удаляет клиента
    @_safe
    def delete_client(self, client_id: int) -> dict[str, Any]:
        deleted = database.remove_client(int(client_id))
        if deleted == 0:
            return _err("Клиент не найден")
        return _ok({"deleted": deleted})

    # --- СЧЕТА ---

    # возвращает список счетов
    @_safe
    def get_invoices(self) -> dict[str, Any]:
        return _ok(database.list_invoices())

    # создаёт новый счёт
    @_safe
    def create_invoice(
        self,
        client_id: int,
        amount: float,
        description: str = "",
        date: str = "",
    ) -> dict[str, Any]:
        # сумма должна быть положительной
        try:
            amount_f = float(amount)
        except (TypeError, ValueError):
            return _err("Некорректная сумма")
        if amount_f <= 0:
            return _err("Сумма должна быть больше нуля")
        # если дата не передана — берём сегодняшнюю
        if not date:
            date = datetime.now().strftime("%Y-%m-%d")
        invoice = database.insert_invoice(
            int(client_id),
            amount_f,
            str(description or ""),
            str(date),
        )
        return _ok(invoice)

    # меняет статус счёта (paid / pending / overdue)
    @_safe
    def update_invoice_status(self, invoice_id: int, status: str) -> dict[str, Any]:
        # разрешаем только три статуса
        if status not in ("paid", "pending", "overdue"):
            return _err("Недопустимый статус")
        updated = database.set_invoice_status(int(invoice_id), status)
        if updated == 0:
            return _err("Счёт не найден")
        return _ok({"updated": updated, "status": status})

    # удаляет счёт
    @_safe
    def delete_invoice(self, invoice_id: int) -> dict[str, Any]:
        deleted = database.remove_invoice(int(invoice_id))
        if deleted == 0:
            return _err("Счёт не найден")
        return _ok({"deleted": deleted})

    # генерирует PDF для счёта и возвращает путь к файлу
    @_safe
    def generate_pdf(self, invoice_id: int) -> dict[str, Any]:
        path = pdf_generator.generate_invoice_pdf(int(invoice_id))
        return _ok({"path": path})

    # --- ТРАНЗАКЦИИ ---

    # возвращает список транзакций
    @_safe
    def get_transactions(self) -> dict[str, Any]:
        return _ok(database.list_transactions())

    # добавляет новую транзакцию (income/expense)
    @_safe
    def add_transaction(
        self,
        type_: str,
        amount: float,
        category: str = "",
        title: str = "",
        date: str = "",
    ) -> dict[str, Any]:
        # проверяем тип
        if type_ not in ("income", "expense"):
            return _err("Тип должен быть income или expense")
        # сумма должна быть положительной
        try:
            amount_f = float(amount)
        except (TypeError, ValueError):
            return _err("Некорректная сумма")
        if amount_f <= 0:
            return _err("Сумма должна быть больше нуля")
        if not date:
            date = datetime.now().strftime("%Y-%m-%d")
        tx = database.insert_transaction(
            type_,
            amount_f,
            str(category or ""),
            str(title or ""),
            str(date),
        )
        return _ok(tx)

    # --- НАПОМИНАНИЯ ---

    # возвращает список напоминаний
    @_safe
    def get_reminders(self) -> dict[str, Any]:
        return _ok(database.list_reminders())

    # переключает done у напоминания
    @_safe
    def toggle_reminder(self, reminder_id: int) -> dict[str, Any]:
        reminder = database.flip_reminder(int(reminder_id))
        if reminder is None:
            return _err("Напоминание не найдено")
        return _ok(reminder)

    # добавляет новое напоминание
    @_safe
    def add_reminder(self, title: str, date: str, type_: str = "info") -> dict[str, Any]:
        if not title or not str(title).strip():
            return _err("Текст напоминания не может быть пустым")
        if type_ not in ("info", "warning", "danger"):
            type_ = "info"
        if not date:
            date = datetime.now().strftime("%Y-%m-%d")
        reminder = database.insert_reminder(str(title).strip(), str(date), type_)
        return _ok(reminder)

    # --- НАСТРОЙКИ ---

    # возвращает все настройки
    @_safe
    def get_settings(self) -> dict[str, Any]:
        return _ok(database.get_all_settings())

    # сохраняет одну настройку
    @_safe
    def save_settings(self, key: str, value: str) -> dict[str, Any]:
        if not key:
            return _err("Ключ не указан")
        database.upsert_setting(str(key), "" if value is None else str(value))
        return _ok({"key": key, "value": value})

    # --- ДАШБОРД ---

    # отдаёт цифры для главного экрана
    @_safe
    def get_dashboard_stats(self) -> dict[str, Any]:
        return _ok(database.dashboard_stats())

    # --- ЭКСПОРТ ---

    # экспортирует таблицу в CSV-файл и возвращает путь
    @_safe
    def export_csv(self, table_name: str) -> dict[str, Any]:
        columns, rows = database.fetch_table_rows(str(table_name))
        # папка для экспорта рядом с PDF
        out_dir = os.path.join(pdf_generator.get_invoices_dir(), "..", "exports")
        out_dir = os.path.abspath(out_dir)
        os.makedirs(out_dir, exist_ok=True)
        # имя файла с датой и временем
        stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
        out_path = os.path.join(out_dir, f"{table_name}_{stamp}.csv")
        # пишем CSV в UTF-8 с BOM, чтобы Excel правильно читал кириллицу
        with open(out_path, "w", encoding="utf-8-sig", newline="") as fh:
            writer = csv.writer(fh)
            writer.writerow(columns)
            # этот цикл пишет каждую строку из таблицы
            for row in rows:
                writer.writerow(row)
        return _ok({"path": out_path, "rows": len(rows)})

    # --- УВЕДОМЛЕНИЯ (вызывается фронтендом и main.py) ---

    # проверяет напоминания на сегодня и шлёт системные уведомления
    @_safe
    def check_reminders(self) -> dict[str, Any]:
        due = notifier.check_reminders_today()
        return _ok({"due": due, "count": len(due)})

    # --- СЛУЖЕБНОЕ ---

    # маленький метод чтобы фронтенд мог понять что мост работает
    @_safe
    def ping(self) -> dict[str, Any]:
        return _ok({"pong": True, "time": datetime.now().isoformat()})
