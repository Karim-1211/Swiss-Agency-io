from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

import models
import schemas
from dependencies import get_db

router = APIRouter(prefix="/synonyms", tags=["synonyms"])


@router.get("", response_model=list[schemas.SynonymResponse])
def list_synonyms(db: Session = Depends(get_db)):
    """Small, rarely-changing dataset - safe to fetch in full and cache
    client-side rather than looking it up per keystroke."""
    return db.query(models.SearchSynonym).all()