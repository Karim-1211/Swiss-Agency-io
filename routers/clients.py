from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

import models
import schemas
import auth
from dependencies import get_db, get_current_client_id
from utils import agency_with_rating

router = APIRouter(prefix="/clients", tags=["clients"])


@router.post("/signup", response_model=schemas.ClientResponse)
def signup_client(client: schemas.ClientSignup, db: Session = Depends(get_db)):
    existing = db.query(models.Client).filter(models.Client.email == client.email).first()
    if existing:
        raise HTTPException(status_code=400, detail="An account with this email already exists")
    hashed = auth.hash_password(client.password)
    new_client = models.Client(
        name=client.name,
        email=client.email,
        phone=client.phone,
        hashed_password=hashed,
    )
    db.add(new_client)
    db.commit()
    db.refresh(new_client)
    return new_client


@router.post("/login")
def login_client(credentials: schemas.ClientLogin, db: Session = Depends(get_db)):
    client = db.query(models.Client).filter(models.Client.email == credentials.email).first()
    if not client:
        return {"success": False, "message": "Account not found"}
    if not auth.verify_password(credentials.password, client.hashed_password):
        return {"success": False, "message": "Incorrect password"}
    token = auth.create_client_access_token(client.id)
    return {
        "success": True,
        "client_id": client.id,
        "name": client.name,
        "access_token": token,
    }


@router.get("/me", response_model=schemas.ClientResponse)
def get_my_client_profile(
    db: Session = Depends(get_db),
    client_id: int = Depends(get_current_client_id),
):
    client = db.query(models.Client).filter(models.Client.id == client_id).first()
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    return client


@router.get("/me/leads", response_model=list[schemas.ClientLeadResponse])
def get_my_client_leads(
    db: Session = Depends(get_db),
    client_id: int = Depends(get_current_client_id),
):
    leads = (
        db.query(models.Lead)
        .join(models.Agency)
        .filter(models.Lead.client_id == client_id)
        .order_by(models.Lead.id.desc())
        .all()
    )
    return [
        {
            "id": l.id,
            "business_name": l.business_name,
            "matched_category": l.matched_category,
            "budget_range": l.budget_range,
            "business_type": l.business_type,
            "timeline": l.timeline,
            "status": l.status,
            "agency_id": l.agency_id,
            "agency_name": l.agency.name,
            "contact_revealed": l.contact_revealed,
            "is_multi_request": l.is_multi_request,
            "match_score": l.match_score,
            "match_explanation": l.match_explanation,
        }
        for l in leads
    ]


@router.get("/me/saved", response_model=list[schemas.AgencyResponse])
def get_my_saved_agencies(
    db: Session = Depends(get_db),
    client_id: int = Depends(get_current_client_id),
):
    saved = db.query(models.SavedAgency).filter(models.SavedAgency.client_id == client_id).all()
    agency_ids = [s.agency_id for s in saved]
    if not agency_ids:
        return []
    agencies = db.query(models.Agency).filter(models.Agency.id.in_(agency_ids)).all()
    return [agency_with_rating(a) for a in agencies]


@router.post("/me/saved/{agency_id}")
def save_agency(
    agency_id: int,
    db: Session = Depends(get_db),
    client_id: int = Depends(get_current_client_id),
):
    agency = db.query(models.Agency).filter(models.Agency.id == agency_id).first()
    if not agency:
        raise HTTPException(status_code=404, detail="Agency not found")
    existing = (
        db.query(models.SavedAgency)
        .filter(models.SavedAgency.client_id == client_id, models.SavedAgency.agency_id == agency_id)
        .first()
    )
    if existing:
        return {"saved": True, "agency_id": agency_id}
    entry = models.SavedAgency(client_id=client_id, agency_id=agency_id)
    db.add(entry)
    db.commit()
    return {"saved": True, "agency_id": agency_id}


@router.delete("/me/saved/{agency_id}")
def unsave_agency(
    agency_id: int,
    db: Session = Depends(get_db),
    client_id: int = Depends(get_current_client_id),
):
    entry = (
        db.query(models.SavedAgency)
        .filter(models.SavedAgency.client_id == client_id, models.SavedAgency.agency_id == agency_id)
        .first()
    )
    if entry:
        db.delete(entry)
        db.commit()
    return {"saved": False, "agency_id": agency_id}