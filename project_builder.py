"""AI Project Brief Builder.

The client-facing counterpart to profile_builder.py: instead of an agency
owner building their profile, a client (a business looking for help)
builds a project brief - from a typed/pasted description, a conversation
transcript, or an uploaded document/image - which then gets published to
the public Project Marketplace for any agency to browse and respond to.

Deliberately reuses this project's established patterns rather than
inventing new ones:
- Text extraction tries Gemini first, falls back to local Ollama - same
  reliability reasoning that moved the agency profile builder off Ollama
  (repeated timeouts/low-quality results on open-ended structured
  extraction with the local model).
- Image extraction stays Ollama-only, matching every other client-facing
  vision tool in this project (self-check, GBP review, case-study
  evidence description).
- The output vocabulary (category, budget_range, canton, languages)
  deliberately matches AdvisorAssessment's exact fields, so the existing
  deterministic matching engine (matching.compute_agency_match) can score
  a project exactly like it scores a quiz result - no second scoring
  system, no LLM-invented match percentage.
- "Missing information" detection is plain Python, not an AI opinion -
  the model never gets to decide whether its own output is complete.
"""
from __future__ import annotations

import json
from typing import Any

import requests

from matching import BUDGET_BOUNDS
from profile_builder import ALLOWED_CATEGORIES, OLLAMA_BASE_URL
from vision_service import (
    VISION_MODEL,
    VISION_TIMEOUT_SECONDS,
    VisionServiceError,
    _extract_json,
    _prepare_image_for_analysis,
)

BUDGET_RANGES = list(BUDGET_BOUNDS.keys())

# Required for a brief to be genuinely useful to an agency reading it -
# checked in plain Python after extraction, in code the AI has no
# influence over. This is the "quality check" both roadmap reviews asked
# for: a real, deterministic completeness signal, not another AI opinion.
REQUIRED_FIELDS = {
    "title": "A short project title",
    "category": "The type of service needed",
    "challenge": "A description of what you need help with",
    "budget_range": "A monthly budget range",
    "timeline": "A rough timeline",
}

PROJECT_BRIEF_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "title": {"type": ["string", "null"]},
        "category": {"type": ["string", "null"]},
        "business_type": {"type": ["string", "null"]},
        "challenge": {"type": ["string", "null"]},
        "goals": {"type": ["string", "null"]},
        "deliverables": {"type": "array", "items": {"type": "string"}},
        "budget_range": {"type": ["string", "null"]},
        "timeline": {"type": ["string", "null"]},
        "canton": {"type": ["string", "null"]},
        "languages": {"type": ["string", "null"]},
        "additional_notes": {"type": ["string", "null"]},
        "limitations": {"type": "array", "items": {"type": "string"}},
    },
    "required": [
        "title", "category", "business_type", "challenge", "goals",
        "deliverables", "budget_range", "timeline", "canton", "languages",
        "additional_notes", "limitations",
    ],
}


LANGUAGE_NAMES = {"en": "English", "fr": "French", "de": "German", "it": "Italian"}


def _extraction_prompt(source_label: str, source_content: str, language: str = "en") -> str:
    # Normalize FIRST - anything not in the supported set is treated as
    # English outright, not just "the display name defaults to English
    # while still taking the translate-to-X code path". Keeps the
    # instruction text clean and predictable for any unrecognized input
    # instead of producing "translate everything into English" phrasing.
    if language not in LANGUAGE_NAMES:
        language = "en"
    language_name = LANGUAGE_NAMES[language]
    # category/budget_range/canton feed the deterministic matching engine
    # and fixed platform vocabulary directly - translating those would
    # silently break matching (a French category name would never match
    # ALLOWED_CATEGORIES, a translated budget bucket would never match
    # BUDGET_RANGES). Only the genuinely free-text fields should follow
    # the client's chosen language; the structural ones stay in their
    # exact canonical English form no matter what.
    language_instruction = (
        "Write entirely in English."
        if language == "en"
        else (
            f"Write the free-text fields (title, challenge, goals, deliverables, additional_notes) "
            f"entirely in {language_name}, since that's the language the client reading this brief has "
            f"chosen. The category, budget_range, and canton fields MUST still be returned in their exact "
            f"required English/code form regardless of this - those aren't display text, they're used "
            f"directly to match this project to the right agencies, and translating them would silently "
            f"break that matching."
        )
    )
    return f"""
You are helping a business owner turn {source_label} into a structured
project brief for SwissAgency.io, a Swiss digital marketing agency
marketplace. Agencies will read this brief to decide whether to respond -
extract only what is clearly stated, never invent details to fill gaps.

SOURCE:
{source_content}

Extract:
- title: a short (5-8 word) descriptive project title
- category: the type of service needed - MUST be one of exactly: {", ".join(ALLOWED_CATEGORIES)}. If nothing clearly matches, use null.
- business_type: what kind of business this is (e.g. "e-commerce", "restaurant", "B2B SaaS")
- challenge: a well-written, professional 3-5 sentence paragraph describing the business context and the problem/need. Write this properly, the way a business consultant would summarize a client intake call - connect the ideas fluently, use clear professional language, don't just lightly reword a raw transcript fragment by fragment. You MAY elaborate on HOW something is phrased and connect related facts into flowing prose; you may NOT add a single new fact, number, tool, or requirement that isn't actually present in the source.
- goals: what success looks like, written as 1-2 clear professional sentences, if stated
- deliverables: a list of the concrete things the client wants. Look across the ENTIRE source, not just a section literally labeled "deliverables" - a chatbot or tool mentioned while describing the business challenge is just as real a deliverable as one mentioned in a dedicated deliverables answer. For each one, expand a bare short phrase (e.g. "chatbot") into a brief descriptive line (e.g. "AI chatbot for handling customer inquiries") ONLY when the surrounding context already makes that elaboration obvious and safe - if the source only says "chatbot" with no other context at all, keep it as "Chatbot" rather than inventing what kind. Never invent an entire deliverable that wasn't mentioned.
- budget_range: MUST be one of exactly: {", ".join(BUDGET_RANGES)} - a monthly retainer range. Pick the closest bucket to whatever budget is mentioned; use null if no budget is mentioned at all.
- timeline: a rough timeline if mentioned (e.g. "1-3 months", "as soon as possible")
- canton: the Swiss canton if a location is mentioned, using the two-letter code (e.g. "ZH", "GE") if determinable, else the city/region name, else null
- languages: comma-separated languages if mentioned (e.g. "German, English"), else null
- additional_notes: anything else relevant that doesn't fit above

Rules:
- The GOAL is professional, fluent WRITING of the real facts given - never invent a budget, timeline, deliverable, or requirement not actually stated or clearly implied. Polish the prose, not the substance.
- If the source is too sparse to fill a field, use null (or an empty array for deliverables) - that's the correct, honest answer, not a reason to invent content to fill the gap.
- Note in "limitations" anything that seems cut off, ambiguous, or worth the client double-checking.
- {language_instruction}

Return only valid JSON matching the required schema. No Markdown, no code fences, no explanations outside the JSON.
""".strip()


def _validate_category(raw: str | None) -> str | None:
    if not raw:
        return None
    raw_norm = raw.strip().lower()
    for cat in ALLOWED_CATEGORIES:
        if cat.lower() == raw_norm:
            return cat
    return None


def _validate_budget_range(raw: str | None) -> str | None:
    if not raw:
        return None
    raw_norm = raw.strip().lower()
    for bucket in BUDGET_RANGES:
        if bucket.lower() == raw_norm:
            return bucket
    return None


def _clean_extraction(parsed: dict) -> dict[str, Any]:
    return {
        "title": (str(parsed.get("title")).strip()[:200] or None) if parsed.get("title") else None,
        "category": _validate_category(parsed.get("category")),
        "business_type": (str(parsed.get("business_type")).strip()[:120] or None) if parsed.get("business_type") else None,
        "challenge": (str(parsed.get("challenge")).strip()[:2000] or None) if parsed.get("challenge") else None,
        "goals": (str(parsed.get("goals")).strip()[:800] or None) if parsed.get("goals") else None,
        "deliverables": [str(d).strip()[:150] for d in (parsed.get("deliverables") or []) if str(d).strip()][:15],
        "budget_range": _validate_budget_range(parsed.get("budget_range")),
        "timeline": (str(parsed.get("timeline")).strip()[:120] or None) if parsed.get("timeline") else None,
        "canton": (str(parsed.get("canton")).strip()[:60] or None) if parsed.get("canton") else None,
        "languages": (str(parsed.get("languages")).strip()[:200] or None) if parsed.get("languages") else None,
        "additional_notes": (str(parsed.get("additional_notes")).strip()[:1000] or None) if parsed.get("additional_notes") else None,
        "limitations": [str(x) for x in (parsed.get("limitations") or [])][:10],
    }


def check_missing_fields(brief: dict) -> list[str]:
    """Deterministic completeness check - plain Python, not an AI opinion.
    Runs on whatever the client currently has (AI-drafted or hand-edited),
    both right after extraction and again right before publish."""
    missing = []
    for field, label in REQUIRED_FIELDS.items():
        value = brief.get(field)
        if not value or (isinstance(value, str) and not value.strip()):
            missing.append(label)
    return missing


def extract_project_from_text(text: str, language: str = "en") -> dict[str, Any]:
    """Turns a pasted description, chat transcript, or extracted
    document text into a structured project brief. Tries Gemini first,
    falls back to local Ollama if Gemini isn't configured or fails."""
    text = text.strip()[:20000]
    if not text:
        raise VisionServiceError("There's no text to work with - please describe your project or upload a document.")

    prompt = _extraction_prompt("a description of a project they need help with", text, language)

    try:
        from gemini_service import extract_project_brief_gemini, GeminiServiceError
        parsed = extract_project_brief_gemini(prompt)
        result = _clean_extraction(parsed)
        result["missing_fields"] = check_missing_fields(result)
        return result
    except Exception as exc:
        print("PROJECT BUILDER GEMINI ERROR (text):", repr(exc))
        # Falls through to the Ollama path below.

    request_payload = {
        "model": VISION_MODEL,
        "prompt": prompt,
        "stream": False,
        "think": False,
        "format": PROJECT_BRIEF_SCHEMA,
        "options": {"temperature": 0, "num_ctx": 8192},
    }
    try:
        response = requests.post(f"{OLLAMA_BASE_URL}/api/generate", json=request_payload, timeout=VISION_TIMEOUT_SECONDS)
        if response.status_code == 400 and "think" in response.text.lower():
            request_payload.pop("think", None)
            response = requests.post(f"{OLLAMA_BASE_URL}/api/generate", json=request_payload, timeout=VISION_TIMEOUT_SECONDS)
        response.raise_for_status()
    except requests.RequestException as exc:
        raise VisionServiceError("Could not reach the AI model right now. Please try again.") from exc

    raw_output = response.json().get("response", "")
    if not raw_output:
        raise VisionServiceError("The AI model returned an empty response.")

    try:
        parsed = _extract_json(raw_output)
    except (ValueError, json.JSONDecodeError) as exc:
        raise VisionServiceError("Could not make sense of the AI model's response. Please try again.") from exc

    result = _clean_extraction(parsed)
    result["missing_fields"] = check_missing_fields(result)
    return result


def extract_project_from_image(content: bytes, additional_context: str | None = None, language: str = "en") -> dict[str, Any]:
    """Turns an uploaded screenshot (a workflow diagram, a competitor's
    proposal, a whiteboard photo) into a structured project brief -
    Ollama vision only, matching every other client-facing vision tool
    in this project. If the client also typed or spoke a description,
    that's included directly in the SAME prompt as the image - one
    reasoning pass over both sources together, not two separate
    extractions that silently overwrite each other."""
    prepared = _prepare_image_for_analysis(content)
    import base64
    image_b64 = base64.b64encode(prepared).decode("ascii")

    source_label = "an uploaded image (a screenshot, a workflow diagram, a competitor's proposal, or similar)"
    source_content = "(see attached image)"
    if additional_context and additional_context.strip():
        source_label = "an uploaded image AND a description the client also gave (by voice or text) - use BOTH together, the description may add details (budget, timeline, location) the image doesn't show, and the image may add details the description didn't mention"
        source_content = f'Client\'s description: "{additional_context.strip()[:5000]}"\n\n(see attached image for additional detail)'

    prompt = _extraction_prompt(source_label, source_content, language)

    request_payload = {
        "model": VISION_MODEL,
        "prompt": prompt,
        "images": [image_b64],
        "stream": False,
        "think": False,
        "format": PROJECT_BRIEF_SCHEMA,
        "options": {"temperature": 0, "num_ctx": 8192},
    }
    try:
        response = requests.post(f"{OLLAMA_BASE_URL}/api/generate", json=request_payload, timeout=VISION_TIMEOUT_SECONDS)
        if response.status_code == 400 and "think" in response.text.lower():
            request_payload.pop("think", None)
            response = requests.post(f"{OLLAMA_BASE_URL}/api/generate", json=request_payload, timeout=VISION_TIMEOUT_SECONDS)
        response.raise_for_status()
    except requests.RequestException as exc:
        raise VisionServiceError("Could not reach the local AI model right now. Please try again.") from exc

    raw_output = response.json().get("response", "")
    if not raw_output:
        raise VisionServiceError("The AI model returned an empty response.")

    try:
        parsed = _extract_json(raw_output)
    except (ValueError, json.JSONDecodeError) as exc:
        raise VisionServiceError("Could not make sense of the AI model's response. Please try again.") from exc

    result = _clean_extraction(parsed)
    result["missing_fields"] = check_missing_fields(result)
    return result