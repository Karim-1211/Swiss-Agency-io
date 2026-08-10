from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

import models
import schemas
import auth
from dependencies import get_db, verify_admin_key

router = APIRouter(prefix="/admin", tags=["admin"])


@router.post("/agencies/approve-all")
def approve_all_agencies(db: Session = Depends(get_db), _: None = Depends(verify_admin_key)):
    pending = db.query(models.Agency).filter(models.Agency.is_approved == False).all()
    for agency in pending:
        agency.is_approved = True
    db.commit()
    return {"approved_count": len(pending)}


@router.post("/agencies/{agency_id}/reset-password")
def admin_reset_password(
    agency_id: int,
    payload: schemas.AdminPasswordReset,
    db: Session = Depends(get_db),
    _: None = Depends(verify_admin_key),
):
    agency = db.query(models.Agency).filter(models.Agency.id == agency_id).first()
    if not agency:
        raise HTTPException(status_code=404, detail="Agency not found")
    if len(payload.new_password) < 6:
        raise HTTPException(status_code=400, detail="Password should be at least 6 characters")
    agency.hashed_password = auth.hash_password(payload.new_password)
    db.commit()
    return {"reset": True, "agency_id": agency_id, "agency_name": agency.name}


@router.get("/agencies/pending", response_model=list[schemas.AgencyResponse])
def list_pending_agencies(db: Session = Depends(get_db), _: None = Depends(verify_admin_key)):
    return (
        db.query(models.Agency)
        .filter(models.Agency.is_approved == False)
        .order_by(models.Agency.id.desc())
        .all()
    )


@router.get("/reviews/pending", response_model=list[schemas.PendingReviewResponse])
def list_pending_reviews(db: Session = Depends(get_db), _: None = Depends(verify_admin_key)):
    reviews = (
        db.query(models.AgencyReview)
        .join(models.Agency)
        .filter(models.AgencyReview.verified == False)
        .order_by(models.AgencyReview.id.desc())
        .all()
    )
    return [
        {
            "id": r.id,
            "reviewer_name": r.reviewer_name,
            "reviewer_company": r.reviewer_company,
            "rating": r.rating,
            "review_text": r.review_text,
            "service_used": r.service_used,
            "project_description": r.project_description,
            "result_metric": r.result_metric,
            "verified": r.verified,
            "agency_id": r.agency_id,
            "agency_name": r.agency.name,
        }
        for r in reviews
    ]


@router.delete("/reviews/{review_id}")
def delete_review(review_id: int, db: Session = Depends(get_db), _: None = Depends(verify_admin_key)):
    review = db.query(models.AgencyReview).filter(models.AgencyReview.id == review_id).first()
    if not review:
        raise HTTPException(status_code=404, detail="Review not found")
    db.delete(review)
    db.commit()
    return {"deleted": True}


@router.post("/reviews/{review_id}/verify", response_model=schemas.ReviewResponse)
def verify_review(review_id: int, db: Session = Depends(get_db), _: None = Depends(verify_admin_key)):
    review = db.query(models.AgencyReview).filter(models.AgencyReview.id == review_id).first()
    if not review:
        raise HTTPException(status_code=404, detail="Review not found")
    review.verified = True
    db.commit()
    db.refresh(review)
    return review


@router.post("/agencies/{agency_id}/approve", response_model=schemas.AgencyResponse)
def approve_agency(agency_id: int, db: Session = Depends(get_db), _: None = Depends(verify_admin_key)):
    agency = db.query(models.Agency).filter(models.Agency.id == agency_id).first()
    if not agency:
        raise HTTPException(status_code=404, detail="Agency not found")
    agency.is_approved = True
    db.commit()
    db.refresh(agency)
    return agency


@router.post("/agencies/{agency_id}/feature", response_model=schemas.AgencyResponse)
def feature_agency(agency_id: int, db: Session = Depends(get_db), _: None = Depends(verify_admin_key)):
    agency = db.query(models.Agency).filter(models.Agency.id == agency_id).first()
    if not agency:
        raise HTTPException(status_code=404, detail="Agency not found")
    agency.is_featured = True
    db.commit()
    db.refresh(agency)
    return agency


@router.post("/agencies/{agency_id}/unapprove", response_model=schemas.AgencyResponse)
def unapprove_agency(agency_id: int, db: Session = Depends(get_db), _: None = Depends(verify_admin_key)):
    agency = db.query(models.Agency).filter(models.Agency.id == agency_id).first()
    if not agency:
        raise HTTPException(status_code=404, detail="Agency not found")
    agency.is_approved = False
    db.commit()
    db.refresh(agency)
    return agency


@router.post("/synonyms", response_model=schemas.SynonymResponse)
def create_synonym(
    synonym: schemas.SynonymCreate,
    db: Session = Depends(get_db),
    _: None = Depends(verify_admin_key),
):
    new_synonym = models.SearchSynonym(term=synonym.term.strip().lower(), category=synonym.category)
    db.add(new_synonym)
    db.commit()
    db.refresh(new_synonym)
    return new_synonym


@router.delete("/synonyms/{synonym_id}")
def delete_synonym(synonym_id: int, db: Session = Depends(get_db), _: None = Depends(verify_admin_key)):
    synonym = db.query(models.SearchSynonym).filter(models.SearchSynonym.id == synonym_id).first()
    if not synonym:
        raise HTTPException(status_code=404, detail="Synonym not found")
    db.delete(synonym)
    db.commit()
    return {"deleted": True, "synonym_id": synonym_id}


@router.delete("/agencies/{agency_id}")
def delete_agency(agency_id: int, db: Session = Depends(get_db), _: None = Depends(verify_admin_key)):
    agency = db.query(models.Agency).filter(models.Agency.id == agency_id).first()
    if not agency:
        raise HTTPException(status_code=404, detail="Agency not found")
    db.delete(agency)
    db.commit()
    return {"deleted": True, "agency_id": agency_id}