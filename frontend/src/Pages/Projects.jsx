import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import {
  listProjects,
  getProject,
  draftProjectProposal,
  submitProjectProposal,
  getMyProposalForProject,
  listProposalsForProject,
  uploadSampleWork,
  getMyProfile,
  acceptProposal,
  compareProposals,
} from "../api";
import { CANTON_NAMES, CATEGORY_COLORS, getCategoryColor, getAuthState, getClientAuthState } from "../agencyUtils";
import InfoPageHero from "../InfoPageHero";

const API_ORIGIN = (import.meta.env.VITE_API_URL || "http://localhost:8001").replace(/\/$/, "");
const CATEGORIES = Object.keys(CATEGORY_COLORS);
const dotBg = {
  backgroundImage: "radial-gradient(#c8cdd4 1px, transparent 1px)",
  backgroundSize: "22px 22px",
};

function getAccentColor(category) {
  return getCategoryColor(category) || "#0E223D";
}

function timeAgo(dateStr) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const days = Math.floor(diff / 86400000);
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 30) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString();
}

function CategoryBadge({ category }) {
  if (!category) return null;
  const color = getAccentColor(category);
  return (
    <span
      className="inline-block text-[11px] font-extrabold uppercase tracking-wider px-3 py-1.5 rounded-full"
      style={{ color, background: color + "26" }}
    >
      {category}
    </span>
  );
}

function ProjectCard({ project }) {
  const accent = getAccentColor(project.category);
  return (
    <Link
      to={`/projects/${project.id}`}
      className="relative block bg-white rounded-2xl overflow-hidden ring-1 ring-black/5 shadow-[0_10px_30px_-15px_rgba(8,21,37,0.15)] hover:shadow-[0_24px_50px_-20px_rgba(8,21,37,0.35)] hover:-translate-y-1 transition-all duration-250 pl-6"
    >
      <span className="absolute left-0 top-0 bottom-0 w-[5px]" style={{ background: accent }}></span>
      <div className="p-5 pl-4">
        <div className="flex items-start justify-between gap-2 mb-3">
          <CategoryBadge category={project.category} />
          <span className="text-xs text-slate shrink-0 mt-1">{timeAgo(project.created_at)}</span>
        </div>
        <p className="font-bold text-navy text-[17px] leading-snug mb-2">{project.title}</p>
        <p className="text-sm text-slate leading-relaxed line-clamp-2 mb-4">{project.challenge}</p>
        <div className="flex flex-wrap gap-2 text-xs font-bold">
          {project.budget_range ? (
            <span className="bg-gold/[0.18] text-[#6B520E] ring-1 ring-gold/40 px-2.5 py-1.5 rounded-lg">{project.budget_range}/mo</span>
          ) : null}
          {project.canton ? <span className="bg-navy/[0.07] text-navy/80 ring-1 ring-navy/[0.14] px-2.5 py-1.5 rounded-lg">{CANTON_NAMES[project.canton] || project.canton}</span> : null}
          {project.timeline ? <span className="bg-navy/[0.07] text-navy/80 ring-1 ring-navy/[0.14] px-2.5 py-1.5 rounded-lg">{project.timeline}</span> : null}
        </div>
      </div>
    </Link>
  );
}

export default function Projects() {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState("");
  const [error, setError] = useState("");
  const [page, setPage] = useState(0);
  const [hasNextPage, setHasNextPage] = useState(false);
  const PAGE_SIZE = 9; // 3 rows x 3 columns

  useEffect(() => {
    setLoading(true);
    // Fetches one extra beyond a full page - a clean way to know
    // whether a "Next" page actually exists without needing a separate
    // total-count endpoint. The extra item is trimmed off before display.
    listProjects({ category: category || undefined, limit: PAGE_SIZE + 1, offset: page * PAGE_SIZE })
      .then((results) => {
        setHasNextPage(results.length > PAGE_SIZE);
        setProjects(results.slice(0, PAGE_SIZE));
      })
      .catch(() => setError("Could not load projects right now."))
      .finally(() => setLoading(false));
  }, [category, page]);

  function changeCategory(c) {
    setCategory(c);
    setPage(0); // a new filter always starts back at page 1, not wherever the old filter's pagination left off
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-4">
        <div>
          <h1 className="text-3xl font-bold text-navy mb-2">Project marketplace</h1>
          <p className="text-slate">Real projects, posted by real businesses looking for the right agency.</p>
        </div>
        <Link
          to="/post-project"
          className="text-white text-sm font-bold px-5 py-2.5 rounded-full transition-all duration-200 hover:-translate-y-0.5 shrink-0 shadow-[0_12px_28px_-10px_rgba(227,38,54,0.55)]"
          style={{ background: "linear-gradient(135deg, #E94057, #C8102E)" }}
        >
          Post your project
        </Link>
      </div>
      <p className="text-sm font-semibold text-gold mb-8">
        A business owner, not sure what to post? <Link to="/ai-advisor" className="hover:underline">Try the AI Advisor for a curated shortlist instead &#8594;</Link>
      </p>

      <div className="flex flex-wrap gap-2 mb-8">
        <button
          type="button"
          onClick={() => changeCategory("")}
          className={
            "px-3.5 py-1.5 rounded-full text-xs font-bold transition-all duration-200 " +
            (category === "" ? "text-white shadow-[0_6px_16px_-8px_rgba(11,21,36,0.5)]" : "bg-navy/[0.07] text-navy hover:bg-navy/[0.12]")
          }
          style={category === "" ? { background: "linear-gradient(135deg, #1B2A41, #0B1524)" } : undefined}
        >
          All categories
        </button>
        {CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => changeCategory(c)}
            className={
              "px-3.5 py-1.5 rounded-full text-xs font-bold transition-all duration-200 " +
              (category === c ? "text-white shadow-[0_6px_16px_-8px_rgba(11,21,36,0.5)]" : "bg-navy/[0.07] text-navy hover:bg-navy/[0.12]")
            }
            style={category === c ? { background: "linear-gradient(135deg, #1B2A41, #0B1524)" } : undefined}
          >
            {c}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="text-center py-20 text-slate">Loading projects...</div>
      ) : error ? (
        <div className="text-center py-20 text-swiss-red">{error}</div>
      ) : projects.length === 0 ? (
        <div className="text-center py-20">
          <p className="text-slate mb-4">{page > 0 ? "No more projects on this page." : "No projects match this filter yet."}</p>
          {page > 0 ? (
            <button type="button" onClick={() => setPage(0)} className="text-swiss-red font-semibold hover:underline">&#8592; Back to the first page</button>
          ) : (
            <Link to="/post-project" className="text-swiss-red font-semibold hover:underline">Be the first to post one &#8594;</Link>
          )}
        </div>
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((p) => <ProjectCard key={p.id} project={p} />)}
          </div>
          {(page > 0 || hasNextPage) ? (
            <div className="flex items-center justify-center gap-3 mt-10">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={page === 0}
                className="text-sm font-bold text-navy bg-navy/[0.06] hover:bg-navy/[0.12] disabled:opacity-30 disabled:cursor-not-allowed px-4 py-2 rounded-full transition-colors"
              >
                &#8592; Previous
              </button>
              <span className="text-sm font-semibold text-slate">Page {page + 1}</span>
              <button
                type="button"
                onClick={() => setPage((p) => p + 1)}
                disabled={!hasNextPage}
                className="text-sm font-bold text-navy bg-navy/[0.06] hover:bg-navy/[0.12] disabled:opacity-30 disabled:cursor-not-allowed px-4 py-2 rounded-full transition-colors"
              >
                Next &#8594;
              </button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

function SectionHeading({ color, dotColor, children }) {
  return (
    <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest mb-3 mt-8" style={{ color }}>
      <span className="w-2 h-2 rounded-full" style={{ background: dotColor || color }}></span>
      {children}
    </div>
  );
}

function ScoreBadge({ score }) {
  if (score === null || score === undefined) return null;
  const color = score >= 70 ? "#1F7A4D" : score >= 40 ? "#B8912F" : "#8A93A3";
  return (
    <span
      className="inline-flex items-center gap-1.5 text-xs font-extrabold px-2.5 py-1 rounded-full shrink-0"
      style={{ color, background: color + "1F" }}
    >
      {score}% match
    </span>
  );
}

// Small, reused card for displaying an attached case study - shown both
// while an agency is choosing/reviewing one and when a client sees it on
// a received proposal, so the two views stay visually consistent.
function CaseStudyCard({ caseStudy }) {
  const [showDetail, setShowDetail] = useState(false);
  if (!caseStudy) return null;
  const evidence = caseStudy.evidence && caseStudy.evidence[0];
  const evidenceHref = evidence && evidence.url ? (evidence.url.startsWith("/static/") ? API_ORIGIN + evidence.url : evidence.url) : null;

  return (
    <>
      <button
        type="button"
        onClick={() => setShowDetail(true)}
        className="flex gap-3 w-full text-left bg-cyan/[0.07] hover:bg-cyan/[0.12] ring-1 ring-cyan/25 hover:ring-cyan/50 rounded-xl p-3.5 transition-colors"
      >
        {evidence && evidence.is_pdf && evidence.thumbnail_url ? (
          <img src={API_ORIGIN + evidence.thumbnail_url} alt="" className="w-14 h-14 rounded-lg object-cover shrink-0" />
        ) : evidence && evidence.url && !evidence.is_pdf ? (
          <img src={evidenceHref} alt="" className="w-14 h-14 rounded-lg object-cover shrink-0" />
        ) : (
          <div className="w-14 h-14 rounded-lg bg-navy/[0.08] flex items-center justify-center shrink-0 text-[10px] font-bold text-slate">CASE</div>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-xs font-extrabold text-cyan uppercase tracking-wide mb-0.5">Relevant case study</p>
          <p className="text-sm font-bold text-navy truncate">{caseStudy.title}</p>
          {caseStudy.result ? <p className="text-xs text-navy/70 mt-0.5 truncate">{caseStudy.result}</p> : null}
          <p className="text-[11px] font-semibold text-cyan mt-1">View details &#8594;</p>
        </div>
      </button>

      {showDetail ? (
        <div className="fixed inset-0 z-50 bg-navy/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setShowDetail(false)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            {evidence ? (
              evidence.is_pdf && evidence.thumbnail_url ? (
                <img src={API_ORIGIN + evidence.thumbnail_url} alt="" className="w-full h-56 object-cover" />
              ) : evidenceHref && !evidence.is_pdf ? (
                <img src={evidenceHref} alt="" className="w-full h-56 object-cover" />
              ) : null
            ) : null}
            <div className="p-6">
              <div className="flex items-start justify-between gap-3 mb-3">
                <div>
                  <p className="text-xs font-extrabold text-cyan uppercase tracking-wide mb-1">Case study</p>
                  <p className="text-lg font-extrabold text-navy leading-snug">{caseStudy.title}</p>
                  {caseStudy.client_name ? <p className="text-sm text-slate mt-0.5">{caseStudy.client_name}</p> : null}
                </div>
                <button type="button" onClick={() => setShowDetail(false)} className="w-8 h-8 rounded-full bg-navy/[0.06] flex items-center justify-center text-navy hover:bg-swiss-red hover:text-white transition-colors shrink-0">
                  <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4"><path d="M18 6L6 18M6 6l12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
                </button>
              </div>
              {caseStudy.summary ? <p className="text-sm text-navy/80 leading-relaxed whitespace-pre-line mb-3">{caseStudy.summary}</p> : null}
              {caseStudy.result ? <p className="text-sm font-bold text-[#1F7A4D] mb-3">{caseStudy.result}</p> : null}
              {evidenceHref ? (
                <a href={evidenceHref} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm font-bold text-cyan hover:underline">
                  Open full file &#8599;
                </a>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

function SampleWorkCard({ sampleWork }) {
  if (!sampleWork || (!sampleWork.url && !sampleWork.link)) return null;
  const href = sampleWork.url ? (sampleWork.url.startsWith("/static/") ? API_ORIGIN + sampleWork.url : sampleWork.url) : sampleWork.link;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 bg-navy/[0.03] ring-1 ring-navy/[0.08] hover:ring-cyan/40 rounded-xl p-3.5 transition-colors">
      {sampleWork.thumbnail_url ? (
        <img src={API_ORIGIN + sampleWork.thumbnail_url} alt="" className="w-14 h-14 rounded-lg object-cover shrink-0" />
      ) : (
        <div className="w-14 h-14 rounded-lg bg-navy/[0.06] flex items-center justify-center shrink-0 text-[10px] font-bold text-slate">{sampleWork.is_pdf ? "PDF" : "LINK"}</div>
      )}
      <div className="min-w-0">
        <p className="text-xs font-bold text-gold uppercase tracking-wide mb-0.5">Sample work</p>
        <p className="text-sm font-semibold text-navy truncate">{sampleWork.filename || sampleWork.link || "View sample"}</p>
      </div>
    </a>
  );
}

// Phase 3, move 3 - a real side-by-side comparison of 2-3 selected
// proposals: structured facts (price, timeline, match score, proof)
// rendered instantly, plus AI-surfaced "worth asking about" notes loaded
// asynchronously once the modal opens - never a ranking, never a pick.
function ProposalComparisonModal({ proposals, projectId, token, onClose }) {
  const [notes, setNotes] = useState(null);
  const [notesError, setNotesError] = useState("");
  const [loadingNotes, setLoadingNotes] = useState(true);
  const [expandedIds, setExpandedIds] = useState([]);

  useEffect(() => {
    compareProposals(token, projectId, proposals.map((p) => p.id))
      .then((result) => {
        const byId = {};
        result.items.forEach((item) => { byId[item.proposal_id] = item.worth_asking_about; });
        setNotes(byId);
      })
      .catch((err) => setNotesError(err.message || "Could not load AI notes for this comparison."))
      .finally(() => setLoadingNotes(false));
  }, [projectId, token, proposals]);

  function toggleExpanded(id) {
    setExpandedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  // Cards, not a table - a table forced equal-width columns to either
  // overflow (a hidden third column with no visible way to reach it) or
  // squeeze unreadably narrow. Cards in a CSS grid always fit the
  // viewport at any proposal count from 2 to 3, wrapping to a new row on
  // small screens instead of clipping content off-screen.
  return (
    <div className="fixed inset-0 z-50 bg-navy/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-6xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 sticky top-0 bg-white z-10">
          <div>
            <p className="font-extrabold text-navy text-lg">Comparing {proposals.length} proposals</p>
            <p className="text-xs text-slate mt-0.5">Side by side, plus AI notes on what's worth asking about in each</p>
          </div>
          <button type="button" onClick={onClose} className="w-8 h-8 rounded-full bg-navy/[0.06] flex items-center justify-center text-navy hover:bg-swiss-red hover:text-white transition-colors shrink-0">
            <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4"><path d="M18 6L6 18M6 6l12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
          </button>
        </div>

        <div className={"grid gap-5 p-6 " + (proposals.length === 2 ? "sm:grid-cols-2" : "md:grid-cols-2 lg:grid-cols-3")}>
          {proposals.map((p, idx) => {
            const isExpanded = expandedIds.includes(p.id);
            const accentColors = ["#E32636", "#B8912F", "#36BFFA"];
            const accent = accentColors[idx % accentColors.length];
            return (
              <div key={p.id} className="rounded-2xl ring-1 ring-navy/[0.1] shadow-[0_16px_36px_-18px_rgba(11,31,58,0.3)] overflow-hidden flex flex-col">
                <div className="h-1.5" style={{ background: accent }}></div>
                <div className="p-4 border-b border-gray-100">
                  <div className="flex items-start justify-between gap-2 mb-3">
                    {p.agency?.id ? <Link to={`/agencies/${p.agency.id}`} className="font-extrabold text-navy text-[16px] hover:underline leading-snug">{p.agency.name}</Link> : <span className="font-extrabold text-navy text-[16px] leading-snug">{p.agency?.name || "Agency"}</span>}
                    <ScoreBadge score={p.match_score} />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="bg-gold/[0.1] ring-1 ring-gold/30 rounded-lg p-2 text-center">
                      <p className="text-[9px] font-bold text-[#7A5E15] uppercase tracking-wide">Price</p>
                      <p className="text-sm font-extrabold text-navy truncate">{p.price_estimate || "—"}</p>
                    </div>
                    <div className="bg-cyan/[0.1] ring-1 ring-cyan/30 rounded-lg p-2 text-center">
                      <p className="text-[9px] font-bold text-[#0C6E8F] uppercase tracking-wide">Timeline</p>
                      <p className="text-sm font-extrabold text-navy truncate">{p.timeline_estimate || "—"}</p>
                    </div>
                  </div>
                </div>

                <div className="p-4 flex-1">
                  <p className="text-[10px] font-extrabold text-navy/50 uppercase tracking-widest mb-1.5">Proposal</p>
                  <p className={"text-[13px] text-navy/80 leading-relaxed whitespace-pre-line " + (isExpanded ? "" : "line-clamp-6")}>
                    {p.proposal_text}
                  </p>
                  <button type="button" onClick={() => toggleExpanded(p.id)} className="text-xs font-bold text-cyan hover:underline mt-1.5">
                    {isExpanded ? "Show less" : "Read full proposal"}
                  </button>
                </div>

                {p.case_study_reference || p.sample_work ? (
                  <div className="px-4 pb-4 flex flex-col gap-2">
                    {p.case_study_reference ? <CaseStudyCard caseStudy={p.case_study_reference} /> : null}
                    {p.sample_work ? <SampleWorkCard sampleWork={p.sample_work} /> : null}
                  </div>
                ) : null}

                <div className="px-4 pb-4">
                  <div className="flex items-center gap-1.5 mb-1.5">
                    <svg viewBox="0 0 24 24" fill="none" className="w-3.5 h-3.5 text-cyan shrink-0"><path d="M12 9v4M12 17h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    <p className="text-[10px] font-extrabold text-cyan uppercase tracking-widest">Worth asking about</p>
                  </div>
                  <div className="bg-cyan/[0.08] ring-1 ring-cyan/25 rounded-xl p-3">
                    {loadingNotes ? (
                      <span className="text-xs text-slate">Analysing...</span>
                    ) : notesError ? (
                      <span className="text-xs text-slate/60">Unavailable</span>
                    ) : notes && notes[p.id] && notes[p.id].length > 0 ? (
                      <ul className="text-xs text-navy/80 space-y-1 list-disc list-inside">
                        {notes[p.id].map((n, i) => <li key={i}>{n}</li>)}
                      </ul>
                    ) : (
                      <span className="text-xs text-[#1F7A4D] font-bold">&#10003; Nothing unclear noted</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        {notesError ? <p className="text-xs text-swiss-red px-6 pb-4">{notesError}</p> : null}
      </div>
    </div>
  );
}

// Agency-facing: draft (AI-assisted) and submit a proposal for this
// project, with an optional relevant case study (suggested by real text
// similarity against the agency's own case studies, swappable/skippable)
// and optional sample work (an uploaded file or a plain link).
function AgencyProposalPanel({ projectId, token }) {
  const [loadingExisting, setLoadingExisting] = useState(true);
  const [proposalText, setProposalText] = useState("");
  const [priceEstimate, setPriceEstimate] = useState("");
  const [timelineEstimate, setTimelineEstimate] = useState("");
  const [existing, setExisting] = useState(null);
  const [drafting, setDrafting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const [ownCaseStudies, setOwnCaseStudies] = useState([]);
  const [selectedCaseStudy, setSelectedCaseStudy] = useState(null); // null | false (explicitly skipped) | object
  const [sampleWorkLink, setSampleWorkLink] = useState("");
  const [sampleWorkFile, setSampleWorkFile] = useState(null);
  const [uploadingSample, setUploadingSample] = useState(false);

  useEffect(() => {
    getMyProfile(token).then((p) => setOwnCaseStudies(p.case_studies || [])).catch(() => {});
    getMyProposalForProject(token, projectId)
      .then((p) => {
        if (p) {
          setExisting(p);
          setProposalText(p.proposal_text || "");
          setPriceEstimate(p.price_estimate || "");
          setTimelineEstimate(p.timeline_estimate || "");
          if (p.case_study_reference) setSelectedCaseStudy(p.case_study_reference);
          if (p.sample_work) setSampleWorkFile(p.sample_work);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingExisting(false));
  }, [projectId, token]);

  async function handleDraft() {
    setDrafting(true);
    setError("");
    try {
      const result = await draftProjectProposal(token, projectId);
      setProposalText(result.proposal_text);
      if (result.suggested_case_study && selectedCaseStudy === null) {
        setSelectedCaseStudy(result.suggested_case_study);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setDrafting(false);
    }
  }

  async function handleSampleFile(file) {
    if (!file) return;
    setUploadingSample(true);
    setError("");
    try {
      const result = await uploadSampleWork(token, file);
      setSampleWorkFile(result);
      setSampleWorkLink("");
    } catch (err) {
      setError(err.message);
    } finally {
      setUploadingSample(false);
    }
  }

  function caseStudyToReference(cs, index) {
    if (!cs) return null;
    return { index, title: cs.title, client_name: cs.client_name, summary: cs.summary, result: cs.result, evidence: cs.evidence || null, similarity: cs.similarity ?? null };
  }

  async function handleSubmit() {
    if (!proposalText.trim()) {
      setError("Please write (or AI-draft) a proposal first.");
      return;
    }
    setSubmitting(true);
    setError("");
    setSuccess(false);
    try {
      const sampleWorkPayload = sampleWorkFile
        ? { url: sampleWorkFile.url, filename: sampleWorkFile.filename, is_pdf: sampleWorkFile.is_pdf, thumbnail_url: sampleWorkFile.thumbnail_url }
        : sampleWorkLink.trim()
        ? { link: sampleWorkLink.trim() }
        : null;
      const result = await submitProjectProposal(token, projectId, {
        proposal_text: proposalText,
        price_estimate: priceEstimate || null,
        timeline_estimate: timelineEstimate || null,
        case_study_reference: selectedCaseStudy && selectedCaseStudy !== false ? selectedCaseStudy : null,
        sample_work: sampleWorkPayload,
      });
      setExisting(result);
      setSuccess(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (loadingExisting) return null;

  return (
    <div className="mt-8 bg-white rounded-2xl overflow-hidden shadow-[0_25px_60px_-25px_rgba(8,21,37,0.35)] ring-1 ring-black/5">
      <div className="h-1.5" style={{ background: "linear-gradient(90deg, #E32636, #C8A45D, #36BFFA)" }}></div>
      <div className="p-8">
      <div className="flex items-center justify-between gap-3 mb-1">
        <h2 className="text-xl font-extrabold text-navy">
          {existing ? "Your proposal" : "Submit a proposal"}
        </h2>
        <ScoreBadge score={existing ? existing.match_score : null} />
      </div>
      <p className="text-sm text-slate mb-5">
        {existing
          ? "You've already responded to this project. You can edit and resubmit any time."
          : "Let AI draft a first version from this project and your agency profile - review and edit before sending."}
      </p>

      <button
        type="button"
        onClick={handleDraft}
        disabled={drafting}
        className="text-sm font-bold text-cyan border-[1.5px] border-cyan px-4 py-2 rounded-full hover:bg-cyan hover:text-white transition-colors disabled:opacity-50 mb-4"
      >
        {drafting ? "Drafting..." : existing ? "Re-draft with AI" : "Draft with AI"}
      </button>

      <textarea
        value={proposalText}
        onChange={(e) => setProposalText(e.target.value)}
        rows={8}
        placeholder="Write your proposal, or click 'Draft with AI' above to get started..."
        className="w-full rounded-xl ring-1 ring-navy/[0.12] px-4 py-3 text-[14.5px] text-navy/85 leading-relaxed focus:outline-none focus:ring-2 focus:ring-cyan mb-4"
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
        <div>
          <label className="text-xs font-bold text-slate uppercase tracking-wider mb-1.5 block">Price estimate</label>
          <input
            type="text"
            value={priceEstimate}
            onChange={(e) => setPriceEstimate(e.target.value)}
            placeholder="e.g. CHF 1,500-2,000/month"
            className="w-full rounded-xl ring-1 ring-navy/[0.12] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-cyan"
          />
        </div>
        <div>
          <label className="text-xs font-bold text-slate uppercase tracking-wider mb-1.5 block">Timeline estimate</label>
          <input
            type="text"
            value={timelineEstimate}
            onChange={(e) => setTimelineEstimate(e.target.value)}
            placeholder="e.g. Can start within 2 weeks"
            className="w-full rounded-xl ring-1 ring-navy/[0.12] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-cyan"
          />
        </div>
      </div>

      {/* Case study attachment - proof, not just a claim of fit */}
      <div className="mb-5">
        <label className="text-xs font-bold text-slate uppercase tracking-wider mb-2 block">Attach a case study (optional, but recommended)</label>
        {selectedCaseStudy && selectedCaseStudy !== false ? (
          <div className="mb-2">
            <CaseStudyCard caseStudy={selectedCaseStudy} />
            {selectedCaseStudy.similarity != null ? (
              <p className="text-[11px] text-cyan font-semibold mt-1.5">Suggested automatically as your most relevant match for this project.</p>
            ) : null}
          </div>
        ) : null}
        {ownCaseStudies.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            <select
              onChange={(e) => {
                const idx = e.target.value;
                if (idx === "") { setSelectedCaseStudy(false); return; }
                setSelectedCaseStudy(caseStudyToReference(ownCaseStudies[Number(idx)], Number(idx)));
              }}
              value={selectedCaseStudy && selectedCaseStudy !== false && selectedCaseStudy.index != null ? selectedCaseStudy.index : ""}
              className="text-xs font-semibold text-navy bg-gray-50 ring-1 ring-gray-200 px-3 py-2 rounded-full"
            >
              <option value="">Don't attach a case study</option>
              {ownCaseStudies.map((cs, i) => <option key={i} value={i}>{cs.title}</option>)}
            </select>
          </div>
        ) : (
          <p className="text-xs text-slate/70">Add case studies to your agency profile to attach real proof of similar work here.</p>
        )}
      </div>

      {/* Sample work - a plain link, or an uploaded file */}
      <div className="mb-5">
        <label className="text-xs font-bold text-slate uppercase tracking-wider mb-2 block">Sample work (optional)</label>
        {sampleWorkFile ? (
          <div className="mb-2 flex items-center gap-2">
            <SampleWorkCard sampleWork={sampleWorkFile} />
            <button type="button" onClick={() => setSampleWorkFile(null)} className="text-xs font-semibold text-swiss-red shrink-0">Remove</button>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={sampleWorkLink}
              onChange={(e) => setSampleWorkLink(e.target.value)}
              placeholder="Paste a link to relevant work..."
              className="flex-1 rounded-xl ring-1 ring-navy/[0.12] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-cyan"
            />
            <label className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-navy bg-gray-50 hover:bg-gray-100 ring-1 ring-gray-200 px-4 py-2.5 rounded-xl cursor-pointer transition-colors shrink-0">
              <input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" hidden onChange={(e) => handleSampleFile(e.target.files?.[0])} />
              {uploadingSample ? "Uploading..." : "Or upload a file"}
            </label>
          </div>
        )}
      </div>

      {error ? <p className="text-sm text-swiss-red mb-3">{error}</p> : null}
      {success ? <p className="text-sm text-[#1F7A4D] font-semibold mb-3">Proposal submitted - the client can now see it in their dashboard.</p> : null}

      <button
        type="button"
        onClick={handleSubmit}
        disabled={submitting}
        className="text-white px-6 py-3 rounded-full font-bold transition-all duration-200 hover:-translate-y-0.5 disabled:opacity-50 shadow-[0_12px_28px_-10px_rgba(227,38,54,0.55)]"
        style={{ background: "linear-gradient(135deg, #E94057, #C8102E)" }}
      >
        {submitting ? "Submitting..." : existing ? "Update proposal" : "Submit proposal"}
      </button>
      </div>
    </div>
  );
}

function ClientProposalsPanel({ projectId, token }) {
  const [proposals, setProposals] = useState(null);
  const [loading, setLoading] = useState(true);
  const [acceptingId, setAcceptingId] = useState(null);
  const [confirmingId, setConfirmingId] = useState(null);
  const [error, setError] = useState("");
  const [selectedForCompare, setSelectedForCompare] = useState([]);
  const [showCompareModal, setShowCompareModal] = useState(false);
  const MAX_COMPARE = 3;
  const [expandedProposalIds, setExpandedProposalIds] = useState([]);

  useEffect(() => {
    listProposalsForProject(token, projectId)
      .then(setProposals)
      .catch(() => setProposals(null))
      .finally(() => setLoading(false));
  }, [projectId, token]);

  function toggleCompareSelection(proposalId) {
    setSelectedForCompare((prev) => {
      if (prev.includes(proposalId)) return prev.filter((id) => id !== proposalId);
      if (prev.length >= MAX_COMPARE) return prev; // silently caps at 3 rather than erroring - the button below explains the limit
      return [...prev, proposalId];
    });
  }

  async function handleAccept(proposalId) {
    setAcceptingId(proposalId);
    setError("");
    try {
      await acceptProposal(token, projectId, proposalId);
      // Re-fetch rather than guess the resulting statuses locally - the
      // server is the one source of truth for who got accepted/declined.
      const refreshed = await listProposalsForProject(token, projectId);
      setProposals(refreshed);
      setConfirmingId(null);
    } catch (err) {
      setError(err.message || "Could not accept this proposal.");
    } finally {
      setAcceptingId(null);
    }
  }

  if (loading || proposals === null) return null;

  const hasDecision = proposals.some((p) => p.status === "accepted");
  const openProposals = proposals.filter((p) => p.status === "submitted");

  return (
    <div className="mt-8 bg-white rounded-2xl overflow-hidden shadow-[0_25px_60px_-25px_rgba(8,21,37,0.35)] ring-1 ring-black/5">
      <div className="h-1.5" style={{ background: "linear-gradient(90deg, #E32636, #C8A45D, #36BFFA)" }}></div>
      <div className="p-8">
      <div className="flex items-start justify-between gap-3 mb-1 flex-wrap">
        <h2 className="text-xl font-extrabold text-navy">Proposals received</h2>
        {!hasDecision && openProposals.length >= 2 ? (
          <button
            type="button"
            onClick={() => setShowCompareModal(true)}
            disabled={selectedForCompare.length < 2}
            className={
              "text-xs font-extrabold px-4 py-2.5 rounded-full transition-all shrink-0 " +
              (selectedForCompare.length >= 2
                ? "text-white shadow-[0_8px_20px_-8px_rgba(11,21,36,0.5)] hover:-translate-y-0.5"
                : "text-navy bg-white ring-2 ring-navy/25 hover:ring-navy/50")
            }
            style={selectedForCompare.length >= 2 ? { background: "linear-gradient(135deg, #1B2A41, #0B1524)" } : undefined}
          >
            {selectedForCompare.length < 2 ? `Select 2-${MAX_COMPARE} to compare` : `Compare ${selectedForCompare.length} selected`}
          </button>
        ) : null}
      </div>
      <p className="text-sm text-slate mb-5">
        {proposals.length === 0
          ? "No proposals yet - agencies matching this project can see it on their board."
          : hasDecision
          ? "You've selected an agency for this project."
          : `${proposals.length} ${proposals.length === 1 ? "agency has" : "agencies have"} responded, ranked by fit.`}
      </p>
      {error ? <p className="text-sm text-swiss-red mb-4">{error}</p> : null}

      {showCompareModal ? (
        <ProposalComparisonModal
          proposals={proposals.filter((p) => selectedForCompare.includes(p.id))}
          projectId={projectId}
          token={token}
          onClose={() => setShowCompareModal(false)}
        />
      ) : null}

      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {proposals.map((p) => {
          const isAccepted = p.status === "accepted";
          const isDeclined = p.status === "declined";
          const isExpanded = expandedProposalIds.includes(p.id);
          return (
            <div
              key={p.id}
              className={
                "rounded-2xl p-5 flex flex-col transition-opacity " +
                (isAccepted ? "ring-2 ring-[#1F7A4D] bg-[#1F7A4D]/[0.07] shadow-[0_10px_24px_-14px_rgba(31,122,77,0.4)]" : isDeclined ? "ring-1 ring-navy/[0.06] opacity-55" : "ring-1 ring-navy/[0.1] shadow-[0_6px_18px_-12px_rgba(11,31,58,0.15)]")
              }
            >
              <div className="flex items-start justify-between gap-3 mb-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  {!hasDecision && !isDeclined ? (
                    <label className="flex items-center shrink-0 cursor-pointer" title="Select to compare">
                      <input
                        type="checkbox"
                        checked={selectedForCompare.includes(p.id)}
                        onChange={() => toggleCompareSelection(p.id)}
                        disabled={!selectedForCompare.includes(p.id) && selectedForCompare.length >= MAX_COMPARE}
                        className="w-4 h-4 rounded accent-navy cursor-pointer disabled:cursor-not-allowed"
                      />
                    </label>
                  ) : null}
                  {p.agency?.id ? (
                    <Link to={`/agencies/${p.agency.id}`} className="font-extrabold text-navy text-[15px] hover:underline truncate">
                      {p.agency.name}
                    </Link>
                  ) : (
                    <span className="font-extrabold text-navy text-[15px] truncate">{p.agency?.name || "Agency"}</span>
                  )}
                </div>
                {isAccepted ? (
                  <span className="inline-flex items-center gap-1 text-xs font-extrabold text-white bg-[#1F7A4D] px-2.5 py-1 rounded-full shrink-0">
                    <svg viewBox="0 0 24 24" fill="none" className="w-3 h-3"><path d="M20 6L9 17l-5-5" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    Accepted
                  </span>
                ) : isDeclined ? (
                  <span className="text-xs font-bold text-slate shrink-0">Not selected</span>
                ) : null}
              </div>
              <p className="text-xs text-slate mb-3">
                {p.agency.city}, {CANTON_NAMES[p.agency.canton] || p.agency.canton}
                {p.agency.review_count > 0 ? ` · ${p.agency.average_rating}★ (${p.agency.review_count})` : ""}
              </p>

              {/* Structured facts pulled up front and made genuinely
                  prominent - these are the numbers someone actually
                  scans for first, not something to find buried in prose. */}
              <div className="grid grid-cols-3 gap-2 mb-3">
                <div className="bg-white ring-1 ring-black/5 rounded-lg p-2 text-center" style={{ borderTop: "3px solid #C8102E" }}>
                  <p className="text-[9px] font-bold text-slate uppercase tracking-wide">Match</p>
                  <p className="text-sm font-extrabold text-navy">{p.match_score != null ? `${p.match_score}%` : "—"}</p>
                </div>
                <div className="bg-white ring-1 ring-black/5 rounded-lg p-2 text-center" style={{ borderTop: "3px solid #B8912F" }}>
                  <p className="text-[9px] font-bold text-slate uppercase tracking-wide">Price</p>
                  <p className="text-sm font-extrabold text-navy truncate">{p.price_estimate || "—"}</p>
                </div>
                <div className="bg-white ring-1 ring-black/5 rounded-lg p-2 text-center" style={{ borderTop: "3px solid #36BFFA" }}>
                  <p className="text-[9px] font-bold text-slate uppercase tracking-wide">Timeline</p>
                  <p className="text-sm font-extrabold text-navy truncate">{p.timeline_estimate || "—"}</p>
                </div>
              </div>

              <p className={"text-[13.5px] text-navy/80 leading-relaxed whitespace-pre-line mb-1.5 " + (isExpanded ? "" : "line-clamp-6")}>
                {p.proposal_text}
              </p>
              <button
                type="button"
                onClick={() => setExpandedProposalIds((prev) => (prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id]))}
                className="text-xs font-bold text-cyan hover:underline mb-3 text-left"
              >
                {isExpanded ? "Show less" : "Read full proposal"}
              </button>

              {p.case_study_reference || p.sample_work ? (
                <div className="flex flex-col gap-2 mb-3">
                  {p.case_study_reference ? <CaseStudyCard caseStudy={p.case_study_reference} /> : null}
                  {p.sample_work ? <SampleWorkCard sampleWork={p.sample_work} /> : null}
                </div>
              ) : null}

              <div className="mt-auto pt-1">
                {!hasDecision && !isDeclined ? (
                  confirmingId === p.id ? (
                    <div className="flex flex-col gap-2">
                      <p className="text-xs text-navy font-semibold">Accept {p.agency.name}? This declines every other proposal on this project.</p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleAccept(p.id)}
                          disabled={acceptingId === p.id}
                          className="text-xs font-bold text-white bg-[#1F7A4D] hover:brightness-110 px-3.5 py-2 rounded-full transition-all disabled:opacity-50"
                        >
                          {acceptingId === p.id ? "Accepting..." : "Yes, accept"}
                        </button>
                        <button type="button" onClick={() => setConfirmingId(null)} className="text-xs font-semibold text-slate">Cancel</button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmingId(p.id)}
                      className="w-full text-xs font-bold text-[#1F7A4D] border-[1.5px] border-[#1F7A4D] px-3.5 py-2 rounded-full hover:bg-[#1F7A4D] hover:text-white transition-colors"
                    >
                      Accept this proposal
                    </button>
                  )
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
      </div>
    </div>
  );
}

export function ProjectDetail() {
  const { id } = useParams();
  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const auth = getAuthState();
  const clientAuth = getClientAuthState();
  const agencyToken = auth.isLoggedIn ? localStorage.getItem("access_token") : null;

  useEffect(() => {
    getProject(id)
      .then(setProject)
      .catch(() => setError("This project couldn't be found."))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="max-w-3xl mx-auto px-6 py-20 text-center text-slate">Loading...</div>;
  if (error || !project) return <div className="max-w-3xl mx-auto px-6 py-20 text-center text-swiss-red">{error}</div>;

  return (
    <div>
      <InfoPageHero
        eyebrow="Project Marketplace"
        title={project.title}
        subtitle={project.category ? `${project.category}${project.business_type ? " · " + project.business_type : ""}` : undefined}
      />
      <section className="bg-gray-50" style={dotBg}>
        <main className="max-w-7xl mx-auto py-14 px-4 sm:px-6 lg:px-8">
      <Link to="/projects" className="text-sm text-slate hover:text-navy font-semibold mb-6 inline-block">&#8592; Back to marketplace</Link>

      <div className="grid lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 bg-white rounded-2xl shadow-[0_25px_60px_-25px_rgba(8,21,37,0.35)] ring-1 ring-black/5 p-8">
          <div className="mb-4"><CategoryBadge category={project.category} /></div>
          <h1 className="text-[26px] font-extrabold text-navy leading-tight mb-1.5">{project.title}</h1>
          {project.business_type ? <p className="text-sm text-slate mb-6">{project.business_type}</p> : null}

          <p className="text-[15px] text-navy/80 leading-[1.7] whitespace-pre-line">{project.challenge}</p>

          {project.goals ? (
            <div>
              <SectionHeading color="#B8912F">Goals</SectionHeading>
              <div className="bg-gold/[0.16] border-l-4 border-gold rounded-r-lg px-4.5 py-3.5 shadow-[0_4px_16px_-8px_rgba(184,145,47,0.35)]">
                <p className="text-[14.5px] text-[#5C4A1A] leading-relaxed">{project.goals}</p>
              </div>
            </div>
          ) : null}

          {project.deliverables && project.deliverables.length > 0 ? (
            <div>
              <SectionHeading color="#0B1F3A">Deliverables</SectionHeading>
              <div className="grid sm:grid-cols-2 gap-2.5">
                {project.deliverables.map((d, i) => (
                  <div key={i} className="flex gap-3.5 items-start bg-navy/[0.045] ring-1 ring-navy/[0.09] rounded-xl px-4 py-3.5 hover:bg-navy/[0.06] transition-colors">
                    <span className="shrink-0 w-7 h-7 rounded-full bg-navy text-white text-xs font-extrabold flex items-center justify-center">{i + 1}</span>
                    <p className="text-[14.5px] text-navy/80 leading-relaxed pt-0.5">{d}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {project.additional_notes ? (
            <div>
              <SectionHeading color="#8A93A3">Additional notes</SectionHeading>
              <div className="bg-navy/[0.045] ring-1 ring-navy/[0.09] rounded-xl px-4.5 py-3.5">
                <p className="text-[13.5px] text-navy/60 leading-relaxed whitespace-pre-line">{project.additional_notes}</p>
              </div>
            </div>
          ) : null}

          <p className="text-xs text-slate/70 mt-7">Posted {timeAgo(project.created_at)}</p>
        </div>

        {/* Specs sidebar - the same facts that used to be a 4-across
            strip squeezed under the text now get real room of their own
            at this width, instead of being just another row inside an
            already-long single column. */}
        <div className="flex flex-col gap-3.5 lg:sticky lg:top-6">
          {[
            ["Budget", project.budget_range ? `${project.budget_range}/mo` : null, "#C8102E"],
            ["Timeline", project.timeline, "#B8912F"],
            ["Location", project.canton ? (CANTON_NAMES[project.canton] || project.canton) : null, "#0B1F3A"],
            ["Languages", project.languages ? project.languages.split(",").map((l) => l.trim()).join(", ") : null, "#B8912F"],
          ].filter(([, value]) => value).map(([label, value, borderColor]) => (
            <div
              key={label}
              className="bg-white rounded-xl p-4 shadow-[0_10px_24px_-14px_rgba(11,31,58,0.2)] ring-1 ring-black/5 flex items-center justify-between gap-3"
              style={{ borderLeft: `4px solid ${borderColor}` }}
            >
              <p className="text-xs font-bold text-slate uppercase tracking-wider">{label}</p>
              <p className="text-[15px] font-extrabold text-navy leading-snug text-right">{value}</p>
            </div>
          ))}
        </div>
      </div>

      {agencyToken ? <div className="max-w-3xl"><AgencyProposalPanel projectId={project.id} token={agencyToken} /></div> : null}

      {clientAuth.isLoggedIn ? <ClientProposalsPanel projectId={project.id} token={clientAuth.token} /> : null}
        </main>
      </section>
    </div>
  );
}