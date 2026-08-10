from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

import models
import schemas
from dependencies import get_db

router = APIRouter(tags=["reviews"])


@router.post("/agencies/{agency_id}/reviews", response_model=schemas.ReviewResponse)
def create_review(
    agency_id: int,
    review: schemas.ReviewCreate,
    db: Session = Depends(get_db),
):
    agency = db.query(models.Agency).filter(models.Agency.id == agency_id).first()
    if not agency:
        raise HTTPException(status_code=404, detail="Agency not found")
    if review.rating < 1 or review.rating > 5:
        raise HTTPException(status_code=400, detail="Rating must be between 1 and 5")
    new_review = models.AgencyReview(
        reviewer_name=review.reviewer_name,
        reviewer_company=review.reviewer_company,
        rating=review.rating,
        review_text=review.review_text,
        service_used=review.service_used,
        project_description=review.project_description,
        result_metric=review.result_metric,
        agency_id=agency_id,
        verified=False,
    )
    db.add(new_review)
    db.commit()
    db.refresh(new_review)
    return new_review


@router.get("/agencies/{agency_id}/reviews", response_model=list[schemas.ReviewResponse])
def get_agency_reviews(agency_id: int, db: Session = Depends(get_db)):
    return (
        db.query(models.AgencyReview)
        .filter(models.AgencyReview.agency_id == agency_id)
        .all()
    )


@router.get("/reviews/recent", response_model=list[schemas.RecentReviewResponse])
def get_recent_reviews(limit: int = 10, db: Session = Depends(get_db)):
    reviews = (
        db.query(models.AgencyReview)
        .join(models.Agency)
        .filter(models.Agency.is_approved == True)
        .order_by(models.AgencyReview.id.desc())
        .limit(limit)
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