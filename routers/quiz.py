from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

import models
import schemas
from dependencies import get_db
from utils import agency_serves_canton

router = APIRouter(prefix="/quiz", tags=["quiz"])


@router.get("/questions", response_model=list[schemas.QuizQuestionResponse])
def get_quiz_questions(db: Session = Depends(get_db)):
    return (
        db.query(models.QuizQuestion)
        .order_by(models.QuizQuestion.order)
        .all()
    )


@router.post("/submit", response_model=schemas.QuizResult)
def submit_quiz(submission: schemas.QuizAnswerSubmission, db: Session = Depends(get_db)):
    options = (
        db.query(models.QuizOption)
        .filter(models.QuizOption.id.in_(submission.selected_option_ids))
        .all()
    )
    if not options:
        raise HTTPException(status_code=400, detail="No valid options provided")

    category_counts: dict = {}
    for option in options:
        category_counts[option.category] = category_counts.get(option.category, 0) + 1

    recommended_category = max(category_counts, key=category_counts.get)

    # Deduplicated by ID first, then full rows fetched - see the identical
    # fix and explanation in routers/advisor.py's finalize_conversation().
    candidate_ids = (
        db.query(models.Agency.id)
        .join(models.Service)
        .filter(
            models.Service.category == recommended_category,
            models.Agency.is_approved == True,
        )
        .distinct()
        .all()
    )
    matching_agencies = (
        db.query(models.Agency)
        .filter(models.Agency.id.in_([row[0] for row in candidate_ids]))
        .all()
    )
    if submission.canton:
        matching_agencies = [a for a in matching_agencies if agency_serves_canton(a, submission.canton)]

    return schemas.QuizResult(
        recommended_category=recommended_category,
        score_breakdown=category_counts,
        matching_agencies=matching_agencies,
    )