"""AI Proposal Comparison (Phase 3, move 3).

A small, deliberately narrow addition alongside the structured side-by-
side comparison table: the table already handles price/timeline/match
score/case study - all structured data. What it CAN'T do is read three
paragraphs of free-text prose and notice that only one proposal mentions
ongoing support, or that two of them never state a start date. That's
the one genuine capability an LLM adds here, so this stays scoped to
exactly that - never a ranking, never a recommendation, never an
invented gap.

Same reliability pattern as proposal_builder.py: tries Gemini, degrades
to "no AI notes" rather than failing the whole comparison if it's
unavailable - the structured table itself is still useful on its own.
"""
from __future__ import annotations

import models


def _build_prompt(project: "models.ProjectBrief", proposals: list["models.ProjectProposal"]) -> str:
    project_facts = [f"Project: {project.title}", f"What the client needs: {project.challenge.strip()}"]
    if project.deliverables:
        project_facts.append(f"Deliverables requested: {', '.join(project.deliverables)}")
    if project.budget_range:
        project_facts.append(f"Client's budget: {project.budget_range}")
    if project.timeline:
        project_facts.append(f"Client's timeline: {project.timeline}")

    proposal_blocks = []
    for p in proposals:
        block = [f"PROPOSAL (id={p.id}) from {p.agency.name}:", p.proposal_text.strip()]
        if p.price_estimate:
            block.append(f"Stated price: {p.price_estimate}")
        if p.timeline_estimate:
            block.append(f"Stated timeline: {p.timeline_estimate}")
        proposal_blocks.append("\n".join(block))

    separator = "\n---\n"
    return f"""THE CLIENT'S PROJECT:
{chr(10).join('- ' + f for f in project_facts)}

THE PROPOSALS TO COMPARE:

{separator.join(proposal_blocks)}

For EACH proposal (by its id), list only genuinely missing, unclear, or worth-double-checking things - things a careful reader would actually want to ask about before deciding, based only on what that proposal itself says or fails to say. Compare them against each other and against what the client asked for, but do not compare their overall quality or say which is better. A thorough proposal with nothing unclear should get an empty list - that is the correct, honest answer, not a sign you should search harder for something to say.

Return one entry per proposal id, matching the ids given above exactly."""


def compare_proposals(project: "models.ProjectBrief", proposals: list["models.ProjectProposal"]) -> dict[int, list[str]]:
    """Returns {proposal_id: [things worth asking about]}. Never raises -
    an unavailable AI model degrades to an empty result for every
    proposal rather than blocking the comparison feature entirely."""
    if not proposals:
        return {}

    prompt = _build_prompt(project, proposals)
    try:
        from gemini_service import compare_proposals_gemini
        result = compare_proposals_gemini(prompt)
        notes_by_id = {n["proposal_id"]: n.get("worth_asking_about", []) for n in result.get("notes", [])}
    except Exception as exc:
        print("PROPOSAL COMPARISON GEMINI ERROR:", repr(exc))
        notes_by_id = {}

    # Every requested proposal gets a real (possibly empty) entry, even
    # if the model omitted one or failed entirely - the frontend should
    # never have to guess whether "missing" means "nothing to flag" or
    # "the call failed".
    return {p.id: notes_by_id.get(p.id, []) for p in proposals}