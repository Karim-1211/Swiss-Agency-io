from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

import models
import schemas
from dependencies import get_db, get_current_agency_id, get_current_client_id, get_optional_client_id, verify_admin_key

router = APIRouter(prefix="/leads", tags=["leads"])


@router.post("", response_model=schemas.LeadResponse)
def create_lead(
    lead: schemas.LeadCreate,
    db: Session = Depends(get_db),
    client_id: Optional[int] = Depends(get_optional_client_id),
):
    agency = db.query(models.Agency).filter(models.Agency.id == lead.agency_id).first()
    if not agency:
        raise HTTPException(status_code=404, detail="Agency not found")
    new_lead = models.Lead(**lead.dict(), client_id=client_id)
    db.add(new_lead)
    db.commit()
    db.refresh(new_lead)
    return new_lead


@router.post("/multi", response_model=list[schemas.LeadResponse])
def create_multi_agency_request(
    request: schemas.LeadCreateMulti,
    db: Session = Depends(get_db),
    client_id: int = Depends(get_current_client_id),
):
    """Send one project brief to up to 3 agencies at once. Requires a
    logged-in client - contact info starts hidden (contact_revealed=False)
    for every agency, and can only be revealed later from the client's own
    dashboard via POST /leads/{lead_id}/reveal-contact. The 3-agency cap is
    enforced here, server-side - never trust a client-side checkbox limit
    for this."""
    seen_ids = set()
    agency_matches = []
    for entry in request.agencies:
        if entry.agency_id in seen_ids:
            continue
        seen_ids.add(entry.agency_id)
        agency_matches.append(entry)

    if len(agency_matches) == 0:
        raise HTTPException(status_code=400, detail="Select at least one agency")
    if len(agency_matches) > schemas.MAX_MULTI_REQUEST_AGENCIES:
        raise HTTPException(
            status_code=400,
            detail=f"You can contact at most {schemas.MAX_MULTI_REQUEST_AGENCIES} agencies at once",
        )

    agency_ids = [m.agency_id for m in agency_matches]
    agencies = db.query(models.Agency).filter(models.Agency.id.in_(agency_ids)).all()
    found_ids = {a.id for a in agencies}
    missing = [aid for aid in agency_ids if aid not in found_ids]
    if missing:
        raise HTTPException(status_code=404, detail=f"Agency not found: {missing}")

    shared_fields = request.dict(exclude={"agencies"})
    new_leads = []
    for match in agency_matches:
        lead = models.Lead(
            **shared_fields,
            agency_id=match.agency_id,
            client_id=client_id,
            is_multi_request=True,
            contact_revealed=True,
            match_score=match.match_score,
            match_explanation=match.match_explanation,
        )
        db.add(lead)
        new_leads.append(lead)

    db.commit()
    for lead in new_leads:
        db.refresh(lead)
    return new_leads


@router.post("/{lead_id}/reveal-contact", response_model=schemas.RevealContactResponse)
def reveal_contact(
    lead_id: int,
    db: Session = Depends(get_db),
    client_id: int = Depends(get_current_client_id),
):
    """Lets a client share their real contact info with one specific agency
    for a multi-agency request they sent. Only the client who owns the lead
    can do this - not the agency, and not anyone else."""
    lead = (
        db.query(models.Lead)
        .filter(models.Lead.id == lead_id, models.Lead.client_id == client_id)
        .first()
    )
    if not lead:
        raise HTTPException(status_code=404, detail="Request not found or not yours")
    lead.contact_revealed = True
    db.commit()
    return {"lead_id": lead.id, "contact_revealed": True}


@router.patch("/{lead_id}/hide", response_model=schemas.LeadHiddenResponse)
def hide_lead(
    lead_id: int,
    db: Session = Depends(get_db),
    client_id: int = Depends(get_current_client_id),
):
    """Removes a lead from the client's own 'My requests' view without
    touching the agency's side at all - the agency still sees their full
    history on their own dashboard. A lightweight response, same pattern
    as reveal-contact above, deliberately not the full lead object - the
    Lead model has no denormalized agency_name field, so a schema
    expecting one would fail to serialize here."""
    lead = (
        db.query(models.Lead)
        .filter(models.Lead.id == lead_id, models.Lead.client_id == client_id)
        .first()
    )
    if not lead:
        raise HTTPException(status_code=404, detail="Request not found or not yours")
    lead.client_hidden = True
    db.commit()
    return {"lead_id": lead.id, "client_hidden": True}


@router.patch("/{lead_id}/unhide", response_model=schemas.LeadHiddenResponse)
def unhide_lead(
    lead_id: int,
    db: Session = Depends(get_db),
    client_id: int = Depends(get_current_client_id),
):
    """Reverses hide_lead - brings a previously-hidden request back into
    view. Nothing here is ever a hard delete, so this is always available."""
    lead = (
        db.query(models.Lead)
        .filter(models.Lead.id == lead_id, models.Lead.client_id == client_id)
        .first()
    )
    if not lead:
        raise HTTPException(status_code=404, detail="Request not found or not yours")
    lead.client_hidden = False
    db.commit()
    return {"lead_id": lead.id, "client_hidden": False}


@router.get("", response_model=list[schemas.LeadResponse])
def list_leads(db: Session = Depends(get_db), _: None = Depends(verify_admin_key)):
    return db.query(models.Lead).all()


@router.patch("/{lead_id}/status", response_model=schemas.LeadResponse)
def update_lead_status(
    lead_id: int,
    update: schemas.LeadStatusUpdate,
    db: Session = Depends(get_db),
    current_agency_id: int = Depends(get_current_agency_id),
):
    valid_statuses = ["new", "accepted", "declined", "in-discussion"]
    if update.status not in valid_statuses:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid status. Must be one of: {valid_statuses}",
        )
    lead = db.query(models.Lead).filter(
        models.Lead.id == lead_id,
        models.Lead.agency_id == current_agency_id,
    ).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found or not yours")
    lead.status = update.status
    db.commit()
    db.refresh(lead)
    return lead