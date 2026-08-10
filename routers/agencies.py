import os
import uuid
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import StreamingResponse
from PIL import Image
from sqlalchemy.orm import Session

import models
import schemas
import auth
import ollama_client
from dependencies import get_db, get_current_agency_id
from utils import agency_with_rating
from rate_limit import limiter
from vision_service import (
    ALLOWED_MIME_TYPES,
    MAX_IMAGE_BYTES,
    VisionServiceError,
    analyze_agency_own_website_screenshot,
)

MAX_PDF_BYTES = 15 * 1024 * 1024  # 15 MB - PDFs (multi-page certificates, reports) run larger than a single screenshot

router = APIRouter(prefix="/agencies", tags=["agencies"])

CASE_STUDY_EVIDENCE_DIR = os.path.join("static", "case_study_evidence")


# ─────────────────────────────────────────
# AGENCY AUTH ROUTES
# IMPORTANT: these must come BEFORE /{agency_id}
# ─────────────────────────────────────────

@router.post("/signup", response_model=schemas.AgencyResponse)
@limiter.limit("5/hour")
def signup_agency(request: Request, agency: schemas.AgencySignup, db: Session = Depends(get_db)):
    existing = db.query(models.Agency).filter(models.Agency.email == agency.email).first()
    if existing:
        raise HTTPException(status_code=400, detail="An agency with this email already exists")
    hashed = auth.hash_password(agency.password)
    new_agency = models.Agency(
        name=agency.name,
        email=agency.email,
        city=agency.city,
        canton=agency.canton,
        language=agency.language,
        website=agency.website,
        description=agency.description,
        logo_url=agency.logo_url,
        cover_url=agency.cover_url,
        team_size=agency.team_size,
        founded_year=agency.founded_year,
        pricing_min=agency.pricing_min,
        pricing_max=agency.pricing_max,
        canton_coverage=agency.canton_coverage,
        response_time_hours=agency.response_time_hours,
        no_lock_in=agency.no_lock_in or False,
        hashed_password=hashed,
        is_approved=False,
        is_featured=False,
        profile_views=0,
    )
    db.add(new_agency)
    db.commit()
    db.refresh(new_agency)
    return new_agency


@router.post("/login")
@limiter.limit("10/minute")
def login_agency(request: Request, credentials: schemas.AgencyLogin, db: Session = Depends(get_db)):
    agency = db.query(models.Agency).filter(models.Agency.email == credentials.email).first()
    if not agency or not agency.hashed_password:
        return {"success": False, "message": "Agency not found"}
    if not auth.verify_password(credentials.password, agency.hashed_password):
        return {"success": False, "message": "Incorrect password"}
    token = auth.create_access_token(agency.id)
    return {
        "success": True,
        "agency_id": agency.id,
        "name": agency.name,
        "access_token": token,
        "is_approved": agency.is_approved,
    }


# ─────────────────────────────────────────
# AGENCY DASHBOARD ROUTES (authenticated)
# IMPORTANT: /me/... routes must come BEFORE /{agency_id}
# ─────────────────────────────────────────

@router.get("/me/profile", response_model=schemas.AgencyWithDetails)
def get_my_profile(
    db: Session = Depends(get_db),
    current_agency_id: int = Depends(get_current_agency_id),
):
    agency = db.query(models.Agency).filter(models.Agency.id == current_agency_id).first()
    if not agency:
        raise HTTPException(status_code=404, detail="Agency not found")
    return agency


@router.patch("/me/profile", response_model=schemas.AgencyResponse)
def update_my_profile(
    update: schemas.AgencyProfileUpdate,
    db: Session = Depends(get_db),
    current_agency_id: int = Depends(get_current_agency_id),
):
    agency = db.query(models.Agency).filter(models.Agency.id == current_agency_id).first()
    if not agency:
        raise HTTPException(status_code=404, detail="Agency not found")
    update_data = update.dict(exclude_unset=True)
    if "case_studies" in update_data and update_data["case_studies"] is not None:
        # Picks up any image descriptions that finished generating in the
        # background since upload - by the time someone has filled in the
        # rest of the case study form and hit Save, this has usually
        # already caught up.
        update_data["case_studies"] = _fill_pending_evidence_descriptions(update_data["case_studies"])
    for field, value in update_data.items():
        setattr(agency, field, value)
    db.commit()
    db.refresh(agency)
    return agency


@router.post("/me/self-check")
@limiter.limit("10/hour")
def self_check_agency_website(
    request: Request,
    file: UploadFile = File(...),
    language: str = Form("en"),
    current_agency_id: int = Depends(get_current_agency_id),
):
    """Phase D self-service SEO/visibility check. Reuses the same vision
    engine already proven on client-uploaded website screenshots, pointed
    at the agency's own site instead - lets an agency owner see how their
    own homepage reads to a prospective client comparing several agencies,
    without needing to ask a client or a colleague for honest feedback.

    language comes from the frontend's own in-app language selector
    (see api.js's selfCheckAgencyWebsite), not the browser's
    Accept-Language header - that header reflects OS/browser locale, not
    what the person actually picked inside SwissAgency.io."""
    content = file.file.read()
    if file.content_type not in ALLOWED_MIME_TYPES:
        raise HTTPException(status_code=400, detail="Please upload a PNG, JPEG, or WebP image.")
    if len(content) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="This image is too large (max 8 MB).")

    try:
        return analyze_agency_own_website_screenshot(content, language=language)
    except VisionServiceError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Could not analyse this image right now. Please try again.",
        )


def _generate_pdf_thumbnail(pdf_content: bytes, dest_dir: str, base_filename: str) -> str | None:
    """Renders page 1 of an uploaded PDF to a JPEG thumbnail, so case
    studies/certifications show a real visual preview instead of just a
    generic document icon. Best-effort - if rendering fails for any
    reason (a malformed or unusual PDF), the upload itself still succeeds
    without a thumbnail rather than blocking the whole upload on this."""
    try:
        import io
        import pypdfium2 as pdfium

        pdf = pdfium.PdfDocument(io.BytesIO(pdf_content))
        try:
            page = pdf[0]
            bitmap = page.render(scale=1.3)
            img = bitmap.to_pil().convert("RGB")
        finally:
            pdf.close()

        img.thumbnail((900, 900))
        thumb_filename = base_filename.rsplit(".", 1)[0] + "_thumb.jpg"
        thumb_path = os.path.join(dest_dir, thumb_filename)
        img.save(thumb_path, format="JPEG", quality=82)
        return "/" + thumb_path.replace(os.sep, "/")
    except Exception:
        import traceback
        print("=" * 70)
        print(f"PDF THUMBNAIL GENERATION FAILED for {base_filename} - full error below:")
        traceback.print_exc()
        print("=" * 70)
        return None


def _extract_pdf_text(pdf_content: bytes) -> str:
    """Pulls the real text out of an uploaded PDF (a case-study report, a
    results summary) so the Ask-Agency Q&A can answer questions using
    what's actually documented in it, not just the short summary an
    agency owner typed into the form. Runs once at upload time, same as
    the thumbnail - not re-parsed on every question. Best-effort: returns
    an empty string rather than raising, since this should never block
    the upload itself."""
    try:
        import io
        import pypdfium2 as pdfium

        pdf = pdfium.PdfDocument(io.BytesIO(pdf_content))
        try:
            parts = []
            for page in pdf:
                textpage = page.get_textpage()
                parts.append(textpage.get_text_range())
        finally:
            pdf.close()
        text = "\n".join(p.strip() for p in parts if p and p.strip())
        return text[:4000]
    except Exception:
        import traceback
        print("=" * 70)
        print("PDF TEXT EXTRACTION FAILED - full error below:")
        traceback.print_exc()
        print("=" * 70)
        return ""


def _sidecar_path(local_evidence_path: str) -> str:
    return local_evidence_path + ".description.txt"


def _write_extraction_sidecar(local_path: str, text: str) -> None:
    try:
        with open(_sidecar_path(local_path), "w", encoding="utf-8") as f:
            f.write(text or "")
    except Exception:
        pass


def _read_and_consume_extraction_sidecar(url: str) -> str | None:
    local_path = url.lstrip("/")
    sidecar = _sidecar_path(local_path)
    if os.path.exists(sidecar):
        try:
            with open(sidecar, "r", encoding="utf-8") as f:
                text = f.read().strip()
            os.remove(sidecar)
            return text or None
        except Exception:
            return None
    return None


def _background_describe_image(local_path: str) -> None:
    try:
        from vision_service import describe_case_study_evidence_image
        with open(local_path, "rb") as f:
            content = f.read()
        text = describe_case_study_evidence_image(content)
        if text:
            _write_extraction_sidecar(local_path, text)
    except Exception:
        pass


def _fill_pending_evidence_descriptions(case_studies: list) -> list:
    if not case_studies:
        return case_studies
    updated = []
    for cs in case_studies:
        cs = dict(cs)
        evidence = cs.get("evidence")
        if evidence:
            new_evidence = []
            for ev in evidence:
                ev = dict(ev)
                if not ev.get("is_pdf") and not ev.get("extracted_text") and ev.get("url"):
                    pending = _read_and_consume_extraction_sidecar(ev["url"])
                    if pending:
                        ev["extracted_text"] = pending
                new_evidence.append(ev)
            cs["evidence"] = new_evidence
        updated.append(cs)
    return updated


@router.post("/me/upload-evidence")
@limiter.limit("20/hour")
def upload_agency_evidence_file(
    request: Request,
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    current_agency_id: int = Depends(get_current_agency_id),
):
    """Lets an agency owner attach a real file - an image (screenshot,
    before/after, badge, photo) or a PDF (a certificate, a case-study
    report) - as visual proof on their profile."""
    is_pdf = file.content_type == "application/pdf"
    is_image = file.content_type in ALLOWED_MIME_TYPES

    if not is_pdf and not is_image:
        raise HTTPException(status_code=400, detail="Please upload a PNG, JPEG, WebP image, or a PDF.")

    content = file.file.read()
    max_bytes = MAX_IMAGE_BYTES if is_image else MAX_PDF_BYTES
    if len(content) > max_bytes:
        raise HTTPException(status_code=413, detail=f"This file is too large (max {max_bytes // (1024 * 1024)} MB).")

    if is_image:
        try:
            import io
            with Image.open(io.BytesIO(content)) as img:
                img.verify()
        except Exception:
            raise HTTPException(status_code=400, detail="This doesn't look like a valid image file.")
        extension = {"image/png": "png", "image/jpeg": "jpg", "image/webp": "webp"}[file.content_type]
    else:
        if not content.startswith(b"%PDF-"):
            raise HTTPException(status_code=400, detail="This doesn't look like a valid PDF file.")
        extension = "pdf"

    os.makedirs(CASE_STUDY_EVIDENCE_DIR, exist_ok=True)
    filename = f"evidence_{current_agency_id}_{datetime.now().strftime('%Y%m%d%H%M%S')}_{uuid.uuid4().hex[:8]}.{extension}"
    file_path = os.path.join(CASE_STUDY_EVIDENCE_DIR, filename)
    with open(file_path, "wb") as f:
        f.write(content)

    url = "/" + file_path.replace(os.sep, "/")

    thumbnail_url = None
    extracted_text = ""
    if is_pdf:
        thumbnail_url = _generate_pdf_thumbnail(content, CASE_STUDY_EVIDENCE_DIR, filename)
        extracted_text = _extract_pdf_text(content)
    elif is_image:
        background_tasks.add_task(_background_describe_image, file_path)

    return {"url": url, "is_pdf": is_pdf, "thumbnail_url": thumbnail_url, "extracted_text": extracted_text}


@router.get("/me/leads", response_model=list[schemas.LeadResponse])
def get_my_leads(
    db: Session = Depends(get_db),
    current_agency_id: int = Depends(get_current_agency_id),
):
    leads = (
        db.query(models.Lead)
        .filter(models.Lead.agency_id == current_agency_id)
        .order_by(models.Lead.id.desc())
        .all()
    )

    lead_ids = [l.id for l in leads]
    if lead_ids:
        assessments = (
            db.query(models.AdvisorAssessment)
            .filter(models.AdvisorAssessment.lead_id.in_(lead_ids))
            .all()
        )
        pdf_by_lead_id = {
            a.lead_id: "/" + a.proposal_pdf_path.replace(os.sep, "/")
            for a in assessments
            if a.proposal_pdf_path
        }
        for lead in leads:
            lead.proposal_pdf_url = pdf_by_lead_id.get(lead.id)

    for lead in leads:
        if lead.is_multi_request and not lead.contact_revealed:
            lead.contact_name = None
            lead.contact_email = None
            lead.phone = None
            lead.company_website = None

    return leads


@router.get("/me/analytics", response_model=schemas.AgencyAnalytics)
def get_my_analytics(
    db: Session = Depends(get_db),
    current_agency_id: int = Depends(get_current_agency_id),
):
    agency = db.query(models.Agency).filter(models.Agency.id == current_agency_id).first()
    if not agency:
        raise HTTPException(status_code=404, detail="Agency not found")

    leads = db.query(models.Lead).filter(models.Lead.agency_id == current_agency_id).all()
    reviews = db.query(models.AgencyReview).filter(models.AgencyReview.agency_id == current_agency_id).all()

    avg_rating = round(sum(r.rating for r in reviews) / len(reviews), 1) if reviews else 0.0

    return schemas.AgencyAnalytics(
        profile_views=agency.profile_views,
        total_leads=len(leads),
        new_leads=len([l for l in leads if l.status == "new"]),
        accepted_leads=len([l for l in leads if l.status == "accepted"]),
        declined_leads=len([l for l in leads if l.status == "declined"]),
        in_discussion_leads=len([l for l in leads if l.status == "in-discussion"]),
        total_reviews=len(reviews),
        average_rating=avg_rating,
    )


# ─────────────────────────────────────────
# AGENCY COMPARISON (must come before /{agency_id})
# ─────────────────────────────────────────

@router.get("/compare", response_model=schemas.AgencyCompareResponse)
def compare_agencies(ids: str, db: Session = Depends(get_db)):
    try:
        id_list = [int(i.strip()) for i in ids.split(",")]
    except ValueError:
        raise HTTPException(status_code=400, detail="ids must be comma-separated integers e.g. ?ids=1,2,3")
    if len(id_list) < 2 or len(id_list) > 3:
        raise HTTPException(status_code=400, detail="Please provide 2 or 3 agency ids to compare")
    agencies = db.query(models.Agency).filter(models.Agency.id.in_(id_list)).all()
    return schemas.AgencyCompareResponse(agencies=agencies)


# ─────────────────────────────────────────
# AGENCY PUBLIC ROUTES
# ─────────────────────────────────────────

@router.post("", response_model=schemas.AgencyResponse)
def create_agency(agency: schemas.AgencyCreate, db: Session = Depends(get_db)):
    new_agency = models.Agency(**agency.dict())
    db.add(new_agency)
    db.commit()
    db.refresh(new_agency)
    return new_agency


@router.get("", response_model=list[schemas.AgencyResponse])
def list_agencies(
    canton: Optional[str] = None,
    language: Optional[str] = None,
    service: Optional[str] = None,
    featured: Optional[bool] = None,
    db: Session = Depends(get_db),
):
    query = db.query(models.Agency).filter(models.Agency.is_approved == True)
    if canton:
        query = query.filter(models.Agency.canton == canton)
    if language:
        query = query.filter(models.Agency.language == language)
    if featured is not None:
        query = query.filter(models.Agency.is_featured == featured)
    if service:
        query = query.join(models.Service).filter(models.Service.category == service)
    featured_agencies = query.filter(models.Agency.is_featured == True).all()
    normal_agencies = query.filter(models.Agency.is_featured == False).all()
    return [agency_with_rating(a) for a in featured_agencies + normal_agencies]


@router.get("/{agency_id}", response_model=schemas.AgencyWithDetails)
def get_agency(agency_id: int, db: Session = Depends(get_db)):
    agency = db.query(models.Agency).filter(models.Agency.id == agency_id).first()
    if not agency:
        raise HTTPException(status_code=404, detail="Agency not found")
    agency.profile_views += 1
    db.commit()
    db.refresh(agency)
    return agency


@router.post("/{agency_id}/ask")
@limiter.limit("40/hour")
def ask_agency_question(
    request: Request,
    agency_id: int,
    payload: schemas.AgencyQuestionRequest,
    db: Session = Depends(get_db),
):
    """Phase E scoped Q&A - answers a prospective client's question using
    ONLY this one agency's own real profile data. Public, no login
    required."""
    if not payload.question or not payload.question.strip():
        raise HTTPException(status_code=400, detail="Please ask a question.")
    if len(payload.question) > 500:
        raise HTTPException(status_code=400, detail="Please keep the question under 500 characters.")

    agency = db.query(models.Agency).filter(models.Agency.id == agency_id).first()
    if not agency:
        raise HTTPException(status_code=404, detail="Agency not found")

    reviews = (
        db.query(models.AgencyReview)
        .filter(models.AgencyReview.agency_id == agency_id)
        .order_by(models.AgencyReview.id.desc())
        .limit(5)
        .all()
    )

    generator = ollama_client.stream_agency_answer(
        question=payload.question,
        agency_name=agency.name,
        description=agency.description,
        service_names=[s.name for s in agency.services] if agency.services else [],
        case_studies=agency.case_studies or [],
        certifications=agency.certifications or [],
        team_members=agency.team_members or [],
        reviews=[
            {"rating": r.rating, "review_text": r.review_text}
            for r in reviews
        ],
    )
    return StreamingResponse(generator, media_type="text/plain")