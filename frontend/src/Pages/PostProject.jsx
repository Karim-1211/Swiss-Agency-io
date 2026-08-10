import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import {
  extractProjectFromFile,
  publishProject,
  loginClient,
  signupClient,
} from "../api";
import { CANTON_NAMES, CATEGORY_COLORS, getClientAuthState, notifyClientAuthChanged } from "../agencyUtils";
import GuidedProjectBuilder from "../GuidedProjectBuilder";
import InfoPageHero from "../InfoPageHero";
import { t, useLanguage } from "../i18n";

const dotBg = {
  backgroundImage: "radial-gradient(#c8cdd4 1px, transparent 1px)",
  backgroundSize: "22px 22px",
};

const API_ORIGIN = (import.meta.env.VITE_API_URL || "http://localhost:8001").replace(/\/$/, "");

// Same 5 buckets matching.py's BUDGET_BOUNDS uses - the AI extraction
// snaps to one of these exactly, so this dropdown never offers a value
// the matching engine wouldn't recognize.
const BUDGET_RANGES = ["Under CHF 500", "CHF 500-1,000", "CHF 1,000-2,500", "CHF 2,500-5,000", "CHF 5,000+"];
const CATEGORIES = Object.keys(CATEGORY_COLORS);
const CANTON_OPTIONS = Object.entries(CANTON_NAMES).sort((a, b) => a[1].localeCompare(b[1]));

const EMPTY_DRAFT = {
  title: "", category: "", business_type: "", challenge: "", goals: "",
  deliverables: [], budget_range: "", timeline: "", canton: "", languages: "",
  additional_notes: "",
};

export default function PostProject() {
  const lang = useLanguage();
  const navigate = useNavigate();
  const [phase, setPhase] = useState("start"); // start | building | review | publishing | done
  const [inputMode, setInputMode] = useState("guided"); // guided | upload
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [attachment, setAttachment] = useState(null);
  const [missingFields, setMissingFields] = useState([]);
  const [deliverableInput, setDeliverableInput] = useState("");
  const [error, setError] = useState("");
  const [publishedProject, setPublishedProject] = useState(null);

  // Auth gate shown inline at Publish time, not before - the drafting
  // experience works fully without an account, matching "let them see it
  // work before asking them to sign up."
  const [authMode, setAuthMode] = useState("login"); // login | signup
  const [authForm, setAuthForm] = useState({ name: "", email: "", phone: "", password: "" });
  const [authError, setAuthError] = useState("");
  const [authSubmitting, setAuthSubmitting] = useState(false);
  // getClientAuthState() only checks whether a token is PRESENT, not
  // whether it's still valid - a stale/expired one (from an earlier
  // session, never actually cleared) would otherwise sail past the
  // logged-in check and only fail once it hits the server, leaving the
  // person stuck on a generic error with no obvious next step. This
  // forces the sign-in panel back open specifically when that happens.
  const [forceReauth, setForceReauth] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const clientAuth = getClientAuthState();

  function applyExtraction(result) {
    setDraft({
      title: result.title || "",
      category: result.category || "",
      business_type: result.business_type || "",
      challenge: result.challenge || "",
      goals: result.goals || "",
      deliverables: result.deliverables || [],
      budget_range: result.budget_range || "",
      timeline: result.timeline || "",
      canton: result.canton || "",
      languages: result.languages || "",
      additional_notes: result.additional_notes || "",
    });
    setMissingFields(result.missing_fields || []);
    if (result.attached_file) setAttachment(result.attached_file);
    setPhase("review");
  }

  // The guided builder computes its own missing-field state internally
  // for the "does this sound right" flow, but the review screen's
  // checklist should reflect the shared, deterministic check too -
  // recomputed the same way as the upload/manual-edit paths. If a file
  // was attached at the end of the conversation, it arrives here too, so
  // it shows up on the review screen exactly like the upload-only path.
  function applyGuidedResult(result, attachedFile) {
    setDraft(result);
    setMissingFields(recomputeMissing(result));
    if (attachedFile) setAttachment(attachedFile);
    setPhase("review");
  }

  async function handleBuildFromFile(file) {
    if (!file) return;
    setError("");
    setPhase("building");
    try {
      const result = await extractProjectFromFile(file);
      applyExtraction(result);
    } catch (err) {
      setError(err.message || t("pp_err_read_file", lang));
      setPhase("start");
    }
  }

  // Re-runs the same deterministic check the backend re-runs at publish
  // time - this is what lights up the checklist live as the client edits,
  // not an AI opinion re-evaluating itself.
  function recomputeMissing(nextDraft) {
    const required = [
      ["title", t("pp_missing_title", lang)],
      ["category", t("pp_missing_category", lang)],
      ["challenge", t("pp_missing_challenge", lang)],
      ["budget_range", t("pp_missing_budget", lang)],
      ["timeline", t("pp_missing_timeline", lang)],
    ];
    return required.filter(([key]) => !String(nextDraft[key] || "").trim()).map(([, label]) => label);
  }

  function updateField(key, value) {
    const next = { ...draft, [key]: value };
    setDraft(next);
    setMissingFields(recomputeMissing(next));
  }

  function addDeliverable() {
    const v = deliverableInput.trim();
    if (!v) return;
    updateField("deliverables", [...draft.deliverables, v]);
    setDeliverableInput("");
  }

  function removeDeliverable(i) {
    updateField("deliverables", draft.deliverables.filter((_, idx) => idx !== i));
  }

  async function doPublish(token) {
    setPhase("publishing");
    setError("");
    try {
      const payload = {
        ...draft,
        attachments: attachment ? [{ url: attachment.url, filename: attachment.filename, is_pdf: attachment.is_pdf, thumbnail_url: attachment.thumbnail_url, extracted_text: attachment.extracted_text || null }] : [],
      };
      const created = await publishProject(token, payload);
      setPublishedProject(created);
      setPhase("done");
    } catch (err) {
      const message = err.message || t("pp_err_publish", lang);
      if (/token|unauthorized/i.test(message)) {
        // A stale session, not a real problem with the project itself -
        // clear it and drop back to the sign-in panel with a clear
        // explanation, rather than leaving a confusing error with no path
        // forward. The draft above is untouched either way.
        localStorage.removeItem("client_access_token");
        localStorage.removeItem("client_name");
        localStorage.removeItem("client_id");
        notifyClientAuthChanged();
        setForceReauth(true);
        setError(t("pp_err_session_expired", lang));
      } else {
        setError(message);
      }
      setPhase("review");
    }
  }

  function handlePublishClick() {
    const missing = recomputeMissing(draft);
    setMissingFields(missing);
    if (missing.length > 0) {
      setError(t("pp_err_missing_fields", lang));
      return;
    }
    setError("");
    if (clientAuth.isLoggedIn && !forceReauth) {
      doPublish(clientAuth.token);
    }
    // If not logged in, the inline auth panel below handles it - nothing
    // to do here, the panel is already visible whenever !isLoggedIn.
  }

  async function handleAuthSubmit(e) {
    e.preventDefault();
    setAuthError("");
    setAuthSubmitting(true);
    try {
      let loginData;
      if (authMode === "signup") {
        if (authForm.password.length < 6) {
          setAuthError(t("pp_err_password_min", lang));
          setAuthSubmitting(false);
          return;
        }
        await signupClient(authForm);
        loginData = await loginClient(authForm.email, authForm.password);
      } else {
        loginData = await loginClient(authForm.email, authForm.password);
      }
      if (!loginData.success) {
        setAuthError(loginData.message || t("pp_err_signin_failed", lang));
        setAuthSubmitting(false);
        return;
      }
      localStorage.setItem("client_access_token", loginData.access_token);
      localStorage.setItem("client_name", loginData.name);
      localStorage.setItem("client_id", String(loginData.client_id));
      notifyClientAuthChanged();
      await doPublish(loginData.access_token);
    } catch (err) {
      setAuthError(err.message || t("pp_err_generic", lang));
    } finally {
      setAuthSubmitting(false);
    }
  }

  const inputClass = "w-full rounded-xl border border-navy/10 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-cyan/40";
  const labelClass = "text-xs font-semibold text-slate mb-1.5 block";

  if (phase === "done" && publishedProject) {
    return (
      <div className="max-w-2xl mx-auto px-6 py-20 text-center">
        <div className="w-16 h-16 rounded-full bg-cyan/10 flex items-center justify-center mx-auto mb-5">
          <svg viewBox="0 0 24 24" fill="none" className="w-8 h-8 text-cyan"><path d="M20 6L9 17l-5-5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </div>
        <h1 className="text-2xl font-bold text-navy mb-2">{t("pp_done_title", lang)}</h1>
        <p className="text-slate mb-8">{t("pp_done_body", lang)} "{publishedProject.title}" {t("pp_done_body_end", lang)}</p>
        <div className="flex items-center justify-center gap-3">
          <Link to={`/projects/${publishedProject.id}`} className="bg-swiss-red hover:bg-swiss-red-hover text-white text-sm font-semibold px-6 py-3 rounded-full transition-colors">
            {t("pp_view_project", lang)}
          </Link>
          <Link to="/my-requests" className="bg-navy/[0.06] hover:bg-navy/10 text-navy text-sm font-semibold px-6 py-3 rounded-full transition-colors">
            {t("pp_my_requests", lang)}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div>
      <InfoPageHero
        eyebrow={t("pp_hero_eyebrow", lang)}
        title={t("pp_hero_title", lang)}
        subtitle={t("pp_hero_subtitle", lang)}
      />

      <section className="bg-gray-50" style={dotBg}>
        <main className="max-w-3xl mx-auto py-14 px-6">
          <div className="flex items-center justify-center gap-3 mb-8 flex-wrap">
            <Link
              to="/projects"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-cyan bg-cyan/10 hover:bg-cyan/[0.18] ring-1 ring-cyan/25 px-4 py-2 rounded-full transition-colors"
            >
              {t("pp_browse_others", lang)}
            </Link>
            <Link
              to="/ai-advisor"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#7A5E15] bg-gold/[0.14] hover:bg-gold/[0.22] ring-1 ring-gold/30 px-4 py-2 rounded-full transition-colors"
            >
              {t("pp_try_advisor", lang)}
            </Link>
          </div>

      {phase === "start" ? (
        <div>
          <div className="flex gap-2 mb-5 justify-center">
            <button
              type="button"
              onClick={() => setInputMode("guided")}
              className={"px-4 py-2 rounded-full text-sm font-semibold transition-colors " + (inputMode === "guided" ? "bg-navy text-white" : "bg-navy/[0.06] text-navy hover:bg-navy/10")}
            >
              {t("pp_build_with_ai", lang)}
            </button>
            <button
              type="button"
              onClick={() => setInputMode("upload")}
              className={"px-4 py-2 rounded-full text-sm font-semibold transition-colors " + (inputMode === "upload" ? "bg-navy text-white" : "bg-navy/[0.06] text-navy hover:bg-navy/10")}
            >
              {t("pp_build_from_doc", lang)}
            </button>
          </div>

          {inputMode === "guided" ? (
            <GuidedProjectBuilder onComplete={applyGuidedResult} onError={setError} />
          ) : (
            <div className="bg-white rounded-2xl shadow-[0_20px_45px_-25px_rgba(8,21,37,0.3)] ring-1 ring-black/5 p-6">
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(true);
                }}
                onDragLeave={() => setIsDraggingFile(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(false);
                  handleBuildFromFile(e.dataTransfer.files?.[0]);
                }}
                className={
                  "flex flex-col items-center justify-center gap-2 border-2 border-dashed rounded-xl px-6 py-12 cursor-pointer transition-colors " +
                  (isDraggingFile ? "border-swiss-red bg-swiss-red/5" : "border-gray-200 hover:border-cyan")
                }
              >
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,application/pdf,.docx"
                  hidden
                  onChange={(e) => handleBuildFromFile(e.target.files?.[0])}
                />
                <svg viewBox="0 0 24 24" fill="none" className="w-8 h-8 text-cyan">
                  <path d="M12 16V4M12 4L7 9M12 4l5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span className="text-sm font-semibold text-navy">{t("pp_drop_file", lang)}</span>
                <span className="text-xs text-slate">{t("pp_drop_file_hint", lang)}</span>
              </label>
            </div>
          )}
          {error ? <p className="text-sm text-swiss-red mt-4 text-center">{error}</p> : null}
        </div>
      ) : null}


      {phase === "building" ? (
        <div className="text-center py-20">
          <div className="w-10 h-10 border-4 border-cyan/20 border-t-cyan rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-slate font-semibold">{t("pp_building", lang)}</p>
        </div>
      ) : null}

      {phase === "review" || phase === "publishing" ? (
        <div>
          <div className="bg-white rounded-2xl shadow-[0_20px_45px_-25px_rgba(8,21,37,0.3)] ring-1 ring-black/5 p-6 mb-5">
            <p className="text-xs font-bold text-navy uppercase tracking-widest mb-4">{t("pp_review_title", lang)}</p>

            <label className={labelClass}>{t("pp_label_title", lang)}</label>
            <input value={draft.title} onChange={(e) => updateField("title", e.target.value)} className={inputClass + " mb-4"} />

            <div className="grid grid-cols-2 gap-4 mb-4">
              <div>
                <label className={labelClass}>{t("pp_label_category", lang)}</label>
                <select value={draft.category} onChange={(e) => updateField("category", e.target.value)} className={inputClass}>
                  <option value="">{t("pp_select_placeholder", lang)}</option>
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className={labelClass}>{t("pp_label_business_type", lang)}</label>
                <input value={draft.business_type} onChange={(e) => updateField("business_type", e.target.value)} placeholder={t("pp_placeholder_business_type", lang)} className={inputClass} />
              </div>
            </div>

            <label className={labelClass}>{t("pp_label_challenge", lang)}</label>
            <textarea value={draft.challenge} onChange={(e) => updateField("challenge", e.target.value)} rows={4} className={inputClass + " mb-4 resize-none"} />

            <label className={labelClass}>{t("pp_label_goals", lang)}</label>
            <textarea value={draft.goals} onChange={(e) => updateField("goals", e.target.value)} rows={2} className={inputClass + " mb-4 resize-none"} />

            <label className={labelClass}>{t("pp_label_deliverables", lang)}</label>
            <div className="flex flex-wrap gap-2 mb-2">
              {draft.deliverables.map((d, i) => (
                <span key={i} className="inline-flex items-center gap-1.5 bg-navy/[0.06] text-navy text-xs font-semibold px-3 py-1.5 rounded-full">
                  {d}
                  <button type="button" onClick={() => removeDeliverable(i)} className="text-navy/40 hover:text-swiss-red">&#10005;</button>
                </span>
              ))}
            </div>
            <div className="flex gap-2 mb-4">
              <input
                value={deliverableInput}
                onChange={(e) => setDeliverableInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addDeliverable(); } }}
                placeholder={t("pp_placeholder_deliverable", lang)}
                className={inputClass}
              />
              <button type="button" onClick={addDeliverable} className="bg-navy/[0.06] hover:bg-navy/10 text-navy text-sm font-semibold px-4 rounded-xl transition-colors shrink-0">{t("pp_add_btn", lang)}</button>
            </div>

            <div className="grid grid-cols-2 gap-4 mb-4">
              <div>
                <label className={labelClass}>{t("pp_label_budget", lang)}</label>
                <select value={draft.budget_range} onChange={(e) => updateField("budget_range", e.target.value)} className={inputClass}>
                  <option value="">{t("pp_select_placeholder", lang)}</option>
                  {BUDGET_RANGES.map((b) => <option key={b} value={b}>{b}</option>)}
                </select>
              </div>
              <div>
                <label className={labelClass}>{t("pp_label_timeline", lang)}</label>
                <input value={draft.timeline} onChange={(e) => updateField("timeline", e.target.value)} placeholder={t("pp_placeholder_timeline", lang)} className={inputClass} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 mb-4">
              <div>
                <label className={labelClass}>{t("pp_label_canton", lang)}</label>
                <select value={draft.canton} onChange={(e) => updateField("canton", e.target.value)} className={inputClass}>
                  <option value="">{t("pp_canton_any", lang)}</option>
                  {CANTON_OPTIONS.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
                </select>
              </div>
              <div>
                <label className={labelClass}>{t("pp_label_languages", lang)}</label>
                <input value={draft.languages} onChange={(e) => updateField("languages", e.target.value)} placeholder={t("pp_placeholder_languages", lang)} className={inputClass} />
              </div>
            </div>

            <label className={labelClass}>{t("pp_label_notes", lang)}</label>
            <textarea value={draft.additional_notes} onChange={(e) => updateField("additional_notes", e.target.value)} rows={2} className={inputClass + " resize-none"} />

            {attachment ? (
              <div className="mt-4 flex items-center gap-2 bg-navy/[0.03] rounded-xl px-3 py-2">
                {attachment.is_pdf && attachment.thumbnail_url ? (
                  <img src={API_ORIGIN + attachment.thumbnail_url} alt="" className="w-10 h-10 rounded object-cover" />
                ) : (
                  <span className="w-10 h-10 rounded bg-navy/[0.06] flex items-center justify-center text-[10px] font-bold text-slate">{attachment.is_pdf ? "PDF" : "FILE"}</span>
                )}
                <span className="text-xs font-semibold text-slate">{t("pp_attached", lang)}</span>
              </div>
            ) : null}
          </div>

          {missingFields.length > 0 ? (
            <div className="bg-gold/[0.16] ring-1 ring-gold/50 rounded-xl p-4 mb-5 shadow-[0_4px_16px_-8px_rgba(184,145,47,0.35)]">
              <p className="text-sm font-bold text-navy mb-1.5">{t("pp_missing_intro", lang)}</p>
              <ul className="text-sm text-navy/80 list-disc list-inside">
                {missingFields.map((f) => <li key={f}>{f}</li>)}
              </ul>
            </div>
          ) : (
            <div className="flex items-center gap-2 bg-cyan/[0.14] ring-1 ring-cyan/40 rounded-xl p-4 mb-5 shadow-[0_4px_16px_-8px_rgba(54,191,250,0.35)]">
              <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4 text-cyan shrink-0"><path d="M20 6L9 17l-5-5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
              <p className="text-sm font-bold text-navy">{t("pp_ready_to_publish", lang)}</p>
            </div>
          )}

          {error ? <p className="text-sm text-swiss-red mb-4">{error}</p> : null}

          {!clientAuth.isLoggedIn || forceReauth ? (
            <div className="bg-white rounded-2xl shadow-[0_20px_45px_-25px_rgba(8,21,37,0.3)] ring-1 ring-black/5 p-6 mb-5">
              <p className="text-sm font-semibold text-navy mb-1">{t("pp_almost_there", lang)}</p>
              <p className="text-xs text-slate mb-4">{t("pp_almost_there_body", lang)}</p>
              <div className="flex gap-2 mb-4">
                <button type="button" onClick={() => setAuthMode("login")} className={"px-3 py-1.5 rounded-full text-xs font-semibold transition-colors " + (authMode === "login" ? "bg-navy text-white" : "bg-navy/[0.06] text-navy")}>{t("pp_have_account", lang)}</button>
                <button type="button" onClick={() => setAuthMode("signup")} className={"px-3 py-1.5 rounded-full text-xs font-semibold transition-colors " + (authMode === "signup" ? "bg-navy text-white" : "bg-navy/[0.06] text-navy")}>{t("pp_new_here", lang)}</button>
              </div>
              <form onSubmit={handleAuthSubmit} className="space-y-3">
                {authMode === "signup" ? (
                  <input required placeholder={t("pp_placeholder_fullname", lang)} value={authForm.name} onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })} className={inputClass} />
                ) : null}
                <input required type="email" placeholder={t("pp_placeholder_email", lang)} value={authForm.email} onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })} className={inputClass} />
                {authMode === "signup" ? (
                  <input placeholder={t("pp_placeholder_phone", lang)} value={authForm.phone} onChange={(e) => setAuthForm({ ...authForm, phone: e.target.value })} className={inputClass} />
                ) : null}
                <input required type="password" placeholder={t("pp_placeholder_password", lang)} value={authForm.password} onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })} className={inputClass} />
                {authError ? <p className="text-xs text-swiss-red">{authError}</p> : null}
                <button type="submit" disabled={authSubmitting} className="w-full text-white text-sm font-bold py-3 rounded-full transition-all duration-200 hover:-translate-y-0.5 disabled:opacity-50 shadow-[0_12px_28px_-10px_rgba(227,38,54,0.55)]" style={{ background: "linear-gradient(135deg, #E94057, #C8102E)" }}>
                  {authSubmitting ? t("pp_publishing", lang) : authMode === "signup" ? t("pp_create_and_publish", lang) : t("pp_signin_and_publish", lang)}
                </button>
              </form>
            </div>
          ) : (
            <button
              type="button"
              onClick={handlePublishClick}
              disabled={phase === "publishing"}
              className="w-full text-white text-base font-extrabold py-3.5 rounded-full transition-all duration-200 hover:-translate-y-0.5 disabled:opacity-50 shadow-[0_16px_32px_-12px_rgba(227,38,54,0.6)]"
              style={{ background: "linear-gradient(135deg, #E94057, #C8102E)" }}
            >
              {phase === "publishing" ? t("pp_publishing", lang) : t("pp_publish_project", lang)}
            </button>
          )}
        </div>
      ) : null}
        </main>
      </section>
    </div>
  );
}