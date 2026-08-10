import os
import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile
from sqlalchemy.orm import Session

import models
import schemas
from dependencies import get_current_agency_id, get_current_client_id, get_db, get_optional_client_id
from matching import compute_agency_match
from project_builder import check_missing_fields, extract_project_from_image, extract_project_from_text
from proposal_builder import draft_agency_proposal
from proposal_comparator import compare_proposals
from rate_limit import limiter
from routers.agencies import _extract_pdf_text, _generate_pdf_thumbnail
from vision_service import ALLOWED_MIME_TYPES, MAX_IMAGE_BYTES, VisionServiceError

router = APIRouter(prefix="/projects", tags=["project-marketplace"])

PROJECT_ATTACHMENT_DIR = os.path.join("static", "project_attachments")
MAX_DOCUMENT_BYTES = 15 * 1024 * 1024
MAX_COMPARISON_PROPOSALS = 3
DOCX_MIME_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"


def _save_project_attachment(content: bytes, extension: str, is_pdf: bool) -> dict:
    os.makedirs(PROJECT_ATTACHMENT_DIR, exist_ok=True)
    filename = f"attachment_{datetime.now().strftime('%Y%m%d%H%M%S')}_{uuid.uuid4().hex[:8]}.{extension}"
    file_path = os.path.join(PROJECT_ATTACHMENT_DIR, filename)
    with open(file_path, "wb") as f:
        f.write(content)
    url = "/" + file_path.replace(os.sep, "/")
    thumbnail_url = _generate_pdf_thumbnail(content, PROJECT_ATTACHMENT_DIR, filename) if is_pdf else None
    return {"url": url, "filename": filename, "is_pdf": is_pdf, "thumbnail_url": thumbnail_url}


@router.post("/extract-text", response_model=schemas.ProjectExtractionResponse)
@limiter.limit("20/hour")
def extract_project_text(request: Request, payload: dict):
    text = (payload.get("text") or "").strip()
    language = (payload.get("language") or "en").strip()
    if not text:
        raise HTTPException(status_code=400, detail="Please describe your project first.")
    try:
        result = extract_project_from_text(text, language)
    except VisionServiceError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception:
        raise HTTPException(status_code=500, detail="Could not process this right now. Please try again.")
    return result


@router.post("/extract-file", response_model=schemas.ProjectExtractionResponse)
@limiter.limit("10/hour")
def extract_project_file(
    request: Request,
    file: UploadFile = File(...),
    description: str | None = Form(None),
    language: str = Form("en"),
):
    content = file.file.read()
    description = (description or "").strip() or None

    if file.content_type in ALLOWED_MIME_TYPES:
        if len(content) > MAX_IMAGE_BYTES:
            raise HTTPException(status_code=413, detail="This image is too large (max 8 MB).")
        try:
            result = extract_project_from_image(content, additional_context=description, language=language)
        except VisionServiceError as exc:
            raise HTTPException(status_code=400, detail=str(exc))
        except Exception:
            raise HTTPException(status_code=500, detail="Could not analyse this image right now. Please try again.")
        extension = {"image/png": "png", "image/jpeg": "jpg", "image/webp": "webp"}[file.content_type]
        result["attached_file"] = _save_project_attachment(content, extension, is_pdf=False)
        return result

    if file.content_type == "application/pdf":
        if len(content) > MAX_DOCUMENT_BYTES:
            raise HTTPException(status_code=413, detail="This PDF is too large (max 15 MB).")
        if not content.startswith(b"%PDF-"):
            raise HTTPException(status_code=400, detail="This doesn't look like a valid PDF file.")
        extracted_text = _extract_pdf_text(content)
        if not extracted_text.strip():
            raise HTTPException(status_code=400, detail="Could not read any text from this PDF - it may be a scanned image. Try uploading it as an image instead.")
        combined_text = f'Client\'s description: "{description}"\n\n---\n\nText from the uploaded document:\n{extracted_text}' if description else extracted_text
        try:
            result = extract_project_from_text(combined_text, language)
        except VisionServiceError as exc:
            raise HTTPException(status_code=400, detail=str(exc))
        attachment = _save_project_attachment(content, "pdf", is_pdf=True)
        attachment["extracted_text"] = extracted_text[:4000]
        result["attached_file"] = attachment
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
        if not extracted_text.strip():
            raise HTTPException(status_code=400, detail="This document doesn't seem to contain any readable text.")
        combined_text = f'Client\'s description: "{description}"\n\n---\n\nText from the uploaded document:\n{extracted_text}' if description else extracted_text
        try:
            result = extract_project_from_text(combined_text, language)
        except VisionServiceError as exc:
            raise HTTPException(status_code=400, detail=str(exc))
        attachment = _save_project_attachment(content, "docx", is_pdf=False)
        attachment["extracted_text"] = extracted_text[:4000]
        result["attached_file"] = attachment
        return result

    raise HTTPException(status_code=400, detail="Please upload an image, PDF, or Word document.")


@router.post("", response_model=schemas.ProjectBriefOwnerView)
@limiter.limit("10/hour")
def publish_project(
    request: Request,
    payload: schemas.ProjectBriefCreate,
    db: Session = Depends(get_db),
    current_client_id: int = Depends(get_current_client_id),
):
    brief_dict = payload.dict()
    missing = check_missing_fields(brief_dict)
    if missing:
        raise HTTPException(status_code=400, detail=f"Please fill in: {', '.join(missing)}")

    project = models.ProjectBrief(
        client_id=current_client_id,
        title=payload.title,
        category=payload.category,
        business_type=payload.business_type,
        challenge=payload.challenge,
        goals=payload.goals,
        deliverables=[d for d in payload.deliverables if d.strip()],
        budget_range=payload.budget_range,
        timeline=payload.timeline,
        canton=payload.canton,
        languages=payload.languages,
        additional_notes=payload.additional_notes,
        attachments=[a.dict() for a in payload.attachments],
    )
    db.add(project)
    db.commit()
    db.refresh(project)
    return project


@router.patch("/{project_id}/status", response_model=schemas.ProjectBriefOwnerView)
def update_project_status(
    project_id: int,
    payload: schemas.ProjectStatusUpdate,
    db: Session = Depends(get_db),
    current_client_id: int = Depends(get_current_client_id),
):
    if payload.status not in ("published", "closed"):
        raise HTTPException(status_code=400, detail="Status must be 'published' or 'closed'.")
    project = db.query(models.ProjectBrief).filter(models.ProjectBrief.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    if project.client_id != current_client_id:
        raise HTTPException(status_code=403, detail="You can only manage your own projects.")
    project.status = payload.status
    db.commit()
    db.refresh(project)
    return project


@router.post("/proposals/sample-work")
def upload_sample_work(
    file: UploadFile = File(...),
    current_agency_id: int = Depends(get_current_agency_id),
):
    """A standalone upload step, separate from submitting the proposal
    itself - the agency can attach/preview the file before deciding to
    submit. Reuses the exact same save/thumbnail logic as project brief
    attachments, no new upload machinery."""
    content = file.file.read()
    if file.content_type in ALLOWED_MIME_TYPES:
        if len(content) > MAX_IMAGE_BYTES:
            raise HTTPException(status_code=413, detail="This image is too large (max 8 MB).")
        extension = {"image/png": "png", "image/jpeg": "jpg", "image/webp": "webp"}[file.content_type]
        return _save_project_attachment(content, extension, is_pdf=False)
    if file.content_type == "application/pdf":
        if len(content) > MAX_DOCUMENT_BYTES:
            raise HTTPException(status_code=413, detail="This PDF is too large (max 15 MB).")
        if not content.startswith(b"%PDF-"):
            raise HTTPException(status_code=400, detail="This doesn't look like a valid PDF file.")
        return _save_project_attachment(content, "pdf", is_pdf=True)
    raise HTTPException(status_code=400, detail="Please upload an image or PDF for sample work.")


@router.get("", response_model=list[schemas.ProjectBriefPublic])
def list_projects(
    db: Session = Depends(get_db),
    category: str | None = Query(None),
    canton: str | None = Query(None),
    limit: int = Query(20, le=50),
    offset: int = Query(0, ge=0),
):
    q = db.query(models.ProjectBrief).filter(models.ProjectBrief.status == "published")
    if category:
        q = q.filter(models.ProjectBrief.category == category)
    if canton:
        q = q.filter(models.ProjectBrief.canton == canton)
    return q.order_by(models.ProjectBrief.created_at.desc()).offset(offset).limit(limit).all()


@router.get("/me", response_model=list[schemas.ProjectBriefOwnerView])
def list_my_projects(
    db: Session = Depends(get_db),
    current_client_id: int = Depends(get_current_client_id),
):
    return (
        db.query(models.ProjectBrief)
        .filter(models.ProjectBrief.client_id == current_client_id)
        .order_by(models.ProjectBrief.created_at.desc())
        .all()
    )


def _agency_rating(agency: models.Agency) -> float:
    if not agency.reviews:
        return 0.0
    return sum(r.rating for r in agency.reviews) / len(agency.reviews)


@router.get("/matched", response_model=list[schemas.MatchedProjectSummary])
def list_matched_projects(
    db: Session = Depends(get_db),
    current_agency_id: int = Depends(get_current_agency_id),
    limit: int = Query(20, le=50),
    offset: int = Query(0, ge=0),
    category: str | None = Query(None),
    budget_range: str | None = Query(None),
    sort: str = Query("match"),  # "match" (deterministic ranking, default) | "newest"
):
    agency = db.query(models.Agency).filter(models.Agency.id == current_agency_id).first()
    if not agency:
        raise HTTPException(status_code=404, detail="Agency not found")

    agency_categories = {s.category for s in agency.services if s.category}
    if not agency_categories:
        return []

    # A category filter narrows WITHIN what the agency already offers -
    # picking a category the agency doesn't actually provide would just
    # silently return nothing, which is confusing rather than a real
    # filter, so it's only honored if the agency can actually serve it.
    if category and category in agency_categories:
        agency_categories = {category}
    elif category:
        return []

    q = db.query(models.ProjectBrief).filter(
        models.ProjectBrief.status == "published",
        models.ProjectBrief.category.in_(agency_categories),
    )
    if budget_range:
        q = q.filter(models.ProjectBrief.budget_range == budget_range)
    projects = q.all()

    scored = [
        (compute_agency_match(agency, p.budget_range, p.canton, p.languages), p)
        for p in projects
    ]
    if sort == "newest":
        scored.sort(key=lambda pair: pair[1].created_at, reverse=True)
    else:
        scored.sort(key=lambda pair: pair[0][0], reverse=True)
    page = scored[offset:offset + limit]

    results = []
    for (score, explanation), p in page:
        item = schemas.MatchedProjectSummary.model_validate(p)
        item.match_score = score
        item.match_explanation = explanation
        results.append(item)
    return results


@router.get("/proposals/mine", response_model=list[schemas.ProjectProposalAgencyView])
def list_my_proposals(
    db: Session = Depends(get_db),
    current_agency_id: int = Depends(get_current_agency_id),
):
    return (
        db.query(models.ProjectProposal)
        .filter(models.ProjectProposal.agency_id == current_agency_id)
        .order_by(models.ProjectProposal.created_at.desc())
        .all()
    )


@router.post("/{project_id}/proposals/draft", response_model=schemas.ProjectProposalDraftResponse)
@limiter.limit("20/hour")
def draft_proposal_for_project(
    request: Request,
    project_id: int,
    language: str = Query("en"),
    db: Session = Depends(get_db),
    current_agency_id: int = Depends(get_current_agency_id),
):
    """AI-assisted first draft, built only from the real project details
    and the agency's own real profile - reviewed/edited by the agency
    before POST /{project_id}/proposals actually submits anything. Also
    suggests a relevant case study from the agency's OWN profile, matched
    by real text similarity - the agency can accept, swap, or drop it."""
    project = db.query(models.ProjectBrief).filter(models.ProjectBrief.id == project_id).first()
    if not project or project.status != "published":
        raise HTTPException(status_code=404, detail="Project not found")
    agency = db.query(models.Agency).filter(models.Agency.id == current_agency_id).first()
    if not agency:
        raise HTTPException(status_code=404, detail="Agency not found")

    proposal_text, suggested_case_study = draft_agency_proposal(project, agency, language)
    return {"proposal_text": proposal_text, "suggested_case_study": suggested_case_study}


@router.post("/{project_id}/proposals", response_model=schemas.ProjectProposalAgencyView)
@limiter.limit("30/hour")
def submit_proposal(
    request: Request,
    project_id: int,
    payload: schemas.ProjectProposalSubmit,
    db: Session = Depends(get_db),
    current_agency_id: int = Depends(get_current_agency_id),
):
    if not payload.proposal_text or not payload.proposal_text.strip():
        raise HTTPException(status_code=400, detail="Proposal text can't be empty")

    project = db.query(models.ProjectBrief).filter(models.ProjectBrief.id == project_id).first()
    if not project or project.status != "published":
        raise HTTPException(status_code=404, detail="Project not found")
    agency = db.query(models.Agency).filter(models.Agency.id == current_agency_id).first()
    if not agency:
        raise HTTPException(status_code=404, detail="Agency not found")

    match_score, match_explanation = compute_agency_match(
        agency, project.budget_range, project.canton, project.languages
    )

    case_study_dict = payload.case_study_reference.dict() if payload.case_study_reference else None
    sample_work_dict = payload.sample_work.dict() if payload.sample_work else None

    proposal = (
        db.query(models.ProjectProposal)
        .filter(models.ProjectProposal.project_id == project_id, models.ProjectProposal.agency_id == current_agency_id)
        .first()
    )
    if proposal:
        proposal.proposal_text = payload.proposal_text
        proposal.price_estimate = payload.price_estimate
        proposal.timeline_estimate = payload.timeline_estimate
        proposal.case_study_reference = case_study_dict
        proposal.sample_work = sample_work_dict
        proposal.match_score = match_score
        proposal.match_explanation = match_explanation
        proposal.status = "submitted"
    else:
        proposal = models.ProjectProposal(
            project_id=project_id,
            agency_id=current_agency_id,
            proposal_text=payload.proposal_text,
            price_estimate=payload.price_estimate,
            timeline_estimate=payload.timeline_estimate,
            case_study_reference=case_study_dict,
            sample_work=sample_work_dict,
            match_score=match_score,
            match_explanation=match_explanation,
        )
        db.add(proposal)

    db.commit()
    db.refresh(proposal)
    return proposal


@router.get("/{project_id}/my-proposal", response_model=schemas.ProjectProposalAgencyView | None)
def get_my_proposal_for_project(
    project_id: int,
    db: Session = Depends(get_db),
    current_agency_id: int = Depends(get_current_agency_id),
):
    return (
        db.query(models.ProjectProposal)
        .filter(models.ProjectProposal.project_id == project_id, models.ProjectProposal.agency_id == current_agency_id)
        .first()
    )


@router.get("/{project_id}/proposals", response_model=list[schemas.ProjectProposalClientView])
def list_proposals_for_project(
    project_id: int,
    db: Session = Depends(get_db),
    current_client_id: int = Depends(get_current_client_id),
):
    project = db.query(models.ProjectBrief).filter(models.ProjectBrief.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    if project.client_id != current_client_id:
        raise HTTPException(status_code=403, detail="You can only view proposals on your own projects.")

    # Includes accepted/declined too, not just still-open ones - once a
    # decision is made the client should still see WHO they picked and
    # who they didn't, not have the inbox go blank.
    proposals = (
        db.query(models.ProjectProposal)
        .filter(models.ProjectProposal.project_id == project_id, models.ProjectProposal.status.in_(["submitted", "accepted", "declined"]))
        .order_by(models.ProjectProposal.match_score.desc().nullslast())
        .all()
    )

    results = []
    for p in proposals:
        item = schemas.ProjectProposalClientView.model_validate(p)
        item.agency = schemas.ProposalAgencySummary(
            id=p.agency.id,
            name=p.agency.name,
            city=p.agency.city,
            canton=p.agency.canton,
            logo_url=p.agency.logo_url,
            average_rating=round(_agency_rating(p.agency), 1),
            review_count=len(p.agency.reviews),
            pricing_min=p.agency.pricing_min,
            pricing_max=p.agency.pricing_max,
        )
        results.append(item)
    return results


@router.post("/{project_id}/proposals/compare", response_model=schemas.ProposalComparisonResponse)
@limiter.limit("20/hour")
def compare_project_proposals(
    request: Request,
    project_id: int,
    payload: schemas.ProposalComparisonRequest,
    db: Session = Depends(get_db),
    current_client_id: int = Depends(get_current_client_id),
):
    """Phase 3, move 3 - reads 2-3 real proposals side by side and
    surfaces what's worth asking about in each. Never ranks or picks a
    winner - see proposal_comparator.py for why this exists alongside
    (not instead of) the structured comparison table."""
    project = db.query(models.ProjectBrief).filter(models.ProjectBrief.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    if project.client_id != current_client_id:
        raise HTTPException(status_code=403, detail="You can only compare proposals on your own projects.")
    if not (2 <= len(payload.proposal_ids) <= MAX_COMPARISON_PROPOSALS):
        raise HTTPException(status_code=400, detail=f"Select between 2 and {MAX_COMPARISON_PROPOSALS} proposals to compare.")

    proposals = (
        db.query(models.ProjectProposal)
        .filter(models.ProjectProposal.project_id == project_id, models.ProjectProposal.id.in_(payload.proposal_ids))
        .all()
    )
    if len(proposals) != len(payload.proposal_ids):
        raise HTTPException(status_code=404, detail="One or more proposals not found on this project.")

    notes_by_id = compare_proposals(project, proposals)
    return {"items": [{"proposal_id": pid, "worth_asking_about": notes} for pid, notes in notes_by_id.items()]}


@router.post("/{project_id}/proposals/{proposal_id}/accept", response_model=schemas.ProjectBriefOwnerView)
def accept_proposal(
    project_id: int,
    proposal_id: int,
    db: Session = Depends(get_db),
    current_client_id: int = Depends(get_current_client_id),
):
    """Phase 3, move 1 - the actual decision action. Accepting one
    proposal automatically declines every other still-open proposal on
    this project (a real downstream effect, not just a label on the one
    picked) and moves the project itself to 'awarded', which naturally
    removes it from the public marketplace and every agency's matched-
    projects view - both already filter to status == 'published'."""
    project = db.query(models.ProjectBrief).filter(models.ProjectBrief.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    if project.client_id != current_client_id:
        raise HTTPException(status_code=403, detail="You can only manage proposals on your own projects.")
    if project.status == "awarded":
        raise HTTPException(status_code=400, detail="This project has already been awarded to an agency.")

    proposal = (
        db.query(models.ProjectProposal)
        .filter(models.ProjectProposal.id == proposal_id, models.ProjectProposal.project_id == project_id)
        .first()
    )
    if not proposal or proposal.status != "submitted":
        raise HTTPException(status_code=404, detail="Proposal not found or no longer available.")

    proposal.status = "accepted"

    other_open_proposals = (
        db.query(models.ProjectProposal)
        .filter(
            models.ProjectProposal.project_id == project_id,
            models.ProjectProposal.id != proposal_id,
            models.ProjectProposal.status == "submitted",
        )
        .all()
    )
    for other in other_open_proposals:
        other.status = "declined"

    project.status = "awarded"
    project.selected_agency_id = proposal.agency_id

    db.commit()
    db.refresh(project)
    return project


@router.get("/{project_id}", response_model=schemas.ProjectBriefPublic)
def get_project(
    project_id: int,
    db: Session = Depends(get_db),
    current_client_id: int | None = Depends(get_optional_client_id),
):
    project = db.query(models.ProjectBrief).filter(models.ProjectBrief.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    # A published project is visible to everyone, same as always. A
    # closed or awarded one is no longer meant for public browsing - but
    # the client who owns it still needs to see its final state (who they
    # picked, what happened) rather than getting locked out of their own
    # project the moment they accept a proposal.
    if project.status != "published" and project.client_id != current_client_id:
        raise HTTPException(status_code=404, detail="Project not found")
    return project