import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getMyClientLeads, revealLeadContact, analyzeAdvisorProposal, getMyProjects, updateProjectStatus, listProposalsForProject, setLeadHidden } from "../api";
import { getClientAuthState, getCategoryColor, markLeadsSeen } from "../agencyUtils";
import { t, tf, useLanguage } from "../i18n";

const dotBg = {
  backgroundImage: "radial-gradient(#c8cdd4 1px, transparent 1px)",
  backgroundSize: "22px 22px",
};

function getStatusStyles(lang) {
  return {
    new: { label: t("myreq_status_new", lang), className: "text-gold bg-gold/10" },
    "in-discussion": { label: t("myreq_status_discussion", lang), className: "text-cyan bg-cyan/10" },
    accepted: { label: t("myreq_status_accepted", lang), className: "text-white bg-emerald-500" },
    declined: { label: t("myreq_status_declined", lang), className: "text-slate bg-gray-200" },
  };
}

function ProposalReviewCard({ leads, lang }) {
  const [status, setStatus] = useState("idle"); // idle | analyzing | done
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [instruction, setInstruction] = useState("");
  const [agencyId, setAgencyId] = useState("");
  const [copied, setCopied] = useState(false);

  // De-duplicate by agency, since a client can have multiple leads with
  // the same agency (e.g. one multi-agency request plus an earlier direct one).
  const agencyOptions = Array.from(
    new Map((leads || []).map((l) => [l.agency_id, l.agency_name])).entries()
  );
  const selectedAgencyName = agencyOptions.find(([id]) => String(id) === agencyId)?.[1];

  async function handleFile(file) {
    if (!file) return;
    setStatus("analyzing");
    setError("");
    setResult(null);
    setCopied(false);
    try {
      const data = await analyzeAdvisorProposal(file, instruction.trim());
      setResult(data);
      setStatus("done");
    } catch (err) {
      setError(err.message || t("myreq_review_error", lang));
      setStatus("idle");
    }
  }

  function handleCopyQuestions() {
    const intro = selectedAgencyName
      ? tf("myreq_review_intro_named", { name: selectedAgencyName }, lang)
      : t("myreq_review_intro_generic", lang);
    const questions = (result?.missing_or_unclear || []).map((q) => "- " + tf("myreq_review_clarify", { q }, lang)).join("\n");
    const text = [intro, questions].filter(Boolean).join("\n\n");
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  return (
    <div className="bg-white rounded-2xl shadow-[0_25px_60px_-25px_rgba(8,21,37,0.3)] ring-1 ring-black/5 overflow-hidden mb-8">
      <div className="h-1.5" style={{ background: "linear-gradient(90deg, #E32636, #C8A45D, #36BFFA)" }}></div>
      <div className="p-6">
        <p className="text-xs font-bold text-navy uppercase tracking-widest mb-1">{t("myreq_review_label", lang)}</p>
        <h2 className="text-lg font-semibold text-navy mb-1">{t("myreq_review_title", lang)}</h2>
        <p className="text-sm text-slate mb-4">
          {t("myreq_review_desc", lang)}
        </p>

        {agencyOptions.length > 0 ? (
          <select
            value={agencyId}
            onChange={(e) => setAgencyId(e.target.value)}
            className="w-full rounded-lg border-2 border-gray-200 px-3 py-2.5 text-sm mb-3 focus:outline-none focus:ring-2 focus:ring-gold"
          >
            <option value="">{t("myreq_review_which_agency", lang)}</option>
            {agencyOptions.map(([id, name]) => (
              <option key={id} value={id}>{name}</option>
            ))}
          </select>
        ) : null}

        <input
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          placeholder={t("myreq_review_placeholder", lang)}
          className="w-full rounded-lg border-2 border-gray-200 px-3 py-2.5 text-sm mb-3 focus:outline-none focus:ring-2 focus:ring-gold"
        />

        <label className="inline-flex items-center gap-2 text-sm font-semibold text-white bg-swiss-red hover:bg-swiss-red-hover px-4 py-2.5 rounded-full cursor-pointer transition-colors">
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            hidden
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
          {status === "analyzing" ? t("myreq_review_analysing", lang) : t("myreq_review_upload_btn", lang)}
        </label>

        {error ? <p className="text-swiss-red text-xs mt-3">{error}</p> : null}

        {status === "done" && result ? (
          <div className="mt-5 bg-gray-50 rounded-xl p-4 space-y-3">
            <p className="text-sm text-navy">{result.summary}</p>

            {result.services_included.length ? (
              <div>
                <p className="text-[11px] font-bold text-cyan uppercase tracking-widest mb-1">{t("myreq_review_services_included", lang)}</p>
                <ul className="text-xs text-slate space-y-0.5">
                  {result.services_included.map((s, i) => <li key={i}>&#8226; {s}</li>)}
                </ul>
              </div>
            ) : null}

            {result.pricing_terms.length ? (
              <div>
                <p className="text-[11px] font-bold text-navy uppercase tracking-widest mb-1">{t("myreq_review_pricing", lang)}</p>
                <ul className="text-xs text-slate space-y-0.5">
                  {result.pricing_terms.map((s, i) => <li key={i}>&#8226; {s}</li>)}
                </ul>
              </div>
            ) : null}

            {result.timeline_terms.length ? (
              <div>
                <p className="text-[11px] font-bold text-navy uppercase tracking-widest mb-1">{t("myreq_review_timeline", lang)}</p>
                <ul className="text-xs text-slate space-y-0.5">
                  {result.timeline_terms.map((s, i) => <li key={i}>&#8226; {s}</li>)}
                </ul>
              </div>
            ) : null}

            {result.contract_terms.length ? (
              <div>
                <p className="text-[11px] font-bold text-navy uppercase tracking-widest mb-1">{t("myreq_review_contract_terms", lang)}</p>
                <ul className="text-xs text-slate space-y-0.5">
                  {result.contract_terms.map((s, i) => <li key={i}>&#8226; {s}</li>)}
                </ul>
              </div>
            ) : null}

            {result.missing_or_unclear.length ? (
              <div>
                <p className="text-[11px] font-bold text-swiss-red uppercase tracking-widest mb-1">{t("myreq_review_worth_asking", lang)}</p>
                <ul className="text-xs text-slate space-y-0.5 mb-2">
                  {result.missing_or_unclear.map((s, i) => <li key={i}>&#8226; {s}</li>)}
                </ul>
                <button
                  onClick={handleCopyQuestions}
                  className="text-xs font-semibold text-white bg-navy hover:brightness-110 px-3.5 py-2 rounded-full transition-all"
                >
                  {copied ? t("myreq_review_copied", lang) : selectedAgencyName ? t("myreq_review_copy_questions_for", lang) + " " + selectedAgencyName : t("myreq_review_copy_questions_generic", lang)}
                </button>
              </div>
            ) : null}

            {result.limitations.length ? (
              <p className="text-[11px] text-slate/70 italic pt-1 border-t border-gray-200">
                {result.limitations.join(" ")}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function MyProjectsSection({ token, lang }) {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [togglingId, setTogglingId] = useState(null);
  const [proposalCounts, setProposalCounts] = useState({});

  useEffect(() => {
    getMyProjects(token)
      .then((data) => {
        setProjects(data);
        // One call per project to count proposals received - the
        // dashboard's whole point is surfacing that agencies have
        // responded, so this isn't optional detail, it's the headline.
        Promise.all(
          data.map((p) =>
            listProposalsForProject(token, p.id)
              .then((proposals) => [p.id, proposals.length])
              .catch(() => [p.id, 0])
          )
        ).then((pairs) => setProposalCounts(Object.fromEntries(pairs)));
      })
      .catch(() => setError(t("myproj_load_error", lang)))
      .finally(() => setLoading(false));
  }, [token]);

  async function handleToggle(project) {
    const nextStatus = project.status === "published" ? "closed" : "published";
    setTogglingId(project.id);
    try {
      const updated = await updateProjectStatus(token, project.id, nextStatus);
      setProjects((prev) => prev.map((p) => (p.id === project.id ? updated : p)));
    } catch (err) {
      setError(err.message || t("myproj_update_error", lang));
    } finally {
      setTogglingId(null);
    }
  }

  if (loading || (!error && projects.length === 0)) return null;

  return (
    <div className="bg-white rounded-2xl overflow-hidden shadow-[0_25px_60px_-25px_rgba(8,21,37,0.35)] ring-1 ring-black/5 mb-6">
      <div className="h-1.5" style={{ background: "linear-gradient(90deg, #E32636, #C8A45D, #36BFFA)" }}></div>
      <div className="p-6">
      <p className="text-sm font-extrabold text-navy uppercase tracking-widest mb-4">{t("myproj_title", lang)}</p>
      {error ? <p className="text-sm text-swiss-red mb-3">{error}</p> : null}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {projects.map((p) => (
          <div key={p.id} className="relative bg-navy/[0.03] ring-1 ring-navy/[0.08] rounded-xl p-4 overflow-hidden">
            <span className="absolute left-0 top-0 bottom-0 w-[4px]" style={{ background: p.status === "published" ? "#36BFFA" : "#B8C0CC" }}></span>
            <Link to={`/projects/${p.id}`} className="block min-w-0 mb-3">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="font-bold text-navy text-sm truncate hover:underline">{p.title}</p>
                {proposalCounts[p.id] > 0 ? (
                  <span className="shrink-0 bg-swiss-red text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                    {proposalCounts[p.id]} {proposalCounts[p.id] === 1 ? t("myproj_proposal_singular", lang) : t("myproj_proposal_plural", lang)}
                  </span>
                ) : null}
              </div>
              <p className="text-xs mt-1">
                {p.status === "published" ? (
                  <span className="text-cyan font-bold">{t("myproj_live", lang)}</span>
                ) : (
                  <span className="text-slate font-bold">{t("myproj_closed", lang)}</span>
                )}
              </p>
            </Link>
            <button
              type="button"
              onClick={() => handleToggle(p)}
              disabled={togglingId === p.id}
              className={
                "w-full text-xs font-bold px-3.5 py-2 rounded-full transition-colors disabled:opacity-50 " +
                (p.status === "published" ? "bg-navy/[0.08] text-navy hover:bg-navy/[0.14]" : "bg-cyan/15 text-[#0C447C] hover:bg-cyan/25")
              }
            >
              {togglingId === p.id ? "..." : p.status === "published" ? t("myproj_close_btn", lang) : t("myproj_reopen_btn", lang)}
            </button>
          </div>
        ))}
      </div>
      </div>
    </div>
  );
}

function MyRequests() {
  const navigate = useNavigate();
  const lang = useLanguage();
  const STATUS_STYLES = getStatusStyles(lang);
  const [leads, setLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revealingId, setRevealingId] = useState(null);
  const [revealError, setRevealError] = useState("");
  const [hidingId, setHidingId] = useState(null);
  const [showHidden, setShowHidden] = useState(false);
  const auth = getClientAuthState();

  useEffect(() => {
    if (!auth.isLoggedIn) {
      navigate("/client-login");
      return;
    }
    getMyClientLeads(auth.token)
      .then((data) => {
        setLeads(data);
        setLoading(false);
        markLeadsSeen(data);
      })
      .catch(() => {
        setError(t("myreq_load_error", lang));
        setLoading(false);
      });
  }, []);

  async function handleReveal(e, leadId) {
    e.preventDefault();
    e.stopPropagation();
    setRevealError("");
    setRevealingId(leadId);
    try {
      await revealLeadContact(auth.token, leadId);
      setLeads((prev) => prev.map((l) => (l.id === leadId ? { ...l, contact_revealed: true } : l)));
    } catch (err) {
      setRevealError(err.message || t("myreq_share_error", lang));
    } finally {
      setRevealingId(null);
    }
  }

  async function handleToggleHidden(e, leadId, nextHidden) {
    e.preventDefault();
    e.stopPropagation();
    setHidingId(leadId);
    try {
      await setLeadHidden(auth.token, leadId, nextHidden);
      setLeads((prev) => prev.map((l) => (l.id === leadId ? { ...l, client_hidden: nextHidden } : l)));
    } catch (err) {
      setRevealError(err.message || t("myreq_update_error", lang));
    } finally {
      setHidingId(null);
    }
  }

  const visibleLeads = leads.filter((l) => showHidden || !l.client_hidden);
  const hiddenCount = leads.filter((l) => l.client_hidden).length;

  return (
    <div>
      <section className="bg-gradient-to-b from-navy to-navy-surface px-4 sm:px-6 lg:px-8 pt-16 pb-20">
        <div className="max-w-7xl mx-auto text-center">
          <p className="text-cyan text-xs font-semibold tracking-widest uppercase mb-3">{t("myreq_eyebrow", lang)}</p>
          <h1 className="text-3xl font-semibold text-warm-white mb-2">{t("myreq_title", lang)}</h1>
          <p className="text-sm" style={{ color: "#c3cad3" }}>
            {t("myreq_subtitle", lang)}
          </p>
        </div>
      </section>

      <section className="bg-gray-50" style={dotBg}>
        <main className="max-w-7xl mx-auto py-16 px-4 sm:px-6 lg:px-8 -mt-10 relative z-10">
          <MyProjectsSection token={auth.token} lang={lang} />
          <ProposalReviewCard leads={leads} lang={lang} />

          {loading && <p className="text-slate text-sm text-center">{t("myreq_loading", lang)}</p>}
          {error && <p className="text-swiss-red text-sm text-center">{error}</p>}

          {!loading && !error && leads.length === 0 ? (
            <div className="bg-white rounded-2xl shadow-[0_25px_60px_-25px_rgba(8,21,37,0.3)] ring-1 ring-black/5 text-center py-16 px-6">
              <p className="text-navy font-semibold mb-1">{t("myreq_empty_title", lang)}</p>
              <p className="text-slate text-sm mb-6">
                {t("myreq_empty_body", lang)}
              </p>
              <Link
                to="/agencies"
                className="inline-block bg-swiss-red text-white text-sm font-semibold px-5 py-2.5 rounded-full transition-all duration-200 hover:brightness-110"
              >
                {t("browse_agencies_btn", lang)}
              </Link>
            </div>
          ) : (
            <>
              {hiddenCount > 0 ? (
                <div className="flex justify-end mb-4">
                  <button
                    type="button"
                    onClick={() => setShowHidden((v) => !v)}
                    className="text-xs font-bold text-slate hover:text-navy"
                  >
                    {showHidden
                      ? t("myreq_hide_again", lang)
                      : `${t("myreq_show_hidden", lang)} ${hiddenCount} ${hiddenCount === 1 ? t("myreq_hidden_request_singular", lang) : t("myreq_hidden_request_plural", lang)} \u2193`}
                  </button>
                </div>
              ) : null}
              <div className="grid gap-5 md:grid-cols-2">
                {revealError ? <p className="text-swiss-red text-sm text-center md:col-span-2">{revealError}</p> : null}
                {visibleLeads.map((lead) => {
                  const statusInfo = STATUS_STYLES[lead.status] || STATUS_STYLES.new;
                  const categoryColor = getCategoryColor(lead.matched_category);
                  return (
                    <div
                      key={lead.id}
                      className={
                        "block bg-white rounded-2xl shadow-[0_10px_28px_-16px_rgba(11,31,58,0.25)] ring-1 ring-black/5 p-5 hover:shadow-[0_18px_36px_-16px_rgba(11,31,58,0.35)] hover:-translate-y-0.5 transition-all duration-200 " +
                        (lead.client_hidden ? "opacity-50" : "")
                      }
                    >
                      <Link to={"/agencies/" + lead.agency_id} className="block">
                        <div className="flex items-start justify-between gap-3 mb-2">
                          <p className="font-bold text-navy text-[15px]">{lead.agency_name}</p>
                          <span className={"text-[11px] font-bold px-2.5 py-1 rounded-full whitespace-nowrap " + statusInfo.className}>
                            {statusInfo.label}
                          </span>
                        </div>
                        {lead.matched_category ? (
                          <span
                            className="inline-block text-[11px] font-semibold px-2.5 py-1 rounded-full mb-2"
                            style={{ color: categoryColor, backgroundColor: categoryColor + "1A" }}
                          >
                            {lead.matched_category}
                          </span>
                        ) : null}
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate">
                          {lead.budget_range ? <span>{t("myreq_budget_label", lang)} {lead.budget_range}</span> : null}
                          {lead.timeline ? <span>{t("myreq_timeline_label", lang)} {lead.timeline}</span> : null}
                        </div>
                      </Link>

                      {lead.is_multi_request ? (
                        <div className="flex items-center justify-between gap-3 mt-3 pt-3 border-t border-gray-100">
                          {lead.contact_revealed ? (
                            <span className="text-xs font-semibold text-cyan">{t("myreq_contact_shared", lang)}</span>
                          ) : (
                            <>
                              <span className="text-xs text-slate">{t("myreq_contact_hidden", lang)}</span>
                              <button
                                onClick={(e) => handleReveal(e, lead.id)}
                                disabled={revealingId === lead.id}
                                className="text-xs font-semibold text-white bg-swiss-red px-3.5 py-1.5 rounded-full transition-all hover:brightness-110 disabled:opacity-50 shrink-0"
                              >
                                {revealingId === lead.id ? t("myreq_sharing", lang) : t("myreq_share_contact", lang)}
                              </button>
                            </>
                          )}
                        </div>
                      ) : null}

                      <div className="mt-3 pt-3 border-t border-gray-100 flex justify-end">
                        <button
                          onClick={(e) => handleToggleHidden(e, lead.id, !lead.client_hidden)}
                          disabled={hidingId === lead.id}
                          className="text-xs font-semibold text-slate hover:text-swiss-red disabled:opacity-50"
                        >
                          {hidingId === lead.id ? "..." : lead.client_hidden ? t("myreq_unhide", lang) : t("myreq_hide_this", lang)}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </main>
      </section>
    </div>
  );
}

export default MyRequests;