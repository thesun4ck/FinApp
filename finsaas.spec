# -*- mode: python ; coding: utf-8 -*-
# спецификация для PyInstaller — собирает FinSaaS в один .exe файл
# собирать командой:
#   pyinstaller finsaas.spec
# или эквивалентом одной строкой:
#   pyinstaller --onefile --noconsole --name=FinSaaS --add-data "frontend;frontend" main.py

import os
import sys

# корень проекта рядом с этим .spec файлом
PROJECT_ROOT = os.path.abspath(os.path.dirname(SPEC) if "SPEC" in dir() else ".")

# на Windows путь в --add-data разделяется через ';', на Linux/Mac — через ':'
DATA_SEP = ";" if sys.platform.startswith("win") else ":"

# список файлов которые нужно положить внутрь .exe
# (frontend целиком: index.html, app.jsx, locales)
datas = [
    (os.path.join("frontend"), "frontend"),
]

# скрытые импорты, которые PyInstaller иногда не подхватывает сам
hiddenimports = [
    "plyer.platforms.win.notification",
    "plyer.platforms.linux.notification",
    "plyer.platforms.macosx.notification",
]

block_cipher = None

# собираем зависимости приложения
a = Analysis(
    ["main.py"],
    pathex=[PROJECT_ROOT],
    binaries=[],
    datas=datas,
    hiddenimports=hiddenimports,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[],
    win_no_prefer_redirects=False,
    win_private_assemblies=False,
    cipher=block_cipher,
    noarchive=False,
)

# архив с pyc-байткодом
pyz = PYZ(a.pure, a.zipped_data, cipher=block_cipher)

# финальный исполняемый файл — один .exe без консоли
exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.zipfiles,
    a.datas,
    [],
    name="FinSaaS",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
)
