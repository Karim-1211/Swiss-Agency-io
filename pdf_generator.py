"""Generates a client-facing proposal PDF from a drafted proposal.

Kept as a small standalone module (not stuffed into the advisor router)
so it can be unit-tested or reused elsewhere later without touching the
routing layer.
"""
import os
from datetime import datetime

from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle

# Where generated proposal PDFs live on disk. Matches the /static mount
# added in main.py, so a saved path here is directly servable as
# f"/static/proposals/{filename}".
PROPOSALS_DIR = os.path.join("static", "proposals")


def generate_proposal_pdf(
    conversation_id: int,
    agency_name: str,
    client_business_name: str,
    category: str | None,
    budget_range: str | None,
    timeline: str | None,
    canton: str | None,
    proposal_text: str,
) -> str:
    """Builds the PDF and returns its path relative to the project root
    (e.g. 'static/proposals/proposal_49_20260725143012.pdf'), suitable for
    both saving to the DB and serving via the /static mount."""

    os.makedirs(PROPOSALS_DIR, exist_ok=True)
    filename = f"proposal_{conversation_id}_{datetime.now().strftime('%Y%m%d%H%M%S')}.pdf"
    output_path = os.path.join(PROPOSALS_DIR, filename)

    doc = SimpleDocTemplate(
        output_path,
        pagesize=A4,
        topMargin=22 * mm,
        bottomMargin=20 * mm,
        leftMargin=22 * mm,
        rightMargin=22 * mm,
    )
    styles = getSampleStyleSheet()

    title_style = ParagraphStyle(
        "ProposalTitle", parent=styles["Title"], fontSize=20, spaceAfter=4,
        textColor=colors.HexColor("#081525"),
    )
    meta_style = ParagraphStyle(
        "ProposalMeta", parent=styles["Normal"], fontSize=9.5,
        textColor=colors.HexColor("#667085"), spaceAfter=14,
    )
    heading_style = ParagraphStyle(
        "ProposalHeading", parent=styles["Heading2"], fontSize=12.5, spaceBefore=14, spaceAfter=6,
        textColor=colors.HexColor("#081525"),
    )
    body_style = ParagraphStyle(
        "ProposalBody", parent=styles["Normal"], fontSize=10.5, leading=16, alignment=TA_LEFT,
        textColor=colors.HexColor("#1a1a1a"),
    )

    story = [
        Paragraph("Project Brief &amp; Proposal Request", title_style),
        Paragraph(
            f"Submitted by {client_business_name} to {agency_name} &nbsp;|&nbsp; "
            f"{datetime.now().strftime('%d %B %Y')}",
            meta_style,
        ),
    ]

    info_data = [
        ["Recommended focus", category or "-"],
        ["Estimated budget", budget_range or "-"],
        ["Timeline", timeline or "-"],
        ["Canton", canton or "-"],
    ]
    info_table = Table(info_data, colWidths=[45 * mm, 110 * mm])
    info_table.setStyle(TableStyle([
        ("FONTSIZE", (0, 0), (-1, -1), 9.5),
        ("TEXTCOLOR", (0, 0), (0, -1), colors.HexColor("#667085")),
        ("TEXTCOLOR", (1, 0), (1, -1), colors.HexColor("#081525")),
        ("FONTNAME", (1, 0), (1, -1), "Helvetica-Bold"),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("LINEBELOW", (0, 0), (-1, -1), 0.5, colors.HexColor("#E6E9EF")),
    ]))
    story.append(info_table)
    story.append(Spacer(1, 10 * mm))

    story.append(Paragraph("Message from the client", heading_style))
    for para in proposal_text.split("\n"):
        if para.strip():
            story.append(Paragraph(para.strip(), body_style))
            story.append(Spacer(1, 6))

    doc.build(story)
    return output_path