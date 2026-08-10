from sqlalchemy import Column, Integer, String, Boolean, Text, ForeignKey, DateTime, Index, JSON
from sqlalchemy.orm import relationship
from database import Base
from datetime import datetime
from pgvector.sqlalchemy import Vector


class Agency(Base):
    __tablename__ = "agencies"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    city = Column(String, nullable=False)
    canton = Column(String, nullable=False)
    language = Column(String, nullable=False)
    website = Column(String, nullable=True)
    email = Column(String, unique=True, nullable=True)
    hashed_password = Column(String, nullable=True)

    description = Column(Text, nullable=True)
    logo_url = Column(String, nullable=True)
    cover_url = Column(String, nullable=True)
    team_size = Column(Integer, nullable=True)
    founded_year = Column(Integer, nullable=True)
    pricing_min = Column(Integer, nullable=True)
    pricing_max = Column(Integer, nullable=True)
    canton_coverage = Column(String, nullable=True)
    response_time_hours = Column(Integer, nullable=True)
    no_lock_in = Column(Boolean, default=False, nullable=False)
    is_featured = Column(Boolean, default=False, nullable=False)
    is_approved = Column(Boolean, default=False, nullable=False)
    profile_views = Column(Integer, default=0, nullable=False)

    industries = Column(String, nullable=True)
    availability = Column(String, nullable=True, default="available")
    min_project_size = Column(Integer, nullable=True)
    contract_types = Column(String, nullable=True)

    profile_seo = Column(JSON, nullable=True)
    certifications = Column(JSON, nullable=True)
    case_studies = Column(JSON, nullable=True)
    team_members = Column(JSON, nullable=True)

    services = relationship("Service", back_populates="agency", cascade="all, delete-orphan")
    leads = relationship("Lead", back_populates="agency", cascade="all, delete-orphan")
    reviews = relationship("AgencyReview", back_populates="agency", cascade="all, delete-orphan")
    profile_imports = relationship("AgencyProfileImport", back_populates="agency", cascade="all, delete-orphan")


class AgencyProfileImport(Base):
    __tablename__ = "agency_profile_imports"

    id = Column(Integer, primary_key=True, index=True)
    agency_id = Column(Integer, ForeignKey("agencies.id", ondelete="CASCADE"), nullable=False, index=True)
    website_url = Column(String, nullable=False)
    status = Column(String, default="processing", nullable=False)
    generated_profile = Column(JSON, nullable=True)
    source_pages = Column(JSON, nullable=True)
    warnings = Column(JSON, nullable=True)
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)
    confirmed_at = Column(DateTime, nullable=True)

    agency = relationship("Agency", back_populates="profile_imports")


class Service(Base):
    __tablename__ = "services"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    category = Column(String, nullable=False)
    price_band = Column(String, nullable=True)
    description = Column(String, nullable=True)
    starting_price = Column(Integer, nullable=True)

    embedding = Column(Vector(384), nullable=True)

    agency_id = Column(Integer, ForeignKey("agencies.id", ondelete="CASCADE"), nullable=False)
    agency = relationship("Agency", back_populates="services")

    __table_args__ = (
        Index(
            "services_embedding_idx",
            "embedding",
            postgresql_using="hnsw",
            postgresql_ops={"embedding": "vector_cosine_ops"},
        ),
    )


class Lead(Base):
    __tablename__ = "leads"

    id = Column(Integer, primary_key=True, index=True)
    contact_name = Column(String, nullable=True)
    business_name = Column(String, nullable=False)
    company_website = Column(String, nullable=True)
    contact_email = Column(String, nullable=False)
    phone = Column(String, nullable=True)
    message = Column(String, nullable=True)
    matched_category = Column(String, nullable=True)
    budget_range = Column(String, nullable=True)
    business_type = Column(String, nullable=True)
    timeline = Column(String, nullable=True)
    contract_preference = Column(String, nullable=True)
    status = Column(String, default="new", nullable=False)
    quiz_answers_summary = Column(Text, nullable=True)

    contact_revealed = Column(Boolean, default=True, nullable=False)
    is_multi_request = Column(Boolean, default=False, nullable=False)

    # Client-side-only visibility, deliberately separate from `status`.
    # Hiding a lead is something only the CLIENT sees the effect of - the
    # agency still needs their own full history of who contacted them,
    # so this never touches the agency's own dashboard view of the same
    # row. A real "get this off my list" action, not a delete that would
    # quietly erase the agency's record too.
    client_hidden = Column(Boolean, default=False, nullable=False)

    match_score = Column(Integer, nullable=True)
    match_explanation = Column(Text, nullable=True)

    agency_id = Column(Integer, ForeignKey("agencies.id", ondelete="CASCADE"), nullable=False)
    agency = relationship("Agency", back_populates="leads")

    client_id = Column(Integer, ForeignKey("clients.id"), nullable=True)
    client = relationship("Client", back_populates="leads")


class AgencyReview(Base):
    __tablename__ = "agency_reviews"

    id = Column(Integer, primary_key=True, index=True)
    reviewer_name = Column(String, nullable=False)
    reviewer_company = Column(String, nullable=True)
    rating = Column(Integer, nullable=False)
    review_text = Column(Text, nullable=False)
    service_used = Column(String, nullable=True)
    project_description = Column(Text, nullable=True)
    result_metric = Column(String, nullable=True)
    verified = Column(Boolean, default=False, nullable=False)

    agency_id = Column(Integer, ForeignKey("agencies.id", ondelete="CASCADE"), nullable=False)
    agency = relationship("Agency", back_populates="reviews")


class QuizQuestion(Base):
    __tablename__ = "quiz_questions"

    id = Column(Integer, primary_key=True, index=True)
    text = Column(String, nullable=False)
    order = Column(Integer, nullable=False)

    options = relationship("QuizOption", back_populates="question", cascade="all, delete-orphan")


class QuizOption(Base):
    __tablename__ = "quiz_options"

    id = Column(Integer, primary_key=True, index=True)
    text = Column(String, nullable=False)
    category = Column(String, nullable=False)

    question_id = Column(Integer, ForeignKey("quiz_questions.id", ondelete="CASCADE"), nullable=False)
    question = relationship("QuizQuestion", back_populates="options")


class Client(Base):
    __tablename__ = "clients"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    email = Column(String, unique=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    phone = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    leads = relationship("Lead", back_populates="client")
    saved_agencies = relationship("SavedAgency", back_populates="client", cascade="all, delete-orphan")
    project_briefs = relationship("ProjectBrief", back_populates="client", cascade="all, delete-orphan")


class SavedAgency(Base):
    __tablename__ = "saved_agencies"

    id = Column(Integer, primary_key=True, index=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    client_id = Column(Integer, ForeignKey("clients.id"), nullable=False)
    client = relationship("Client", back_populates="saved_agencies")

    agency_id = Column(Integer, ForeignKey("agencies.id"), nullable=False)
    agency = relationship("Agency")


class SearchSynonym(Base):
    __tablename__ = "search_synonyms"

    id = Column(Integer, primary_key=True, index=True)
    term = Column(String, nullable=False, index=True)
    category = Column(String, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class ChatConversation(Base):
    __tablename__ = "chat_conversations"

    id = Column(Integer, primary_key=True, index=True)
    session_token = Column(String, nullable=False, unique=True, index=True)
    client_id = Column(Integer, ForeignKey("clients.id", ondelete="SET NULL"), nullable=True)
    status = Column(String, default="in_progress", nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    client = relationship("Client")
    messages = relationship(
        "ChatMessage", back_populates="conversation", cascade="all, delete-orphan", order_by="ChatMessage.id"
    )
    assessment = relationship(
        "AdvisorAssessment", back_populates="conversation", uselist=False, cascade="all, delete-orphan"
    )


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id = Column(Integer, primary_key=True, index=True)
    conversation_id = Column(Integer, ForeignKey("chat_conversations.id", ondelete="CASCADE"), nullable=False)
    role = Column(String, nullable=False)
    step_key = Column(String, nullable=True)
    content = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    conversation = relationship("ChatConversation", back_populates="messages")


class AdvisorAssessment(Base):
    __tablename__ = "advisor_assessments"

    id = Column(Integer, primary_key=True, index=True)
    conversation_id = Column(
        Integer, ForeignKey("chat_conversations.id", ondelete="CASCADE"), nullable=False, unique=True
    )

    challenge = Column(Text, nullable=True)
    has_website = Column(String, nullable=True)
    gbp_active = Column(String, nullable=True)
    customer_source = Column(String, nullable=True)
    languages = Column(String, nullable=True)
    goal_speed = Column(String, nullable=True)
    budget_range = Column(String, nullable=True)
    running_ads = Column(String, nullable=True)
    canton = Column(String, nullable=True)

    marketing_score = Column(Integer, nullable=True)
    recommended_category = Column(String, nullable=True)
    quick_wins = Column(Text, nullable=True)
    risks = Column(Text, nullable=True)
    budget_guidance = Column(Text, nullable=True)
    project_brief = Column(Text, nullable=True)
    matched_agency_ids = Column(String, nullable=True)

    selected_agency_id = Column(Integer, ForeignKey("agencies.id", ondelete="SET NULL"), nullable=True)
    project_description = Column(Text, nullable=True)
    draft_proposal_text = Column(Text, nullable=True)
    proposal_pdf_path = Column(String, nullable=True)
    lead_id = Column(Integer, ForeignKey("leads.id", ondelete="SET NULL"), nullable=True)

    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    conversation = relationship("ChatConversation", back_populates="assessment")
    selected_agency = relationship("Agency", foreign_keys=[selected_agency_id])
    lead = relationship("Lead", foreign_keys=[lead_id])


class ProjectBrief(Base):
    __tablename__ = "project_briefs"

    id = Column(Integer, primary_key=True, index=True)
    client_id = Column(Integer, ForeignKey("clients.id", ondelete="CASCADE"), nullable=False, index=True)

    title = Column(String, nullable=False)
    category = Column(String, nullable=True)
    business_type = Column(String, nullable=True)
    challenge = Column(Text, nullable=False)
    goals = Column(Text, nullable=True)
    deliverables = Column(JSON, nullable=True)
    budget_range = Column(String, nullable=True)
    timeline = Column(String, nullable=True)
    canton = Column(String, nullable=True)
    languages = Column(String, nullable=True)
    additional_notes = Column(Text, nullable=True)
    attachments = Column(JSON, nullable=True)

    status = Column(String, default="published", nullable=False)  # published | closed | awarded
    selected_agency_id = Column(Integer, ForeignKey("agencies.id", ondelete="SET NULL"), nullable=True)  # set only once a proposal is accepted
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    client = relationship("Client", back_populates="project_briefs")
    proposals = relationship("ProjectProposal", back_populates="project", cascade="all, delete-orphan")
    selected_agency = relationship("Agency", foreign_keys=[selected_agency_id])


class ProjectProposal(Base):
    __tablename__ = "project_proposals"

    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(Integer, ForeignKey("project_briefs.id", ondelete="CASCADE"), nullable=False, index=True)
    agency_id = Column(Integer, ForeignKey("agencies.id", ondelete="CASCADE"), nullable=False, index=True)

    proposal_text = Column(Text, nullable=False)
    price_estimate = Column(String, nullable=True)
    timeline_estimate = Column(String, nullable=True)

    # Phase 2 addition: a relevant case study (matched deterministically
    # by text similarity, or picked/swapped manually by the agency) and
    # optional sample work (an uploaded file OR a plain link) attached to
    # this specific proposal - real proof, not just a claim of fit.
    # case_study_reference stores a SNAPSHOT of the case study at
    # proposal time (title/summary/result/evidence), not just an index -
    # so it stays correct even if the agency later edits or removes that
    # case study from their profile.
    case_study_reference = Column(JSON, nullable=True)
    sample_work = Column(JSON, nullable=True)  # {url, is_pdf, thumbnail_url, filename} or {link} for a plain external URL

    match_score = Column(Integer, nullable=True)
    match_explanation = Column(Text, nullable=True)

    status = Column(String, default="submitted", nullable=False)  # submitted | accepted | declined | withdrawn

    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    project = relationship("ProjectBrief", back_populates="proposals")
    agency = relationship("Agency")

    __table_args__ = (
        Index("ix_project_proposals_project_agency", "project_id", "agency_id", unique=True),
    )