from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.config import settings


NAVY = colors.HexColor("#0F172A")
BLUE = colors.HexColor("#2563EB")
SLATE_BG = colors.HexColor("#F8FAFC")
BORDER = colors.HexColor("#CBD5E1")
SUCCESS = colors.HexColor("#16A34A")
DANGER = colors.HexColor("#DC2626")


def generate_pdf_report(
    report_code: str,
    report_type: str,
    title: str,
    generated_by_name: str,
    generated_by_role: str,
    sections: List[Dict[str, Any]],
    disclaimer: Optional[str] = None,
) -> tuple[str, str]:
    """
    Generate an enterprise-formatted forensic PDF report and return (file_path_str, sha256_hex).
    """
    reports_dir = settings.storage_path / "generated_reports"
    reports_dir.mkdir(parents=True, exist_ok=True)
    out_path = reports_dir / f"{report_code}.pdf"

    doc = SimpleDocTemplate(
        str(out_path),
        pagesize=A4,
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=16 * mm,
        bottomMargin=16 * mm,
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "ForensicTitle",
        parent=styles["Heading1"],
        fontSize=16,
        textColor=colors.white,
        spaceAfter=2,
    )
    sub_style = ParagraphStyle(
        "ForensicSub",
        parent=styles["Normal"],
        fontSize=9,
        textColor=colors.HexColor("#CBD5E1"),
    )
    h2_style = ParagraphStyle(
        "SectionHeading",
        parent=styles["Heading2"],
        fontSize=11,
        textColor=NAVY,
        spaceBefore=10,
        spaceAfter=4,
    )
    body_style = ParagraphStyle(
        "BodySmall",
        parent=styles["Normal"],
        fontSize=9,
        leading=13,
        textColor=colors.HexColor("#1E293B"),
    )
    mono_style = ParagraphStyle(
        "MonoSmall",
        parent=styles["Code"],
        fontSize=8,
        leading=11,
        textColor=NAVY,
    )

    story = []
    timestamp_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")

    banner_data = [[
        Paragraph(f"<b>FORENSIC LEDGER</b> — {report_type}", title_style),
        Paragraph(f"Report ID: <b>{report_code}</b><br/>Generated: {timestamp_str}", sub_style),
    ]]
    banner = Table(banner_data, colWidths=[122 * mm, 56 * mm])
    banner.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), NAVY),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
                ("RIGHTPADDING", (0, 0), (-1, -1), 10),
                ("TOPPADDING", (0, 0), (-1, -1), 10),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 10),
            ]
        )
    )
    story.append(banner)
    story.append(Spacer(1, 8))

    meta_table = Table(
        [
            ["Report Title", Paragraph(title, body_style)],
            ["Authorized Officer", f"{generated_by_name} ({generated_by_role})"],
            ["Generated Timestamp", timestamp_str],
        ],
        colWidths=[46 * mm, 132 * mm],
    )
    meta_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, -1), SLATE_BG),
                ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("GRID", (0, 0), (-1, -1), 0.5, BORDER),
                ("PADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    story.append(meta_table)
    story.append(Spacer(1, 8))

    for sec in sections:
        story.append(Paragraph(sec["heading"], h2_style))
        if sec.get("kv"):
            rows = []
            for k, v in sec["kv"]:
                rows.append([Paragraph(f"<b>{k}</b>", body_style), Paragraph(str(v), mono_style if len(str(v)) > 48 else body_style)])
            t = Table(rows, colWidths=[46 * mm, 132 * mm])
            t.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (0, -1), SLATE_BG),
                        ("GRID", (0, 0), (-1, -1), 0.5, BORDER),
                        ("VALIGN", (0, 0), (-1, -1), "TOP"),
                        ("PADDING", (0, 0), (-1, -1), 5),
                    ]
                )
            )
            story.append(t)
        if sec.get("table"):
            headers = sec["table"]["headers"]
            rows = sec["table"]["rows"]
            col_count = len(headers)
            col_w = (178 * mm) / max(1, col_count)
            table_data = [[Paragraph(f"<b>{h}</b>", ParagraphStyle("th", parent=body_style, textColor=colors.white)) for h in headers]]
            for r in rows:
                table_data.append([Paragraph(str(cell), body_style) for cell in r])
            t = Table(table_data, colWidths=[col_w] * col_count, repeatRows=1)
            t.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (-1, 0), NAVY),
                        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, SLATE_BG]),
                        ("GRID", (0, 0), (-1, -1), 0.5, BORDER),
                        ("VALIGN", (0, 0), (-1, -1), "TOP"),
                        ("PADDING", (0, 0), (-1, -1), 5),
                    ]
                )
            )
            story.append(t)
        if sec.get("text"):
            story.append(Paragraph(sec["text"], body_style))
        story.append(Spacer(1, 6))

    if disclaimer:
        story.append(Spacer(1, 6))
        note_table = Table([[Paragraph(f"<b>Notice:</b> {disclaimer}", body_style)]], colWidths=[178 * mm])
        note_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#EFF6FF")),
                    ("BOX", (0, 0), (-1, -1), 0.75, BLUE),
                    ("PADDING", (0, 0), (-1, -1), 8),
                ]
            )
        )
        story.append(note_table)

    doc.build(story)
    pdf_bytes = out_path.read_bytes()
    pdf_sha256 = hashlib.sha256(pdf_bytes).hexdigest()
    return str(out_path), pdf_sha256

