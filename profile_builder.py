"""AI-assisted agency profile import.

This module crawls a controlled set of public pages from an agency website,
extracts factual signals, asks Ollama for a structured agency profile draft,
and returns an editable result.

Nothing is automatically published. The agency owner must review and confirm
the generated information before it is applied to the public profile.
"""

from __future__ import annotations

import ipaddress
import json
import os
import re
import socket
from dataclasses import dataclass
from datetime import datetime
from typing import Any
from urllib.parse import urljoin, urlparse, urlunparse
from urllib.robotparser import RobotFileParser

import requests
from bs4 import BeautifulSoup

from gemini_service import generate_profile_draft_gemini, regenerate_field_gemini, GeminiServiceError


# ---------------------------------------------------------------------------
# Supported marketplace taxonomy
# ---------------------------------------------------------------------------

ALLOWED_CATEGORIES = [
    "Artificial Intelligence",
    "AI Automation",
    "AI Chatbot",
    "Appointment Automation",
    "Web Design",
    "Paid Ads",
    "SEO",
    "Social Media",
    "Email Marketing",
    "Lead Generation",
    "Content Marketing",
    "Branding & Design",
]

ALLOWED_INDUSTRIES = [
    "Hospitality",
    "Retail",
    "Healthcare",
    "Real Estate",
    "B2B SaaS",
    "E-commerce",
    "Finance",
    "Education",
    "Construction",
    "Legal",
    "Manufacturing",
    "Non-profit",
]

PAGE_HINTS = (
    "about",
    "service",
    "solution",
    "industry",
    "case-stud",
    "portfolio",
    "reference",
    "client",
    "work",
    "team",
    "contact",
)

USER_AGENT = "SwissAgencyProfileBuilder/1.1 (+https://swissagency.io)"

MAX_PAGES = int(os.getenv("PROFILE_BUILDER_MAX_PAGES", "14"))
MAX_PAGE_CHARS = int(os.getenv("PROFILE_BUILDER_MAX_PAGE_CHARS", "18000"))
# All crawled pages get concatenated into a single prompt (see
# _build_prompt) - capping only per-page isn't enough, since MAX_PAGES x
# MAX_PAGE_CHARS could still exceed the model's context window in the
# worst case and silently truncate content the model never sees. This is
# a hard ceiling on the combined total, applied in _build_prompt.
MAX_TOTAL_PAGE_CHARS = int(os.getenv("PROFILE_BUILDER_MAX_TOTAL_PAGE_CHARS", "250000"))

OLLAMA_BASE_URL = os.getenv(
    "OLLAMA_BASE_URL",
    "http://localhost:11434",
).rstrip("/")

PROFILE_BUILDER_MODEL = os.getenv(
    "PROFILE_BUILDER_MODEL",
    "gemma3:4b",
)

LANGUAGE_NAMES = {"en": "English", "fr": "French", "de": "German", "it": "Italian"}

def _normalize_language(language: str | None) -> str:
    value = (language or "en").strip().lower()
    return value if value in LANGUAGE_NAMES else "en"

OLLAMA_TIMEOUT_SECONDS = int(
    os.getenv("PROFILE_BUILDER_TIMEOUT_SECONDS", "240")
)


# ---------------------------------------------------------------------------
# Errors and data classes
# ---------------------------------------------------------------------------

class ProfileBuilderError(RuntimeError):
    """Raised when the profile builder cannot process the supplied website."""


@dataclass
class CrawledPage:
    url: str
    title: str
    description: str
    text: str


# ---------------------------------------------------------------------------
# URL validation and website crawling
# ---------------------------------------------------------------------------

def normalize_public_url(value: str) -> str:
    value = (value or "").strip()

    if not value:
        raise ProfileBuilderError(
            "Please enter your agency website URL."
        )

    if not re.match(r"^https?://", value, re.IGNORECASE):
        value = "https://" + value

    parsed = urlparse(value)

    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        raise ProfileBuilderError(
            "Please enter a valid public HTTP or HTTPS website URL."
        )

    host = parsed.hostname.lower().rstrip(".")

    if host in {"localhost", "localhost.localdomain"}:
        raise ProfileBuilderError(
            "Local and private network addresses are not allowed."
        )

    try:
        addresses = {
            item[4][0]
            for item in socket.getaddrinfo(
                host,
                parsed.port or (443 if parsed.scheme == "https" else 80),
            )
        }
    except socket.gaierror as exc:
        raise ProfileBuilderError(
            "The website domain could not be resolved."
        ) from exc

    for address in addresses:
        ip = ipaddress.ip_address(address)

        if (
            ip.is_private
            or ip.is_loopback
            or ip.is_link_local
            or ip.is_reserved
            or ip.is_multicast
            or ip.is_unspecified
        ):
            raise ProfileBuilderError(
                "Private or internal network addresses are not allowed."
            )

    clean_path = parsed.path or "/"

    return urlunparse(
        (
            parsed.scheme,
            parsed.netloc,
            clean_path,
            "",
            "",
            "",
        )
    )


def _same_site(base_url: str, candidate: str) -> bool:
    base = urlparse(base_url)
    other = urlparse(candidate)

    if other.scheme not in {"http", "https"}:
        return False

    if not other.hostname or not base.hostname:
        return False

    return other.hostname.lower() == base.hostname.lower()


def _robots_allows(url: str) -> bool:
    parsed = urlparse(url)
    robots_url = f"{parsed.scheme}://{parsed.netloc}/robots.txt"

    parser = RobotFileParser()
    parser.set_url(robots_url)

    try:
        parser.read()
        return parser.can_fetch(USER_AGENT, url)
    except Exception:
        # A missing or unreachable robots.txt should not prevent onboarding.
        return True


def _clean_visible_text(soup: BeautifulSoup) -> str:
    for tag in soup(
        [
            "script",
            "style",
            "noscript",
            "svg",
            "canvas",
            "template",
        ]
    ):
        tag.decompose()

    text = " ".join(soup.stripped_strings)
    text = re.sub(r"\s+", " ", text).strip()

    return text[:MAX_PAGE_CHARS]


def _absolute_logo_candidates(
    soup: BeautifulSoup,
    page_url: str,
) -> list[str]:
    candidates: list[str] = []

    metadata_selectors = [
        ('meta[property="og:image"]', "content"),
        ('meta[name="twitter:image"]', "content"),
        ('link[rel~="icon"]', "href"),
        ('link[rel="apple-touch-icon"]', "href"),
    ]

    for selector, attribute in metadata_selectors:
        element = soup.select_one(selector)

        if element and element.get(attribute):
            candidates.append(
                urljoin(page_url, element.get(attribute))
            )

    for image in soup.find_all("img", limit=100):
        src = image.get("src") or image.get("data-src")
        alt = (image.get("alt") or "").lower()
        classes = " ".join(image.get("class") or []).lower()
        image_id = (image.get("id") or "").lower()

        if not src:
            continue

        is_probable_logo = (
            "logo" in alt
            or "logo" in classes
            or "logo" in image_id
            or "brand" in alt
            or "brand" in classes
        )

        if is_probable_logo:
            candidates.append(urljoin(page_url, src))

    deduplicated: list[str] = []

    for candidate in candidates:
        if (
            candidate.startswith(("http://", "https://"))
            and candidate not in deduplicated
        ):
            deduplicated.append(candidate)

    return deduplicated[:5]


def crawl_agency_website(
    website_url: str,
) -> tuple[list[CrawledPage], list[str]]:
    root_url = normalize_public_url(website_url)

    if not _robots_allows(root_url):
        raise ProfileBuilderError(
            "This website does not allow automated access to its homepage."
        )

    session = requests.Session()
    session.headers.update(
        {
            "User-Agent": USER_AGENT,
            "Accept": "text/html,application/xhtml+xml",
        }
    )

    import heapq
    # A real GLOBAL priority queue, not a FIFO queue with only local
    # sorting - a high-value link discovered on page 3 (e.g. "/team")
    # must be able to jump ahead of low-value links already queued from
    # page 1 (e.g. "/privacy", "/blog"), or it can miss the page budget
    # entirely on a content-rich site. heapq is a min-heap, so scores are
    # negated to pop the highest-scoring link first. A monotonically
    # increasing counter breaks ties without ever comparing URLs directly.
    queue_counter = 0
    queue: list[tuple[int, int, str]] = [(0, queue_counter, root_url)]  # homepage always goes first
    queued: set[str] = {root_url}
    visited: set[str] = set()
    pages: list[CrawledPage] = []
    logos: list[str] = []

    while queue and len(pages) < MAX_PAGES:
        _, _, current = heapq.heappop(queue)

        if current in visited:
            continue

        if not _same_site(root_url, current):
            continue

        visited.add(current)

        if not _robots_allows(current):
            continue

        try:
            response = session.get(
                current,
                timeout=(5, 20),
                allow_redirects=True,
            )
            response.raise_for_status()
        except requests.RequestException as exc:
            print(
                f"PROFILE BUILDER CRAWL WARNING: "
                f"Could not read {current}: {exc!r}"
            )
            continue

        if not response.url.startswith(("http://", "https://")):
            continue

        if not _same_site(root_url, response.url):
            continue

        content_type = response.headers.get(
            "content-type",
            "",
        ).lower()

        if "text/html" not in content_type:
            continue

        soup = BeautifulSoup(response.text, "html.parser")

        title = (
            soup.title.get_text(" ", strip=True)
            if soup.title
            else ""
        )

        meta_description = ""
        meta = (
            soup.select_one('meta[name="description"]')
            or soup.select_one('meta[property="og:description"]')
        )

        if meta:
            meta_description = (
                meta.get("content") or ""
            ).strip()

        visible_text = _clean_visible_text(soup)

        if visible_text:
            pages.append(
                CrawledPage(
                    url=response.url,
                    title=title[:300],
                    description=meta_description[:500],
                    text=visible_text,
                )
            )

        for logo in _absolute_logo_candidates(
            soup,
            response.url,
        ):
            if logo not in logos:
                logos.append(logo)

        discovered: list[tuple[int, str]] = []

        for anchor in soup.find_all(
            "a",
            href=True,
            limit=250,
        ):
            raw_href = anchor["href"].split("#")[0]

            if not raw_href:
                continue

            absolute = urljoin(response.url, raw_href)

            if not _same_site(root_url, absolute):
                continue

            parsed = urlparse(absolute)

            normalized = urlunparse(
                (
                    parsed.scheme,
                    parsed.netloc,
                    parsed.path or "/",
                    "",
                    "",
                    "",
                )
            )

            if normalized in visited:
                continue

            anchor_text = anchor.get_text(
                " ",
                strip=True,
            )

            hint_text = (
                f"{parsed.path} {anchor_text}"
            ).lower()

            score = sum(
                1
                for hint in PAGE_HINTS
                if hint in hint_text
            )

            discovered.append(
                (score, normalized)
            )

        for score, link in discovered:
            if link not in queued and len(queue) < 30:
                queue_counter += 1
                heapq.heappush(queue, (-score, queue_counter, link))
                queued.add(link)

    if not pages:
        raise ProfileBuilderError(
            "We could not read public text from this website. "
            "Check the URL or use manual profile editing."
        )

    return pages, logos[:5]


# ---------------------------------------------------------------------------
# Heuristic extraction and fallback profile
# ---------------------------------------------------------------------------

def _category_from_text(value: str) -> str | None:
    text = value.lower()

    if any(
        term in text
        for term in [
            "chatbot",
            "conversational ai",
            "chat bot",
            "virtual assistant",
        ]
    ):
        return "AI Chatbot"

    if any(
        term in text
        for term in [
            "appointment",
            "booking automation",
            "scheduling automation",
            "automated booking",
        ]
    ):
        return "Appointment Automation"

    if any(
        term in text
        for term in [
            "automation",
            "workflow",
            "crm automation",
            "ai agent",
            "process automation",
        ]
    ):
        return "AI Automation"

    if any(
        term in text
        for term in [
            "artificial intelligence",
            "machine learning",
            "ai consulting",
            "generative ai",
        ]
    ):
        return "Artificial Intelligence"

    if any(
        term in text
        for term in [
            "seo",
            "search engine",
            "organic search",
            "local search",
        ]
    ):
        return "SEO"

    if any(
        term in text
        for term in [
            "google ads",
            "paid ads",
            "ppc",
            "meta ads",
            "paid advertising",
            "performance marketing",
        ]
    ):
        return "Paid Ads"

    if any(
        term in text
        for term in [
            "social media",
            "instagram",
            "linkedin marketing",
            "community management",
            "content marketing",
        ]
    ):
        return "Social Media"

    if any(
        term in text
        for term in [
            "web design",
            "website",
            "web development",
            "ux",
            "ui",
            "landing page",
        ]
    ):
        return "Web Design"

    return None


def _detect_categories(combined_text: str) -> list[str]:
    lower = combined_text.lower()

    category_keywords: dict[str, list[str]] = {
        "Artificial Intelligence": [
            "artificial intelligence",
            "machine learning",
            "generative ai",
            "ai consulting",
        ],
        "AI Automation": [
            "ai automation",
            "workflow automation",
            "business automation",
            "crm automation",
            "ai agent",
            "process automation",
        ],
        "AI Chatbot": [
            "ai chatbot",
            "chatbot",
            "conversational ai",
            "virtual assistant",
        ],
        "Appointment Automation": [
            "appointment automation",
            "booking automation",
            "scheduling automation",
            "automated booking",
        ],
        "Web Design": [
            "web design",
            "website development",
            "web development",
            "landing page",
            "ux design",
            "ui design",
        ],
        "Paid Ads": [
            "google ads",
            "meta ads",
            "paid advertising",
            "paid ads",
            "ppc",
            "performance marketing",
        ],
        "SEO": [
            "search engine optimization",
            "search engine optimisation",
            "seo",
            "organic search",
            "local seo",
        ],
        "Social Media": [
            "social media marketing",
            "social media management",
            "instagram marketing",
            "linkedin marketing",
            "community management",
        ],
    }

    detected: list[str] = []

    for category, keywords in category_keywords.items():
        if any(keyword in lower for keyword in keywords):
            detected.append(category)

    return detected


def _build_fallback_description(
    pages: list[CrawledPage],
    categories: list[str],
) -> str:
    homepage = pages[0]
    meta_description = (homepage.description or "").strip()

    if len(meta_description.split()) >= 25:
        return meta_description[:1200]

    agency_title = (
        homepage.title.split("|")[0]
        .split("–")[0]
        .split("-")[0]
        .strip()
    )

    if not agency_title:
        agency_title = "This digital agency"

    if categories:
        readable_services = ", ".join(categories[:4])

        return (
            f"{agency_title} provides {readable_services} services for "
            f"businesses seeking to improve their digital presence, customer "
            f"acquisition and operational efficiency. Based on information "
            f"available on the agency's public website, its work includes "
            f"strategy, implementation and ongoing digital support. The "
            f"generated profile should be reviewed by the agency owner to "
            f"confirm the precise service scope, target industries, locations "
            f"and commercial terms before publication on SwissAgency.io."
        )

    return (
        f"{agency_title} supports businesses with digital strategy, online "
        f"marketing and technology-related services. This draft was generated "
        f"from publicly available website information. The agency owner should "
        f"review the description, add specific capabilities and confirm all "
        f"business details before publishing the profile on SwissAgency.io."
    )


def heuristic_profile(
    pages: list[CrawledPage],
    logos: list[str],
    website_url: str,
) -> dict[str, Any]:
    combined = " ".join(
        f"{page.title} {page.description} {page.text}"
        for page in pages
    )

    lower = combined.lower()
    categories = _detect_categories(combined)

    industries = [
        industry
        for industry in ALLOWED_INDUSTRIES
        if industry.lower() in lower
    ]

    founded_year = None
    year_match = re.search(
        r"(?:founded|established|since)"
        r"\s+(?:in\s+)?((?:19|20)\d{2})",
        lower,
    )

    if year_match:
        founded_year = int(year_match.group(1))

    homepage = pages[0]

    base_description = _build_fallback_description(
        pages,
        categories,
    )

    title = homepage.title.strip()

    if not title:
        title = "Digital Agency Profile"

    fallback_services = [
        {
            "name": category,
            "category": category,
            "description": (
                f"{category} services identified from the agency's "
                f"public website."
            ),
            "confidence": 0.55,
            "source_urls": [
                page.url
                for page in pages[:2]
            ],
        }
        for category in categories
    ]

    return {
        "description": base_description[:1200],
        "short_tagline": title[:120],
        "seo_title": title[:60],
        "meta_description": (
            homepage.description or base_description
        )[:160],
        "logo_url": logos[0] if logos else None,
        "logo_candidates": logos,
        "team_size": None,
        "founded_year": founded_year,
        "city": None,
        "canton": None,
        "language": None,
        "industries": industries,
        "services": fallback_services,
        "case_studies": [],
        "certifications": [],
        "team_members": [],
        "source_pages": [
            page.url
            for page in pages
        ],
        "warnings": [
            (
                "Pricing, minimum project size, response time, availability "
                "and contract terms require owner confirmation."
            )
        ],
        "missing_fields": [
            "pricing_min",
            "pricing_max",
            "response_time_hours",
            "availability",
            "min_project_size",
            "contract_types",
            "canton_coverage",
        ],
        "field_confidence": {
            "description": 0.55,
            "logo_url": 0.70 if logos else 0.0,
            "founded_year": 0.75 if founded_year else 0.0,
            "services": 0.55 if categories else 0.0,
            "industries": 0.60 if industries else 0.0,
        },
        "website": website_url,
    }


# ---------------------------------------------------------------------------
# Ollama response schema and result handling
# ---------------------------------------------------------------------------

PROFILE_DRAFT_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "description": {
            "type": ["string", "null"],
        },
        "short_tagline": {
            "type": ["string", "null"],
        },
        "seo_title": {
            "type": ["string", "null"],
        },
        "meta_description": {
            "type": ["string", "null"],
        },
        "logo_url": {
            "type": ["string", "null"],
        },
        "team_size": {
            "type": ["integer", "null"],
        },
        "founded_year": {
            "type": ["integer", "null"],
        },
        "city": {
            "type": ["string", "null"],
        },
        "canton": {
            "type": ["string", "null"],
        },
        "language": {
            "type": ["string", "null"],
        },
        "industries": {
            "type": "array",
            "items": {
                "type": "string",
                "enum": ALLOWED_INDUSTRIES,
            },
        },
        "services": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "name": {
                        "type": "string",
                    },
                    "category": {
                        "type": "string",
                        "enum": ALLOWED_CATEGORIES,
                    },
                    "description": {
                        "type": ["string", "null"],
                    },
                    "confidence": {
                        "type": "number",
                        "minimum": 0,
                        "maximum": 1,
                    },
                    "source_urls": {
                        "type": "array",
                        "items": {
                            "type": "string",
                        },
                    },
                },
                "required": [
                    "name",
                    "category",
                    "description",
                    "confidence",
                    "source_urls",
                ],
            },
        },
        "warnings": {
            "type": "array",
            "items": {
                "type": "string",
            },
        },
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
                    "photo_url": {"type": ["string", "null"]},
                },
                "required": ["name", "role", "photo_url"],
            },
        },
        "field_confidence": {
            "type": "object",
            "additionalProperties": {
                "type": "number",
                "minimum": 0,
                "maximum": 1,
            },
        },
    },
    "required": [
        "description",
        "short_tagline",
        "seo_title",
        "meta_description",
        "logo_url",
        "team_size",
        "founded_year",
        "city",
        "canton",
        "language",
        "industries",
        "services",
        "case_studies",
        "certifications",
        "team_members",
        "warnings",
        "field_confidence",
    ],
}


def _extract_json(text: str) -> dict[str, Any]:
    cleaned = (text or "").strip()

    if cleaned.startswith("```"):
        cleaned = re.sub(
            r"^```(?:json)?\s*",
            "",
            cleaned,
        )
        cleaned = re.sub(
            r"\s*```$",
            "",
            cleaned,
        )

    try:
        parsed = json.loads(cleaned)
    except json.JSONDecodeError:
        start = cleaned.find("{")
        end = cleaned.rfind("}")

        if start < 0 or end <= start:
            raise ValueError(
                "Ollama did not return a JSON object."
            )

        parsed = json.loads(
            cleaned[start : end + 1]
        )

    if not isinstance(parsed, dict):
        raise ValueError(
            "Ollama returned JSON, but the top-level value was not an object."
        )

    return parsed


def _safe_confidence(value: Any, default: float = 0.65) -> float:
    try:
        return max(
            0.0,
            min(1.0, float(value)),
        )
    except (TypeError, ValueError):
        return default



def _validated_service_category(
    name: str,
    category: str,
    description: str = "",
) -> str | None:
    """Return a deterministic marketplace category for a generated service.

    The service's own name and description are authoritative signals, and
    always outrank the model's raw category guess - that raw guess is
    exactly what caused the original bug: a wrong-but-technically-valid
    label (e.g. "SEO") getting trusted for a service whose real name and
    description were clearly about AI. Only when there is no keyword
    evidence anywhere in the name or description do we fall back to
    trusting the model's raw category at all.
    """
    normalized_name = str(name or "").strip().lower()
    normalized_category = str(category or "").strip()
    description_text = str(description or "").lower()
    combined_text = f"{normalized_name} {description_text}".strip()

    exact_name_categories = {
        "artificial intelligence": "Artificial Intelligence",
        "ai automation": "AI Automation",
        "ai chatbot": "AI Chatbot",
        "appointment automation": "Appointment Automation",
        "seo": "SEO",
        "paid ads": "Paid Ads",
        "web design": "Web Design",
        "social media": "Social Media",
        "lead generation": "Lead Generation",
        "content marketing": "Content Marketing",
        "branding & design": "Branding & Design",
    }

    if normalized_name in exact_name_categories:
        return exact_name_categories[normalized_name]

    name_rules = [
        ("Artificial Intelligence", ["artificial intelligence", "machine learning", "generative ai", "ai consulting", "ai strategy"]),
        ("AI Chatbot", ["ai chatbot", "chatbot", "chat bot", "conversational ai", "virtual assistant"]),
        ("Appointment Automation", ["appointment automation", "booking automation", "scheduling automation", "automated booking"]),
        ("AI Automation", ["ai automation", "workflow automation", "process automation", "crm automation", "ai agent"]),
        ("SEO", ["technical seo", "keyword research", "local seo", "link building", "seo content", "organic search", "search engine optimisation", "search engine optimization", "seo"]),
        ("Paid Ads", ["google ads", "meta ads", "paid ads", "paid advertising", "ppc", "media buying", "performance marketing"]),
        ("Web Design", ["web design", "web development", "website development", "landing page", "ux design", "ui design"]),
        ("Social Media", ["social media", "community management", "instagram marketing", "linkedin marketing", "social content"]),
        ("Lead Generation", ["lead generation", "lead gen", "demand generation", "b2b leads", "sales prospecting"]),
        ("Content Marketing", ["content marketing", "content writing", "copywriting", "blog writing", "content strategy"]),
        ("Branding & Design", ["graphic design", "brand identity", "branding", "logo design", "visual identity"]),
    ]

    # Name alone is the strongest signal - check it on its own first.
    for validated_category, terms in name_rules:
        if any(term in normalized_name for term in terms):
            return validated_category

    # Name + description together, checked BEFORE the raw category is ever
    # trusted - this is the actual fix. Previously, any raw category that
    # merely happened to be a valid category name (like "SEO") was trusted
    # here before the description was ever consulted, which is exactly how
    # an AI-related service could still end up mislabeled as SEO.
    for validated_category, terms in name_rules:
        if any(term in combined_text for term in terms):
            return validated_category

    if normalized_category in ALLOWED_CATEGORIES:
        return normalized_category

    return _category_from_text(combined_text or normalized_category)


def _clean_source_urls(raw_urls: Any) -> list[str]:
    urls: list[str] = []
    for value in raw_urls or []:
        if not isinstance(value, str):
            continue
        value = value.strip()
        if value.startswith(("http://", "https://")) and value not in urls:
            urls.append(value)
    return urls[:4]

def _normalize_model_output(
    data: dict[str, Any],
    fallback: dict[str, Any],
) -> dict[str, Any]:
    result = dict(fallback)

    text_limits = {
        "description": 1600,
        "short_tagline": 120,
        "seo_title": 60,
        "meta_description": 160,
        "logo_url": 1000,
        "city": 120,
        "canton": 120,
        "language": 120,
    }

    for field, maximum_length in text_limits.items():
        value = data.get(field)

        if value in (None, "", []):
            continue

        cleaned = str(value).strip()

        if cleaned:
            result[field] = cleaned[:maximum_length]

    for integer_field in [
        "team_size",
        "founded_year",
    ]:
        value = data.get(integer_field)

        if value in (None, ""):
            continue

        try:
            result[integer_field] = int(value)
        except (TypeError, ValueError):
            pass

    generated_description = str(
        result.get("description") or ""
    ).strip()

    # Do not replace a useful fallback with an extremely short AI response.
    if (
        data.get("description")
        and len(str(data["description"]).split()) < 35
        and len(str(fallback.get("description") or "").split()) >
        len(str(data["description"]).split())
    ):
        result["description"] = fallback["description"]

        result["warnings"] = [
            *result.get("warnings", []),
            (
                "The AI description was too short, so a more complete "
                "website-based draft was used."
            ),
        ]

    industries: list[str] = []

    for industry in data.get("industries") or []:
        if isinstance(industry, dict):
            label = industry.get("name")
        else:
            label = industry

        if (
            label in ALLOWED_INDUSTRIES
            and label not in industries
        ):
            industries.append(label)

    if industries:
        result["industries"] = industries

    services: list[dict[str, Any]] = []

    for raw_service in data.get("services") or []:
        if not isinstance(raw_service, dict):
            continue

        name = str(
            raw_service.get("name") or ""
        ).strip()

        raw_category = str(raw_service.get("category") or "").strip()
        description = str(raw_service.get("description") or "").strip()[:500] or None
        category = _validated_service_category(name, raw_category, description or "")

        if not name or category not in ALLOWED_CATEGORIES:
            continue

        source_urls = _clean_source_urls(raw_service.get("source_urls"))
        confidence = _safe_confidence(raw_service.get("confidence"))

        # A model confidence score is only advisory. Missing evidence must lower it.
        if not source_urls:
            confidence = min(confidence, 0.49)
        elif len(source_urls) == 1:
            confidence = min(confidence, 0.78)

        service = {
            "name": name[:120],
            "category": category,
            "description": description,
            "confidence": confidence,
            "source_urls": source_urls,
        }

        duplicate = any(
            existing["name"].lower()
            == service["name"].lower()
            for existing in services
        )

        if not duplicate:
            services.append(service)

    if services:
        result["services"] = services[:12]

    # Case studies, certifications, and team - same discipline as services:
    # only keep entries with the required text present, cap list length,
    # and never trust the model's raw output blindly.
    case_studies: list[dict[str, Any]] = []
    for raw in data.get("case_studies") or []:
        if not isinstance(raw, dict):
            continue
        title = str(raw.get("title") or "").strip()[:200]
        summary = str(raw.get("summary") or "").strip()[:600]
        if not title or not summary:
            continue
        case_studies.append({
            "title": title,
            "client_name": (str(raw.get("client_name")).strip()[:120] or None) if raw.get("client_name") else None,
            "summary": summary,
            "result": (str(raw.get("result")).strip()[:200] or None) if raw.get("result") else None,
            # No evidence_url here, deliberately - a website crawl is pure
            # text scraping with no screenshot capture, so there's no real
            # proof file to reference. Earlier this passed through
            # whatever page the model cited the case study from, which got
            # treated everywhere else in the app as if it were a real
            # uploaded evidence file (image/PDF) - it isn't one, and
            # rendering it as one just produces a broken image. Real
            # evidence gets attached afterward, by the agency owner,
            # through the actual upload flow.
        })
    if case_studies:
        result["case_studies"] = case_studies[:6]

    certifications: list[dict[str, Any]] = []
    for raw in data.get("certifications") or []:
        if not isinstance(raw, dict):
            continue
        cert_name = str(raw.get("name") or "").strip()[:150]
        if not cert_name:
            continue
        cert_year = None
        try:
            cert_year = int(raw.get("year")) if raw.get("year") else None
        except (TypeError, ValueError):
            pass
        certifications.append({
            "name": cert_name,
            "issuer": (str(raw.get("issuer")).strip()[:120] or None) if raw.get("issuer") else None,
            "year": cert_year,
        })
    if certifications:
        result["certifications"] = certifications[:10]

    team_members: list[dict[str, Any]] = []
    for raw in data.get("team_members") or []:
        if not isinstance(raw, dict):
            continue
        member_name = str(raw.get("name") or "").strip()[:120]
        if not member_name:
            continue
        team_members.append({
            "name": member_name,
            "role": (str(raw.get("role")).strip()[:120] or None) if raw.get("role") else None,
            "photo_url": (str(raw.get("photo_url")).strip()[:500] or None) if raw.get("photo_url") else None,
        })
    if team_members:
        result["team_members"] = team_members[:20]

    model_warnings = [
        str(item).strip()[:300]
        for item in (
            data.get("warnings") or []
        )
        if str(item).strip()
    ]

    if model_warnings:
        existing_warnings = list(
            result.get("warnings") or []
        )

        for warning in model_warnings:
            if warning not in existing_warnings:
                existing_warnings.append(warning)

        result["warnings"] = existing_warnings[:10]

    confidence = data.get("field_confidence")

    if isinstance(confidence, dict):
        cleaned_confidence: dict[str, float] = {}

        for key, value in confidence.items():
            cleaned_confidence[str(key)] = _safe_confidence(
                value,
                default=0.0,
            )

        result["field_confidence"] = {
            **result.get("field_confidence", {}),
            **cleaned_confidence,
        }

    if generated_description:
        result.setdefault(
            "field_confidence",
            {},
        ).setdefault(
            "description",
            0.70,
        )

    return result


def _build_prompt(
    pages: list[CrawledPage],
    logos: list[str],
    language: str = "en",
) -> str:
    language = _normalize_language(language)
    language_name = LANGUAGE_NAMES[language]

    page_blocks = [
        (
            f"SOURCE URL: {page.url}\n"
            f"TITLE: {page.title}\n"
            f"META DESCRIPTION: {page.description}\n"
            f"VISIBLE WEBSITE TEXT: {page.text}"
        )
        for page in pages
    ]

    # Hard cap on the combined total, not just per-page - keeps earlier
    # pages (usually the homepage and top-level pages) intact and only
    # trims later ones if the combined text would exceed a safe budget
    # for the model's context window.
    included_blocks = []
    running_total = 0
    for block in page_blocks:
        if running_total + len(block) > MAX_TOTAL_PAGE_CHARS:
            remaining = MAX_TOTAL_PAGE_CHARS - running_total
            if remaining > 500:  # only include a meaningful remainder, not a tiny scrap
                included_blocks.append(block[:remaining])
            break
        included_blocks.append(block)
        running_total += len(block)

    page_text = "\n\n".join(included_blocks)

    return f"""
You are the AI Profile Builder for SwissAgency.io, a Swiss digital agency
marketplace.

Your task is to create an editable agency profile draft using only factual
information supported by the supplied public website content.

IMPORTANT RULES:

1. Do not invent clients, results, awards, certifications, pricing, staff
   numbers, founding dates, locations, languages or business claims.

2. If a fact is uncertain or not visibly supported, return null or omit the
   unsupported conclusion and add a warning.

3. Write a professional profile description between 100 and 180 words,
   structured as 2-3 short paragraphs separated by a blank line (not one
   dense block of text) - easier to read on a profile page.

4. Write all human-readable free-text fields in {language_name}, regardless
   of what language the source website itself is written in. Translate factual
   content faithfully - never invent extra facts in the process of translating.

   IMPORTANT: the following structural fields must remain in the exact
   marketplace vocabulary required by the schema regardless of language:
   service category names, industry labels, and other enum/code values.
   Only prose and other human-readable descriptive fields should follow
   the selected language.

5. The description should explain:
   - what the agency does,
   - which services it provides,
   - the type of organisations it appears to support,
   - and any clearly supported differentiating capability.

6. Do not use unsupported hype such as:
   "leading", "best", "top-rated", "world-class", "award-winning" or
   "industry-leading".

7. Do not copy long website passages verbatim. Rewrite the information clearly.

8. Use only the exact service categories listed below. Check every page
   provided below, not just the homepage - list every genuinely distinct
   service actually offered, even if some are only described on a
   dedicated services or solutions page rather than the homepage.

9. Use only the exact industry labels listed below. Include every industry
   genuinely mentioned as a focus area or client type across all pages
   provided - but still never include one that isn't actually mentioned,
   just to make the list look fuller.

10. Every suggested service must include at least one supporting source URL when
    a supporting URL is available.

11. Case studies, certifications, and team members must ONLY be included if
    they are clearly, explicitly stated on the crawled pages - a specific
    named client project, a specific named credential, or a specific named
    person. If the website doesn't clearly show these, return an empty
    array for that field. Never invent a plausible-sounding case study,
    certification, or team member - an empty list is the correct, honest
    answer when nothing is clearly present.

12. For case studies specifically: only include a numeric "result" (like a
    percentage or metric) if that exact number is stated on the website -
    never estimate or infer one.

13. Return only valid JSON matching the required schema. Do not include
    Markdown, explanations or code fences.

Allowed service categories:
{json.dumps(ALLOWED_CATEGORIES, ensure_ascii=False)}

Allowed industries:
{json.dumps(ALLOWED_INDUSTRIES, ensure_ascii=False)}

Possible logo candidates:
{json.dumps(logos, ensure_ascii=False)}

Website content:
{page_text[:70000]}
""".strip()


def _call_ollama(prompt: str) -> dict[str, Any]:
    request_payload = {
        "model": PROFILE_BUILDER_MODEL,
        "prompt": prompt,
        "stream": False,
        "think": False,
        "format": PROFILE_DRAFT_SCHEMA,
        "options": {
            "temperature": 0,
            "num_ctx": 16384,
        },
    }

    response = requests.post(
        f"{OLLAMA_BASE_URL}/api/generate",
        json=request_payload,
        timeout=OLLAMA_TIMEOUT_SECONDS,
    )

    # Some older Ollama versions or models may reject `think`.
    # Retry once without that option before using the fallback profile.
    if response.status_code == 400:
        error_text = response.text.lower()

        if "think" in error_text:
            request_payload.pop("think", None)

            response = requests.post(
                f"{OLLAMA_BASE_URL}/api/generate",
                json=request_payload,
                timeout=OLLAMA_TIMEOUT_SECONDS,
            )

    response.raise_for_status()

    response_data = response.json()
    raw_output = response_data.get("response", "")

    if not raw_output:
        raise ValueError(
            "Ollama returned an empty response."
        )

    return _extract_json(raw_output)


# ---------------------------------------------------------------------------
# Single-field regeneration
# Reuses the CURRENT draft content as context instead of re-crawling the
# website - this keeps "regenerate this" fast, and doesn't consume another
# crawl against the 5/hour rate limit on the main import endpoint.
# ---------------------------------------------------------------------------

REGENERATE_TEXT_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "text": {"type": "string"},
    },
    "required": ["text"],
}


def _regenerate_text(
    field_label: str,
    current_text: str,
    context: str,
    instruction: str | None,
    max_length: int,
    min_words: int | None = None,
    language: str = "en",
) -> str:
    language = _normalize_language(language)
    language_name = LANGUAGE_NAMES[language]

    instruction_line = (        f"Specific instruction from the agency owner: {instruction.strip()}"
        if instruction and instruction.strip()
        else "No specific instruction - just produce a stronger, clearer alternative."
    )

    length_rule = (
        f"Write between {min_words} and {round(min_words * 1.8)} words - a maximum "
        f"character count alone is not a target, this text must actually be "
        f"that long, not just under the ceiling."
        if min_words
        else f"Maximum length: {max_length} characters."
    )

    prompt = f"""
You are rewriting one piece of an agency's marketplace profile: {field_label}.

Context about the agency:
{context or "(no additional context)"}

Current text:
{current_text or "(empty)"}

{instruction_line}

Rules:
- Write entirely in {language_name}, regardless of what language the current text or context is in.
- Do not invent facts, clients, results, certifications, team size, or pricing not present in the context.
- Do not use superlatives like "best", "leading", or "number one" without evidence.
- Keep it factual, specific, and readable.
- {length_rule}
- Maximum length: {max_length} characters, regardless of the above.

Return only the rewritten text.
""".strip()

    try:
        text = regenerate_field_gemini(prompt)
        return text[:max_length]
    except GeminiServiceError as exc:
        print("PROFILE BUILDER GEMINI ERROR (regenerate):", repr(exc))
        # Falls through to the existing Ollama path below.

    request_payload = {
        "model": PROFILE_BUILDER_MODEL,
        "prompt": prompt,
        "stream": False,
        "think": False,
        "format": REGENERATE_TEXT_SCHEMA,
        "options": {"temperature": 0.4, "num_ctx": 8192},
    }

    response = requests.post(
        f"{OLLAMA_BASE_URL}/api/generate",
        json=request_payload,
        timeout=OLLAMA_TIMEOUT_SECONDS,
    )
    if response.status_code == 400 and "think" in response.text.lower():
        request_payload.pop("think", None)
        response = requests.post(
            f"{OLLAMA_BASE_URL}/api/generate",
            json=request_payload,
            timeout=OLLAMA_TIMEOUT_SECONDS,
        )
    response.raise_for_status()

    raw_output = response.json().get("response", "")
    if not raw_output:
        raise ValueError("Ollama returned an empty response.")

    parsed = _extract_json(raw_output)
    text = str(parsed.get("text") or "").strip()
    if not text:
        raise ValueError("Ollama did not return usable text.")
    return text[:max_length]


def regenerate_profile_field(
    profile: dict[str, Any],
    field: str,
    instruction: str | None = None,
    service_index: int | None = None,
    language: str = "en",
) -> dict[str, Any]:
    """Return a NEW profile dict with exactly one field regenerated. Never
    mutates the input dict, and never touches anything except the targeted
    field - everything else in the draft stays exactly as it was."""
    language = _normalize_language(language)
    updated = dict(profile)

    context_bits = [
        f"Industries: {', '.join(profile.get('industries') or [])}",
        f"Services: {', '.join(s.get('name', '') for s in (profile.get('services') or []))}",
    ]
    agency_context = "\n".join(bit for bit in context_bits if bit.strip())

    if field == "description":
        updated["description"] = _regenerate_text(
            "the main company description shown on the agency's public profile",
            profile.get("description") or "",
            agency_context,
            instruction,
            max_length=1600,
            min_words=100,
            language=language,
        )
        return updated

    if field == "short_tagline":
        updated["short_tagline"] = _regenerate_text(
            "a short one-line tagline shown on directory cards",
            profile.get("short_tagline") or "",
            agency_context,
            instruction,
            max_length=120,
            language=language,
        )
        return updated

    if field == "seo_title":
        updated["seo_title"] = _regenerate_text(
            "the SEO title shown in search-engine results for this agency's profile page",
            profile.get("seo_title") or "",
            agency_context,
            instruction,
            max_length=60,
            language=language,
        )
        return updated

    if field == "meta_description":
        updated["meta_description"] = _regenerate_text(
            "the meta description shown under this agency's profile page in search-engine results",
            profile.get("meta_description") or "",
            agency_context,
            instruction,
            max_length=160,
            language=language,
        )
        return updated

    if field == "service_description":
        services = list(profile.get("services") or [])
        if service_index is None or not (0 <= service_index < len(services)):
            raise ProfileBuilderError("That service could not be found in this draft.")
        service = dict(services[service_index])
        service_context = (
            f"{agency_context}\nThis specific service: {service.get('name', '')} "
            f"({service.get('category', '')})"
        )
        service["description"] = _regenerate_text(
            f'the description for the service "{service.get("name", "")}"',
            service.get("description") or "",
            service_context,
            instruction,
            max_length=500,
            language=language,
        )
        services[service_index] = service
        updated["services"] = services
        return updated

    raise ProfileBuilderError(f"Unknown field: {field}")


# ---------------------------------------------------------------------------
# Public draft-generation function
# ---------------------------------------------------------------------------

def generate_profile_draft(
    pages: list[CrawledPage],
    logos: list[str],
    website_url: str,
    language: str = "en",
) -> dict[str, Any]:
    language = _normalize_language(language)
    fallback = heuristic_profile(
        pages,
        logos,
        website_url,
    )

    prompt = _build_prompt(
        pages,
        logos,
        language=language,
    )

    model_data = None
    model_name_used = None
    generation_error = None

    # Gemini first (fast, reliable, no local-model timeout risk) - falls
    # back to the local Ollama model if Gemini isn't configured or fails,
    # then to the heuristic extraction as the last resort. Same downstream
    # cleaning (_normalize_model_output) either way, so category
    # classification and all the other hard-won validation rules apply
    # regardless of which model produced the raw draft.
    try:
        model_data = generate_profile_draft_gemini(prompt)
        model_name_used = "gemini"
    except GeminiServiceError as exc:
        print("PROFILE BUILDER GEMINI ERROR:", repr(exc))
        generation_error = exc

    if model_data is None:
        try:
            model_data = _call_ollama(prompt)
            model_name_used = PROFILE_BUILDER_MODEL
        except Exception as exc:
            print("PROFILE BUILDER OLLAMA ERROR:", repr(exc))
            generation_error = exc

    if model_data is not None:
        result = _normalize_model_output(
            model_data,
            fallback,
        )

        result["model_name"] = model_name_used
        result["generated_at"] = (
            datetime.utcnow().isoformat() + "Z"
        )

        return result

    fallback["warnings"] = [
        *fallback.get("warnings", []),
        (
            "The AI model was unavailable or returned an invalid structured "
            "response, so a limited website-based draft was created."
        ),
    ]

    fallback["model_name"] = None
    fallback["generation_error"] = str(generation_error)[:500]
    fallback["generated_at"] = (
        datetime.utcnow().isoformat() + "Z"
    )

    return fallback