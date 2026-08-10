"""AI Proposal Drafting (Phase 2).

The agency-facing counterpart to project_builder.py: instead of a client
turning a description into a structured brief, an agency turns a
published ProjectBrief + their own profile into a first-draft proposal
they can review and edit before submitting.

Deliberately reuses this project's established patterns:
- Text generation tries Gemini first (draft_agency_proposal_gemini),
  falls back to a plain, honest, non-AI template if Gemini isn't
  configured or fails - the request never hard-fails just because the
  model call did, same reasoning as ollama_client.draft_proposal's
  _fallback_body.
- Only REAL facts about the project and the agency ever reach the
  prompt (never invented, never guessed) - same discipline as
  project_builder.py's extraction prompt.
- The agency always reviews/edits before this is actually submitted -
  nothing here is auto-sent.
"""
from __future__ import annotations

import hashlib

import models


# Different, concrete opening strategies - picked per (project, agency)
# pair rather than left to the model's own judgment. A written instruction
# to "be different" only works if the model has enough distinct material
# to work with; when several agencies have fairly similar, generic-sounding
# profile facts, three separate calls can still converge on restating the
# same shared project facts despite being told not to. Forcing a specific,
# different structural angle per call removes that failure mode instead of
# hoping the model avoids it on its own.
_OPENING_ANGLES = [
    "Open by naming the single biggest operational risk in how they're currently doing this manually - be specific about what breaks down, not generic.",
    "Open with the very first concrete thing you'd actually build or set up first, as if describing week one of the work.",
    "Open by connecting this project to your agency's own real, relevant experience or approach - lead with what YOU bring, not a restatement of their problem.",
    "Open with a direct, specific question about their current setup (e.g. which tool/platform they use today) that you'd genuinely need answered before starting - a real question, not a rhetorical one.",
    "Open by stating your overall approach or philosophy for a project like this in one plain sentence, before getting into any specifics of their brief.",
]


LANGUAGE_NAMES = {"en": "English", "fr": "French", "de": "German", "it": "Italian"}

# Only the fixed connective phrases need translating here - the actual
# project/agency facts are inserted as-is regardless of language, same
# principle as project_builder.py: only genuinely free text follows the
# client's chosen language.
_FALLBACK_PHRASES = {
    "en": {
        "opener": lambda title: f"Thanks for posting this - we read through it and think we're a good fit for \"{title}\".",
        "stood_out": "Here's what stood out:",
        "goal": "And what you're really after:",
        "about_us": "A bit about us:",
        "closing": "Happy to jump on a call whenever works for you to talk through the details.",
    },
    "fr": {
        "opener": lambda title: f"Merci d'avoir publié ce projet - après l'avoir lu, nous pensons être un bon choix pour \u00ab\u00a0{title}\u00a0\u00bb.",
        "stood_out": "Voici ce qui nous a marqués :",
        "goal": "Et ce que vous recherchez vraiment :",
        "about_us": "Un mot sur nous :",
        "closing": "Nous serions ravis d'en discuter par téléphone quand cela vous conviendra.",
    },
    "de": {
        "opener": lambda title: f"Danke, dass Sie dieses Projekt veröffentlicht haben - wir denken, wir passen gut zu \u201e{title}\u201c.",
        "stood_out": "Das ist uns aufgefallen:",
        "goal": "Und worum es Ihnen wirklich geht:",
        "about_us": "Kurz zu uns:",
        "closing": "Wir sprechen die Details gerne in einem Telefonat mit Ihnen durch, wann immer es Ihnen passt.",
    },
    "it": {
        "opener": lambda title: f"Grazie per aver pubblicato questo progetto - dopo averlo letto pensiamo di essere adatti per \u00ab{title}\u00bb.",
        "stood_out": "Ecco cosa ci ha colpito:",
        "goal": "E quello che state davvero cercando:",
        "about_us": "Qualche parola su di noi:",
        "closing": "Saremmo felici di parlarne al telefono quando per voi è comodo.",
    },
}


def _pick_opening_angle(project: "models.ProjectBrief", agency: "models.Agency") -> str:
    """Deterministic, not random - the same (project, agency) pair always
    gets the same angle on a re-draft, but two DIFFERENT agencies
    responding to the same project reliably land on different angles,
    since the hash includes the agency's own id."""
    key = f"{project.id}:{agency.id}"
    index = int(hashlib.sha256(key.encode()).hexdigest(), 16) % len(_OPENING_ANGLES)
    return _OPENING_ANGLES[index]


def _fallback_proposal(project: "models.ProjectBrief", agency: "models.Agency", language: str = "en") -> str:
    """Used if Gemini isn't reachable/configured - a plain, honest,
    factual version rather than the request failing outright."""
    phrases = _FALLBACK_PHRASES.get(language, _FALLBACK_PHRASES["en"])
    lines = [
        phrases["opener"](project.title),
        "",
        f"{phrases['stood_out']} {project.challenge.strip()}",
    ]
    if project.goals:
        lines.append(f"{phrases['goal']} {project.goals.strip()}")
    if agency.description:
        lines.append("")
        lines.append(f"{phrases['about_us']} {agency.description.strip()}")
    lines.append("")
    lines.append(phrases["closing"])
    return "\n".join(lines)


def _build_prompt(project: "models.ProjectBrief", agency: "models.Agency", case_study: dict | None = None, language: str = "en") -> str:
    project_facts = [
        f"Project title: {project.title}",
        f"What the client needs: {project.challenge.strip()}",
    ]
    if project.goals:
        project_facts.append(f"Client's stated goal: {project.goals.strip()}")
    if project.deliverables:
        project_facts.append(f"Deliverables the client listed: {', '.join(project.deliverables)}")
    if project.business_type:
        project_facts.append(f"Client's business type: {project.business_type}")
    if project.budget_range:
        project_facts.append(f"Client's stated monthly budget: {project.budget_range}")
    if project.timeline:
        project_facts.append(f"Client's stated timeline: {project.timeline}")
    if project.canton:
        project_facts.append(f"Client's location: {project.canton}")

    agency_facts = [f"Agency name: {agency.name}"]
    if agency.description and agency.description.strip():
        agency_facts.append(f"What {agency.name} says about themselves: \"{agency.description.strip()}\"")
    if agency.services:
        service_names = [s.name for s in agency.services]
        agency_facts.append(f"Services {agency.name} lists: {', '.join(service_names)}")
    if agency.city:
        agency_facts.append(f"Based in: {agency.city}")

    case_study_note = ""
    if case_study:
        case_study_note = (
            f"\n\nA RELEVANT PAST PROJECT you can reference briefly (do not over-explain it, one sentence is "
            f"enough - the client will see the full case study attached separately): \"{case_study.get('title', '')}\" "
            f"- {case_study.get('result', case_study.get('summary', ''))}"
        )

    opening_angle = _pick_opening_angle(project, agency)
    if language not in LANGUAGE_NAMES:
        language = "en"
    language_instruction = (
        "Write entirely in English."
        if language == "en"
        else f"Write the entire proposal in {LANGUAGE_NAMES[language]} - the client reading this has chosen that language for the whole platform, and the proposal itself is free text addressed directly to them, so all of it follows their language, not just part of it."
    )

    return f"""You are writing a short proposal from the agency below, addressed directly to a specific client who posted this specific project. This needs to read like a real person who actually read the brief wrote it - not a template with the blanks filled in.

THE CLIENT'S PROJECT:
{chr(10).join('- ' + f for f in project_facts)}

REAL FACTS ABOUT THE AGENCY WRITING THIS (do not invent anything beyond these; only mention what's genuinely relevant to this specific project):
{chr(10).join('- ' + f for f in agency_facts)}{case_study_note}

Write 3-4 short paragraphs, following these rules exactly:

1. FOR THE OPENING SENTENCE SPECIFICALLY, use this exact angle - do not substitute a different one, even if you think another approach reads better: {opening_angle} Multiple agencies are responding to this exact same project brief, so simply echoing the client's pain point back (even in different words) produces near-identical openers across completely different agencies - that's why the opening angle is fixed for you rather than left to your own judgment here.

2. Show you understood their specific problem and connect it directly to how you'd approach it - don't just restate their brief back to them.

3. Briefly explain why this agency is a genuine fit, using ONLY the real facts given above. If a relevant past project was given to you, weave it in naturally as one supporting sentence, not a separate showcase paragraph.

4. Close with a low-key, confident next step - not a generic "let's schedule a call." Make it specific to this project (e.g. reference their timeline or a detail they'd want to discuss).

WRITING STYLE - this is important:
- Write like a real person emailing a potential client, not a corporate brochure. Use contractions (we'd, we're, you're, don't) if writing in English - if writing in another language, use the natural, everyday equivalent register for that language, not overly formal business phrasing.
- NEVER use stock phrases or anything that sounds like them: "well-positioned to deliver," "seamless execution," "strategic digital solutions," "look forward to the opportunity," "cutting-edge," "leverage," "synergy," "robust solution" (or their direct equivalents in another language).
- Plain, direct sentences. Vary sentence length - not everything needs to be a long compound sentence.
- Confident, not salesy. No exclamation points, no superlatives you can't back up with the facts given.
- {language_instruction}

Never invent facts about the client's business beyond what's given. Never invent facts about the agency beyond what's given. Output ONLY the body paragraphs - no greeting, no sign-off, no preamble, no meta-commentary. The very first word of your response must be the first word of the first body paragraph."""


_embedding_model = None


def _get_embedding_model():
    """Lazily loaded, cached once per process - the same model this
    project already commits to elsewhere (all-MiniLM-L6-v2, confirmed by
    the 384-dim pgvector column on Service.embedding). Loaded directly
    here rather than assumed-imported from embeddings.py, since that
    module's exact function signature isn't something to guess at."""
    global _embedding_model
    if _embedding_model is None:
        from sentence_transformers import SentenceTransformer
        _embedding_model = SentenceTransformer("all-MiniLM-L6-v2")
    return _embedding_model


def find_best_case_study_match(project: "models.ProjectBrief", agency: "models.Agency") -> dict | None:
    """Deterministic text-similarity match between the project and one of
    the agency's own real case studies - never an AI-invented judgment
    call about relevance. Returns the best-matching case study dict (with
    its index in the agency's case_studies list) or None if the agency
    has no case studies at all, or none produce a usable comparison text."""
    if not agency.case_studies:
        return None

    project_text = " ".join(filter(None, [
        project.title,
        project.challenge,
        " ".join(project.deliverables or []),
    ])).strip()
    if not project_text:
        return None

    candidates = []
    for i, cs in enumerate(agency.case_studies):
        cs_text = " ".join(filter(None, [cs.get("title"), cs.get("summary"), cs.get("result")])).strip()
        if cs_text:
            candidates.append((i, cs, cs_text))
    if not candidates:
        return None

    try:
        model = _get_embedding_model()
        import numpy as np
        texts = [project_text] + [c[2] for c in candidates]
        vectors = model.encode(texts, normalize_embeddings=True)
        project_vec = vectors[0]
        best_idx, best_cs, best_score = None, None, -1.0
        for (i, cs, _), vec in zip(candidates, vectors[1:]):
            score = float(np.dot(project_vec, vec))  # both already unit-normalized, so dot product == cosine similarity
            if score > best_score:
                best_score, best_idx, best_cs = score, i, cs
    except Exception as exc:
        # Embedding infra unreachable/misconfigured - no suggestion is
        # safer than guessing, and the agency can always attach a case
        # study manually from the review screen either way.
        print("CASE STUDY MATCH ERROR:", repr(exc))
        return None

    # Below this, the case study is more likely coincidental word overlap
    # than genuine topical relevance - better to suggest nothing than a
    # weak, unconvincing match that undermines trust in the feature.
    if best_score < 0.35:
        return None

    return {"index": best_idx, "similarity": round(best_score, 3), **best_cs}


_GREETINGS = {"en": "Hi,", "fr": "Bonjour,", "de": "Guten Tag,", "it": "Salve,"}
_SIGNOFFS = {"en": "Best,", "fr": "Cordialement,", "de": "Mit freundlichen Grüßen,", "it": "Cordiali saluti,"}


def draft_agency_proposal(project: "models.ProjectBrief", agency: "models.Agency", language: str = "en") -> tuple[str, dict | None]:
    """Returns (draft proposal body, suggested case study or None). The
    greeting/sign-off are added deterministically in code (never left to
    the model, for the same reason ollama_client.draft_proposal keeps
    those out of the prompt)."""
    if language not in LANGUAGE_NAMES:
        language = "en"
    suggested_case_study = find_best_case_study_match(project, agency)
    prompt = _build_prompt(project, agency, suggested_case_study, language)

    body = None
    try:
        from gemini_service import draft_agency_proposal_gemini, GeminiServiceError
        body = draft_agency_proposal_gemini(prompt)
    except Exception as exc:
        print("PROPOSAL BUILDER GEMINI ERROR:", repr(exc))

    if not body:
        body = _fallback_proposal(project, agency, language)

    greeting = _GREETINGS[language]
    signoff = _SIGNOFFS[language]
    return f"{greeting}\n\n{body}\n\n{signoff}\n{agency.name}", suggested_case_study