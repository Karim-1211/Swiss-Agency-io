import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getQuizQuestions, submitQuiz, createLead } from "./api";
import { CANTON_NAMES, getClientAuthState } from "./agencyUtils";
import { t, useLanguage } from "./i18n";

const BUDGET_RANGES = [
  "Under CHF 500/mo",
  "CHF 500 - 1,500/mo",
  "CHF 1,500 - 5,000/mo",
  "CHF 5,000+/mo",
];

const TIMELINES = ["ASAP", "Within 1 month", "1-3 months", "Just exploring"];

function getContractPreferences(lang) {
  return [
    { value: "monthly", label: t("q_contract_monthly", lang) },
    { value: "one-time", label: t("q_contract_onetime", lang) },
    { value: "no-preference", label: t("q_contract_none", lang) },
  ];
}

const CANTON_OPTIONS = Object.entries(CANTON_NAMES).sort((a, b) => a[1].localeCompare(b[1]));

function Quiz() {
  const lang = useLanguage();
  const CONTRACT_PREFERENCES = getContractPreferences(lang);
  const [questions, setQuestions] = useState([]);
  const [currentStep, setCurrentStep] = useState(0);
  const [selectedOptionIds, setSelectedOptionIds] = useState([]);
  const [details, setDetails] = useState({ canton: "", budget_range: "", business_type: "", timeline: "", contract_preference: "" });
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [contact, setContact] = useState({ contactName: "", businessName: "", website: "", email: "", phone: "" });
  const [selectedAgencyIds, setSelectedAgencyIds] = useState([]);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [sendError, setSendError] = useState("");

  useEffect(() => {
    getQuizQuestions().then((data) => {
      setQuestions(data);
      setLoading(false);
    });
  }, []);

  function selectOption(optionId) {
    const updated = [...selectedOptionIds];
    updated[currentStep] = optionId;
    setSelectedOptionIds(updated);
  }

  function updateDetail(field, value) {
    setDetails((d) => ({ ...d, [field]: value }));
  }

  async function goNext() {
    if (currentStep < questions.length) {
      setCurrentStep(currentStep + 1);
      return;
    }
    // Past the last question and the details step - submit.
    setSubmitting(true);
    try {
      const data = await submitQuiz(selectedOptionIds, details);
      setResult(data);
      setSelectedAgencyIds(data.matching_agencies.map((a) => a.id));
    } finally {
      setSubmitting(false);
    }
  }

  function goBack() {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  }

  function restart() {
    setCurrentStep(0);
    setSelectedOptionIds([]);
    setDetails({ canton: "", budget_range: "", business_type: "", timeline: "" });
    setResult(null);
    setContact({ contactName: "", businessName: "", website: "", email: "", phone: "" });
    setSelectedAgencyIds([]);
    setSent(false);
    setSendError("");
  }

  function toggleAgency(id) {
    setSelectedAgencyIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function buildAnswersSummary() {
    return questions
      .map((q, i) => {
        const opt = q.options.find((o) => o.id === selectedOptionIds[i]);
        return opt ? opt.text : null;
      })
      .filter(Boolean)
      .join("; ");
  }

  async function handleSendRequest(e) {
    e.preventDefault();
    if (!contact.contactName.trim() || !contact.businessName.trim() || !contact.email.trim()) {
      setSendError(t("q_err_name_email", lang));
      return;
    }
    if (selectedAgencyIds.length === 0) {
      setSendError(t("q_err_select_agency", lang));
      return;
    }
    setSending(true);
    setSendError("");
    try {
      await Promise.all(
        selectedAgencyIds.map((agencyId) =>
          createLead({
            contact_name: contact.contactName.trim(),
            business_name: contact.businessName.trim(),
            company_website: contact.website.trim() || null,
            contact_email: contact.email.trim(),
            phone: contact.phone.trim() || null,
            matched_category: result.recommended_category,
            budget_range: details.budget_range || null,
            business_type: details.business_type || null,
            timeline: details.timeline || null,
            contract_preference: details.contract_preference || null,
            quiz_answers_summary: buildAnswersSummary(),
            agency_id: agencyId,
          })
        )
      );
      setSent(true);
    } catch (err) {
      setSendError(err.message || t("q_err_send_failed", lang));
    } finally {
      setSending(false);
    }
  }

  if (loading) {
    return <p className="text-slate text-center py-12">{t("q_loading", lang)}</p>;
  }

  if (result) {
    return (
      <div className="max-w-xl mx-auto py-12 px-6">
        <p className="text-xs font-semibold text-swiss-red uppercase tracking-widest mb-2">
          {t("q_your_recommendation", lang)}
        </p>
        <h2 className="text-2xl font-semibold text-navy mb-6">
          {t("q_you_need", lang)} {result.recommended_category}
        </h2>

        {result.matching_agencies.length === 0 && (
          <p className="text-slate mb-6">
            {t("cw_no_agencies", lang)}{details.canton ? " " + t("q_no_agencies_canton", lang) : ""} {t("q_no_agencies_suffix", lang)}
          </p>
        )}

        {result.matching_agencies.length > 0 ? (
          <>
            <p className="text-sm text-slate mb-3">
              {t("q_select_agencies", lang)}
            </p>
            <div className="space-y-3 mb-6">
              {result.matching_agencies.map((agency) => (
                <label
                  key={agency.id}
                  className={
                    "flex items-start gap-3 rounded-xl p-4 cursor-pointer transition-all " +
                    (selectedAgencyIds.includes(agency.id)
                      ? "bg-red-50 ring-2 ring-swiss-red"
                      : "bg-gray-50 hover:bg-gray-100")
                  }
                >
                  <input
                    type="checkbox"
                    checked={selectedAgencyIds.includes(agency.id)}
                    onChange={() => toggleAgency(agency.id)}
                    className="mt-1 accent-swiss-red"
                  />
                  <div>
                    <h3 className="text-base font-semibold text-navy">{agency.name}</h3>
                    <p className="text-slate text-sm">
                      {agency.city}, {agency.canton} - {agency.language}
                    </p>
                    {agency.website && (
                      <span className="text-sm font-medium mt-1 inline-block" style={{ color: "#E32636" }}>
                        {agency.website}
                      </span>
                    )}
                  </div>
                </label>
              ))}
            </div>

            {sent ? (
              <div className="space-y-3">
                <div className="bg-cyan/10 text-cyan text-sm font-medium rounded-xl px-4 py-3">
                  {t("q_sent_to", lang)} {selectedAgencyIds.length} {selectedAgencyIds.length === 1 ? t("q_sent_agency_singular", lang) : t("q_sent_agency_plural", lang)}. {t("q_sent_end", lang)}
                </div>
                {getClientAuthState().isLoggedIn ? (
                  <Link
                    to="/my-requests"
                    className="block bg-gray-50 rounded-xl px-4 py-3 text-sm font-semibold text-navy hover:bg-gray-100 transition-colors"
                  >
                    {t("q_track_requests", lang)}
                  </Link>
                ) : (
                  <div className="bg-gray-50 rounded-xl px-4 py-3">
                    <p className="text-sm font-semibold text-navy mb-1">{t("q_want_to_know", lang)}</p>
                    <p className="text-xs text-slate mb-3">
                      {t("q_create_account_body", lang)}
                    </p>
                    <Link
                      to="/client-signup"
                      className="inline-block bg-swiss-red text-white text-xs font-semibold px-4 py-2 rounded-full transition-all duration-200 hover:brightness-110"
                    >
                      {t("q_create_account_btn", lang)}
                    </Link>
                  </div>
                )}
              </div>
            ) : (
              <form onSubmit={handleSendRequest} className="bg-gray-50 rounded-xl p-5 space-y-3">
                <p className="text-sm font-semibold text-navy">{t("q_your_details", lang)}</p>
                <div className="grid sm:grid-cols-2 gap-3">
                  <input
                    value={contact.contactName}
                    onChange={(e) => setContact((c) => ({ ...c, contactName: e.target.value }))}
                    placeholder={t("ap_your_name", lang)}
                    className="rounded-lg border border-gray-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-gold"
                  />
                  <input
                    value={contact.businessName}
                    onChange={(e) => setContact((c) => ({ ...c, businessName: e.target.value }))}
                    placeholder={t("ap_company_name", lang)}
                    className="rounded-lg border border-gray-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-gold"
                  />
                  <input
                    type="email"
                    value={contact.email}
                    onChange={(e) => setContact((c) => ({ ...c, email: e.target.value }))}
                    placeholder={t("ap_email_placeholder", lang)}
                    className="rounded-lg border border-gray-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-gold"
                  />
                  <input
                    type="tel"
                    value={contact.phone}
                    onChange={(e) => setContact((c) => ({ ...c, phone: e.target.value }))}
                    placeholder={t("ap_phone_optional", lang)}
                    className="rounded-lg border border-gray-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-gold"
                  />
                  <input
                    value={contact.website}
                    onChange={(e) => setContact((c) => ({ ...c, website: e.target.value }))}
                    placeholder={t("q_company_website", lang)}
                    className="rounded-lg border border-gray-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-gold sm:col-span-2"
                  />
                </div>
                {sendError ? <p className="text-swiss-red text-sm">{sendError}</p> : null}
                <button
                  type="submit"
                  disabled={sending}
                  className="bg-swiss-red hover:bg-swiss-red-hover text-white text-sm font-semibold px-6 py-2.5 rounded-full transition disabled:opacity-50"
                >
                  {sending ? t("q_sending", lang) : t("q_send_request", lang)}
                </button>
              </form>
            )}
          </>
        ) : null}

        <button onClick={restart} className="mt-8 text-sm font-medium text-slate underline">
          {t("cw_start_over", lang)}
        </button>
      </div>
    );
  }

  const isDetailsStep = currentStep === questions.length;
  const totalSteps = questions.length + 1;
  const progress = ((currentStep + 1) / totalSteps) * 100;

  if (isDetailsStep) {
    return (
      <div className="max-w-xl mx-auto py-12 px-6">
        <div className="flex justify-between text-xs font-semibold text-slate mb-2">
          <span>{t("q_step_of", lang)} {currentStep + 1} {t("q_of", lang)} {totalSteps}</span>
        </div>
        <div className="h-1.5 bg-gray-100 rounded-full mb-8">
          <div className="h-1.5 bg-swiss-red rounded-full transition-all" style={{ width: `${progress}%` }}></div>
        </div>

        <h2 className="text-xl font-semibold text-navy mb-1">{t("q_last_details", lang)}</h2>
        <p className="text-slate text-sm mb-6">{t("q_last_details_body", lang)}</p>

        <div className="space-y-4 mb-8">
          <div>
            <label className="block text-xs font-bold text-navy uppercase tracking-widest mb-1.5">{t("q_canton", lang)}</label>
            <select
              value={details.canton}
              onChange={(e) => updateDetail("canton", e.target.value)}
              className="w-full rounded-xl border-2 border-gray-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-gold focus:border-gold"
            >
              <option value="">{t("q_any_canton", lang)}</option>
              {CANTON_OPTIONS.map(([code, name]) => (
                <option key={code} value={code}>{name} ({code})</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-navy uppercase tracking-widest mb-1.5">{t("q_monthly_budget", lang)}</label>
            <select
              value={details.budget_range}
              onChange={(e) => updateDetail("budget_range", e.target.value)}
              className="w-full rounded-xl border-2 border-gray-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-gold focus:border-gold"
            >
              <option value="">{t("q_prefer_not_say", lang)}</option>
              {BUDGET_RANGES.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-navy uppercase tracking-widest mb-1.5">{t("q_timeline", lang)}</label>
            <select
              value={details.timeline}
              onChange={(e) => updateDetail("timeline", e.target.value)}
              className="w-full rounded-xl border-2 border-gray-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-gold focus:border-gold"
            >
              <option value="">{t("q_not_sure_yet", lang)}</option>
              {TIMELINES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-navy uppercase tracking-widest mb-1.5">{t("q_looking_for", lang)}</label>
            <select
              value={details.contract_preference}
              onChange={(e) => updateDetail("contract_preference", e.target.value)}
              className="w-full rounded-xl border-2 border-gray-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-gold focus:border-gold"
            >
              <option value="">{t("q_not_sure_yet", lang)}</option>
              {CONTRACT_PREFERENCES.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-navy uppercase tracking-widest mb-1.5">{t("q_your_business", lang)}</label>
            <input
              value={details.business_type}
              onChange={(e) => updateDetail("business_type", e.target.value)}
              placeholder={t("q_business_placeholder", lang)}
              className="w-full rounded-xl border-2 border-gray-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-gold focus:border-gold"
            />
          </div>
        </div>

        <div className="flex justify-between items-center">
          <button onClick={goBack} className="text-sm font-medium text-slate">
            {t("q_back", lang)}
          </button>
          <button
            onClick={goNext}
            disabled={submitting}
            className="bg-swiss-red hover:bg-swiss-red-hover text-white text-sm font-semibold px-6 py-2.5 rounded-full transition disabled:opacity-50"
          >
            {submitting ? t("q_matching", lang) : t("q_see_results", lang)}
          </button>
        </div>
      </div>
    );
  }

  const question = questions[currentStep];

  return (
    <div className="max-w-xl mx-auto py-12 px-6">
      <div className="flex justify-between text-xs font-semibold text-slate mb-2">
        <span>{t("q_question_of", lang)} {currentStep + 1} {t("q_of", lang)} {totalSteps}</span>
      </div>
      <div className="h-1.5 bg-gray-100 rounded-full mb-8">
        <div
          className="h-1.5 bg-swiss-red rounded-full transition-all"
          style={{ width: `${progress}%` }}
        ></div>
      </div>

      <h2 className="text-xl font-semibold text-navy mb-6">{question.text}</h2>

      <div className="space-y-3">
        {question.options.map((option) => (
          <div
            key={option.id}
            onClick={() => selectOption(option.id)}
            className={`rounded-xl p-4 cursor-pointer transition-all ${
              selectedOptionIds[currentStep] === option.id
                ? "bg-red-50 shadow-md ring-2 ring-swiss-red text-navy font-medium"
                : "bg-gray-50 hover:bg-gray-100 hover:shadow-sm text-navy"
            }`}
          >
            {option.text}
          </div>
        ))}
      </div>

      <div className="flex justify-between items-center mt-8">
        <button
          onClick={goBack}
          disabled={currentStep === 0}
          className="text-sm font-medium text-slate disabled:opacity-30"
        >
          {t("q_back", lang)}
        </button>
        <button
          onClick={goNext}
          disabled={selectedOptionIds[currentStep] === undefined}
          className="bg-swiss-red hover:bg-swiss-red-hover text-white text-sm font-semibold px-6 py-2.5 rounded-full transition disabled:opacity-30"
        >
          {t("q_next", lang)}
        </button>
      </div>
    </div>
  );
}

export default Quiz;