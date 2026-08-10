import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { listMatchedProjects, listMyProposals, SessionExpiredError } from "../api";
import { CANTON_NAMES, CATEGORY_COLORS, getAuthState, getCategoryColor, notifyAuthChanged } from "../agencyUtils";
import InfoPageHero from "../InfoPageHero";
import { t, useLanguage } from "../i18n";

const dotBg = {
  backgroundImage: "radial-gradient(#c8cdd4 1px, transparent 1px)",
  backgroundSize: "22px 22px",
};

const CATEGORIES = Object.keys(CATEGORY_COLORS);
const BUDGET_RANGES = ["Under CHF 500", "CHF 500-1,000", "CHF 1,000-2,500", "CHF 2,500-5,000", "CHF 5,000+"];

// A stale/expired token used to fail silently and confusingly on this
// page (see api.js's agencyAuthedFetch) - this renders a clear,
// actionable prompt instead of a raw backend error string, and clears
// the dead token so the nav reflects reality instead of still showing
// "Hi, {agencyName}" for someone who isn't actually logged in anymore.
function SessionExpiredPrompt() {
  useEffect(() => {
    notifyAuthChanged();
  }, []);
  return (
    <div className="text-center py-16">
      <p className="text-navy font-semibold mb-2">{t("agproj_session_expired", lang)}</p>
      <p className="text-sm text-slate mb-5">{t("agproj_session_expired_body", lang)}</p>
      <Link to="/login" className="inline-block bg-swiss-red text-white text-sm font-semibold px-5 py-2.5 rounded-full hover:brightness-110 transition-all">
        {t("agproj_agency_login", lang)}
      </Link>
    </div>
  );
}


function ScoreBadge({ score, lang }) {
  if (score === null || score === undefined) return null;
  const color = score >= 70 ? "#1F7A4D" : score >= 40 ? "#B8912F" : "#8A93A3";
  return (
    <span
      className="inline-flex items-center gap-1.5 text-xs font-extrabold px-2.5 py-1 rounded-full shrink-0"
      style={{ color, background: color + "1F" }}
    >
      {score}% {t("agproj_match_pct", lang)}
    </span>
  );
}

function CategoryBadge({ category }) {
  if (!category) return null;
  const color = getCategoryColor(category) || "#0E223D";
  return (
    <span
      className="inline-block text-[11px] font-extrabold uppercase tracking-wider px-3 py-1.5 rounded-full"
      style={{ color, background: color + "26" }}
    >
      {category}
    </span>
  );
}

function timeAgo(dateStr, lang) {
  if (!dateStr) return "";
  const diff = Date.now() - new Date(dateStr).getTime();
  const days = Math.floor(diff / 86400000);
  if (days === 0) return t("agproj_today", lang);
  if (days === 1) return t("agproj_yesterday", lang);
  if (days < 30) return `${days}${t("agproj_days_ago", lang)}`;
  return new Date(dateStr).toLocaleDateString();
}

// Same colored-left-border card treatment as the public Project
// Marketplace board, deliberately reused rather than reinvented, so an
// agency gets the same polished visual language a client sees.
function MatchedProjectCard({ project, lang }) {
  const accent = getCategoryColor(project.category) || "#0E223D";
  return (
    <Link
      to={`/projects/${project.id}`}
      className="relative block bg-white rounded-2xl overflow-hidden ring-1 ring-black/5 shadow-[0_10px_30px_-15px_rgba(8,21,37,0.15)] hover:shadow-[0_24px_50px_-20px_rgba(8,21,37,0.35)] hover:-translate-y-1 transition-all duration-250 pl-6"
    >
      <span className="absolute left-0 top-0 bottom-0 w-[5px]" style={{ background: accent }}></span>
      <div className="p-5 pl-4">
        <div className="flex items-start justify-between gap-2 mb-3">
          <CategoryBadge category={project.category} />
          <div className="flex items-center gap-2 shrink-0">
            <ScoreBadge score={project.match_score} lang={lang} />
          </div>
        </div>
        <p className="font-bold text-navy text-[17px] leading-snug mb-2">{project.title}</p>
        <p className="text-sm text-slate leading-relaxed line-clamp-2 mb-4">{project.challenge}</p>
        <div className="flex flex-wrap gap-2 text-xs font-bold">
          {project.budget_range ? (
            <span className="bg-gold/[0.18] text-[#6B520E] ring-1 ring-gold/40 px-2.5 py-1.5 rounded-lg">{project.budget_range}/mo</span>
          ) : null}
          {project.canton ? <span className="bg-navy/[0.07] text-navy/80 ring-1 ring-navy/[0.14] px-2.5 py-1.5 rounded-lg">{CANTON_NAMES[project.canton] || project.canton}</span> : null}
          <span className="bg-navy/[0.07] text-navy/80 ring-1 ring-navy/[0.14] px-2.5 py-1.5 rounded-lg ml-auto">{timeAgo(project.created_at, lang)}</span>
        </div>
      </div>
    </Link>
  );
}

function ProposalCard({ p, lang }) {
  const isWon = p.status === "accepted";
  const isLost = p.status === "declined";
  const isWithdrawn = p.status === "withdrawn";
  const accent = isWon ? "#1F7A4D" : isLost ? "#B8C0CC" : "#36BFFA";
  return (
    <div
      className={
        "relative bg-white rounded-2xl overflow-hidden ring-1 shadow-[0_10px_30px_-15px_rgba(8,21,37,0.15)] pl-6 transition-opacity " +
        (isWon ? "ring-[#1F7A4D]/40" : isLost || isWithdrawn ? "ring-black/5 opacity-60" : "ring-black/5")
      }
    >
      <span className="absolute left-0 top-0 bottom-0 w-[5px]" style={{ background: accent }}></span>
      <div className="p-5 pl-4">
        <div className="flex items-start justify-between gap-3 mb-2">
          <Link to={`/projects/${p.project.id}`} className="font-bold text-navy text-[16px] leading-snug hover:underline">
            {p.project.title}
          </Link>
          <ScoreBadge score={p.match_score} lang={lang} />
        </div>

        {isWon ? (
          <div className="flex items-center gap-1.5 mb-2.5">
            <span className="inline-flex items-center gap-1 text-xs font-extrabold text-white bg-[#1F7A4D] px-2.5 py-1 rounded-full">
              <svg viewBox="0 0 24 24" fill="none" className="w-3 h-3"><path d="M13 2L4 14h6l-1 8 9-12h-6l1-8z" fill="currentColor" /></svg>
              {t("agproj_won_title", lang)}
            </span>
          </div>
        ) : isLost ? (
          <p className="text-xs font-bold text-slate mb-2.5">{t("agproj_lost_title", lang)}</p>
        ) : null}

        <p className="text-sm text-slate leading-relaxed line-clamp-2 mb-3">{p.proposal_text}</p>
        <div className="flex flex-wrap gap-2 text-xs font-bold">
          {p.price_estimate ? <span className="bg-gold/[0.18] text-[#6B520E] ring-1 ring-gold/40 px-2.5 py-1.5 rounded-lg">{p.price_estimate}</span> : null}
          {p.timeline_estimate ? <span className="bg-navy/[0.07] text-navy/80 ring-1 ring-navy/[0.14] px-2.5 py-1.5 rounded-lg">{p.timeline_estimate}</span> : null}
          {!isWon && !isLost ? <span className="bg-navy/[0.07] text-navy/80 ring-1 ring-navy/[0.14] px-2.5 py-1.5 rounded-lg capitalize">{p.status === "submitted" ? t("agproj_status_submitted", lang) : p.status === "withdrawn" ? t("agproj_status_withdrawn", lang) : p.status}</span> : null}
        </div>
      </div>
    </div>
  );
}

function MatchedProjectsTab({ token, lang }) {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sessionExpired, setSessionExpired] = useState(false);
  const [category, setCategory] = useState("");
  const [budgetRange, setBudgetRange] = useState("");
  const [sort, setSort] = useState("match");

  useEffect(() => {
    setLoading(true);
    setError("");
    listMatchedProjects(token, { category: category || undefined, budgetRange: budgetRange || undefined, sort })
      .then(setProjects)
      .catch((err) => {
        if (err instanceof SessionExpiredError) setSessionExpired(true);
        else setError(err.message);
      })
      .finally(() => setLoading(false));
  }, [token, category, budgetRange, sort]);

  if (sessionExpired) return <SessionExpiredPrompt />;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-6">
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="text-xs font-bold text-navy bg-navy/[0.06] hover:bg-navy/[0.1] ring-1 ring-navy/[0.08] px-3.5 py-2 rounded-full transition-colors"
        >
          <option value="">{t("agproj_all_categories", lang)}</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select
          value={budgetRange}
          onChange={(e) => setBudgetRange(e.target.value)}
          className="text-xs font-bold text-navy bg-navy/[0.06] hover:bg-navy/[0.1] ring-1 ring-navy/[0.08] px-3.5 py-2 rounded-full transition-colors"
        >
          <option value="">{t("agproj_any_budget", lang)}</option>
          {BUDGET_RANGES.map((b) => <option key={b} value={b}>{b}</option>)}
        </select>
        <div className="flex items-center gap-1 ml-auto bg-navy/[0.04] rounded-full p-1">
          <button
            type="button"
            onClick={() => setSort("match")}
            className={"text-xs font-bold px-3 py-1.5 rounded-full transition-colors " + (sort === "match" ? "bg-white text-navy shadow-sm" : "text-slate")}
          >
            {t("agproj_best_match", lang)}
          </button>
          <button
            type="button"
            onClick={() => setSort("newest")}
            className={"text-xs font-bold px-3 py-1.5 rounded-full transition-colors " + (sort === "newest" ? "bg-white text-navy shadow-sm" : "text-slate")}
          >
            {t("agproj_newest", lang)}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-16 text-slate">{t("agproj_loading_matched", lang)}</div>
      ) : error ? (
        <div className="text-center py-16 text-swiss-red">{error}</div>
      ) : projects.length === 0 ? (
        <div className="text-center py-16">
          <p className="text-slate mb-1">{t("agproj_no_match_filters", lang)}</p>
          <p className="text-sm text-slate/70">{t("agproj_no_match_tip", lang)}</p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2">
          {projects.map((p) => <MatchedProjectCard key={p.id} project={p} lang={lang} />)}
        </div>
      )}
    </div>
  );
}

function MyProposalsTab({ token, lang }) {
  const [proposals, setProposals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sessionExpired, setSessionExpired] = useState(false);

  useEffect(() => {
    listMyProposals(token)
      .then(setProposals)
      .catch((err) => {
        if (err instanceof SessionExpiredError) setSessionExpired(true);
        else setError(err.message);
      })
      .finally(() => setLoading(false));
  }, [token]);

  if (sessionExpired) return <SessionExpiredPrompt />;
  if (loading) return <div className="text-center py-16 text-slate">{t("agproj_loading_proposals", lang)}</div>;
  if (error) return <div className="text-center py-16 text-swiss-red">{error}</div>;
  if (proposals.length === 0) {
    return (
      <div className="text-center py-16">
        <p className="text-slate">{t("agproj_no_proposals", lang)}</p>
      </div>
    );
  }

  const wonCount = proposals.filter((p) => p.status === "accepted").length;
  const pendingCount = proposals.filter((p) => p.status === "submitted").length;
  const lostCount = proposals.filter((p) => p.status === "declined").length;

  return (
    <div>
      {/* A real, at-a-glance notification surface, not just a status
          label buried in each card - this is the actual "did I win
          anything?" question an agency opens this tab to answer. */}
      <div className="flex flex-wrap gap-3 mb-6">
        {wonCount > 0 ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-white bg-[#1F7A4D] px-3.5 py-2 rounded-full">
            <svg viewBox="0 0 24 24" fill="none" className="w-3.5 h-3.5"><path d="M13 2L4 14h6l-1 8 9-12h-6l1-8z" fill="currentColor" /></svg>
            {wonCount} {t("agproj_won_count", lang)}
          </span>
        ) : null}
        {pendingCount > 0 ? <span className="text-xs font-extrabold text-cyan bg-cyan/10 px-3.5 py-2 rounded-full">{pendingCount} {t("agproj_pending_count", lang)}</span> : null}
        {lostCount > 0 ? <span className="text-xs font-extrabold text-slate bg-navy/[0.06] px-3.5 py-2 rounded-full">{lostCount} {t("agproj_not_selected_count", lang)}</span> : null}
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        {proposals.map((p) => <ProposalCard key={p.id} p={p} lang={lang} />)}
      </div>
    </div>
  );
}

export default function AgencyProjects() {
  const lang = useLanguage();
  const auth = getAuthState();
  const token = localStorage.getItem("access_token");
  const [tab, setTab] = useState("matched");

  if (!auth.isLoggedIn || !token) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-20 text-center">
        <p className="text-slate mb-4">{t("agproj_login_prompt", lang)}</p>
        <Link to="/login" className="text-swiss-red font-semibold hover:underline">{t("agproj_agency_login", lang)}</Link>
      </div>
    );
  }

  return (
    <div>
      <InfoPageHero
        eyebrow={t("agproj_hero_eyebrow", lang)}
        title={t("agproj_hero_title", lang)}
        subtitle={t("agproj_hero_subtitle", lang)}
      />

      <section className="bg-gray-50" style={dotBg}>
        <main className="max-w-5xl mx-auto py-14 px-6">
          <div className="flex gap-2 mb-8">
            <button
              type="button"
              onClick={() => setTab("matched")}
              className={
                "px-4 py-2 rounded-full text-sm font-bold transition-all duration-200 " +
                (tab === "matched" ? "text-white shadow-[0_6px_16px_-8px_rgba(11,21,36,0.5)]" : "bg-navy/[0.07] text-navy hover:bg-navy/[0.12]")
              }
              style={tab === "matched" ? { background: "linear-gradient(135deg, #1B2A41, #0B1524)" } : undefined}
            >
              {t("agproj_tab_matched", lang)}
            </button>
            <button
              type="button"
              onClick={() => setTab("mine")}
              className={
                "px-4 py-2 rounded-full text-sm font-bold transition-all duration-200 " +
                (tab === "mine" ? "text-white shadow-[0_6px_16px_-8px_rgba(11,21,36,0.5)]" : "bg-navy/[0.07] text-navy hover:bg-navy/[0.12]")
              }
              style={tab === "mine" ? { background: "linear-gradient(135deg, #1B2A41, #0B1524)" } : undefined}
            >
              {t("agproj_tab_mine", lang)}
            </button>
          </div>

          {tab === "matched" ? <MatchedProjectsTab token={token} lang={lang} /> : <MyProposalsTab token={token} lang={lang} />}
        </main>
      </section>
    </div>
  );
}