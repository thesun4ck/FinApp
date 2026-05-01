# FinSaaS

Desktop-приложение для фрилансеров: учёт клиентов, счетов, доходов/расходов
и напоминаний. Один `.exe` без терминала, всё хранится в локальном SQLite.

## Стек

- **Python 3.11**, `pywebview` (нативное окно Windows + мост в JS)
- **SQLite** (через `sqlite3` из stdlib)
- **React 18** + Tailwind CSS (через CDN, без сборки) — фронтенд
- **ReportLab** — генерация PDF счетов
- **plyer** — системные уведомления Windows
- **PyInstaller** — упаковка в один `.exe`

## Структура

```
finsaas/
├── main.py             # точка входа, окно pywebview
├── api.py              # класс Api, методы доступны из JS
├── database.py         # вся работа с SQLite
├── pdf_generator.py    # генерация PDF счетов
├── notifier.py         # Windows-уведомления
├── frontend/
│   ├── index.html      # оболочка React + Tailwind + Lucide через CDN
│   ├── app.jsx         # все экраны + i18n + реальные API-вызовы
│   ├── locales/ru.json # переводы
│   └── locales/en.json
├── requirements.txt
└── finsaas.spec        # PyInstaller spec
```

## Запуск в режиме разработки

```bash
pip install -r requirements.txt
python main.py
```

База `finsaas.db` создаётся автоматически рядом с `main.py`.

## Сборка в `.exe`

```bash
pyinstaller finsaas.spec
```

или короткой командой:

```bash
pyinstaller --onefile --noconsole --name=FinSaaS --add-data "frontend;frontend" main.py
```

Готовый `dist/FinSaaS.exe` запускается двойным кликом, не требует Python.

## Файлы пользователя

- `finsaas.db` — рядом с `.exe` (или `main.py` в dev-режиме)
- PDF счетов — `Documents/FinSaaS/invoices/`
- CSV экспорта — `Documents/FinSaaS/exports/`

## Локализация

В настройках выбирается `Русский` / `English`.
Тексты хранятся в `frontend/locales/{ru,en}.json` и подгружаются на лету.
