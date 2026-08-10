import os
import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

import models
import schemas
import embeddings
import ollama_client
import pdf_generator
from dependencies import get_db, get_optional_client_id
from utils import agency_serves_canton
from matching import compute_agency_match, compute_agency_match_evidence
from routers.services import CATEGORY_DESCRIPTIONS

router = APIRouter(prefix="/advisor", tags=["advisor"])

TYPICAL_PRICE_BANDS = {
    "SEO": "CHF 800-2,500/mo for an ongoing retainer",
    "Paid Ads": "CHF 1,000-3,000/mo for management (excluding ad spend)",
    "Web Design": "CHF 2,000-8,000 as a one-time project",
    "Social Media": "CHF 600-2,000/mo for ongoing content and management",
    "AI Automation": "CHF 400-1,500 depending on complexity",
    "AI Chatbot": "CHF 500-2,000 for setup, plus ongoing maintenance",
    "Appointment Automation": "CHF 300-1,200 for setup",
    "Artificial Intelligence": "Varies widely depending on scope",
}

LOW_BUDGET_MARKERS = ["Under CHF 500"]

# "Artificial Intelligence" is a deliberately general bucket in the
# taxonomy (see CATEGORY_DESCRIPTIONS in routers/services.py) - but real
# agencies always tag their services with the more specific category
# instead ("AI Automation", "AI Chatbot", etc.), never the literal general
# label. An exact-string match on "Artificial Intelligence" alone would
# therefore always return zero agencies, even when several genuinely do
# AI work. When the advisor recommends the general bucket, broaden the
# agency search to include its specific siblings too.
CATEGORY_MATCH_GROUPS = {
    "Artificial Intelligence": ["Artificial Intelligence", "AI Automation", "AI Chatbot", "Appointment Automation"],
}


@router.post("/conversations", response_model=schemas.StartConversationResponse)
def start_conversation(
    payload: schemas.StartConversationRequest,
    db: Session = Depends(get_db),
    client_id: int = Depends(get_optional_client_id),
):
    token = payload.session_token or str(uuid.uuid4())

    existing = db.query(models.ChatConversation).filter(models.ChatConversation.session_token == token).first()
    if existing:
        return {"conversation_id": existing.id}

    conversation = models.ChatConversation(
        session_token=token,
        client_id=client_id,
        status="in_progress",
    )
    db.add(conversation)
    db.commit()
    db.refresh(conversation)
    return {"conversation_id": conversation.id}


@router.post("/conversations/{conversation_id}/messages", response_model=schemas.ChatMessageResponse)
def log_message(
    conversation_id: int,
    message: schemas.LogMessageRequest,
    db: Session = Depends(get_db),
):
    conversation = db.query(models.ChatConversation).filter(models.ChatConversation.id == conversation_id).first()
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")
    new_message = models.ChatMessage(
        conversation_id=conversation_id,
        role=message.role,
        step_key=message.step_key,
        content=message.content,
    )
    db.add(new_message)
    db.commit()
    db.refresh(new_message)
    return new_message


@router.get("/conversations/{conversation_id}", response_model=schemas.ConversationDetail)
def get_conversation(conversation_id: int, db: Session = Depends(get_db)):
    conversation = db.query(models.ChatConversation).filter(models.ChatConversation.id == conversation_id).first()
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")

    result = None
    if conversation.assessment:
        result = _assessment_to_result(conversation.assessment, db)

    return {
        "id": conversation.id,
        "status": conversation.status,
        "messages": conversation.messages,
        "result": result,
    }


@router.post("/conversations/{conversation_id}/finalize", response_model=schemas.AdvisorResult)
def finalize_conversation(
    conversation_id: int,
    answers: schemas.AdvisorAnswers,
    db: Session = Depends(get_db),
):
    conversation = db.query(models.ChatConversation).filter(models.ChatConversation.id == conversation_id).first()
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")

    # ── Marketing score: simple, transparent point rules - not a precise
    # scientific measure, just a quick directional estimate. ──
    score = 30
    if answers.has_website == "Yes":
        score += 20
    if answers.gbp_active == "Yes":
        score += 20
    elif answers.gbp_active == "Not sure":
        score += 5
    if answers.running_ads == "Yes":
        score += 15
    lang_count = len([l for l in (answers.languages or "").split(",") if l.strip()])
    score += 10 if lang_count >= 2 else 5
    if answers.customer_source in ("Online search", "Social media"):
        score += 5
    score = min(score, 100)

    # ── Recommended category: real vector search against the challenge
    # text, same model and categories the rest of the site uses. ──
    if answers.challenge and answers.challenge.strip():
        ranked = embeddings.rank_categories(answers.challenge.strip(), CATEGORY_DESCRIPTIONS)
        recommended_category = ranked[0]["category"]
    else:
        recommended_category = "SEO"

    # ── Quick wins and risks: templated, driven directly by their answers. ──
    quick_wins = []
    if answers.has_website == "No":
        quick_wins.append("A simple, professional website with clear contact details gives you a real home base online.")
    if answers.gbp_active in ("No", "Not sure"):
        quick_wins.append("Setting up or completing your Google Business Profile is one of the fastest ways to show up in local searches.")
    if answers.running_ads == "No" and answers.goal_speed in ("Quick results", "Both"):
        quick_wins.append("Since you want quick results, a modest paid ads budget can generate visibility much faster than organic growth alone.")
    if not quick_wins:
        quick_wins.append("Your fundamentals already look solid - the matched agencies below can help you go further in a specific area.")

    risks = []
    if answers.gbp_active == "No":
        risks.append("Without an active Google Business Profile, nearby customers searching for your services may not find you at all.")
    if answers.has_website == "No" and answers.running_ads == "No":
        risks.append("Without a website or ads, most new customers will only find you by word of mouth, which limits how fast you can grow.")
    if answers.budget_range and any(marker in answers.budget_range for marker in LOW_BUDGET_MARKERS) and answers.goal_speed in ("Quick results", "Both"):
        risks.append("Fast results on a very small budget can be difficult - it may be worth adjusting either your timeline or your budget expectations.")
    if not risks:
        risks.append("No major red flags in your answers - the main task now is picking the right partner from the matches below.")

    # ── Budget guidance: compares their stated range against a typical
    # band for the recommended category. ──
    typical = TYPICAL_PRICE_BANDS.get(recommended_category, "pricing that varies depending on scope")
    budget_guidance = f"For {recommended_category}, typical pricing runs around {typical}."
    if answers.budget_range and any(marker in answers.budget_range for marker in LOW_BUDGET_MARKERS):
        budget_guidance += " Your stated budget is on the lower end for this category - some agencies offer smaller starter packages, so it's worth asking directly."

    # ── Project brief: a formatted summary of their own answers, nothing
    # invented. Visual findings (if any) are shown separately and clearly
    # labeled - they were never part of what determined the recommended
    # category above. ──
    project_brief = (
        f"Business challenge: {answers.challenge or 'Not specified'}\n"
        f"Website: {answers.has_website or 'Not specified'} | "
        f"Google Business Profile active: {answers.gbp_active or 'Not specified'}\n"
        f"Main customer source: {answers.customer_source or 'Not specified'} | "
        f"Languages: {answers.languages or 'Not specified'}\n"
        f"Goal: {answers.goal_speed or 'Not specified'} | "
        f"Monthly budget: {answers.budget_range or 'Not specified'} | "
        f"Running ads: {answers.running_ads or 'Not specified'}\n"
        f"Canton: {answers.canton or 'Not specified'}\n"
        f"Recommended focus: {recommended_category}"
    )
    if answers.visual_context and answers.visual_context.strip():
        project_brief += f"\n\nAdditional context from an uploaded screenshot (not used to determine the recommended focus above):\n{answers.visual_context.strip()}"

    # ── Matched agencies: real query against the real directory, ranked
    # by the weighted match score - not just raw star rating. ──
    # Deduplicated by ID first, then full rows fetched separately - a
    # plain .distinct() across the whole Agency row fails in Postgres now
    # that the model includes JSON columns (profile_seo, case_studies,
    # etc.), since the json type has no equality operator for DISTINCT to
    # use. jsonb would support it, but changing column types needs a
    # migration - this sidesteps the problem without touching the schema.
    category_group = CATEGORY_MATCH_GROUPS.get(recommended_category, [recommended_category])
    candidate_ids = (
        db.query(models.Agency.id)
        .join(models.Service)
        .filter(models.Service.category.in_(category_group), models.Agency.is_approved == True)
        .distinct()
        .all()
    )
    candidates = (
        db.query(models.Agency)
        .filter(models.Agency.id.in_([row[0] for row in candidate_ids]))
        .all()
    )
    if answers.canton:
        candidates = [a for a in candidates if agency_serves_canton(a, answers.canton)]

    def _rating(agency):
        if not agency.reviews:
            return 0
        return sum(r.rating for r in agency.reviews) / len(agency.reviews)

    scored_candidates = [
        (compute_agency_match(a, answers.budget_range, answers.canton, answers.languages), a)
        for a in candidates
    ]
    scored_candidates.sort(key=lambda pair: pair[0][0], reverse=True)
    top_agencies = scored_candidates[:3]

    matched_agencies = [
        {
            "id": a.id,
            "name": a.name,
            "city": a.city,
            "canton": a.canton,
            "average_rating": round(_rating(a), 1),
            "review_count": len(a.reviews),
            "pricing_min": a.pricing_min,
            "pricing_max": a.pricing_max,
            "match_score": score,
            "match_explanation": explanation,
            "match_evidence": compute_agency_match_evidence(
                a, answers.budget_range, answers.canton, answers.languages, recommended_category
            ),
        }
        for (score, explanation), a in top_agencies
    ]

    # ── Save it ──
    existing = db.query(models.AdvisorAssessment).filter(
        models.AdvisorAssessment.conversation_id == conversation_id
    ).first()
    if existing:
        db.delete(existing)
        db.flush()

    assessment = models.AdvisorAssessment(
        conversation_id=conversation_id,
        challenge=answers.challenge,
        has_website=answers.has_website,
        gbp_active=answers.gbp_active,
        customer_source=answers.customer_source,
        languages=answers.languages,
        goal_speed=answers.goal_speed,
        budget_range=answers.budget_range,
        running_ads=answers.running_ads,
        canton=answers.canton,
        marketing_score=score,
        recommended_category=recommended_category,
        quick_wins="\n".join(quick_wins),
        risks="\n".join(risks),
        budget_guidance=budget_guidance,
        project_brief=project_brief,
        matched_agency_ids=",".join(str(a["id"]) for a in matched_agencies),
    )
    db.add(assessment)
    conversation.status = "completed"
    db.commit()

    return {
        "marketing_score": score,
        "recommended_category": recommended_category,
        "quick_wins": quick_wins,
        "risks": risks,
        "budget_guidance": budget_guidance,
        "project_brief": project_brief,
        "matched_agencies": matched_agencies,
    }


@router.post("/conversations/{conversation_id}/select-agency", response_model=schemas.SelectAgencyResponse)
def select_agency(
    conversation_id: int,
    payload: schemas.SelectAgencyRequest,
    db: Session = Depends(get_db),
):
    conversation = db.query(models.ChatConversation).filter(models.ChatConversation.id == conversation_id).first()
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")
    assessment = conversation.assessment
    if not assessment:
        raise HTTPException(status_code=400, detail="This conversation doesn't have a completed assessment yet")

    # Only allow selecting an agency that was actually matched for this
    # assessment - not an arbitrary agency id from the client.
    matched_ids = [int(i) for i in (assessment.matched_agency_ids or "").split(",") if i.strip()]
    if payload.agency_id not in matched_ids:
        raise HTTPException(status_code=400, detail="That agency wasn't one of the matches for this assessment")

    agency = db.query(models.Agency).filter(models.Agency.id == payload.agency_id).first()
    if not agency:
        raise HTTPException(status_code=404, detail="Agency not found")

    # Picking a (possibly different) agency invalidates any draft/PDF/lead
    # that may already exist for a previous selection, so the state can't
    # end up referencing the wrong agency.
    assessment.selected_agency_id = agency.id
    assessment.draft_proposal_text = None
    assessment.proposal_pdf_path = None
    assessment.lead_id = None
    db.commit()
    db.refresh(assessment)

    def _rating(a):
        if not a.reviews:
            return 0
        return sum(r.rating for r in a.reviews) / len(a.reviews)

    return {
        "conversation_id": conversation.id,
        "selected_agency": {
            "id": agency.id,
            "name": agency.name,
            "city": agency.city,
            "canton": agency.canton,
            "average_rating": round(_rating(agency), 1),
            "review_count": len(agency.reviews),
            "pricing_min": agency.pricing_min,
            "pricing_max": agency.pricing_max,
        },
    }


@router.post("/conversations/{conversation_id}/draft-proposal", response_model=schemas.DraftProposalResponse)
def draft_proposal(
    conversation_id: int,
    payload: schemas.DraftProposalRequest,
    db: Session = Depends(get_db),
):
    conversation = db.query(models.ChatConversation).filter(models.ChatConversation.id == conversation_id).first()
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")
    assessment = conversation.assessment
    if not assessment:
        raise HTTPException(status_code=400, detail="This conversation doesn't have a completed assessment yet")
    if not assessment.selected_agency_id:
        raise HTTPException(status_code=400, detail="Please select an agency before drafting a proposal")

    if not payload.project_description or not payload.project_description.strip():
        raise HTTPException(status_code=400, detail="Please describe the project first")
    if not payload.business_name or not payload.business_name.strip():
        raise HTTPException(status_code=400, detail="Please provide a business name")

    agency = db.query(models.Agency).filter(models.Agency.id == assessment.selected_agency_id).first()
    if not agency:
        raise HTTPException(status_code=404, detail="Selected agency not found")

    client_name = (payload.contact_name or payload.business_name).strip()

    proposal_text = ollama_client.draft_proposal(
        project_description=payload.project_description,
        category=assessment.recommended_category or "your recommended service",
        budget_range=assessment.budget_range,
        timeline=assessment.goal_speed,
        canton=assessment.canton,
        agency_name=agency.name,
        client_name=client_name,
        agency_description=agency.description,
        agency_service_names=[s.name for s in agency.services] if agency.services else None,
    )

    # Persist so the draft survives a page reload and can be edited/re-sent
    # later without the client having to redescribe the project.
    assessment.project_description = payload.project_description
    assessment.draft_proposal_text = proposal_text
    db.commit()

    return {"proposal_text": proposal_text}


@router.post("/conversations/{conversation_id}/finalize-proposal", response_model=schemas.FinalizeProposalResponse)
def finalize_proposal(
    conversation_id: int,
    payload: schemas.FinalizeProposalRequest,
    db: Session = Depends(get_db),
):
    conversation = db.query(models.ChatConversation).filter(models.ChatConversation.id == conversation_id).first()
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")
    assessment = conversation.assessment
    if not assessment:
        raise HTTPException(status_code=400, detail="This conversation doesn't have a completed assessment yet")
    if not assessment.selected_agency_id:
        raise HTTPException(status_code=400, detail="Please select an agency before sending a proposal")
    if not payload.proposal_text or not payload.proposal_text.strip():
        raise HTTPException(status_code=400, detail="Proposal text can't be empty")
    if not payload.business_name or not payload.business_name.strip():
        raise HTTPException(status_code=400, detail="Please provide a business name")

    # Prefer the logged-in client's saved details so they never have to
    # retype what the platform already knows - only fall back to what was
    # submitted in this request when browsing anonymously (conversation
    # has no linked client).
    client = conversation.client
    contact_name = payload.contact_name or (client.name if client else None)
    contact_email = payload.contact_email or (client.email if client else None)
    phone = payload.phone or (client.phone if client else None)

    if not contact_email:
        raise HTTPException(status_code=400, detail="Please provide a contact email")

    agency = db.query(models.Agency).filter(models.Agency.id == assessment.selected_agency_id).first()
    if not agency:
        raise HTTPException(status_code=404, detail="Selected agency not found")

    pdf_path = pdf_generator.generate_proposal_pdf(
        conversation_id=conversation.id,
        agency_name=agency.name,
        client_business_name=payload.business_name,
        category=assessment.recommended_category,
        budget_range=assessment.budget_range,
        timeline=assessment.goal_speed,
        canton=assessment.canton,
        proposal_text=payload.proposal_text,
    )
    # Normalize to a forward-slash URL regardless of OS path separators,
    # e.g. "static/proposals/x.pdf" -> "/static/proposals/x.pdf"
    proposal_pdf_url = "/" + pdf_path.replace(os.sep, "/")

    match_score, match_explanation = compute_agency_match(
        agency, assessment.budget_range, assessment.canton, assessment.languages
    )

    lead = models.Lead(
        contact_name=contact_name,
        business_name=payload.business_name,
        contact_email=contact_email,
        phone=phone,
        company_website=payload.company_website,
        message=payload.proposal_text,
        matched_category=assessment.recommended_category,
        budget_range=assessment.budget_range,
        timeline=assessment.goal_speed,
        quiz_answers_summary=assessment.project_brief,
        agency_id=agency.id,
        client_id=conversation.client_id,
        match_score=match_score,
        match_explanation=match_explanation,
    )
    db.add(lead)
    db.flush()  # populates lead.id before commit, so we can attach it below

    assessment.draft_proposal_text = payload.proposal_text
    assessment.proposal_pdf_path = pdf_path
    assessment.lead_id = lead.id
    db.commit()
    db.refresh(lead)

    return {
        "lead_id": lead.id,
        "proposal_pdf_url": proposal_pdf_url,
    }


def _assessment_to_result(assessment: models.AdvisorAssessment, db: Session):
    agency_ids = [int(i) for i in (assessment.matched_agency_ids or "").split(",") if i.strip()]
    agencies = db.query(models.Agency).filter(models.Agency.id.in_(agency_ids)).all() if agency_ids else []
    by_id = {a.id: a for a in agencies}

    def _rating(agency):
        if not agency.reviews:
            return 0
        return sum(r.rating for r in agency.reviews) / len(agency.reviews)

    matched_agencies = []
    for aid in agency_ids:
        a = by_id.get(aid)
        if not a:
            continue
        score, explanation = compute_agency_match(a, assessment.budget_range, assessment.canton, assessment.languages)
        matched_agencies.append({
            "id": a.id,
            "name": a.name,
            "city": a.city,
            "canton": a.canton,
            "average_rating": round(_rating(a), 1),
            "review_count": len(a.reviews),
            "pricing_min": a.pricing_min,
            "pricing_max": a.pricing_max,
            "match_score": score,
            "match_explanation": explanation,
        })

    return {
        "marketing_score": assessment.marketing_score,
        "recommended_category": assessment.recommended_category,
        "quick_wins": (assessment.quick_wins or "").split("\n"),
        "risks": (assessment.risks or "").split("\n"),
        "budget_guidance": assessment.budget_guidance,
        "project_brief": assessment.project_brief,
        "matched_agencies": matched_agencies,
    }