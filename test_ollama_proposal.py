"""
One-off test: confirms your backend can actually reach Ollama and get a
usable response back, before any of this touches the real AI Advisor.

Run from your project root (Ollama must already be running in the
background - it usually auto-starts, but if this fails to connect,
open the Ollama app or run `ollama serve` first):

    python test_ollama_proposal.py
"""

import requests

OLLAMA_URL = "http://localhost:11434/api/generate"
MODEL = "gemma3:4b"

# A realistic sample brief, similar to what the advisor would eventually
# hand it after collecting the conversation answers.
sample_prompt = """You are drafting a short, professional project brief on behalf of a potential client, to send to a Swiss digital marketing agency. Write in a clear, confident, natural tone - not overly formal, not robotic.

Client's own words about their project: "I run a small dental clinic in Geneva and almost nobody finds us on Google. We don't run any ads yet."

Known facts to include naturally:
- Recommended focus: SEO
- Monthly budget: CHF 500-1,000
- Timeline preference: Long-term growth
- Canton: Geneva

Write 3-4 short paragraphs. Do not invent any facts, pricing, or promises not listed above. Do not add a greeting or sign-off.

Output ONLY the finished proposal body text itself. Do not include any preamble, introduction, meta-commentary, or explanation of what you're about to write (for example, never start with phrases like "Here's a draft" or "Okay, here's"). The very first word of your response must be the first word of the actual proposal."""

print(f"Sending request to Ollama (model: {MODEL})...\n")


def strip_preamble(text):
    """Safety net in case the model adds a preamble line anyway - drops
    any leading line that looks like meta-commentary rather than the
    actual proposal content."""
    lines = text.strip().split("\n")
    preamble_markers = ["okay", "here's", "here is", "sure", "certainly", "draft:"]
    while lines and any(lines[0].strip().lower().startswith(m) for m in preamble_markers):
        lines.pop(0)
        while lines and not lines[0].strip():
            lines.pop(0)
    return "\n".join(lines).strip()

try:
    response = requests.post(
        OLLAMA_URL,
        json={"model": MODEL, "prompt": sample_prompt, "stream": False},
        timeout=120,
    )
    response.raise_for_status()
    data = response.json()
    cleaned = strip_preamble(data.get("response", ""))
    print("=" * 60)
    print("DRAFTED PROPOSAL TEXT:")
    print("=" * 60)
    print(cleaned)
    print("=" * 60)
    print(f"\nTotal time: {data.get('total_duration', 0) / 1e9:.1f}s")
except requests.exceptions.ConnectionError:
    print("Could not connect to Ollama at http://localhost:11434")
    print("Make sure Ollama is running - open the Ollama app, or run `ollama serve` in a separate terminal.")
except Exception as e:
    print(f"Something went wrong: {e}")