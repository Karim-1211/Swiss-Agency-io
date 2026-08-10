# SwissAgency.io

### AI-powered digital marketing agency marketplace for Switzerland

> SwissAgency.io connects Swiss businesses with digital marketing agencies through AI-assisted discovery, structured project briefs, grounded conversational Q&A, and data-driven agency matching.

**[🎥 Product Demonstration](https://www.awesomescreenshot.com/video/55392734?key=c22029fc508a219dcacde83a883fb3e7)**

![SwissAgency.io homepage](docs/screenshots/homepage.jpg)

---

## 🎯 The Problem

Finding the right digital marketing agency is genuinely hard for small and medium-sized Swiss businesses. They have to:

- search through many agencies with no easy way to compare them
- work out unfamiliar technical terminology (SEO, retargeting, GBP, lock-in contracts)
- figure out which agencies actually have relevant experience, not just a nice website
- write down what they need in a way an agency can act on
- evaluate several proposals side by side

Agencies face the mirror problem: generic lead lists with no real fit signal, and no structured way to show *why* they're a good match for a specific project.

**SwissAgency.io is built to solve both sides of that marketplace at once.**

---

## 🔄 Two-Sided Marketplace

**For businesses:**
- Discover agencies by service, canton, and language
- Get a free AI-driven diagnosis from the AI Growth Advisor
- Ask an agency direct questions, answered from that agency's real profile
- Build a structured project brief by conversation, document upload, or typing
- Receive and compare AI-drafted proposals from matched agencies
- Accept a proposal directly on the platform

**For agencies:**
- Build a profile from an existing website automatically, then review and edit it
- Get matched to real, relevant open projects - not a generic lead firehose
- Draft a tailored proposal in seconds, grounded in the actual project brief
- Manage everything - leads, services, proposals, reviews - from one dashboard

---

## 🔀 The Core AI Workflow

This is the shape of the whole platform - both sides feed into one deterministic matching decision, then AI takes over again on the other side of it:

```text
                 SwissAgency.io
                       │
          ┌────────────┴────────────┐
          │                         │
      Business                  Agency
          │                         │
          ↓                         ↓
   AI Growth Advisor         Agency Profile
          │                         │
          ↓                         ↓
   Structured needs          Agency information
          │                         │
          └────────────┬────────────┘
                       ↓
               Deterministic
               Matching Engine
                       │
                       ↓
               Relevant agencies
                       │
          ┌────────────┴────────────┐
          ↓                         ↓
      AI Chatbot              Agency proposals
   (grounded generation,             │
    that agency's real data)        ↓
          │                     Compare
          ↓                    + Decide
    Answers scoped to
    one agency only
```

*(The "AI Chatbot" step is grounded generation via a direct database lookup of the agency's own profile - not vector retrieval. See [Grounded Generation / RAG](#3-grounded-generation--rag) below for exactly why that distinction matters and where vector search is actually used instead.)*

The project marketplace runs a parallel path with the same underlying pieces:

```text
Business
   ↓
AI Project Builder (conversation / document / image)
   ↓
Vision + Generative AI
   ↓
Structured Project Brief
   ↓
Review & Confirm
   ↓
Publish
   ↓
Agencies discover the project (deterministic matching)
   ↓
Proposals (AI-drafted, human-reviewed)
   ↓
Compare
   ↓
Accept
```

---

## 🤖 AI Architecture

This section explains **what each AI feature actually does, and the real mechanism behind it** - not just which buzzwords apply. Every claim below is tied to a real file in this repository.

### 1. Generative AI

Two generation backends are used, and **local Ollama and Gemini play different roles depending on the task** - not simply "Ollama for one feature, Gemini for another":

| Backend | Role | Where |
|---|---|---|
| **Ollama** (local LLM, `gemma3:4b`) | Primary for the Ask Agency chatbot and all image/screenshot analysis. Automatic fallback for every Gemini-backed text task if Gemini fails. | `ollama_client.py`, `vision_service.py` |
| **Google Gemini** (`gemini_service.py`) | Primary for text-based structured generation: profile drafts, field regeneration, proposal drafting, project brief extraction from text, proposal comparison | `profile_builder.py`, `project_builder.py`, `proposal_builder.py`, `proposal_comparator.py` |

The actual pattern, verified directly in the code, is: **try Gemini first for text generation tasks, catch any failure, and transparently fall back to the local Ollama model** - so a Gemini outage or rate limit degrades quality slightly rather than breaking the feature outright. The Ask Agency chatbot and every image analysis function never call Gemini at all - they're Ollama-only, by design (see Vision AI below for why).

Generation is used for: project brief extraction, proposal drafting, the AI Growth Advisor's diagnosis, structured content extraction from agency websites, and conversational Q&A - **never** for the actual matching decision (see [Deterministic Matching](#-deterministic-matching-not-ai) below).

### 2. Vision AI

`vision_service.py` contains **eight distinct vision-analysis functions**, each tuned for a different real input a user actually uploads. All of them run on a **local Ollama vision-capable model** (`gemma3:4b` by default, configurable via `VISION_MODEL`) - actual image analysis in this project does not call Gemini at all, only the shared local model already running for the chatbot:

```text
Screenshot / Image / Document
          ↓
   Local Ollama vision model (gemma3:4b)
          ↓
Visual + textual extraction, validated against a strict schema
          ↓
Structured data (project brief / agency profile / proposal breakdown)
          ↓
User reviews and edits before anything is saved
```

Concretely, this powers:
- **Project Brief Builder** - turn a screenshot, PDF, or Word doc describing a project into a structured brief
- **AI Profile Builder** - read an agency's own website screenshot and draft their profile
- **Proposal Review** - a client uploads a screenshot of a proposal they received elsewhere, and the AI breaks down what's actually included, and what questions are worth asking
- **Website self-check** - an agency uploads their own homepage and gets an honest read on how it comes across to a prospective client
- **Google Business Profile review** - same idea, for local search visibility

Every one of these ends with a human review step before anything is saved - the AI drafts, it doesn't publish.

### 3. Grounded Generation / RAG

This project uses **two different retrieval mechanisms**, and it matters which one powers which feature - they are not interchangeable, and describing both as identical "RAG" would overstate what's actually implemented in one of them.

**a) Structured-data grounding (the Ask Agency chatbot)**

```text
User question about a specific agency
          ↓
Fetch that agency's real profile from Postgres
(description, services, case studies, certifications, team, reviews)
          ↓
Passed as context to a local Ollama LLM
          ↓
Answer streamed back, grounded only in that agency's real data
```

This is genuine grounded generation - the model is never asked to answer from general knowledge, only from the one agency's actual stored profile - but the retrieval step is a direct database lookup by agency ID, **not** vector similarity search.

**b) Vector-based semantic retrieval**

This is where real vector search is used (see below): matching a project's needs against an agency's most relevant case study when drafting a proposal (`proposal_builder.py`'s `find_best_case_study_match`), and ranking which service category best fits a free-text search query.

### 4. Vector Search

Real infrastructure, not a buzzword: [`pgvector`](https://github.com/pgvector/pgvector) running inside Postgres, with embeddings generated locally via `sentence-transformers` (`all-MiniLM-L6-v2`, 384-dimensional vectors, `embeddings.py`).

```text
"Which agency has experience automating customer support?"
          ↓
MiniLM embedding (384-dim vector)
          ↓
Postgres pgvector cosine-distance search (the <=> operator)
          ↓
Closest-matching services, ranked by actual semantic similarity
          ↓
Surfaced in search results and used to rank category relevance
```

This means a search for "automating customer replies" can correctly surface a service literally named "AI Chatbot Setup" even though the words don't overlap - the match is on meaning, computed by a real vector index, not a keyword filter.

### 5. Generative AI Chatbot

The **Ask Agency** box on every agency profile is a genuine grounded conversational chatbot - see section 3a above for exactly how it's grounded. It streams its answer token-by-token from the local Ollama model as it generates, and is scoped to answer only from one agency's real data, never inventing facts or comparing to other agencies.

### 6. AI Agents

**Honest status: this project does not currently implement autonomous AI agents**, and this README isn't going to claim otherwise just because it was a project requirement.

What actually exists is a **deterministic, multi-step AI-assisted workflow** - the AI Growth Advisor and its proposal flow:

```text
start_conversation → several question/answer turns → finalize_conversation
     → select_agency → draft_proposal → finalize_proposal
```

Each of these is a **separate, independent backend endpoint** (`routers/advisor.py`). The *frontend* drives the sequence through its own fixed state machine - the backend never decides on its own what step comes next, never chooses which tool to call, and there's no reasoning loop. That's the real, meaningful distinction between this and an actual AI agent architecture (e.g. a ReAct-style loop where the model itself decides which tool to invoke and when).

**What this project has today is honestly best described as "AI-assisted multi-step workflows with generation and vision calls at fixed points" - a natural foundation an autonomous agent layer could be built on top of, documented here as a clear next step rather than a feature that already exists.**

---

## 🎯 Deterministic Matching, Not AI

Agency-to-project matching itself (`matching.py`) is **deliberately not AI-driven** - it's auditable, rule-based logic on category, canton, budget, and language fit. This is a conscious design choice: a matching decision should be explainable and reproducible, not a black box. AI is used everywhere *around* the matching (understanding the request, drafting the response) but never *for* the actual match/no-match decision itself.

---

## 🌍 Multilingual Experience

The platform includes a full multilingual system (English, French, German, Italian) covering the interface and AI-generated content (project briefs and proposals are generated directly in the selected language, not translated afterward).

**Current status: built and functional, but temporarily disabled** while two voice-driven flows (the AI Advisor's voice mode and the guided project builder) are finished for all four languages - re-enabling it is a one-line change once that work is complete.

---

## 📸 Screenshots

| | |
|---|---|
| ![Homepage](docs/screenshots/homepage.jpg) | ![Agency directory](docs/screenshots/agency-directory.jpg) |
| Homepage - live matching demo, popular services | Agency directory - filter by service, canton, language |
| ![List your agency](docs/screenshots/list-your-agency.jpg) | ![My requests dashboard](docs/screenshots/my-requests-dashboard.jpg) |
| Agency onboarding | Client dashboard - posted projects, AI proposal review |

---

## 🛠 Technology Highlights

| Technology | Purpose | Where |
|---|---|---|
| Generative AI (Ollama + Gemini) | Chat answers, brief/proposal drafting, structured extraction | `ollama_client.py`, `gemini_service.py` |
| Grounded generation | Ask Agency chatbot, scoped to one agency's real data | `routers/agencies.py` |
| Vector search (pgvector + MiniLM) | Semantic service/category search, case-study matching | `embeddings.py`, `proposal_builder.py` |
| Vision AI (local Ollama, `gemma3:4b`) | Screenshot/document understanding, 8 distinct analyses | `vision_service.py` |
| Deterministic matching | Auditable agency-to-project fit, no AI in the decision | `matching.py` |
| Multilingual (EN/FR/DE/IT) | Interface + AI-generated content, currently paused | `frontend/src/i18n.js` |

---

## 🏗 Technical Architecture

- **Frontend:** React + Vite + TailwindCSS
- **Backend:** FastAPI (Python)
- **Database:** PostgreSQL with the `pgvector` extension
- **AI:** Ollama (local LLM - chatbot, all vision analysis, generation fallback) + Google Gemini (primary text generation) + `sentence-transformers`
- **Speech:** `faster-whisper` (server-side transcription) + browser Speech Synthesis

## 📁 Project Structure

```text
swiss-marketing-platform/
│
├── main.py                    # FastAPI app entrypoint
├── models.py, schemas.py      # SQLAlchemy models / Pydantic schemas
├── matching.py                # Deterministic agency-to-project matching
├── embeddings.py               # MiniLM embeddings + pgvector search
├── ollama_client.py           # Local LLM client (Ask Agency chatbot)
├── gemini_service.py           # Gemini client (vision + generation)
├── vision_service.py           # 8 vision-analysis functions
├── voice_service.py             # Server-side speech transcription
├── project_builder.py           # Project brief extraction (text/image)
├── proposal_builder.py         # AI proposal drafting + case-study matching
├── profile_builder.py           # Agency profile extraction from a website
├── routers/                     # FastAPI routers, one per resource
│
└── frontend/
    └── src/
        ├── Pages/                # Route-level page components
        ├── i18n.js               # Multilingual translation system
        ├── voiceMatch.js         # Voice-answer matching (multi-language)
        └── api.js                # Backend API client
```

## ⚙️ Installation

```bash
# Backend
python -m venv .venv
.venv\Scripts\activate        # Windows
pip install -r requirements.txt --break-system-packages
alembic upgrade head
uvicorn main:app --reload --port 8001

# Frontend
cd frontend
npm install
npm run dev
```

## 🔑 Environment Variables

Copy `.env.example` to `.env` and fill in real values - **never commit your real `.env` file.**

`DATABASE_URL`, `GEMINI_API_KEY`, `SECRET_KEY`, and `ADMIN_API_KEY` are required; everything else has a working default in code if omitted.

**Note on the two Ollama URLs:** `OLLAMA_URL` and `OLLAMA_BASE_URL` are both real, independent variables read by different files (`ollama_client.py` vs `profile_builder.py`) - they normally point at the same local Ollama install, but `OLLAMA_URL` includes the `/api/generate` path suffix and `OLLAMA_BASE_URL` doesn't. This isn't a typo; see `.env.example` for both, correctly set.

## 🔒 Security

Before pushing to GitHub, double-check none of the following are tracked:

```text
.env / .env.local / .env.production
Real API keys (Gemini, etc.)
Database credentials
JWT secret keys
Uploaded customer/agency documents
```

`.gitignore` should already exclude these - verify with `git status` before your first commit.

## 🚀 Future Improvements

- Autonomous AI agent layer on top of the existing multi-step workflows (see [AI Agents](#6-ai-agents) above)
- Extending vector search to ground the Ask Agency chatbot as well, for cross-agency semantic Q&A
- Re-enabling multilingual support once the voice flows are finished in all four languages

---

## License

See `LICENSE`.
