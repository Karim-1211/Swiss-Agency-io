from datetime import datetime
from typing import Any, Optional

from pydantic import BaseModel, EmailStr, HttpUrl


class ServiceCreate(BaseModel):
    name: str
    category: str
    price_band: Optional[str] = None
    description: Optional[str] = None
    starting_price: Optional[int] = None
    agency_id: int


class ServiceUpdate(BaseModel):
    name: Optional[str] = None
    category: Optional[str] = None
    price_band: Optional[str] = None
    description: Optional[str] = None
    starting_price: Optional[int] = None


class ServiceResponse(ServiceCreate):
    id: int

    class Config:
        from_attributes = True


class SimilarServiceResult(BaseModel):
    service_id: int
    service_name: str
    service_category: str
    similarity: float
    agency_id: int
    agency_name: str
    agency_city: str
    agency_canton: str
    agency_average_rating: float
    agency_review_count: int


class CategoryRelevance(BaseModel):
    category: str
    similarity: float


class ReviewCreate(BaseModel):
    reviewer_name: str
    reviewer_company: Optional[str] = None
    rating: int
    review_text: str
    service_used: Optional[str] = None
    project_description: Optional[str] = None
    result_metric: Optional[str] = None
    agency_id: int


class ReviewResponse(BaseModel):
    id: int
    reviewer_name: str
    reviewer_company: Optional[str] = None
    rating: int
    review_text: str
    service_used: Optional[str] = None
    project_description: Optional[str] = None
    result_metric: Optional[str] = None
    verified: bool
    agency_id: int

    class Config:
        from_attributes = True


class AgencyCreate(BaseModel):
    name: str
    city: str
    canton: str
    language: str
    website: Optional[str] = None
    description: Optional[str] = None
    logo_url: Optional[str] = None
    cover_url: Optional[str] = None
    team_size: Optional[int] = None
    founded_year: Optional[int] = None
    pricing_min: Optional[int] = None
    pricing_max: Optional[int] = None
    canton_coverage: Optional[str] = None
    response_time_hours: Optional[int] = None
    no_lock_in: Optional[bool] = False


class EvidenceFile(BaseModel):
    url: str
    is_pdf: bool = False
    thumbnail_url: Optional[str] = None
    extracted_text: Optional[str] = None


class CaseStudyItem(BaseModel):
    title: str
    client_name: Optional[str] = None
    summary: str
    result: Optional[str] = None
    evidence: Optional[list[EvidenceFile]] = None
    evidence_url: Optional[str] = None
    evidence_thumbnail_url: Optional[str] = None
    evidence_extracted_text: Optional[str] = None


class CertificationItem(BaseModel):
    name: str
    issuer: Optional[str] = None
    year: Optional[int] = None
    certificate_url: Optional[str] = None
    certificate_thumbnail_url: Optional[str] = None


class TeamMemberItem(BaseModel):
    name: str
    role: Optional[str] = None
    bio: Optional[str] = None
    photo_url: Optional[str] = None


class AgencyContentExtractionResponse(BaseModel):
    case_studies: list[CaseStudyItem] = []
    certifications: list[CertificationItem] = []
    team_members: list[TeamMemberItem] = []
    limitations: list[str] = []


class AgencyResponse(BaseModel):
    id: int
    name: str
    email: Optional[str] = None
    city: str
    canton: str
    language: str
    website: Optional[str] = None
    description: Optional[str] = None
    logo_url: Optional[str] = None
    cover_url: Optional[str] = None
    team_size: Optional[int] = None
    founded_year: Optional[int] = None
    pricing_min: Optional[int] = None
    pricing_max: Optional[int] = None
    canton_coverage: Optional[str] = None
    response_time_hours: Optional[int] = None
    no_lock_in: bool = False
    is_featured: bool = False
    is_approved: bool = False
    profile_views: int = 0
    average_rating: float = 0
    review_count: int = 0
    industries: Optional[str] = None
    availability: Optional[str] = None
    min_project_size: Optional[int] = None
    contract_types: Optional[str] = None
    case_studies: Optional[list[CaseStudyItem]] = None
    certifications: Optional[list[CertificationItem]] = None
    team_members: Optional[list[TeamMemberItem]] = None

    class Config:
        from_attributes = True


class AgencyWithDetails(AgencyResponse):
    services: list[ServiceResponse] = []
    reviews: list[ReviewResponse] = []


class AgencySignup(BaseModel):
    name: str
    email: EmailStr
    city: str
    canton: str
    language: str
    website: Optional[str] = None
    description: Optional[str] = None
    logo_url: Optional[str] = None
    cover_url: Optional[str] = None
    team_size: Optional[int] = None
    founded_year: Optional[int] = None
    pricing_min: Optional[int] = None
    pricing_max: Optional[int] = None
    canton_coverage: Optional[str] = None
    response_time_hours: Optional[int] = None
    no_lock_in: Optional[bool] = False
    password: str


class AgencyLogin(BaseModel):
    email: EmailStr
    password: str


class AgencyProfileUpdate(BaseModel):
    description: Optional[str] = None
    logo_url: Optional[str] = None
    cover_url: Optional[str] = None
    team_size: Optional[int] = None
    founded_year: Optional[int] = None
    pricing_min: Optional[int] = None
    pricing_max: Optional[int] = None
    canton_coverage: Optional[str] = None
    response_time_hours: Optional[int] = None
    no_lock_in: Optional[bool] = None
    website: Optional[str] = None
    industries: Optional[str] = None
    availability: Optional[str] = None
    min_project_size: Optional[int] = None
    contract_types: Optional[str] = None
    case_studies: Optional[list[CaseStudyItem]] = None
    certifications: Optional[list[CertificationItem]] = None
    team_members: Optional[list[TeamMemberItem]] = None

class RecentReviewResponse(BaseModel):
    id: int
    reviewer_name: str
    reviewer_company: Optional[str] = None
    rating: int
    review_text: str
    service_used: Optional[str] = None
    project_description: Optional[str] = None
    result_metric: Optional[str] = None
    verified: bool = False
    agency_id: int
    agency_name: str

    class Config:
        from_attributes = True


class PendingReviewResponse(BaseModel):
    id: int
    reviewer_name: str
    reviewer_company: Optional[str] = None
    rating: int
    review_text: str
    service_used: Optional[str] = None
    project_description: Optional[str] = None
    result_metric: Optional[str] = None
    verified: bool
    agency_id: int
    agency_name: str

    class Config:
        from_attributes = True


class AdminPasswordReset(BaseModel):
    new_password: str


class LeadCreate(BaseModel):
    contact_name: Optional[str] = None
    business_name: str
    company_website: Optional[str] = None
    contact_email: str
    phone: Optional[str] = None
    message: Optional[str] = None
    matched_category: Optional[str] = None
    budget_range: Optional[str] = None
    business_type: Optional[str] = None
    timeline: Optional[str] = None
    contract_preference: Optional[str] = None
    quiz_answers_summary: Optional[str] = None
    agency_id: int


class LeadResponse(BaseModel):
    id: int
    contact_name: Optional[str] = None
    business_name: str
    company_website: Optional[str] = None
    contact_email: Optional[str] = None
    phone: Optional[str] = None
    message: Optional[str] = None
    matched_category: Optional[str] = None
    budget_range: Optional[str] = None
    business_type: Optional[str] = None
    timeline: Optional[str] = None
    contract_preference: Optional[str] = None
    status: str
    quiz_answers_summary: Optional[str] = None
    agency_id: int
    client_id: Optional[int] = None
    proposal_pdf_url: Optional[str] = None
    contact_revealed: bool = True
    is_multi_request: bool = False
    match_score: Optional[int] = None
    match_explanation: Optional[str] = None

    class Config:
        from_attributes = True


MAX_MULTI_REQUEST_AGENCIES = 3


class AgencyMatchInput(BaseModel):
    agency_id: int
    match_score: Optional[int] = None
    match_explanation: Optional[str] = None


class LeadCreateMulti(BaseModel):
    contact_name: Optional[str] = None
    business_name: str
    company_website: Optional[str] = None
    contact_email: str
    phone: Optional[str] = None
    message: Optional[str] = None
    matched_category: Optional[str] = None
    budget_range: Optional[str] = None
    business_type: Optional[str] = None
    timeline: Optional[str] = None
    contract_preference: Optional[str] = None
    quiz_answers_summary: Optional[str] = None
    agencies: list[AgencyMatchInput]


class RevealContactResponse(BaseModel):
    lead_id: int
    contact_revealed: bool


class LeadHiddenResponse(BaseModel):
    lead_id: int
    client_hidden: bool


class ClientSignup(BaseModel):
    name: str
    email: EmailStr
    password: str
    phone: Optional[str] = None


class ClientLogin(BaseModel):
    email: EmailStr
    password: str


class ClientResponse(BaseModel):
    id: int
    name: str
    email: str
    phone: Optional[str] = None

    class Config:
        from_attributes = True


class ClientLeadResponse(BaseModel):
    id: int
    business_name: str
    matched_category: Optional[str] = None
    budget_range: Optional[str] = None
    business_type: Optional[str] = None
    timeline: Optional[str] = None
    status: str
    agency_id: int
    agency_name: str
    contact_revealed: bool = True
    is_multi_request: bool = False
    client_hidden: bool = False
    match_score: Optional[int] = None
    match_explanation: Optional[str] = None

    class Config:
        from_attributes = True


class LeadStatusUpdate(BaseModel):
    status: str


class QuizOptionResponse(BaseModel):
    id: int
    text: str
    category: str

    class Config:
        from_attributes = True


class QuizQuestionResponse(BaseModel):
    id: int
    text: str
    order: int
    options: list[QuizOptionResponse] = []

    class Config:
        from_attributes = True


class QuizAnswerSubmission(BaseModel):
    selected_option_ids: list[int]
    business_type: Optional[str] = None
    budget_range: Optional[str] = None
    timeline: Optional[str] = None
    canton: Optional[str] = None


class QuizResult(BaseModel):
    recommended_category: str
    score_breakdown: dict
    matching_agencies: list[AgencyResponse]


class AgencyAnalytics(BaseModel):
    profile_views: int
    total_leads: int
    new_leads: int
    accepted_leads: int
    declined_leads: int
    in_discussion_leads: int
    total_reviews: int
    average_rating: float


class AgencyCompareResponse(BaseModel):
    agencies: list[AgencyWithDetails]


class SynonymCreate(BaseModel):
    term: str
    category: str


class SynonymResponse(BaseModel):
    id: int
    term: str
    category: str

    class Config:
        from_attributes = True


class StartConversationRequest(BaseModel):
    session_token: str


class StartConversationResponse(BaseModel):
    conversation_id: int


class LogMessageRequest(BaseModel):
    role: str
    step_key: Optional[str] = None
    content: str


class ChatMessageResponse(BaseModel):
    id: int
    role: str
    step_key: Optional[str] = None
    content: str

    class Config:
        from_attributes = True


class AdvisorAnswers(BaseModel):
    challenge: Optional[str] = None
    has_website: Optional[str] = None
    gbp_active: Optional[str] = None
    customer_source: Optional[str] = None
    languages: Optional[str] = None
    goal_speed: Optional[str] = None
    budget_range: Optional[str] = None
    running_ads: Optional[str] = None
    canton: Optional[str] = None
    visual_context: Optional[str] = None


class MatchEvidenceRow(BaseModel):
    label: str
    met: bool
    detail: str


class MatchedAgencySummary(BaseModel):
    id: int
    name: str
    city: str
    canton: str
    average_rating: float
    review_count: int
    pricing_min: Optional[int] = None
    pricing_max: Optional[int] = None
    match_score: int = 0
    match_explanation: str = ""
    match_evidence: list[MatchEvidenceRow] = []


class AdvisorResult(BaseModel):
    marketing_score: int
    recommended_category: str
    quick_wins: list[str]
    risks: list[str]
    budget_guidance: str
    project_brief: str
    matched_agencies: list[MatchedAgencySummary]


class ConversationDetail(BaseModel):
    id: int
    status: str
    messages: list[ChatMessageResponse]
    result: Optional[AdvisorResult] = None


class DraftProposalRequest(BaseModel):
    project_description: str
    business_name: str
    contact_name: Optional[str] = None


class DraftProposalResponse(BaseModel):
    proposal_text: str


class AgencyQuestionRequest(BaseModel):
    question: str


class AgencyQuestionResponse(BaseModel):
    answer: str


class SelectAgencyRequest(BaseModel):
    agency_id: int


class SelectAgencyResponse(BaseModel):
    conversation_id: int
    selected_agency: MatchedAgencySummary


class FinalizeProposalRequest(BaseModel):
    business_name: str
    proposal_text: str
    contact_name: Optional[str] = None
    contact_email: Optional[str] = None
    phone: Optional[str] = None
    company_website: Optional[str] = None


class FinalizeProposalResponse(BaseModel):
    lead_id: int
    proposal_pdf_url: str


class AgencyProfileImportCreate(BaseModel):
    website_url: HttpUrl


class ImportedServiceDraft(BaseModel):
    name: str
    category: str
    description: Optional[str] = None
    confidence: Optional[float] = None
    source_urls: list[str] = []


class AgencyProfileImportResponse(BaseModel):
    id: int
    agency_id: int
    website_url: str
    status: str
    generated_profile: Optional[dict[str, Any]] = None
    source_pages: Optional[list[dict[str, Any]]] = None
    warnings: Optional[list[str]] = None
    error_message: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    confirmed_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class AgencyProfileApplyRequest(BaseModel):
    profile: dict[str, Any]
    services: list[ImportedServiceDraft] = []
    replace_services: bool = False


class AgencyProfileApplyResponse(BaseModel):
    profile: AgencyResponse
    services: list[ServiceResponse]
    created_service_count: int


class AgencyProfileRegenerateRequest(BaseModel):
    field: str
    service_index: Optional[int] = None
    instruction: Optional[str] = None
    current_profile: Optional[dict[str, Any]] = None


class AgencyProfileRegenerateResponse(BaseModel):
    field: str
    service_index: Optional[int] = None
    value: str


class ProjectAttachment(BaseModel):
    url: str
    filename: Optional[str] = None
    is_pdf: bool = False
    thumbnail_url: Optional[str] = None
    extracted_text: Optional[str] = None


class ProjectExtractionResponse(BaseModel):
    title: Optional[str] = None
    category: Optional[str] = None
    business_type: Optional[str] = None
    challenge: Optional[str] = None
    goals: Optional[str] = None
    deliverables: list[str] = []
    budget_range: Optional[str] = None
    timeline: Optional[str] = None
    canton: Optional[str] = None
    languages: Optional[str] = None
    additional_notes: Optional[str] = None
    missing_fields: list[str] = []
    limitations: list[str] = []


class ProjectBriefCreate(BaseModel):
    title: str
    category: Optional[str] = None
    business_type: Optional[str] = None
    challenge: str
    goals: Optional[str] = None
    deliverables: list[str] = []
    budget_range: Optional[str] = None
    timeline: Optional[str] = None
    canton: Optional[str] = None
    languages: Optional[str] = None
    additional_notes: Optional[str] = None
    attachments: list[ProjectAttachment] = []


class ProjectBriefPublic(BaseModel):
    id: int
    title: str
    category: Optional[str] = None
    business_type: Optional[str] = None
    challenge: str
    goals: Optional[str] = None
    deliverables: list[str] = []
    budget_range: Optional[str] = None
    timeline: Optional[str] = None
    canton: Optional[str] = None
    languages: Optional[str] = None
    additional_notes: Optional[str] = None
    attachments: list[ProjectAttachment] = []
    status: str
    created_at: datetime

    class Config:
        from_attributes = True


class ProjectBriefOwnerView(ProjectBriefPublic):
    client_id: int
    updated_at: datetime
    selected_agency_id: Optional[int] = None


class ProjectStatusUpdate(BaseModel):
    status: str


# ─────────────────────────────────────────
# PROJECT PROPOSALS (Phase 2)
# ─────────────────────────────────────────

class SampleWork(BaseModel):
    """Either an uploaded file (reusing the same evidence-upload pattern
    already used across this project) or a plain external link - an
    agency can add either, neither, or both."""
    url: Optional[str] = None
    filename: Optional[str] = None
    is_pdf: bool = False
    thumbnail_url: Optional[str] = None
    link: Optional[str] = None  # a plain external URL instead of/alongside an uploaded file


class CaseStudyReference(BaseModel):
    """A snapshot of one case study attached to a proposal - captured at
    proposal time so it stays accurate even if the agency later edits or
    removes that case study from their live profile."""
    index: Optional[int] = None
    similarity: Optional[float] = None  # present only when suggested by the deterministic matcher, not when picked manually
    title: str
    client_name: Optional[str] = None
    summary: Optional[str] = None
    result: Optional[str] = None
    evidence: Optional[list[EvidenceFile]] = None


class ProjectProposalDraftResponse(BaseModel):
    """AI-drafted starting point for the agency to review/edit - never
    submitted automatically. suggested_case_study is a real, deterministic
    text-similarity match against the agency's OWN case studies - the
    agency can accept, swap, or drop it before submitting."""
    proposal_text: str
    suggested_case_study: Optional[CaseStudyReference] = None


class ProjectProposalSubmit(BaseModel):
    """What actually gets submitted (or re-submitted, updating the
    agency's existing proposal for this project) - the agency has
    already reviewed and can freely edit anything the AI drafted."""
    proposal_text: str
    price_estimate: Optional[str] = None
    timeline_estimate: Optional[str] = None
    case_study_reference: Optional[CaseStudyReference] = None
    sample_work: Optional[SampleWork] = None


class ProposalAgencySummary(BaseModel):
    id: int
    name: str
    city: str
    canton: str
    logo_url: Optional[str] = None
    average_rating: float = 0.0
    review_count: int = 0
    pricing_min: Optional[int] = None
    pricing_max: Optional[int] = None

    class Config:
        from_attributes = True


class ProjectProposalAgencyView(BaseModel):
    id: int
    project_id: int
    proposal_text: str
    price_estimate: Optional[str] = None
    timeline_estimate: Optional[str] = None
    case_study_reference: Optional[CaseStudyReference] = None
    sample_work: Optional[SampleWork] = None
    match_score: Optional[int] = None
    match_explanation: Optional[str] = None
    status: str
    created_at: datetime
    updated_at: datetime
    project: ProjectBriefPublic

    class Config:
        from_attributes = True


class ProjectProposalClientView(BaseModel):
    id: int
    proposal_text: str
    price_estimate: Optional[str] = None
    timeline_estimate: Optional[str] = None
    case_study_reference: Optional[CaseStudyReference] = None
    sample_work: Optional[SampleWork] = None
    match_score: Optional[int] = None
    match_explanation: Optional[str] = None
    status: str
    created_at: datetime
    agency: ProposalAgencySummary

    class Config:
        from_attributes = True


class MatchedProjectSummary(ProjectBriefPublic):
    match_score: int = 0
    match_explanation: str = ""


# ─────────────────────────────────────────
# PROPOSAL COMPARISON (Phase 3, move 3)
# ─────────────────────────────────────────

class ProposalComparisonRequest(BaseModel):
    proposal_ids: list[int]


class ProposalComparisonItem(BaseModel):
    """AI-surfaced notes for ONE proposal - deliberately never a score or
    a ranking, just things worth double-checking, grounded only in what
    that proposal itself actually says."""
    proposal_id: int
    worth_asking_about: list[str] = []


class ProposalComparisonResponse(BaseModel):
    items: list[ProposalComparisonItem]