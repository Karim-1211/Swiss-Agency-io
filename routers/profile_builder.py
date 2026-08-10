import os
import uuid
from datetime import datetime
from typing import Any

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Query, Request, UploadFile
from sqlalchemy.orm import Session

import embeddings
import models
import schemas
from dependencies import get_current_agency_id, get_db
from profile_builder import ProfileBuilderError, crawl_agency_website, generate_profile_draft, regenerate_profile_field
from rate_limit import limiter
from routers.agencies import CASE_STUDY_EVIDENCE_DIR, _background_describe_image, _extract_pdf_text, _generate_pdf_thumbnail
from vision_service import ALLOWED_MIME_TYPES, MAX_IMAGE_BYTES, VisionServiceError, analyze_agency_content_screenshot, analyze_agency_content_text

router = APIRouter(prefix="/agencies/me/profile-imports", tags=["agency-profile-builder"])

SUPPORTED_LANGUAGES = {"en", "fr", "de", "it"}


def _normalize_language(value: str | None) -> str:
    # Reads an EXPLICIT language value the frontend sends based on its own
    # in-app language dropdown state - NOT the browser's Accept-Language
    # header. That header reflects OS/browser locale settings, which have
    # nothing to do with which language someone picked inside the app -
    # a browser set to "en-US" would never match this app's own selected
    # "fr", silently ignoring the in-app choice no matter what the person
    # picked. This must be driven by the same getLanguage() state that
    # already drives the nav and every other language-aware call.
    value = (value or "en").strip().lower()
    return value if value in SUPPORTED_LANGUAGES else "en"


def _save_source_as_evidence(
    content: bytes,
    extension: str,
    is_pdf: bool,
    agency_id: int,
    background_tasks: BackgroundTasks,
) -> dict:
    """The document/screenshot someone uploads to "Fill these in
    automatically" is real proof of the case study it produces - saving
    it as evidence too means the extracted case study isn't just AI-
    generated text with nothing backing it, the same file that was read
    to write it is right there to click through to. Mirrors
    upload_agency_evidence_file's save pattern exactly, including the
    same background-processing approach for images so this doesn't make
    the (already AI-processing-heavy) extraction step even slower."""
    os.makedirs(CASE_STUDY_EVIDENCE_DIR, exist_ok=True)
    filename = f"evidence_{agency_id}_{datetime.now().strftime('%Y%m%d%H%M%S')}_{uuid.uuid4().hex[:8]}.{extension}"
    file_path = os.path.join(CASE_STUDY_EVIDENCE_DIR, filename)
    with open(file_path, "wb") as f:
        f.write(content)
    url = "/" + file_path.replace(os.sep, "/")

    thumbnail_url = None
    extracted_text = None
    if is_pdf:
        thumbnail_url = _generate_pdf_thumbnail(content, CASE_STUDY_EVIDENCE_DIR, filename)
        extracted_text = _extract_pdf_text(content) or None
    else:
        background_tasks.add_task(_background_describe_image, file_path)

    return {"url": url, "is_pdf": is_pdf, "thumbnail_url": thumbnail_url, "extracted_text": extracted_text}


@router.post("", response_model=schemas.AgencyProfileImportResponse)
@limiter.limit("5/hour")
def create_profile_import(
    request: Request,
    payload: schemas.AgencyProfileImportCreate,
    language: str = Query("en"),
    db: Session = Depends(get_db),
    current_agency_id: int = Depends(get_current_agency_id),
):
    agency = db.query(models.Agency).filter(models.Agency.id == current_agency_id).first()
    if not agency:
        raise HTTPException(status_code=404, detail="Agency not found")

    profile_import = models.AgencyProfileImport(
        agency_id=current_agency_id,
        website_url=str(payload.website_url),
        status="processing",
    )
    db.add(profile_import)
    db.commit()
    db.refresh(profile_import)

    try:
        pages, logos = crawl_agency_website(str(payload.website_url))
        draft = generate_profile_draft(
            pages,
            logos,
            str(payload.website_url),
            language=_normalize_language(language),
        )
        profile_import.status = "completed"
        profile_import.generated_profile = draft
        profile_import.source_pages = [
            {"url": page.url, "title": page.title, "description": page.description}
            for page in pages
        ]
        profile_import.warnings = draft.get("warnings", [])
    except ProfileBuilderError as exc:
        profile_import.status = "failed"
        profile_import.error_message = str(exc)
    except Exception:
        profile_import.status = "failed"
        profile_import.error_message = "The website could not be analysed right now. Please try again."

    db.commit()
    db.refresh(profile_import)
    return profile_import


@router.get("/latest", response_model=schemas.AgencyProfileImportResponse | None)
def get_latest_profile_import(
    db: Session = Depends(get_db),
    current_agency_id: int = Depends(get_current_agency_id),
):
    return (
        db.query(models.AgencyProfileImport)
        .filter(models.AgencyProfileImport.agency_id == current_agency_id)
        .order_by(models.AgencyProfileImport.id.desc())
        .first()
    )


def _optional_int(value: Any) -> int | None:
    if value in (None, ""):
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


@router.post("/{import_id}/regenerate", response_model=schemas.AgencyProfileRegenerateResponse)
@limiter.limit("20/hour")
def regenerate_profile_import_field(
    request: Request,
    import_id: int,
    payload: schemas.AgencyProfileRegenerateRequest,
    language: str = Query("en"),
    db: Session = Depends(get_db),
    current_agency_id: int = Depends(get_current_agency_id),
):
    profile_import = (
        db.query(models.AgencyProfileImport)
        .filter(
            models.AgencyProfileImport.id == import_id,
            models.AgencyProfileImport.agency_id == current_agency_id,
        )
        .first()
    )
    if not profile_import:
        raise HTTPException(status_code=404, detail="Profile draft not found")
    if profile_import.status not in {"completed", "applied"}:
        raise HTTPException(status_code=400, detail="This profile draft has no content to regenerate")

    valid_fields = {"description", "short_tagline", "seo_title", "meta_description", "service_description"}
    if payload.field not in valid_fields:
        raise HTTPException(status_code=400, detail=f"field must be one of {sorted(valid_fields)}")

    base_profile = payload.current_profile or profile_import.generated_profile or {}

    try:
        updated_profile = regenerate_profile_field(
            base_profile,
            payload.field,
            instruction=payload.instruction,
            service_index=payload.service_index,
            language=_normalize_language(language),
        )
    except ProfileBuilderError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Could not regenerate that field right now. Please try again.",
        )

    if payload.field == "service_description":
        services = updated_profile.get("services") or []
        value = services[payload.service_index]["description"] if (
            payload.service_index is not None and 0 <= payload.service_index < len(services)
        ) else ""
    else:
        value = updated_profile.get(payload.field) or ""

    return schemas.AgencyProfileRegenerateResponse(
        field=payload.field,
        service_index=payload.service_index,
        value=value,
    )


@router.post("/{import_id}/apply", response_model=schemas.AgencyProfileApplyResponse)
def apply_profile_import(
    import_id: int,
    payload: schemas.AgencyProfileApplyRequest,
    db: Session = Depends(get_db),
    current_agency_id: int = Depends(get_current_agency_id),
):
    profile_import = (
        db.query(models.AgencyProfileImport)
        .filter(
            models.AgencyProfileImport.id == import_id,
            models.AgencyProfileImport.agency_id == current_agency_id,
        )
        .first()
    )
    if not profile_import:
        raise HTTPException(status_code=404, detail="Profile draft not found")
    if profile_import.status != "completed":
        raise HTTPException(status_code=400, detail="This profile draft is not ready to apply")

    agency = db.query(models.Agency).filter(models.Agency.id == current_agency_id).first()
    if not agency:
        raise HTTPException(status_code=404, detail="Agency not found")

    profile = payload.profile
    allowed_fields = {
        "description",
        "website",
        "logo_url",
        "cover_url",
        "team_size",
        "founded_year",
        "industries",
        "city",
        "canton",
        "language",
        "case_studies",
        "certifications",
        "team_members",
    }
    required_fields = {"city", "canton", "language"}
    for field in allowed_fields:
        if field not in profile:
            continue
        value = profile.get(field)
        if field in {"team_size", "founded_year"}:
            value = _optional_int(value)
        if field == "industries" and isinstance(value, list):
            value = ",".join(item for item in value if item) or None
        if field == "case_studies" and isinstance(value, list):
            value = [
                {
                    "title": item.get("title"),
                    "client_name": item.get("client_name"),
                    "summary": item.get("summary"),
                    "result": item.get("result"),
                    "evidence_url": item.get("evidence_url") or item.get("source_url"),
                }
                for item in value
                if isinstance(item, dict) and item.get("title") and item.get("summary")
            ] or None
        if field == "certifications" and isinstance(value, list):
            value = [
                {
                    "name": item.get("name"),
                    "issuer": item.get("issuer"),
                    "year": item.get("year"),
                }
                for item in value
                if isinstance(item, dict) and item.get("name")
            ] or None
        if field == "team_members" and isinstance(value, list):
            value = [
                {
                    "name": item.get("name"),
                    "role": item.get("role"),
                    "bio": item.get("bio"),
                    "photo_url": item.get("photo_url") or item.get("image_url"),
                }
                for item in value
                if isinstance(item, dict) and item.get("name")
            ] or None
        if field in required_fields:
            if not value:
                continue
            setattr(agency, field, value)
        else:
            setattr(agency, field, value or None)

    created_services: list[models.Service] = []
    if payload.replace_services:
        for existing in list(agency.services):
            db.delete(existing)
        db.flush()

    existing_names = {service.name.strip().lower() for service in agency.services}
    for service_data in payload.services[:12]:
        name = service_data.name.strip()
        if not name or name.lower() in existing_names:
            continue
        service = models.Service(
            name=name,
            category=service_data.category,
            description=(service_data.description or "").strip() or None,
            starting_price=None,
            agency_id=current_agency_id,
        )
        service.embedding = embeddings.compute_embedding(
            embeddings.service_text(service.name, service.category, service.description)
        )
        db.add(service)
        created_services.append(service)
        existing_names.add(name.lower())

    profile_import.generated_profile = {
        **(profile_import.generated_profile or {}),
        "owner_confirmed_profile": profile,
        "owner_confirmed_services": [service.model_dump() for service in payload.services],
    }
    profile_import.status = "applied"
    profile_import.confirmed_at = datetime.utcnow()
    db.commit()
    db.refresh(agency)

    return schemas.AgencyProfileApplyResponse(
        profile=agency,
        services=agency.services,
        created_service_count=len(created_services),
    )


DOCX_MIME_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
MAX_DOCUMENT_BYTES = 15 * 1024 * 1024


@router.post("/extract-content", response_model=schemas.AgencyContentExtractionResponse)
@limiter.limit("10/hour")
async def extract_agency_content(
    request: Request,
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    language: str = Form("en"),
    current_agency_id: int = Depends(get_current_agency_id),
):
    """Lets an agency owner upload a screenshot, PDF, or Word document -
    team page, portfolio, certificate, case-study writeup - and get back
    suggested case studies / certifications / team members to review.
    Never saves anything automatically - the frontend applies only what
    the owner explicitly confirms, via the existing PATCH
    /agencies/me/profile endpoint.

    The uploaded file itself (image or PDF) is also saved as real
    evidence and attached to whatever case studies get extracted from it
    - it's the actual document the case study was read from, not just a
    disposable input to the AI. Word documents aren't attached the same
    way since there's no meaningful visual/PDF preview to generate from one."""
    content = await file.read()
    resolved_language = _normalize_language(language)

    if file.content_type in ALLOWED_MIME_TYPES:
        if len(content) > MAX_IMAGE_BYTES:
            raise HTTPException(status_code=413, detail="This image is too large (max 8 MB).")
        try:
            result = analyze_agency_content_screenshot(content, language=resolved_language)
        except VisionServiceError as exc:
            raise HTTPException(status_code=400, detail=str(exc))
        except Exception:
            raise HTTPException(status_code=500, detail="Could not analyse this image right now. Please try again.")
        extension = {"image/png": "png", "image/jpeg": "jpg", "image/webp": "webp"}[file.content_type]
        evidence_entry = _save_source_as_evidence(content, extension, is_pdf=False, agency_id=current_agency_id, background_tasks=background_tasks)
        for cs in result.get("case_studies") or []:
            cs["evidence"] = [evidence_entry]
        return result

    if file.content_type == "application/pdf":
        if len(content) > MAX_DOCUMENT_BYTES:
            raise HTTPException(status_code=413, detail="This PDF is too large (max 15 MB).")
        if not content.startswith(b"%PDF-"):
            raise HTTPException(status_code=400, detail="This doesn't look like a valid PDF file.")

        import fitz
        try:
            pdf_doc = fitz.open(stream=content, filetype="pdf")
        except Exception:
            raise HTTPException(status_code=400, detail="Could not open this PDF. Please try a different file.")

        try:
            extracted_text = "\n".join(page.get_text() for page in pdf_doc)
            if len(extracted_text.strip()) > 100:
                try:
                    result = analyze_agency_content_text(extracted_text, language=resolved_language)
                except VisionServiceError as exc:
                    raise HTTPException(status_code=400, detail=str(exc))
            else:
                first_page = pdf_doc[0]
                pix = first_page.get_pixmap(dpi=150)
                img_bytes = pix.tobytes("png")
                try:
                    result = analyze_agency_content_screenshot(img_bytes, language=resolved_language)
                except VisionServiceError as exc:
                    raise HTTPException(status_code=400, detail=str(exc))
        finally:
            pdf_doc.close()

        evidence_entry = _save_source_as_evidence(content, "pdf", is_pdf=True, agency_id=current_agency_id, background_tasks=background_tasks)
        for cs in result.get("case_studies") or []:
            cs["evidence"] = [evidence_entry]
        return result

    if file.content_type == DOCX_MIME_TYPE:
        if len(content) > MAX_DOCUMENT_BYTES:
            raise HTTPException(status_code=413, detail="This document is too large (max 15 MB).")

        import io
        import docx
        try:
            doc = docx.Document(io.BytesIO(content))
        except Exception:
            raise HTTPException(status_code=400, detail="Could not open this Word document. Please try a different file.")

        extracted_text = "\n".join(p.text for p in doc.paragraphs)
        try:
            return analyze_agency_content_text(extracted_text, language=resolved_language)
        except VisionServiceError as exc:
            raise HTTPException(status_code=400, detail=str(exc))

    raise HTTPException(status_code=400, detail="Please upload a PNG, JPEG, WebP image, a PDF, or a Word (.docx) document.")