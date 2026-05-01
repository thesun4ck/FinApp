# этот модуль делает PDF-файл счёта через ReportLab

from __future__ import annotations

import os
from datetime import datetime
from typing import Any

from database import get_invoice, get_all_settings


# возвращает путь к папке Documents у пользователя
def _documents_dir() -> str:
    home = os.path.expanduser("~")
    candidates = [
        os.path.join(home, "Documents"),
        os.path.join(home, "Documents", ""),
        home,
    ]
    # этот цикл ищет первую существующую папку Documents
    for path in candidates:
        if path and os.path.isdir(path):
            return path
    # если папки нет — создаём её
    os.makedirs(os.path.join(home, "Documents"), exist_ok=True)
    return os.path.join(home, "Documents")


# возвращает путь к папке где будут лежать PDF счета
def get_invoices_dir() -> str:
    path = os.path.join(_documents_dir(), "FinSaaS", "invoices")
    os.makedirs(path, exist_ok=True)
    return path


# превращает код статуса в красивую подпись
def _status_label(status: str) -> str:
    return {
        "paid": "PAID / Оплачен",
        "pending": "PENDING / Ожидает",
        "overdue": "OVERDUE / Просрочен",
    }.get(status or "", status or "")


# создаёт PDF файл для одного счёта и возвращает путь к нему
def generate_invoice_pdf(invoice_id: int) -> str:
    invoice = get_invoice(invoice_id)
    if not invoice:
        raise ValueError(f"Счёт {invoice_id} не найден")

    # импортируем ReportLab лениво — это тяжёлая зависимость
    try:
        from reportlab.lib import colors
        from reportlab.lib.pagesizes import A4
        from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
        from reportlab.lib.units import mm
        from reportlab.platypus import (
            SimpleDocTemplate,
            Paragraph,
            Spacer,
            Table,
            TableStyle,
        )
    except ImportError as exc:
        raise RuntimeError(
            "reportlab не установлен. Запустите `pip install reportlab`."
        ) from exc

    # читаем настройки (название компании и валюта)
    settings = get_all_settings()
    company = settings.get("company_name", "FinSaaS")
    currency = settings.get("currency", "€")

    # берём номер счёта или придумываем запасной
    number = invoice.get("invoice_number") or f"INV-{invoice_id:05d}"
    out_path = os.path.join(get_invoices_dir(), f"{number}.pdf")

    # стили для текста
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "Title",
        parent=styles["Title"],
        fontSize=24,
        leading=28,
        textColor=colors.HexColor("#4f46e5"),
    )
    label_style = ParagraphStyle(
        "Label",
        parent=styles["Normal"],
        fontSize=9,
        textColor=colors.HexColor("#64748b"),
    )
    value_style = ParagraphStyle(
        "Value",
        parent=styles["Normal"],
        fontSize=11,
        leading=14,
        textColor=colors.HexColor("#0f172a"),
    )

    # документ A4 с небольшими полями
    doc = SimpleDocTemplate(
        out_path,
        pagesize=A4,
        leftMargin=18 * mm,
        rightMargin=18 * mm,
        topMargin=18 * mm,
        bottomMargin=18 * mm,
        title=number,
        author=company,
    )

    # сюда складываем все блоки PDF по порядку
    flow: list[Any] = []

    # шапка: слева логотип-название компании, справа номер счёта
    header = Table(
        [[
            Paragraph(f"<b>{company}</b>", title_style),
            Paragraph(
                f"<para align=right><b>INVOICE</b><br/>{number}</para>",
                value_style,
            ),
        ]],
        colWidths=[100 * mm, 70 * mm],
    )
    header.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP")]))
    flow.append(header)
    flow.append(Spacer(1, 12 * mm))

    # данные клиента и общие сведения
    client_name = invoice.get("client_name") or "—"
    client_email = invoice.get("client_email") or ""
    client_phone = invoice.get("client_phone") or ""
    issue_date = invoice.get("date") or datetime.now().strftime("%Y-%m-%d")
    status = _status_label(invoice.get("status", ""))

    info = Table(
        [
            [
                Paragraph("BILL TO / Кому", label_style),
                Paragraph("DATE / Дата", label_style),
                Paragraph("STATUS / Статус", label_style),
            ],
            [
                Paragraph(
                    f"<b>{client_name}</b><br/>{client_email}<br/>{client_phone}",
                    value_style,
                ),
                Paragraph(issue_date, value_style),
                Paragraph(status, value_style),
            ],
        ],
        colWidths=[80 * mm, 45 * mm, 45 * mm],
    )
    info.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("BOTTOMPADDING", (0, 0), (-1, 0), 4),
                ("LINEBELOW", (0, 0), (-1, 0), 0.5, colors.HexColor("#e2e8f0")),
            ]
        )
    )
    flow.append(info)
    flow.append(Spacer(1, 10 * mm))

    # таблица услуг (пока одна строка — описание + сумма)
    amount = float(invoice.get("amount") or 0)
    description = invoice.get("description") or "Услуги"

    items = [
        ["#", "DESCRIPTION / Описание", "AMOUNT / Сумма"],
        ["1", description, f"{amount:.2f} {currency}"],
    ]
    items_table = Table(items, colWidths=[15 * mm, 110 * mm, 45 * mm])
    items_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#4f46e5")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("ALIGN", (2, 0), (2, -1), "RIGHT"),
                ("BOTTOMPADDING", (0, 0), (-1, 0), 8),
                ("TOPPADDING", (0, 0), (-1, 0), 8),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
                ("BOX", (0, 0), (-1, -1), 0.5, colors.HexColor("#e2e8f0")),
                ("INNERGRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#e2e8f0")),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ]
        )
    )
    flow.append(items_table)
    flow.append(Spacer(1, 8 * mm))

    # строка с итогом
    total_table = Table(
        [["TOTAL / Итого", f"{amount:.2f} {currency}"]],
        colWidths=[125 * mm, 45 * mm],
    )
    total_table.setStyle(
        TableStyle(
            [
                ("ALIGN", (1, 0), (1, 0), "RIGHT"),
                ("FONTNAME", (0, 0), (-1, -1), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 12),
                ("LINEABOVE", (0, 0), (-1, 0), 1, colors.HexColor("#0f172a")),
                ("TOPPADDING", (0, 0), (-1, -1), 8),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
            ]
        )
    )
    flow.append(total_table)

    # подпись внизу
    flow.append(Spacer(1, 16 * mm))
    flow.append(
        Paragraph(
            "Спасибо за сотрудничество! Thank you for your business!",
            label_style,
        )
    )

    # рендерим документ в файл
    doc.build(flow)
    return out_path
