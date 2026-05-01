# этот модуль показывает уведомления Windows через plyer

from __future__ import annotations

import logging
from datetime import date
from typing import Iterable

from database import list_due_reminders

# логгер для отладки
log = logging.getLogger("finsaas.notifier")

# имя приложения которое будет видно в уведомлениях
APP_NAME = "FinSaaS"


# эта функция пытается показать уведомление, не падая если plyer недоступен
def _safe_notify(title: str, message: str) -> bool:
    try:
        # plyer импортируем лениво — на CI или Linux без бэкенда модуля может не быть
        from plyer import notification  # type: ignore
    except Exception as exc:
        log.info("plyer недоступен (%s); сообщение=%r", exc, message)
        return False
    try:
        notification.notify(  # type: ignore[attr-defined]
            title=title,
            message=message,
            app_name=APP_NAME,
            timeout=8,
        )
        return True
    except Exception as exc:
        log.warning("уведомление не отправилось: %s", exc)
        return False


# показывает одно уведомление, возвращает True при успехе
def notify(title: str, message: str) -> bool:
    return _safe_notify(title, message)


# проверяет напоминания на сегодня и шлёт по уведомлению на каждое
def check_reminders_today() -> list[dict]:
    today = date.today().isoformat()
    due = list_due_reminders(today)
    # этот цикл показывает уведомление по каждому напоминанию на сегодня
    for reminder in due:
        notify(f"{APP_NAME} — {reminder.get('title', '')}", "Сегодня запланировано напоминание")
    return due


# показывает уведомления для произвольного списка напоминаний
def notify_many(reminders: Iterable[dict]) -> int:
    sent = 0
    # этот цикл проходит по всем напоминаниям
    for r in reminders:
        if notify(APP_NAME, str(r.get("title", ""))):
            sent += 1
    return sent
