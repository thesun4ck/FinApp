# точка входа: запускает окно pywebview и пробрасывает в JS объект Api

from __future__ import annotations

import logging
import os
import sys
import threading
import time

import database
import notifier
from api import Api

# настраиваем простое логирование
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
log = logging.getLogger("finsaas.main")


# возвращает базовый путь — учитывает режим PyInstaller (sys._MEIPASS)
def get_base_path() -> str:
    # если приложение запущено из собранного .exe — берём путь из _MEIPASS
    if getattr(sys, "frozen", False):
        return getattr(sys, "_MEIPASS", os.path.dirname(sys.executable))
    # иначе берём папку этого файла
    return os.path.dirname(os.path.abspath(__file__))


# возвращает путь к index.html внутри папки frontend
def get_frontend_index() -> str:
    return os.path.join(get_base_path(), "frontend", "index.html")


# в фоне ждёт пока окно прогрузится и зовёт проверку напоминаний
def _start_reminders_check() -> None:
    # ждём 3 секунды чтобы окно успело открыться
    time.sleep(3)
    try:
        notifier.check_reminders_today()
    except Exception as exc:
        log.warning("Не удалось проверить напоминания: %s", exc)


# главная функция — собирает окно pywebview и запускает цикл событий
def main() -> int:
    # создаём базу данных и таблицы при первом запуске
    database.init_db()

    # webview импортируем тут — на CI без зависимости приложение не нужно поднимать
    try:
        import webview  # type: ignore
    except ImportError as exc:
        log.error("pywebview не установлен: %s", exc)
        log.error("Запустите: pip install pywebview")
        return 1

    # путь к фронтенду
    index_path = get_frontend_index()
    if not os.path.isfile(index_path):
        log.error("Файл фронтенда не найден: %s", index_path)
        return 2

    # экземпляр API — все его методы будут видны в JS как window.pywebview.api.*
    api = Api()

    # создаём окно
    webview.create_window(
        title="FinSaaS",
        url=index_path,
        js_api=api,
        width=1280,
        height=800,
        min_size=(960, 600),
        confirm_close=False,
    )

    # запускаем фоновую проверку напоминаний один раз при старте
    threading.Thread(target=_start_reminders_check, daemon=True).start()

    # отдаём управление pywebview (этот вызов блокирующий)
    webview.start(debug=False, gui='edgechromium')
    return 0


# стандартный запуск
if __name__ == "__main__":
    sys.exit(main())
