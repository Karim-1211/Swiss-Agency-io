"""Gemini-based structured extraction for the AI Profile Builder."""
from __future__ import annotations

import os
from typing import Optional

from dotenv import load_dotenv
from google import genai
from google.genai import types
from pydantic import BaseModel

load_dotenv()

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.6-flash")
GEMINI_TIMEOUT_SECONDS = 90

_client: genai.Client | None = None


class GeminiServiceError(Exception):
    pass


def _get_client() -> genai.Client:
    global _client
    if not GEMINI_API_KEY:
        raise GeminiServiceError(
            "GEMINI_API_KEY is not set. Add it to your .env file to use AI-powered profile building."
        )
    if _client is None:
        _client = genai.Client(api_key=GEMINI_API_KEY)
    return _client


class GeminiServiceItem(BaseModel):
    name: str
    category: str
    description: Optional[str] = None
    confidence: float
    source_urls: list[str] = []


class GeminiCaseStudy(BaseModel):
    title: str
    client_name: Optional[str] = None
    summary: str
    result: Optional[str] = None
    evidence_url: Optional[str] = None


class GeminiCertification(BaseModel):
    name: str
    issuer: Optional[str] = None
    year: Optional[int] = None


class GeminiTeamMember(BaseModel):
    name: str
    role: Optional[str] = None
    photo_url: Optional[str] = None


class GeminiProfileDraft(BaseModel):
    description: Optional[str] = None
    short_tagline: Optional[str] = None
    seo_title: Optional[str] = None
    meta_description: Optional[str] = None
    logo_url: Optional[str] = None
    team_size: Optional[int] = None
    founded_year: Optional[int] = None
    city: Optional[str] = None
    canton: Optional[str] = None
    language: Optional[str] = None
    industries: list[str] = []
    services: list[GeminiServiceItem] = []
    warnings: list[str] = []
    case_studies: list[GeminiCaseStudy] = []
    certifications: list[GeminiCertification] = []
    team_members: list[GeminiTeamMember] = []


class GeminiAgencyContent(BaseModel):
    case_studies: list[GeminiCaseStudy] = []
    certifications: list[GeminiCertification] = []
    team_members: list[GeminiTeamMember] = []
    limitations: list[str] = []


class GeminiProjectBrief(BaseModel):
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
    limitations: list[str] = []


class GeminiProposalNote(BaseModel):
    proposal_id: int
    worth_asking_about: list[str] = []


class GeminiProposalComparison(BaseModel):
    notes: list[GeminiProposalNote] = []


_EXTRACTION_SYSTEM_INSTRUCTION = (
    "You are a careful, literal data-extraction assistant. Extract only "
    "what is explicitly and clearly stated in the given source - never "
    "infer, estimate, or invent a fact, name, number, or credential that "
    "isn't directly present. An empty list or null value is always the "
    "correct, honest answer when something isn't clearly there. Do not "
    "pad output with generic or plausible-sounding content."
)

# Separate from the extraction instruction above - this one governs
# generative WRITING (a proposal), not literal extraction. The tone rule
# lives here at the system level (not just in the per-call prompt) so it
# applies as a hard constraint the model can't be prompted around by
# accident.
_PROPOSAL_WRITING_SYSTEM_INSTRUCTION = (
    "You write short business proposals that sound like a real person "
    "wrote them, not a template. Use contractions and plain, direct "
    "language. Never use corporate stock phrases like 'well-positioned "
    "to deliver', 'seamless execution', 'strategic solutions', 'look "
    "forward to the opportunity', 'leverage', 'synergy', or 'robust "
    "solution' - if you notice yourself about to write something that "
    "sounds like a phrase from a generic sales template, rewrite it in "
    "plainer words instead. Open with something specific to what you "
    "were actually told, never with a generic greeting. Never invent a "
    "fact, name, number, or credential that isn't explicitly given to "
    "you - natural tone is about HOW you write the real facts, never "
    "permission to add facts that aren't there."
)


def generate_profile_draft_gemini(prompt: str) -> dict:
    client = _get_client()
    try:
        response = client.models.generate_content(
            model=GEMINI_MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=_EXTRACTION_SYSTEM_INSTRUCTION,
                response_mime_type="application/json",
                response_schema=GeminiProfileDraft,
                thinking_config=types.ThinkingConfig(thinking_level="low"),
                max_output_tokens=65536,
            ),
        )
    except Exception as exc:
        raise GeminiServiceError(f"Could not reach Gemini right now: {exc}") from exc

    if not response.parsed:
        raise GeminiServiceError("Gemini returned a response that didn't match the expected format.")

    return response.parsed.model_dump()


def regenerate_field_gemini(prompt: str) -> str:
    client = _get_client()
    try:
        response = client.models.generate_content(
            model=GEMINI_MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=(
                    "You are rewriting one field of an agency's marketplace profile. "
                    "Never invent facts, clients, results, or credentials not present "
                    "in the context you're given. Return only the rewritten text, "
                    "nothing else."
                ),
            ),
        )
    except Exception as exc:
        raise GeminiServiceError(f"Could not reach Gemini right now: {exc}") from exc

    text = (response.text or "").strip()
    if not text:
        raise GeminiServiceError("Gemini returned an empty response.")
    return text


def analyze_agency_content_text_gemini(prompt: str) -> dict:
    client = _get_client()
    try:
        response = client.models.generate_content(
            model=GEMINI_MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=_EXTRACTION_SYSTEM_INSTRUCTION,
                response_mime_type="application/json",
                response_schema=GeminiAgencyContent,
                thinking_config=types.ThinkingConfig(thinking_level="minimal"),
                max_output_tokens=65536,
            ),
        )
    except Exception as exc:
        raise GeminiServiceError(f"Could not reach Gemini right now: {exc}") from exc

    if not response.parsed:
        raise GeminiServiceError("Gemini returned a response that didn't match the expected format.")

    return response.parsed.model_dump()


def draft_agency_proposal_gemini(prompt: str) -> str:
    """Phase 2 - drafts the BODY of an agency's proposal to a client who
    posted a project. Plain text output. Tone is enforced at the system-
    instruction level (see _PROPOSAL_WRITING_SYSTEM_INSTRUCTION) so it's a
    hard constraint, not just a suggestion buried in the per-call prompt."""
    client = _get_client()
    try:
        response = client.models.generate_content(
            model=GEMINI_MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=_PROPOSAL_WRITING_SYSTEM_INSTRUCTION,
            ),
        )
    except Exception as exc:
        raise GeminiServiceError(f"Could not reach Gemini right now: {exc}") from exc

    text = (response.text or "").strip()
    if not text:
        raise GeminiServiceError("Gemini returned an empty response.")
    return text


def extract_project_brief_gemini(prompt: str) -> dict:
    client = _get_client()
    try:
        response = client.models.generate_content(
            model=GEMINI_MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=_EXTRACTION_SYSTEM_INSTRUCTION,
                response_mime_type="application/json",
                response_schema=GeminiProjectBrief,
                thinking_config=types.ThinkingConfig(thinking_level="minimal"),
                max_output_tokens=65536,
            ),
        )
    except Exception as exc:
        raise GeminiServiceError(f"Could not reach Gemini right now: {exc}") from exc

    if not response.parsed:
        raise GeminiServiceError("Gemini returned a response that didn't match the expected format.")

    return response.parsed.model_dump()


_COMPARISON_SYSTEM_INSTRUCTION = (
    "You are helping a client compare a small set of real proposals they "
    "received for a real project. Your ONLY job is to point out things "
    "that are genuinely missing, unclear, or worth double-checking in "
    "each proposal, based strictly on what each proposal actually says "
    "(or fails to say). You are an analyst, not a decision-maker - never "
    "rank the proposals, never say which one is 'best', never recommend "
    "one over another. If a proposal is thorough and doesn't leave "
    "anything obviously unclear, it is correct and honest to return an "
    "empty list for it - do not invent a gap just to have something to "
    "say. Never invent a fact about any proposal that isn't actually "
    "present in its text."
)


def compare_proposals_gemini(prompt: str) -> dict:
    """Phase 3 - reads a small set of real (unstructured, free-text)
    proposals side by side and surfaces what's worth asking about in
    each. This is deliberately NOT a ranking or a recommendation - a
    structured comparison table already handles price/timeline/etc: this
    exists specifically because free-text prose is where a plain data
    table can't help ('did they mention ongoing support?'), which is
    the one thing an LLM can do here that a table genuinely can't."""
    client = _get_client()
    try:
        response = client.models.generate_content(
            model=GEMINI_MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=_COMPARISON_SYSTEM_INSTRUCTION,
                response_mime_type="application/json",
                response_schema=GeminiProposalComparison,
                thinking_config=types.ThinkingConfig(thinking_level="low"),
                max_output_tokens=65536,
            ),
        )
    except Exception as exc:
        raise GeminiServiceError(f"Could not reach Gemini right now: {exc}") from exc

    if not response.parsed:
        raise GeminiServiceError("Gemini returned a response that didn't match the expected format.")

    return response.parsed.model_dump()