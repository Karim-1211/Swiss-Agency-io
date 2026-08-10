from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

import models
import schemas
import embeddings
from dependencies import get_db, get_current_agency_id

router = APIRouter(prefix="/services", tags=["services"])
categories_router = APIRouter(prefix="/categories", tags=["services"])


@router.post("", response_model=schemas.ServiceResponse)
def create_service(
    service: schemas.ServiceCreate,
    db: Session = Depends(get_db),
    current_agency_id: int = Depends(get_current_agency_id),
):
    if service.agency_id != current_agency_id:
        raise HTTPException(status_code=403, detail="You can only add services to your own agency")
    new_service = models.Service(**service.dict())
    text_to_embed = embeddings.service_text(new_service.name, new_service.category, new_service.description)
    new_service.embedding = embeddings.compute_embedding(text_to_embed)
    db.add(new_service)
    db.commit()
    db.refresh(new_service)
    return new_service


@router.get("", response_model=list[schemas.ServiceResponse])
def list_services(db: Session = Depends(get_db)):
    return db.query(models.Service).all()


def _serialize_similar(service: models.Service, distance: float):
    agency = service.agency
    review_count = len(agency.reviews)
    avg_rating = round(sum(r.rating for r in agency.reviews) / review_count, 1) if review_count else 0
    return {
        "service_id": service.id,
        "service_name": service.name,
        "service_category": service.category,
        # pgvector's <=> operator returns cosine DISTANCE (0 = identical,
        # 2 = opposite). We convert to a similarity score (1 = identical)
        # so the frontend's "higher is better" ranking logic still works.
        "similarity": round(1 - float(distance), 3),
        "agency_id": agency.id,
        "agency_name": agency.name,
        "agency_city": agency.city,
        "agency_canton": agency.canton,
        "agency_average_rating": avg_rating,
        "agency_review_count": review_count,
    }


@router.get("/similar", response_model=list[schemas.SimilarServiceResult])
def find_similar_services(query: str, limit: int = 6, db: Session = Depends(get_db)):
    """Real vector search: embed the query text, then let pgvector find
    the nearest service vectors directly in Postgres via the <=> operator."""
    if not query or not query.strip():
        return []

    query_vector = embeddings.compute_embedding(query.strip())

    rows = (
        db.query(models.Service, models.Service.embedding.cosine_distance(query_vector).label("distance"))
        .join(models.Agency)
        .filter(models.Agency.is_approved == True, models.Service.embedding.isnot(None))
        .order_by("distance")
        .limit(limit)
        .all()
    )
    return [_serialize_similar(service, distance) for service, distance in rows]


@router.get("/{service_id}/similar", response_model=list[schemas.SimilarServiceResult])
def find_similar_to_service(service_id: int, limit: int = 6, db: Session = Depends(get_db)):
    """Given a specific service, find its nearest neighbors by vector
    distance in pgvector - 'pick a service, see similar ones'."""
    target = db.query(models.Service).filter(models.Service.id == service_id).first()
    if not target or target.embedding is None:
        raise HTTPException(status_code=404, detail="Service not found or has no embedding yet")

    rows = (
        db.query(models.Service, models.Service.embedding.cosine_distance(target.embedding).label("distance"))
        .join(models.Agency)
        .filter(
            models.Agency.is_approved == True,
            models.Service.embedding.isnot(None),
            models.Service.id != service_id,
        )
        .order_by("distance")
        .limit(limit)
        .all()
    )
    return [_serialize_similar(service, distance) for service, distance in rows]


CATEGORY_DESCRIPTIONS = {
    "Artificial Intelligence": "General artificial intelligence strategy and AI-powered marketing solutions",
    "AI Automation": "Automating repetitive business workflows, tasks and processes using AI",
    "AI Chatbot": "Conversational chatbots for customer support, booking and lead qualification",
    "Appointment Automation": "Automated scheduling, booking and appointment reminders",
    "Web Design": "Website design, development and branding",
    "Paid Ads": "Paid advertising campaigns across search and social platforms",
    "SEO": "Search engine optimization and organic search ranking improvement",
    "Social Media": "Social media content, strategy and community management",
    "Lead Generation": "Generating and qualifying new sales leads and prospects",
    "Content Marketing": "Content writing, copywriting, blogging and content strategy",
    "Branding & Design": "Graphic design, brand identity, logos and visual design",
}


@categories_router.get("/similar", response_model=list[schemas.CategoryRelevance])
def rank_categories_by_relevance(query: str):
    if not query or not query.strip():
        return [{"category": c, "similarity": 0.0} for c in CATEGORY_DESCRIPTIONS]
    return embeddings.rank_categories(query.strip(), CATEGORY_DESCRIPTIONS)


@router.patch("/{service_id}", response_model=schemas.ServiceResponse)
def update_service(
    service_id: int,
    update: schemas.ServiceUpdate,
    db: Session = Depends(get_db),
    current_agency_id: int = Depends(get_current_agency_id),
):
    service = db.query(models.Service).filter(models.Service.id == service_id).first()
    if not service:
        raise HTTPException(status_code=404, detail="Service not found")
    if service.agency_id != current_agency_id:
        raise HTTPException(status_code=403, detail="You can only edit your own services")
    for field, value in update.dict(exclude_unset=True).items():
        setattr(service, field, value)
    # Re-embed if any of the text that feeds the vector changed.
    if {"name", "category", "description"} & set(update.dict(exclude_unset=True).keys()):
        text_to_embed = embeddings.service_text(service.name, service.category, service.description)
        service.embedding = embeddings.compute_embedding(text_to_embed)
    db.commit()
    db.refresh(service)
    return service


@router.delete("/{service_id}")
def delete_service(
    service_id: int,
    db: Session = Depends(get_db),
    current_agency_id: int = Depends(get_current_agency_id),
):
    service = db.query(models.Service).filter(models.Service.id == service_id).first()
    if not service:
        raise HTTPException(status_code=404, detail="Service not found")
    if service.agency_id != current_agency_id:
        raise HTTPException(status_code=403, detail="You can only delete your own services")
    db.delete(service)
    db.commit()
    return {"deleted": True, "service_id": service_id}