"""AI vision analysis for the Growth Advisor - website/screenshot review.

Scope for V1, deliberately narrow: a client can upload a screenshot (e.g. of
their own website) and get honest, structured observations back. This is
NOT a general-purpose "upload anything" tool yet - proposal analysis, PDF
support, and agency-dashboard vision tools are intentionally out of scope
until this one path is proven to work well.

Model: defaults to gemma3:4b, the same model already confirmed working
elsewhere in this project (see ollama_client.py, profile_builder.py) - no
new model download required. Override with the VISION_MODEL env var if a
different vision-capable model (e.g. llava, qwen3.5) is installed and
preferred.
"""

from __future__ import annotations

import base64
import io
import json
import os
from typing import Any

import requests
from PIL import Image

from profile_builder import ALLOWED_CATEGORIES, OLLAMA_BASE_URL

VISION_MODEL = os.getenv("VISION_MODEL", "gemma3:4b")
VISION_TIMEOUT_SECONDS = int(os.getenv("VISION_TIMEOUT_SECONDS", "180"))

LANGUAGE_NAMES = {"en": "English", "fr": "French", "de": "German", "it": "Italian"}


def _normalize_language(language: str | None) -> str:
    value = (language or "en").strip().lower()
    return value if value in LANGUAGE_NAMES else "en"


ALLOWED_MIME_TYPES = {"image/jpeg", "image/png", "image/webp"}
MAX_IMAGE_BYTES = 15 * 1024 * 1024  # 15 MB upload cap - raised from 8MB since full-page
# screenshots (especially tall homepages) legitimately run large; we downscale
# below anyway, so the upload cap only needs to guard against genuinely
# unreasonable files, not penalize a normal screenshot.
MAX_SOURCE_DIMENSION = 20000  # hard safety ceiling against decompression-bomb-style
# images - a real full-page screenshot practically never exceeds this, so this
# is purely an abuse guard, not a normal-use limit.
WORKING_MAX_DIMENSION = 1600  # anything larger is auto-downscaled (preserving
# aspect ratio) before being sent to the model - keeps requests fast and
# reliable, and this is close to what vision models resolve internally anyway,
# so a bigger upload wasn't buying better analysis, just a bigger risk of
# hitting the size cap or a slower request.


class VisionServiceError(RuntimeError):
    """Raised when an uploaded image can't be validated or analysed."""


VISUAL_ANALYSIS_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "summary": {"type": "string"},
        "visible_observations": {
            "type": "array",
            "items": {"type": "string"},
        },
        "limitations": {
            "type": "array",
            "items": {"type": "string"},
        },
        "recommended_categories": {
            "type": "array",
            "items": {"type": "string", "enum": ALLOWED_CATEGORIES},
        },
        "follow_up_question": {"type": ["string", "null"]},
    },
    "required": [
        "summary",
        "visible_observations",
        "limitations",
        "recommended_categories",
    ],
}


def _prepare_image_for_analysis(content: bytes) -> bytes:
    """Real image validation with Pillow, not just trusting the browser's
    reported content-type - a renamed file with a fake extension should
    never reach the model. Also auto-downscales oversized screenshots
    (e.g. tall full-page homepage captures) instead of rejecting them and
    forcing the person to manually resize before re-uploading."""
    if len(content) > MAX_IMAGE_BYTES:
        raise VisionServiceError(f"This image is too large (max {MAX_IMAGE_BYTES // (1024 * 1024)} MB).")
    try:
        with Image.open(io.BytesIO(content)) as img:
            img.verify()
        with Image.open(io.BytesIO(content)) as img:
            width, height = img.size
            if width > MAX_SOURCE_DIMENSION or height > MAX_SOURCE_DIMENSION:
                raise VisionServiceError(
                    f"This image is too large ({width}x{height}px) to process safely."
                )
            if width <= WORKING_MAX_DIMENSION and height <= WORKING_MAX_DIMENSION:
                return content
            img = img.convert("RGB")
            img.thumbnail((WORKING_MAX_DIMENSION, WORKING_MAX_DIMENSION), Image.LANCZOS)
            buffer = io.BytesIO()
            img.save(buffer, format="PNG", optimize=True)
            return buffer.getvalue()
    except VisionServiceError:
        raise
    except Exception as exc:
        raise VisionServiceError(
            "This doesn't look like a valid image file."
        ) from exc


def _extract_json(raw_output: str) -> dict[str, Any]:
    cleaned = raw_output.strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.split("\n", 1)[-1]
        if cleaned.rstrip().endswith("```"):
            cleaned = cleaned.rstrip()[: -3]
    try:
        parsed = json.loads(cleaned)
    except json.JSONDecodeError:
        start = cleaned.find("{")
        end = cleaned.rfind("}")
        if start < 0 or end <= start:
            raise ValueError("Ollama did not return a JSON object.")
        parsed = json.loads(cleaned[start : end + 1])
    if not isinstance(parsed, dict):
        raise ValueError("Ollama returned JSON, but not an object.")
    return parsed


def _call_vision_model(prompt: str, image_b64: str, schema: dict) -> dict[str, Any]:
    """Shared request/retry logic for every vision call in this file -
    was previously duplicated with slight drift between functions, which
    is exactly how the {language_name} bugs went unnoticed in some
    functions and not others in the first place."""
    request_payload = {
        "model": VISION_MODEL,
        "prompt": prompt,
        "images": [image_b64],
        "stream": False,
        "think": False,
        "format": schema,
        "options": {"temperature": 0, "num_ctx": 8192},
    }
    try:
        response = requests.post(
            f"{OLLAMA_BASE_URL}/api/generate",
            json=request_payload,
            timeout=VISION_TIMEOUT_SECONDS,
        )
        if response.status_code == 400 and "think" in response.text.lower():
            request_payload.pop("think", None)
            response = requests.post(
                f"{OLLAMA_BASE_URL}/api/generate",
                json=request_payload,
                timeout=VISION_TIMEOUT_SECONDS,
            )
        response.raise_for_status()
    except requests.RequestException as exc:
        raise VisionServiceError(
            "Could not reach the local AI model right now. Please try again."
        ) from exc

    raw_output = response.json().get("response", "")
    if not raw_output:
        raise VisionServiceError("The AI model returned an empty response.")

    try:
        return _extract_json(raw_output)
    except (ValueError, json.JSONDecodeError) as exc:
        raise VisionServiceError(
            "Could not make sense of the AI model's response. Please try again."
        ) from exc


def analyze_website_screenshot(content: bytes, question: str | None = None) -> dict[str, Any]:
    """Analyse an uploaded screenshot (typically a website or landing page)
    and return honest, diagnostic findings - never invented facts, and
    conversion performance / page speed / rankings are explicitly called
    out as things a screenshot alone cannot show."""
    content = _prepare_image_for_analysis(content)
    image_b64 = base64.b64encode(content).decode("ascii")

    user_question = (question or "").strip() or "What stands out about this page, and what could be improved?"

    prompt = f"""
You are the visual analysis component of SwissAgency.io, a Swiss digital
marketing agency marketplace. A client has uploaded a screenshot of a
website homepage and wants an honest, actionable review.

Client's actual question or concern: {user_question}

Your job is DIAGNOSIS, not description. Do NOT narrate what is on the page
("this page shows X business with Y images") - a human can already see
that from the image. Instead, identify concrete problems or opportunities
that affect trust, clarity, calls-to-action, and conversions.

Before writing anything, check: can a screenshot actually answer the
client's stated question? Some things genuinely CANNOT be judged from an
image - for example, search engine ranking or "why can't people find us on
Google" depends on page titles, meta descriptions, site indexing, and
backlinks, none of which are visible in a screenshot. If the client's
question is one of these, say so plainly in your summary rather than
answering a different, easier question instead.

Rules:
- Do not invent company facts, results, pricing, or credentials not visible in the image.
- Every item in "visible_observations" must be a specific problem, risk, or opportunity - never a plain description of page contents.
- Clearly separate what you can actually see from what would need deeper technical inspection.
- Explicitly note in "limitations" that this screenshot alone cannot show actual conversion performance, page load speed, tracking setup, or search rankings.
- "recommended_categories" must only use the exact category names from the allowed list below.
- Write entirely in English.

Allowed service categories:
{json.dumps(ALLOWED_CATEGORIES, ensure_ascii=False)}

Return only valid JSON matching the required schema. No Markdown, no code fences, no explanations outside the JSON.
""".strip()

    parsed = _call_vision_model(prompt, image_b64, VISUAL_ANALYSIS_SCHEMA)

    return {
        "summary": str(parsed.get("summary") or "").strip(),
        "visible_observations": [str(x) for x in (parsed.get("visible_observations") or [])],
        "limitations": [str(x) for x in (parsed.get("limitations") or [])],
        "recommended_categories": [
            c for c in (parsed.get("recommended_categories") or []) if c in ALLOWED_CATEGORIES
        ],
        "follow_up_question": (str(parsed["follow_up_question"]).strip() if parsed.get("follow_up_question") else None),
        "model_name": VISION_MODEL,
    }


SELF_CHECK_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "summary": {"type": "string"},
        "visible_observations": {"type": "array", "items": {"type": "string"}},
        "limitations": {"type": "array", "items": {"type": "string"}},
        "case_studies_visible_on_site": {"type": "boolean"},
        "certifications_visible_on_site": {"type": "boolean"},
        "team_visible_on_site": {"type": "boolean"},
    },
    "required": [
        "summary",
        "visible_observations",
        "limitations",
        "case_studies_visible_on_site",
        "certifications_visible_on_site",
        "team_visible_on_site",
    ],
}


def analyze_agency_own_website_screenshot(content: bytes, language: str = "en") -> dict[str, Any]:
    """Same diagnostic engine as analyze_website_screenshot(), pointed at an
    agency's own site instead of a client's."""
    language = _normalize_language(language)
    language_name = LANGUAGE_NAMES[language]
    content = _prepare_image_for_analysis(content)
    image_b64 = base64.b64encode(content).decode("ascii")

    prompt = f"""
You are the visual analysis component of SwissAgency.io, a Swiss digital
marketing agency marketplace. An AGENCY OWNER has uploaded a screenshot of
their OWN website's homepage and wants an honest self-check: how would this
page come across to a prospective client who is comparing several
marketing agencies and deciding who to contact?

Your job is DIAGNOSIS, not description. Do NOT narrate what is on the page
- identify concrete problems or opportunities that affect trust, clarity,
credibility, and whether a comparing client would pick this agency over
another one.

Rules:
- Do not invent facts, results, credentials, or team details not visible in the image.
- Every item in "visible_observations" must be a specific problem, risk, or opportunity for winning client trust - never a plain description of page contents.
- Explicitly note in "limitations" that this screenshot alone cannot show actual traffic, conversion rate, page load speed, or search rankings.
- For case_studies_visible_on_site, certifications_visible_on_site, and team_visible_on_site: answer strictly based on what is visibly present in THIS screenshot alone. Be conservative, not generous.
- Write all human-readable descriptive fields in {language_name}. Preserve factual names where appropriate.

Return only valid JSON matching the required schema. No Markdown, no code fences, no explanations outside the JSON.
""".strip()

    parsed = _call_vision_model(prompt, image_b64, SELF_CHECK_SCHEMA)

    return {
        "summary": str(parsed.get("summary") or "").strip(),
        "visible_observations": [str(x) for x in (parsed.get("visible_observations") or [])],
        "limitations": [str(x) for x in (parsed.get("limitations") or [])],
        "case_studies_visible_on_site": bool(parsed.get("case_studies_visible_on_site")),
        "certifications_visible_on_site": bool(parsed.get("certifications_visible_on_site")),
        "team_visible_on_site": bool(parsed.get("team_visible_on_site")),
        "model_name": VISION_MODEL,
    }


def describe_case_study_evidence_image(content: bytes) -> str:
    """Generates a short, factual, plain-text description of a case-study
    proof screenshot, for use as grounding text in the Ask-Agency Q&A.
    Deliberately stays in English regardless of UI language - this text is
    internal grounding data the Q&A prompt reads, not something a client
    or agency ever sees displayed directly."""
    try:
        prepared = _prepare_image_for_analysis(content)
        image_b64 = base64.b64encode(prepared).decode("ascii")

        prompt = """
This image is proof evidence attached to a marketing agency's case study on
SwissAgency.io - e.g. an analytics dashboard, a results chart, a before/after
comparison, or a testimonial screenshot.

Write a short, plain factual description (2-4 sentences) of what this
image actually shows - any specific numbers, metrics, dates, or labels
visible in it, and what kind of evidence it is.

Rules:
- Describe ONLY what is visibly present in the image. Never estimate,
  round, or invent a number that isn't actually shown.
- Do not add opinions, praise, or marketing language - plain facts only.
- Write entirely in English.
- Output ONLY the description itself - no preamble, no markdown.
""".strip()

        request_payload = {
            "model": VISION_MODEL,
            "prompt": prompt,
            "images": [image_b64],
            "stream": False,
            "think": False,
            "options": {"temperature": 0, "num_ctx": 4096},
        }
        response = requests.post(
            f"{OLLAMA_BASE_URL}/api/generate",
            json=request_payload,
            timeout=VISION_TIMEOUT_SECONDS,
        )
        if response.status_code == 400 and "think" in response.text.lower():
            request_payload.pop("think", None)
            response = requests.post(
                f"{OLLAMA_BASE_URL}/api/generate",
                json=request_payload,
                timeout=VISION_TIMEOUT_SECONDS,
            )
        response.raise_for_status()
        text = (response.json().get("response") or "").strip()
        return text[:1500]
    except Exception:
        return ""


PROPOSAL_ANALYSIS_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "summary": {"type": "string"},
        "services_included": {"type": "array", "items": {"type": "string"}},
        "pricing_terms": {"type": "array", "items": {"type": "string"}},
        "timeline_terms": {"type": "array", "items": {"type": "string"}},
        "contract_terms": {"type": "array", "items": {"type": "string"}},
        "missing_or_unclear": {"type": "array", "items": {"type": "string"}},
        "limitations": {"type": "array", "items": {"type": "string"}},
        "follow_up_question": {"type": ["string", "null"]},
    },
    "required": [
        "summary",
        "services_included",
        "pricing_terms",
        "timeline_terms",
        "contract_terms",
        "missing_or_unclear",
        "limitations",
    ],
}


def analyze_proposal_screenshot(content: bytes, question: str | None = None, language: str = "en") -> dict[str, Any]:
    """Analyse a screenshot of an agency proposal/quote a client has already
    received, extracting what's actually in it and flagging what's missing
    or unclear - never inventing prices or terms not actually shown."""
    language = _normalize_language(language)
    language_name = LANGUAGE_NAMES[language]
    content = _prepare_image_for_analysis(content)
    image_b64 = base64.b64encode(content).decode("ascii")

    user_question = (question or "").strip() or "What does this proposal actually include, and what's missing or unclear?"

    prompt = f"""
You are the visual analysis component of SwissAgency.io, a Swiss digital
marketing agency marketplace. A client has uploaded a screenshot of a
proposal or quote they received from an agency, and wants help
understanding it before deciding.

Client's question: {user_question}

Analyse ONLY what is visibly written in the image itself.

Rules:
- Extract only terms that are actually visible in the image - never invent a price, deliverable, or contract term that isn't shown.
- "missing_or_unclear" should list things a normal, complete proposal would usually cover but this one doesn't clearly state.
- "limitations" should note that this is only as complete as what's visible in the screenshot.
- Do not judge whether the price is fair or the agency is good - just report what the document says.
- Write all human-readable descriptive fields in {language_name}. Preserve factual names where appropriate.

Return only valid JSON matching the required schema. No Markdown, no code fences, no explanations outside the JSON.
""".strip()

    parsed = _call_vision_model(prompt, image_b64, PROPOSAL_ANALYSIS_SCHEMA)

    def _str_list(key: str) -> list[str]:
        return [str(x) for x in (parsed.get(key) or [])]

    return {
        "summary": str(parsed.get("summary") or "").strip(),
        "services_included": _str_list("services_included"),
        "pricing_terms": _str_list("pricing_terms"),
        "timeline_terms": _str_list("timeline_terms"),
        "contract_terms": _str_list("contract_terms"),
        "missing_or_unclear": _str_list("missing_or_unclear"),
        "limitations": _str_list("limitations"),
        "follow_up_question": (str(parsed["follow_up_question"]).strip() if parsed.get("follow_up_question") else None),
        "model_name": VISION_MODEL,
    }


GBP_ANALYSIS_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "summary": {"type": "string"},
        "visible_observations": {"type": "array", "items": {"type": "string"}},
        "limitations": {"type": "array", "items": {"type": "string"}},
        "recommended_categories": {
            "type": "array",
            "items": {"type": "string", "enum": ALLOWED_CATEGORIES},
        },
        "follow_up_question": {"type": ["string", "null"]},
    },
    "required": ["summary", "visible_observations", "limitations", "recommended_categories"],
}


def analyze_google_business_profile(content: bytes, question: str | None = None, language: str = "en") -> dict[str, Any]:
    """Analyse a screenshot of a Google Business Profile listing."""
    language = _normalize_language(language)
    language_name = LANGUAGE_NAMES[language]
    content = _prepare_image_for_analysis(content)
    image_b64 = base64.b64encode(content).decode("ascii")

    user_question = (question or "").strip() or "What could I improve about my Google Business Profile?"

    prompt = f"""
You are the visual analysis component of SwissAgency.io, a Swiss digital
marketing agency marketplace. A client has uploaded a screenshot of their
Google Business Profile listing (a local business listing, not a website)
and wants honest, practical feedback.

Client's question: {user_question}

Your job is DIAGNOSIS, not description. Look specifically for:
- Description quality and completeness
- Number of reviews and whether any appear unanswered
- Presence and variety of photos
- Category and service completeness
- Consistency and completeness of contact details

Rules:
- Every item in "visible_observations" must be a specific gap or opportunity - never a plain description.
- Do not invent facts, review counts, or ratings not visible in the image.
- "recommended_categories" must only use the exact category names from the allowed list below.
- Write all human-readable descriptive fields in {language_name}. Preserve factual names where appropriate.

Allowed service categories:
{json.dumps(ALLOWED_CATEGORIES, ensure_ascii=False)}

Return only valid JSON matching the required schema. No Markdown, no code fences, no explanations outside the JSON.
""".strip()

    parsed = _call_vision_model(prompt, image_b64, GBP_ANALYSIS_SCHEMA)

    return {
        "summary": str(parsed.get("summary") or "").strip(),
        "visible_observations": [str(x) for x in (parsed.get("visible_observations") or [])],
        "limitations": [str(x) for x in (parsed.get("limitations") or [])],
        "recommended_categories": [
            c for c in (parsed.get("recommended_categories") or []) if c in ALLOWED_CATEGORIES
        ],
        "follow_up_question": (str(parsed["follow_up_question"]).strip() if parsed.get("follow_up_question") else None),
        "model_name": VISION_MODEL,
    }


AGENCY_CONTENT_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "case_studies": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "title": {"type": "string"},
                    "client_name": {"type": ["string", "null"]},
                    "summary": {"type": "string"},
                    "result": {"type": ["string", "null"]},
                },
                "required": ["title", "summary", "client_name", "result"],
            },
        },
        "certifications": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "name": {"type": "string"},
                    "issuer": {"type": ["string", "null"]},
                    "year": {"type": ["integer", "null"]},
                },
                "required": ["name", "issuer", "year"],
            },
        },
        "team_members": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "name": {"type": "string"},
                    "role": {"type": ["string", "null"]},
                    "bio": {"type": ["string", "null"]},
                },
                "required": ["name", "role", "bio"],
            },
        },
        "limitations": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["case_studies", "certifications", "team_members", "limitations"],
}


def _clean_extracted_case_studies(items):
    cleaned = []
    for item in items or []:
        if not isinstance(item, dict):
            continue
        title = str(item.get("title") or "").strip()[:200]
        summary = str(item.get("summary") or "").strip()[:600]
        if not title or not summary:
            continue
        cleaned.append({
            "title": title,
            "client_name": (str(item.get("client_name")).strip()[:120] or None) if item.get("client_name") else None,
            "summary": summary,
            "result": (str(item.get("result")).strip()[:200] or None) if item.get("result") else None,
            "evidence_url": None,
        })
    return cleaned[:6]


def _clean_extracted_certifications(items):
    cleaned = []
    for item in items or []:
        if not isinstance(item, dict):
            continue
        name = str(item.get("name") or "").strip()[:150]
        if not name:
            continue
        year = None
        try:
            year = int(item.get("year")) if item.get("year") else None
        except (TypeError, ValueError):
            pass
        cleaned.append({
            "name": name,
            "issuer": (str(item.get("issuer")).strip()[:120] or None) if item.get("issuer") else None,
            "year": year,
        })
    return cleaned[:10]


def _clean_extracted_team_members(items):
    cleaned = []
    for item in items or []:
        if not isinstance(item, dict):
            continue
        name = str(item.get("name") or "").strip()[:120]
        if not name:
            continue
        cleaned.append({
            "name": name,
            "role": (str(item.get("role")).strip()[:120] or None) if item.get("role") else None,
            "bio": (str(item.get("bio")).strip()[:400] or None) if item.get("bio") else None,
            "photo_url": None,
        })
    return cleaned[:20]


def _finalize_agency_content_extraction(parsed: dict) -> dict[str, Any]:
    return {
        "case_studies": _clean_extracted_case_studies(parsed.get("case_studies")),
        "certifications": _clean_extracted_certifications(parsed.get("certifications")),
        "team_members": _clean_extracted_team_members(parsed.get("team_members")),
        "limitations": [str(x) for x in (parsed.get("limitations") or [])],
        "model_name": VISION_MODEL,
    }


def analyze_agency_content_screenshot(content: bytes, language: str = "en") -> dict[str, Any]:
    """Analyse a screenshot of an agency's own team page, about page,
    portfolio, or certification badges, and extract only what is clearly
    and explicitly shown - never a plausible-sounding invention."""
    language = _normalize_language(language)
    language_name = LANGUAGE_NAMES[language]
    content = _prepare_image_for_analysis(content)
    image_b64 = base64.b64encode(content).decode("ascii")

    prompt = f"""
You are helping an agency owner build their SwissAgency.io profile from a
screenshot of their own website or materials (team page, about page,
portfolio, or a certification badge/certificate).

Extract ONLY what is clearly, explicitly visible in the image:
- Named team members (with their role/title if shown)
- Named case studies or client projects (with a specific result only if an exact number or metric is shown)
- Named certifications, credentials, or partner badges (with issuer and year only if shown)

Rules:
- Do not invent a name, role, result, or credential that isn't clearly visible.
- If nothing in a category is clearly present, return an empty array for it - that is the correct, honest answer.
- Do not guess at a person's role if it isn't labelled.
- Note in "limitations" if the image is partially cut off, blurry, or otherwise limits what could be confidently extracted.
- Write all human-readable descriptive fields in {language_name}, translating names of roles/credentials if needed but never inventing detail that isn't there. Preserve factual names where appropriate.

Return only valid JSON matching the required schema. No Markdown, no code fences, no explanations outside the JSON.
""".strip()

    parsed = _call_vision_model(prompt, image_b64, AGENCY_CONTENT_SCHEMA)
    return _finalize_agency_content_extraction(parsed)


def analyze_agency_content_text(text: str, language: str = "en") -> dict[str, Any]:
    """Same extraction goal as analyze_agency_content_screenshot, but for
    text pulled from a PDF or Word document instead of an image. Tries
    Gemini first (fast, reliable), falls back to the local Ollama model
    if Gemini isn't configured or fails."""
    language = _normalize_language(language)
    language_name = LANGUAGE_NAMES[language]
    text = text.strip()[:100000]
    if not text:
        raise VisionServiceError("This document doesn't seem to contain any readable text.")

    prompt = f"""
You are helping an agency owner build their SwissAgency.io profile from
text extracted from their own document (a portfolio, a certificate, a
case-study writeup, or similar).

DOCUMENT TEXT:
{text}

Extract ONLY what is clearly, explicitly stated in the text:
- Named team members (with their role/title if shown)
- Named case studies or client projects (with a specific result only if an exact number or metric is stated)
- Named certifications, credentials, or partnerships (with issuer and year only if stated)

Rules:
- Do not invent a name, role, result, or credential that isn't clearly stated.
- If nothing in a category is clearly present, return an empty array for it.
- Note in "limitations" if the document appears cut off or incomplete.
- Write all human-readable descriptive fields in {language_name}. Preserve factual names where appropriate.

Return only valid JSON matching the required schema. No Markdown, no code fences, no explanations outside the JSON.
""".strip()

    try:
        from gemini_service import analyze_agency_content_text_gemini, GeminiServiceError
        parsed = analyze_agency_content_text_gemini(prompt)
        return _finalize_agency_content_extraction(parsed)
    except Exception as exc:
        print("PROFILE BUILDER GEMINI ERROR (document text):", repr(exc))

    request_payload = {
        "model": VISION_MODEL,
        "prompt": prompt,
        "stream": False,
        "think": False,
        "format": AGENCY_CONTENT_SCHEMA,
        "options": {"temperature": 0, "num_ctx": 16384},
    }

    try:
        response = requests.post(
            f"{OLLAMA_BASE_URL}/api/generate",
            json=request_payload,
            timeout=VISION_TIMEOUT_SECONDS,
        )
        if response.status_code == 400 and "think" in response.text.lower():
            request_payload.pop("think", None)
            response = requests.post(
                f"{OLLAMA_BASE_URL}/api/generate",
                json=request_payload,
                timeout=VISION_TIMEOUT_SECONDS,
            )
        response.raise_for_status()
    except requests.RequestException as exc:
        raise VisionServiceError(
            "Could not reach the local AI model right now. Please try again."
        ) from exc

    raw_output = response.json().get("response", "")
    if not raw_output:
        raise VisionServiceError("The AI model returned an empty response.")

    try:
        parsed = _extract_json(raw_output)
    except (ValueError, json.JSONDecodeError) as exc:
        raise VisionServiceError(
            "Could not make sense of the AI model's response. Please try again."
        ) from exc

    return _finalize_agency_content_extraction(parsed)