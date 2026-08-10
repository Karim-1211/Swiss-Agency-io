import difflib
import json
import os
import requests

OLLAMA_URL = os.getenv("OLLAMA_URL", "http://localhost:11434/api/generate")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "gemma3:4b")

PREAMBLE_MARKERS = ["okay", "here's", "here is", "sure", "certainly", "draft:"]

# Common digital-marketing terms a client is likely to actually say when
# asking an agency a question - used to fix likely voice-transcription
# noise ("leaf generation" -> "lead generation") with simple, deterministic,
# testable logic, rather than leaving that judgment entirely to a small
# local model, which real usage showed is not reliable at that specific
# task (it either over-corrected into a wrong guess, or over-rejected
# clearly fine questions). Grows over time as real mishearings surface,
# the same way the AI Advisor's own known-mishearing list does.
MARKETING_TERMS = [
    "lead generation", "search engine optimization", "pay per click", "paid social",
    "social media marketing", "email marketing", "content marketing", "web design",
    "web development", "conversion rate optimization", "google ads",
    "google business profile", "influencer marketing", "video marketing",
    "affiliate marketing", "marketing strategy", "paid advertising", "branding",
    "e-commerce",
]
TERM_MATCH_THRESHOLD = 0.75


def correct_marketing_terms(text: str, extra_terms: list[str] | None = None) -> str:
    """Best-effort correction of common marketing-term mishearings using
    fuzzy string matching against a known vocabulary - runs BEFORE the
    question ever reaches the model. extra_terms lets a caller add terms
    specific to the current context (e.g. an agency's own real service
    names) - those are checked FIRST and given priority, since a client
    asking THIS agency a question is most likely referring to a service
    this agency actually lists, which is a stronger, more grounded signal
    than a generic industry term list alone."""
    words = text.split()
    n = len(words)
    if n == 0:
        return text
    result_words = list(words)
    claimed = [False] * n

    all_terms = list(extra_terms or []) + MARKETING_TERMS
    for term in all_terms:
        term = term.strip()
        if not term:
            continue
        term_words = term.split()
        span = len(term_words)
        if span == 0 or span > n:
            continue
        for i in range(n - span + 1):
            if any(claimed[i:i + span]):
                continue
            window = " ".join(words[i:i + span])
            if window.lower() == term.lower():
                continue
            ratio = difflib.SequenceMatcher(None, window.lower(), term.lower()).ratio()
            if ratio >= TERM_MATCH_THRESHOLD:
                result_words[i] = term
                for j in range(i + 1, i + span):
                    result_words[j] = ""
                for idx in range(i, i + span):
                    claimed[idx] = True

    return " ".join(w for w in result_words if w)


def _strip_preamble(text: str) -> str:
    lines = text.strip().split("\n")
    while lines and any(lines[0].strip().lower().startswith(m) for m in PREAMBLE_MARKERS):
        lines.pop(0)
        while lines and not lines[0].strip():
            lines.pop(0)
    return "\n".join(lines).strip()


def _clean_body(text: str) -> str:
    """Strips preamble, and also strips a wrapping pair of quote marks -
    small models sometimes wrap their whole response in quotes, which was
    showing up as a stray trailing " character in the final document."""
    text = _strip_preamble(text).strip()
    if len(text) >= 2 and text[0] in "\"'" and text[-1] in "\"'":
        text = text[1:-1].strip()
    return text


def _fallback_body(project_description, category, budget_range, timeline, canton):
    """Used if Ollama isn't reachable (not running, or not installed on
    wherever this is deployed later) - a plain, honest, factual version
    rather than the request failing outright. Body only - the greeting
    and sign-off get added by draft_proposal() regardless of which path
    produced the body."""
    return (
        f"{project_description.strip()}\n\n"
        f"We're looking for support with {category}. "
        f"Our monthly budget is {budget_range or 'still to be finalized'}, "
        f"and we're aiming for {timeline or 'a timeline still to be discussed'}. "
        f"We're based in {canton or 'Switzerland'}."
    )


def draft_proposal(
    project_description: str,
    category: str,
    budget_range: str,
    timeline: str,
    canton: str,
    agency_name: str,
    client_name: str,
    agency_description: str | None = None,
    agency_service_names: list[str] | None = None,
) -> str:
    """Drafts a project brief in the client's own voice. The greeting and
    sign-off are added deterministically here in code, using the real
    agency and client names - never left to the model, which can't be
    trusted to always get exact names/formatting right. The model is only
    ever responsible for the body paragraphs.

    agency_description/agency_service_names are optional real facts about
    the SELECTED agency (not invented) - previously agency_name was the
    only agency fact that ever reached the prompt, which is why drafts
    read generic regardless of which agency was picked. Passing these
    through lets the client's message naturally reference what this
    specific agency actually does, without ever writing in the agency's
    own voice."""
    agency_context_lines = []
    if agency_description and agency_description.strip():
        agency_context_lines.append(f"- What {agency_name} says about themselves: \"{agency_description.strip()}\"")
    if agency_service_names:
        agency_context_lines.append(f"- Services {agency_name} lists: {', '.join(agency_service_names)}")
    agency_context_block = (
        "\n\nReal facts about " + agency_name + " (do not invent anything beyond these; use only if genuinely relevant to why the client is reaching out to THIS agency specifically):\n"
        + "\n".join(agency_context_lines)
        if agency_context_lines
        else ""
    )

    prompt = f"""You are helping a business owner write the BODY of a short message TO a Swiss marketing agency, asking for their help. You are writing AS the business owner, in the FIRST PERSON ("I" or "we" referring to the business itself), addressed TO the agency ("you").

Never write as if you are the agency. Never describe what "we" will do for the client, what "our approach" would be, or what "we specialize in" - that is the agency's voice, and it is WRONG here. You ARE the client. Describe YOUR OWN business, YOUR OWN challenge, and what YOU are looking for help with.

Do NOT simply repeat or lightly rephrase the client's own words as your first paragraph. Synthesize the details below into a coherent, well-structured message in your own words - weave the facts in naturally rather than restating the raw input.

Do NOT include a greeting (like "Hello" or "Dear...") or a sign-off (like "Kind regards" or a name) - write ONLY the body paragraphs. Those will be added separately.

Example of the correct voice, structure, and level of synthesis (the topic below is unrelated to this client - copy the STYLE and PERSPECTIVE only, never the content):

"I run a small bakery in Lausanne, and most of our new customers still only find us by walking past the shop. I'd like help improving our visibility online, particularly through better local search results.
Our monthly budget for this is around CHF 1,000-2,500, and we're hoping to see some early results within the next couple of months.
I'd appreciate hearing your thoughts on how you could help, along with a rough idea of scope and pricing."

Now write this client's own message body using these details:

What the client told us about their business and challenge: "{project_description.strip()}"

Facts to weave in naturally (do not invent anything beyond these):
- Recommended focus area: {category}
- Monthly budget: {budget_range or "not specified"}
- Timeline preference: {timeline or "not specified"}
- Canton: {canton or "not specified"}{agency_context_block}

Write 3-4 short paragraphs, entirely in the client's own first-person voice, exactly like the example above - synthesized and rewritten, not copied. Mentioning the recommended focus area as something the agency already provides ("we specialize in...", "our team handles...") is WRONG - phrasing it as what the client is looking for ("I'm looking for help with...", "I need support with...") is RIGHT. If real facts about the agency were given above, it's fine to briefly mention why this specific agency caught the client's eye (e.g. "I saw you focus on X") - but never invent a reason not backed by those facts, and never force it in if it doesn't fit naturally.

Output ONLY the body paragraphs themselves - no greeting, no sign-off, no preamble, no meta-commentary, no explanation of what you're about to write (for example, never start with phrases like "Here's a draft" or "Okay, here's"). The very first word of your response must be the first word of the first body paragraph."""

    body = None
    try:
        response = requests.post(
            OLLAMA_URL,
            json={"model": OLLAMA_MODEL, "prompt": prompt, "stream": False},
            timeout=90,
        )
        response.raise_for_status()
        data = response.json()
        cleaned = _clean_body(data.get("response", ""))
        if cleaned:
            body = cleaned
    except Exception:
        pass

    if not body:
        body = _fallback_body(project_description, category, budget_range, timeline, canton)

    return f"Hello {agency_name} team,\n\n{body}\n\nKind regards,\n{client_name}"


def _build_agency_qa_prompt(
    question: str,
    agency_name: str,
    description: str | None,
    service_names: list[str],
    case_studies: list[dict],
    certifications: list[dict],
    team_members: list[dict],
    reviews: list[dict],
) -> str:
    question = correct_marketing_terms(question, extra_terms=service_names)
    facts = [f"Agency name: {agency_name}"]
    if description and description.strip():
        facts.append(f"Description: {description.strip()}")
    if service_names:
        facts.append(f"Services offered: {', '.join(service_names)}")
    if case_studies:
        for cs in case_studies[:5]:
            line = f"Case study: {cs.get('title', '')}"
            if cs.get("summary"):
                line += f" - {cs['summary']}"
            if cs.get("result"):
                line += f" (result: {cs['result']})"
            facts.append(line)
            # The real content of the uploaded proof (actual PDF text, or a
            # factual AI description of a screenshot) - extracted once at
            # upload time, not re-processed per question. This is what
            # lets a question be answered using what's actually documented
            # in the evidence itself, not just the short summary above. A
            # case study can now carry several proof files (evidence: a
            # list), each with its own extracted content - fall back to
            # the old single-file fields for anything not yet migrated by
            # the backfill script.
            evidence_list = cs.get("evidence") or []
            if not evidence_list and cs.get("evidence_extracted_text"):
                evidence_list = [{"extracted_text": cs.get("evidence_extracted_text")}]
            for evidence_item in evidence_list[:3]:
                extracted = (evidence_item.get("extracted_text") or "").strip()
                if extracted:
                    facts.append(f"  Evidence content for \"{cs.get('title', '')}\": {extracted[:800]}")
    if certifications:
        for c in certifications[:5]:
            line = f"Certification: {c.get('name', '')}"
            if c.get("issuer"):
                line += f" from {c['issuer']}"
            if c.get("year"):
                line += f" ({c['year']})"
            facts.append(line)
    if team_members:
        for t in team_members[:8]:
            line = f"Team member: {t.get('name', '')}"
            if t.get("role"):
                line += f", {t['role']}"
            facts.append(line)
    if reviews:
        for r in reviews[:5]:
            line = f"Client review ({r.get('rating', '?')}/5): \"{r.get('review_text', '')}\""
            facts.append(line)

    facts_block = "\n".join(f"- {f}" for f in facts)

    return f"""You are answering a prospective client's question about ONE specific Swiss marketing agency on SwissAgency.io: {agency_name}.

Everything you know about this agency is listed below. This is the ONLY information you have - you know nothing else about this agency, and nothing at all about any other agency.

{agency_name}'s real profile data:
{facts_block}

The client's question: "{question.strip()}"

This question came from a voice transcription, so a word or two is sometimes slightly off (e.g. "leaf generation" instead of "lead generation," or "paid social campaign" transcribed with one wrong word). Your default should be to interpret it sensibly using context and answer it - a marketing-agency question with one odd word is still almost always understandable. Only ask for clarification if the question is truly incoherent as a whole - random, unconnected words with no discernible topic at all. That should be rare, not your first instinct.

When you DO answer:
- Use ONLY the facts listed above, and ONLY the ones relevant to what was actually asked - never recite the entire fact list regardless of the question. Never invent services, results, credentials, pricing, or availability not explicitly stated.
- Be concise by default. Answer in as few sentences as actually needed - often just one or two. Only go longer than that if the question genuinely requires it (e.g. "what services do you offer" naming several things). Do not add extra context, background, or restate the agency's general focus just to fill space - a short, direct answer reads as more professional than a long one, not less.
- If it's a real, understandable question about {agency_name} but the facts above genuinely don't cover it (e.g. pricing, weekend availability, a specific technology not mentioned), say so in ONE short sentence and stop there - e.g. "That's not listed in {agency_name}'s profile, worth asking them directly." Do not follow it with a pitch about what the agency does cover unless they actually asked about that too.
- If the question is coherent English but has nothing to do with {agency_name} at all - small talk, a greeting, or a completely unrelated statement that isn't asking about a marketing agency in any way - say in ONE short sentence that it doesn't seem related to a question about {agency_name}, and stop there. Do not guess at some tenuous connection to justify answering it with agency facts anyway.

If (rarely) the question is genuinely incoherent as a whole, write your own short sentence asking them to rephrase or type it - in your own words each time, not a fixed stock phrase, and with nothing else added after it.

Other rules:
- Write entirely in English.
- Do not start with preamble like "Based on the information provided" - just answer directly.

Answer:"""


def stream_agency_answer(
    question: str,
    agency_name: str,
    description: str | None,
    service_names: list[str],
    case_studies: list[dict],
    certifications: list[dict],
    team_members: list[dict],
    reviews: list[dict],
):
    """Same grounded Q&A as before, but yields the answer text chunk by
    chunk as Ollama generates it, instead of waiting for the full response
    and returning it all at once. This is what actually makes the Ask box
    feel like a live conversation - streaming an LLM's own output is a
    well-established, low-risk pattern (this is how most chat interfaces
    work), unlike live speech-to-text captions, which is a fundamentally
    harder, different problem this project deliberately isn't taking on."""
    prompt = _build_agency_qa_prompt(
        question, agency_name, description, service_names,
        case_studies, certifications, team_members, reviews,
    )
    try:
        response = requests.post(
            OLLAMA_URL,
            json={"model": OLLAMA_MODEL, "prompt": prompt, "stream": True, "options": {"temperature": 0}},
            timeout=90,
            stream=True,
        )
        response.raise_for_status()
        got_any = False
        for line in response.iter_lines():
            if not line:
                continue
            try:
                chunk = json.loads(line)
            except json.JSONDecodeError:
                continue
            piece = chunk.get("response", "")
            if piece:
                got_any = True
                yield piece
            if chunk.get("done"):
                break
        if not got_any:
            yield "Sorry, we couldn't process this question right now - please try again in a moment."
    except Exception:
        yield "Sorry, we couldn't process this question right now - please try again in a moment."