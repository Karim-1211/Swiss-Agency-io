import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  getMyProfile,
  getMyAnalytics,
  getMyLeads,
  updateLeadStatus,
  createService,
  updateService,
  deleteService,
  updateMyProfile,
  extractAgencyContentFromScreenshot,
  uploadAgencyEvidence,
  selfCheckAgencyWebsite,
} from "../api";
import { getCategoryColor, CANTON_NAMES, notifyAuthChanged, getInitials, AVATAR_GRADIENTS, computeProfileCompleteness } from "../agencyUtils";
import AIProfileBuilder from "../AIProfileBuilder";
import { getHeroConfig, getServiceIcon } from "../agencyHero";
import { t, useLanguage } from "../i18n";

const CANTON_LIST = Object.entries(CANTON_NAMES).sort((a, b) => a[1].localeCompare(b[1]));

const INDUSTRY_OPTIONS = [
  "Hospitality", "Retail", "Healthcare", "Real Estate", "B2B SaaS",
  "E-commerce", "Finance", "Education", "Construction", "Legal",
  "Manufacturing", "Non-profit",
];

function getContractTypeOptions(lang) {
  return [
    { value: "monthly", label: t("dash_contract_monthly", lang) },
    { value: "one-time", label: t("dash_contract_onetime", lang) },
    { value: "project", label: t("dash_contract_project", lang) },
  ];
}

const SERVICE_CATEGORIES = [
  "Artificial Intelligence",
  "AI Automation",
  "AI Chatbot",
  "Appointment Automation",
  "Web Design",
  "Paid Ads",
  "SEO",
  "Social Media",
  "Email Marketing",
  "Lead Generation",
  "Content Marketing",
  "Branding & Design",
];

function getStatusTabs(lang) {
  return [
    { value: "all", label: t("dash_status_all", lang) },
    { value: "new", label: t("dash_status_new", lang) },
    { value: "in-discussion", label: t("dash_status_discussion", lang) },
    { value: "accepted", label: t("dash_status_accepted", lang) },
    { value: "declined", label: t("dash_status_declined", lang) },
  ];
}

function getStatusStyles(lang) {
  return {
    new: { label: t("dash_status_new", lang), className: "text-gold bg-gold/10" },
    "in-discussion": { label: t("dash_status_discussion", lang), className: "text-cyan bg-cyan/10" },
    accepted: { label: t("dash_status_accepted", lang), className: "text-white bg-emerald-500" },
    declined: { label: t("dash_status_declined", lang), className: "text-slate bg-gray-200" },
  };
}

// Backend runs on a fixed local port in dev - proposal_pdf_url comes back
// as a relative "/static/..." path, so it needs this prefix to be a real
// clickable link from the frontend's own origin.
const API_ORIGIN = "http://127.0.0.1:8001";

const inputClass =
  "w-full rounded-xl border-2 border-gray-200 bg-white px-3.5 py-2.5 text-sm text-navy focus:outline-none focus:ring-2 focus:ring-gold focus:border-gold transition-colors";
const labelClass = "block text-xs font-bold text-navy uppercase tracking-widest mb-1.5";

function CardShell({ children, className = "" }) {
  return (
    <div className={"bg-white rounded-2xl shadow-[0_25px_55px_-28px_rgba(8,21,37,0.3)] ring-1 ring-black/5 overflow-hidden " + className}>
      <div className="h-1.5" style={{ background: "linear-gradient(90deg, #E32636, #C8A45D, #36BFFA)" }}></div>
      <div className="p-6">{children}</div>
    </div>
  );
}


function DashboardHero({ agencyName, logoUrl, agencyId, services, analytics, onLogout, lang }) {
  const [logoFailed, setLogoFailed] = useState(false);
  const hero = getHeroConfig(services || []);
  const visibleServices = (services || []).filter((service) => service?.name).slice(0, 4);

  const stats = [
    [t("dash_profile_views", lang), analytics?.profile_views ?? 0],
    [t("dash_total_leads", lang), analytics?.total_leads ?? 0],
    [t("dash_new_leads", lang), analytics?.new_leads ?? 0],
    [
      t("dash_average_rating", lang),
      analytics?.average_rating > 0
        ? analytics.average_rating.toFixed(1)
        : t("new_badge", lang),
    ],
  ];

  return (
    <section
      className="relative overflow-hidden px-4 pb-24 pt-10 sm:px-6 lg:px-8"
      style={{ background: hero.background, boxShadow: "inset 0 -60px 80px -40px rgba(0,0,0,.5)" }}
    >
      <div
        className="absolute inset-x-0 top-0 h-[4px]"
        style={{
          background: `linear-gradient(90deg, ${hero.primary}, ${hero.secondary})`,
          boxShadow: `0 0 20px 2px ${hero.primary}99`,
        }}
      />
      <div
        className="absolute inset-0 opacity-[0.28]"
        style={{
          backgroundImage:
            "radial-gradient(rgba(255,255,255,.9) 1px, transparent 1px)",
          backgroundSize: "22px 22px",
        }}
      />
      <div
        className="absolute -right-16 -top-20 h-[340px] w-[340px] rounded-full blur-2xl"
        style={{ backgroundColor: hero.primary, opacity: 0.55 }}
      />
      <div
        className="absolute -bottom-28 left-[18%] h-[300px] w-[300px] rounded-full blur-2xl"
        style={{ backgroundColor: hero.secondary, opacity: 0.45 }}
      />
      <div
        className="absolute -bottom-12 right-[20%] h-[180px] w-[180px] rounded-full blur-2xl"
        style={{ backgroundColor: hero.primary, opacity: 0.3 }}
      />

      <div className="relative mx-auto max-w-7xl">
        <div className="flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <div
              className="inline-flex items-center gap-2 rounded-full px-3 py-1.5"
              style={{
                border: `1px solid ${hero.primary}8C`,
                backgroundColor: `${hero.primary}2E`,
                boxShadow: `0 8px 20px -6px ${hero.primary}80`,
              }}
            >
              <span
                className="flex h-6 w-6 items-center justify-center rounded-lg text-sm text-white"
                style={{ backgroundColor: `${hero.primary}66` }}
              >
                {hero.icon}
              </span>
              <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/90">
                {hero.label} {t("dash_dashboard_suffix", lang)}
              </span>
            </div>

            <div className="mt-4 flex items-center gap-4">
              <div
                className={
                  "flex h-[60px] w-[60px] shrink-0 items-center justify-center overflow-hidden rounded-2xl ring-2 ring-white/25 " +
                  (logoUrl && !logoFailed ? "bg-white" : "text-white text-lg font-bold")
                }
                style={{
                  boxShadow: "0 16px 32px -8px rgba(0,0,0,.5)",
                  ...(logoUrl && !logoFailed ? {} : { backgroundImage: AVATAR_GRADIENTS[(agencyId || 0) % AVATAR_GRADIENTS.length] }),
                }}
              >
                {logoUrl && !logoFailed ? (
                  <img
                    src={logoUrl}
                    alt=""
                    onError={() => setLogoFailed(true)}
                    className="h-full w-full object-contain p-2"
                  />
                ) : (
                  getInitials(agencyName)
                )}
              </div>

              <h1
                className="text-3xl font-semibold tracking-tight text-white sm:text-4xl"
                style={{ textShadow: "0 2px 16px rgba(0,0,0,.45)" }}
              >
                {t("dash_welcome", lang)} {agencyName}
              </h1>
            </div>

            <p
              className="mt-3 max-w-2xl text-sm leading-6 text-white/75 sm:text-base"
              style={{ textShadow: "0 1px 8px rgba(0,0,0,.3)" }}
            >
              {t("dash_manage_body", lang)}
            </p>

            {visibleServices.length ? (
              <div className="mt-5 flex flex-wrap gap-2">
                {visibleServices.map((service) => (
                  <span
                    key={`${service.id || service.name}-${service.category || ""}`}
                    className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.1] px-3 py-2 text-xs font-semibold text-white/85 backdrop-blur-xl"
                  >
                    <span aria-hidden="true">{getServiceIcon(service)}</span>
                    {service.name}
                  </span>
                ))}
              </div>
            ) : null}
          </div>

          <button
            onClick={onLogout}
            className="self-start rounded-full border border-white/18 bg-white/[0.1] px-4 py-2 text-sm font-medium text-white/85 backdrop-blur-xl transition hover:bg-white/20 hover:text-white lg:self-auto"
          >
            {t("dash_log_out", lang)}
          </button>
        </div>

        <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.map(([label, value], index) => (
            <div
              key={label}
              className="relative overflow-hidden rounded-2xl border border-white/20 bg-white/[0.13] py-4 pl-5 pr-4 text-white"
              style={{ boxShadow: "0 24px 48px -16px rgba(0,0,0,.45)" }}
            >
              <div
                className="absolute inset-y-0 left-0 w-1"
                style={{ background: `linear-gradient(180deg, ${hero.primary}, ${hero.secondary})` }}
              />
              <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-white/60">
                {label}
              </p>
              <p
                className="mt-2 text-2xl font-bold"
                style={{
                  color:
                    index === 2
                      ? "#ff8b96"
                      : index === 3
                        ? "#e6c982"
                        : "#ffffff",
                  textShadow: "0 1px 10px rgba(0,0,0,.3)",
                }}
              >
                {value}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function StatCard({ label, value, accent }) {
  return (
    <div className="bg-white rounded-2xl shadow-[0_20px_45px_-25px_rgba(8,21,37,0.3)] ring-1 ring-black/5 p-5">
      <p className="text-xs font-semibold text-slate uppercase tracking-widest mb-2">{label}</p>
      <p className={"text-2xl font-semibold " + (accent || "text-navy")}>{value}</p>
    </div>
  );
}

function FitChip({ label, value }) {
  if (!value) return null;
  return (
    <span className="text-[11px] font-medium text-navy bg-navy/5 ring-1 ring-navy/10 px-2.5 py-1 rounded-full">
      {label}: {value}
    </span>
  );
}

function ProfileCompletenessCard({ completeness, lang }) {
  const [expanded, setExpanded] = useState(completeness.percent < 100);
  const missing = completeness.items.filter((i) => !i.complete).sort((a, b) => b.weight - a.weight);
  const barColor = completeness.percent >= 80 ? "#1F9D70" : completeness.percent >= 50 ? "#C8A45D" : "#E32636";

  return (
    <div className="bg-gray-50 rounded-xl p-4 mb-6">
      <div className="flex items-center justify-between gap-3 mb-2">
        <p className="text-xs font-bold text-navy uppercase tracking-widest">{t("dash_profile_completeness", lang)}</p>
        <span className="text-sm font-bold" style={{ color: barColor }}>{completeness.percent}%</span>
      </div>
      <div className="h-1.5 bg-gray-200 rounded-full overflow-hidden mb-2">
        <div className="h-full rounded-full transition-all" style={{ width: `${completeness.percent}%`, backgroundColor: barColor }} />
      </div>

      {completeness.percent >= 100 ? (
        <p className="text-xs text-emerald-600 font-semibold">{t("dash_profile_complete", lang)}</p>
      ) : (
        <>
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="text-xs font-semibold text-cyan hover:underline"
          >
            {expanded ? t("dash_hide_suggestions", lang) : `${t("dash_see_ways_to_improve", lang)} ${missing.length} ${missing.length === 1 ? t("dash_way_singular", lang) : t("dash_way_plural", lang)} ${t("dash_to_improve", lang)}`}
          </button>
          {expanded ? (
            <ul className="mt-2.5 space-y-2">
              {missing.map((item) => (
                <li key={item.label} className="flex items-start gap-2 text-xs">
                  <span className="text-slate/40 mt-0.5">&#9675;</span>
                  <div>
                    <span className="font-semibold text-navy">{item.label}</span>
                    <span className="text-slate/60"> (+{item.weight}%)</span>
                    <p className="text-slate/70 mt-0.5">{item.why}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      )}
    </div>
  );
}

function csvEscape(value) {
  const str = value === null || value === undefined ? "" : String(value);
  return '"' + str.replace(/"/g, '""') + '"';
}

function exportLeadsCSV(leads) {
  const headers = [
    "Contact Name", "Company", "Website", "Email", "Phone",
    "Category", "Budget", "Business Type", "Timeline", "Status", "Message",
  ];
  const rows = leads.map((l) => [
    l.contact_name, l.business_name, l.company_website, l.contact_email, l.phone,
    l.matched_category, l.budget_range, l.business_type, l.timeline, l.status, l.message,
  ]);
  const csvContent = [headers, ...rows].map((row) => row.map(csvEscape).join(",")).join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "swissagency-leads-" + new Date().toISOString().slice(0, 10) + ".csv";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

const EMAIL_PROVIDER_KEY = "swissagency_email_provider";

const EMAIL_PROVIDERS = {
  gmail: {
    label: "Gmail",
    buildUrl: (to, subject, body) =>
      "https://mail.google.com/mail/?view=cm&fs=1&to=" + encodeURIComponent(to) +
      "&su=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body),
  },
  outlook: {
    label: "Outlook.com / Hotmail",
    buildUrl: (to, subject, body) =>
      "https://outlook.live.com/mail/0/deeplink/compose?to=" + encodeURIComponent(to) +
      "&subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body),
  },
  office365: {
    label: "Outlook (business / Office 365)",
    buildUrl: (to, subject, body) =>
      "https://outlook.office.com/mail/deeplink/compose?to=" + encodeURIComponent(to) +
      "&subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body),
  },
  yahoo: {
    label: "Yahoo Mail",
    buildUrl: (to, subject, body) =>
      "https://compose.mail.yahoo.com/?to=" + encodeURIComponent(to) +
      "&subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body),
  },
  default: {
    label: t("dash_mail_default", "en"),
    buildUrl: (to, subject, body) =>
      "mailto:" + encodeURIComponent(to) + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body),
  },
};

function getEmailProviderPref() {
  return localStorage.getItem(EMAIL_PROVIDER_KEY) || "gmail";
}

function setEmailProviderPref(key) {
  localStorage.setItem(EMAIL_PROVIDER_KEY, key);
}

function buildEmailParts(lead) {
  const subject = "Re: your " + (lead.matched_category || "project") + " enquiry via SwissAgency.io";
  const greetingName = lead.contact_name || lead.business_name;
  const body =
    "Hi " + greetingName + ",\n\n" +
    t("dash_email_thanks", "en") +
    (lead.matched_category ? " about " + lead.matched_category : "") + ".\n\n" +
    t("dash_email_learn_more", "en") + "\n\n" +
    t("dash_email_best", "en") + "\n";
  return { subject, body };
}

// Renders a lead's free-text message with its paragraph breaks intact.
// Plain text with "\n\n" in it collapses to one solid block in HTML unless
// split into separate elements - this was rendering every proposal as one
// unbroken wall of text regardless of how many paragraphs it actually had.
function MessageParagraphs({ text }) {
  const paragraphs = text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  return (
    <div className="text-navy/70 text-sm mb-4 space-y-2">
      {paragraphs.map((para, i) => (
        <p key={i}>{para}</p>
      ))}
    </div>
  );
}

// The card shown when a lead came with an AI-drafted proposal PDF attached -
// a clear "Business Proposal" headline, who submitted it, and a direct link,
// rather than dumping the raw wrapped text inline.
function ProposalPdfCard({ lead, lang }) {
  const senderName = lead.contact_name || lead.business_name;
  return (
    <div className="flex items-center gap-3 bg-gray-50 ring-1 ring-gray-200 rounded-xl p-3.5 mb-4">
      <div className="w-10 h-10 rounded-lg bg-swiss-red/10 flex items-center justify-center shrink-0">
        <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5 text-swiss-red">
          <path d="M6 2.5H14L18 6.5V21.5H6V2.5Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M14 2.5V6.5H18" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M8.5 12H15.5M8.5 15.5H15.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-navy">{t("dash_business_proposal", lang)}</p>
        <p className="text-xs text-slate truncate">{t("dash_submitted_by", lang)} {senderName}</p>
      </div>
      <a
        href={API_ORIGIN + lead.proposal_pdf_url}
        target="_blank"
        rel="noreferrer"
        className="text-xs font-semibold text-white bg-swiss-red hover:bg-swiss-red-hover px-3.5 py-2 rounded-full transition-colors shrink-0"
      >
        {t("dash_view_pdf", lang)}
      </a>
    </div>
  );
}

function LeadCard({ lead, onStatusChange, emailProvider, lang }) {
  const [updating, setUpdating] = useState(false);
  const [copied, setCopied] = useState(false);
  const STATUS_STYLES = getStatusStyles(lang);
  const statusInfo = STATUS_STYLES[lead.status] || STATUS_STYLES.new;
  const hasFullProfile = lead.budget_range && lead.business_type && lead.timeline;

  async function handleChange(status) {
    if (status === lead.status) return;
    setUpdating(true);
    try {
      await onStatusChange(lead.id, status);
    } finally {
      setUpdating(false);
    }
  }

  async function handleCopyEmail() {
    try {
      await navigator.clipboard.writeText(lead.contact_email);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable - the email is already visible on the card to copy manually.
    }
  }

  const categoryColor = getCategoryColor(lead.matched_category);

  return (
    <div className="bg-white rounded-2xl shadow-[0_20px_45px_-25px_rgba(8,21,37,0.25)] ring-1 ring-black/5 p-6">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <h3 className="text-lg font-semibold text-navy">{lead.business_name}</h3>
          {lead.contact_name ? <p className="text-slate text-sm">{lead.contact_name}</p> : null}
          {lead.match_score != null ? (
            <div className="mt-1.5 mb-1">
              <span
                className={
                  "inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full " +
                  (lead.match_score >= 80
                    ? "text-white bg-emerald-500"
                    : lead.match_score >= 60
                      ? "text-navy bg-gold/25"
                      : "text-slate bg-gray-200")
                }
              >
                {lead.match_score}% match
              </span>
              {lead.match_explanation ? (
                <span className="text-[11px] text-slate/70 ml-1.5">{lead.match_explanation}</span>
              ) : null}
            </div>
          ) : null}
          <div className="flex flex-wrap items-center gap-1.5 mt-2">
            {lead.contact_email ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-navy bg-gray-50 ring-1 ring-gray-100 rounded-full px-2.5 py-1">
                <svg viewBox="0 0 24 24" fill="none" className="w-3.5 h-3.5 text-slate shrink-0">
                  <path d="M3.5 5.5H20.5V18.5H3.5V5.5Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                  <path d="M4 6L12 13L20 6" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                </svg>
                {lead.contact_email}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate bg-gray-100 ring-1 ring-gray-200 rounded-full px-2.5 py-1">
                <svg viewBox="0 0 24 24" fill="none" className="w-3.5 h-3.5 text-slate shrink-0">
                  <rect x="5" y="10.5" width="14" height="9" rx="2" stroke="currentColor" strokeWidth="1.5" />
                  <path d="M8 10.5V7.5C8 5.6 9.6 4 11.5 4H12.5C14.4 4 16 5.6 16 7.5V10.5" stroke="currentColor" strokeWidth="1.5" />
                </svg>
                {t("dash_contact_hidden", lang)}
              </span>
            )}
            {lead.phone ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-navy bg-gray-50 ring-1 ring-gray-100 rounded-full px-2.5 py-1">
                <svg viewBox="0 0 24 24" fill="none" className="w-3.5 h-3.5 text-slate shrink-0">
                  <path d="M6 3.5H9L10.5 8L8.2 9.5C9 11.5 10.5 13 12.5 13.8L14 11.5L18.5 13V16C18.5 17.1 17.6 18 16.5 18C10.1 17.7 5.3 12.9 5 6.5C5 5.4 5.4 4.4 6 3.5Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
                </svg>
                {lead.phone}
              </span>
            ) : null}
            {lead.company_website ? (
              <a
                href={lead.company_website.startsWith("http") ? lead.company_website : "https://" + lead.company_website}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan bg-cyan/5 ring-1 ring-cyan/20 rounded-full px-2.5 py-1 hover:bg-cyan/10"
              >
                <svg viewBox="0 0 24 24" fill="none" className="w-3.5 h-3.5 shrink-0">
                  <circle cx="12" cy="12" r="8.2" stroke="currentColor" strokeWidth="1.5" />
                  <path d="M3.8 12H20.2M12 3.8C14.2 6.2 15.3 9 15.3 12C15.3 15 14.2 17.8 12 20.2C9.8 17.8 8.7 15 8.7 12C8.7 9 9.8 6.2 12 3.8Z" stroke="currentColor" strokeWidth="1.3" />
                </svg>
                {lead.company_website}
              </a>
            ) : null}
          </div>
        </div>
        <span className={"text-[11px] font-bold px-2.5 py-1 rounded-full whitespace-nowrap " + statusInfo.className}>
          {statusInfo.label}
        </span>
      </div>

      <div className="flex flex-wrap gap-2 mb-3">
        {lead.matched_category ? (
          <span
            className="text-[11px] font-semibold px-2.5 py-1 rounded-full"
            style={{ color: categoryColor, backgroundColor: categoryColor + "1A" }}
          >
            {lead.matched_category}
          </span>
        ) : null}
        {hasFullProfile ? (
          <span className="text-[11px] font-semibold text-cyan bg-cyan/10 px-2.5 py-1 rounded-full">
            {t("dash_complete_profile", lang)}
          </span>
        ) : null}
      </div>

      {(lead.budget_range || lead.business_type || lead.timeline || lead.contract_preference) ? (
        <div className="flex flex-wrap gap-2 mb-3">
          <FitChip label={t("dash_budget_label", lang)} value={lead.budget_range} />
          <FitChip label={t("dash_business_label", lang)} value={lead.business_type} />
          <FitChip label={t("dash_timeline_label", lang)} value={lead.timeline} />
          <FitChip label={t("dash_wants_label", lang)} value={lead.contract_preference} />
        </div>
      ) : null}

      {lead.proposal_pdf_url ? (
        <ProposalPdfCard lead={lead} lang={lang} />
      ) : lead.message ? (
        <MessageParagraphs text={lead.message} />
      ) : null}

      {lead.quiz_answers_summary ? (
        <details className="mt-2 group">
          <summary className="text-xs font-semibold text-cyan cursor-pointer hover:underline list-none flex items-center gap-1">
            <span className="group-open:hidden">{t("dash_show_full_details", lang)}</span>
            <span className="hidden group-open:inline">{t("dash_hide_project_details", lang)}</span>
          </summary>
          <div className="mt-2 bg-gray-50 rounded-lg p-3">
            <MessageParagraphs text={lead.quiz_answers_summary} />
          </div>
        </details>
      ) : null}

      <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-gray-100">
        {["new", "in-discussion", "accepted", "declined"].map((status) => (
          <button
            key={status}
            onClick={() => handleChange(status)}
            disabled={updating || status === lead.status}
            className={
              "text-xs font-semibold px-3 py-1.5 rounded-full transition-all duration-200 disabled:cursor-default " +
              (status === lead.status
                ? "bg-navy text-white"
                : "bg-gray-100 text-navy hover:bg-navy hover:text-white")
            }
          >
            {STATUS_STYLES[status].label}
          </button>
        ))}
        <div className="ml-auto flex items-center gap-1.5">
          {lead.contact_email ? (
            <>
              <a
                href={(() => {
                  const { subject, body } = buildEmailParts(lead);
                  return EMAIL_PROVIDERS[emailProvider].buildUrl(lead.contact_email, subject, body);
                })()}
                target={emailProvider === "default" ? undefined : "_blank"}
                rel="noreferrer"
                className="text-xs font-semibold px-3 py-1.5 rounded-full bg-cyan/10 text-cyan hover:bg-cyan hover:text-white transition-all duration-200"
              >
                {t("dash_email_btn", lang)}
              </a>
              <button
                type="button"
                onClick={handleCopyEmail}
                className="text-xs font-semibold px-3 py-1.5 rounded-full bg-gray-100 text-navy hover:bg-navy hover:text-white transition-all duration-200"
              >
                {copied ? t("dash_copied", lang) : t("dash_copy_email", lang)}
              </button>
            </>
          ) : (
            <span className="text-xs text-slate italic">
              {t("dash_waiting_for_contact", lang)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function ServiceItem({ service, token, onSaved, onDeleted, lang }) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    name: service.name,
    category: service.category,
    description: service.description || "",
    starting_price: service.starting_price || "",
  });
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const categoryColor = getCategoryColor(service.category);

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function handleSave() {
    if (!form.name.trim()) {
      setError(t("dash_err_name_empty", lang));
      return;
    }
    setSaving(true);
    setError("");
    try {
      const updated = await updateService(token, service.id, {
        name: form.name.trim(),
        category: form.category,
        description: form.description.trim() || null,
        starting_price: form.starting_price ? Number(form.starting_price) : null,
      });
      onSaved(updated);
      setEditing(false);
    } catch (err) {
      setError(err.message || t("dash_err_save_failed", lang));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      await deleteService(token, service.id);
      onDeleted(service.id);
    } catch (err) {
      setError(err.message || t("dash_err_delete_failed", lang));
      setDeleting(false);
    }
  }

  if (editing) {
    return (
      <div className="relative bg-gray-50 rounded-xl p-4 pl-5 overflow-hidden ring-2 ring-gold/40">
        <div className="absolute left-0 top-0 bottom-0 w-1" style={{ backgroundColor: categoryColor }}></div>
        <div className="space-y-2">
          <input className={inputClass} value={form.name} onChange={(e) => update("name", e.target.value)} placeholder={t("dash_service_name_ph", lang)} />
          <select className={inputClass} value={form.category} onChange={(e) => update("category", e.target.value)}>
            {SERVICE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>
          <input className={inputClass} value={form.description} onChange={(e) => update("description", e.target.value)} placeholder={t("dash_description_ph", lang)} />
          <input type="number" className={inputClass} value={form.starting_price} onChange={(e) => update("starting_price", e.target.value)} placeholder={t("dash_starting_price_ph", lang)} />
          {error ? <p className="text-swiss-red text-xs">{error}</p> : null}
          <div className="flex gap-2 pt-1">
            <button
              onClick={handleSave}
              disabled={saving}
              className="bg-swiss-red text-white text-xs font-semibold px-3.5 py-1.5 rounded-full hover:brightness-110 disabled:opacity-50"
            >
              {saving ? t("dash_saving", lang) : t("dash_save", lang)}
            </button>
            <button
              onClick={() => setEditing(false)}
              className="text-xs font-semibold text-slate px-3.5 py-1.5 rounded-full hover:bg-gray-200"
            >
              {t("dash_cancel", lang)}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative bg-gray-50 rounded-xl p-4 pl-5 overflow-hidden">
      <div className="absolute left-0 top-0 bottom-0 w-1" style={{ backgroundColor: categoryColor }}></div>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-navy text-sm">{service.name}</p>
          <span
            className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full mt-1"
            style={{ color: categoryColor, backgroundColor: categoryColor + "1A" }}
          >
            {service.category}
          </span>
        </div>
        <div className="flex gap-3 shrink-0">
          <button onClick={() => setEditing(true)} className="text-navy hover:text-swiss-red text-xs font-semibold">
            {t("dash_edit", lang)}
          </button>
          <button onClick={handleDelete} disabled={deleting} className="text-slate hover:text-swiss-red text-xs font-semibold">
            {deleting ? t("dash_removing", lang) : t("dash_remove", lang)}
          </button>
        </div>
      </div>
      {service.description ? <p className="text-xs text-navy/60 mt-2 whitespace-pre-line">{service.description}</p> : null}
      {service.starting_price ? (
        <p className="text-xs text-cyan font-semibold mt-2">{t("dash_from_chf", lang)} {service.starting_price}</p>
      ) : null}
      {error ? <p className="text-swiss-red text-xs mt-2">{error}</p> : null}
    </div>
  );
}

// A case study can carry several proof files (a results screenshot AND a
// PDF report, for instance) - this manages that list: upload adds to it,
// the first file becomes the card's thumbnail, others are reachable via
// next/prev in the detail view on the public page.
function MultiEvidenceUploader({ token, value, onChange, lang }) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  async function handleAddFiles(fileList) {
    const files = Array.from(fileList || []).filter(Boolean);
    if (files.length === 0) return;
    setUploading(true);
    setError("");
    try {
      // Uploaded one at a time (not in parallel) so multiple dropped files
      // land in a predictable order matching how they were dropped,
      // rather than racing each other.
      let current = value || [];
      for (const file of files) {
        const { url, is_pdf, thumbnail_url, extracted_text } = await uploadAgencyEvidence(token, file);
        current = [...current, { url, is_pdf, thumbnail_url: thumbnail_url || null, extracted_text: extracted_text || null }];
        onChange(current);
      }
    } catch (err) {
      setError(err.message || t("dash_err_upload_failed", lang));
    } finally {
      setUploading(false);
    }
  }

  function handleRemove(index) {
    onChange((value || []).filter((_, i) => i !== index));
  }

  function moveItem(index, direction) {
    const items = [...(value || [])];
    const newIndex = index + direction;
    if (newIndex < 0 || newIndex >= items.length) return;
    [items[index], items[newIndex]] = [items[newIndex], items[index]];
    onChange(items);
  }

  function moveToFront(index) {
    if (index === 0) return;
    const items = [...(value || [])];
    const [item] = items.splice(index, 1);
    items.unshift(item);
    onChange(items);
  }

  const count = value ? value.length : 0;

  return (
    <div className="mt-1.5">
      {value && value.length > 0 ? (
        <div className="flex flex-wrap gap-3 mb-3">
          {value.map((ev, i) => (
            <div key={i} className="shrink-0 w-16">
              <div className="relative group">
                {ev.is_pdf ? (
                  ev.thumbnail_url ? (
                    <img src={API_ORIGIN + ev.thumbnail_url} alt="" className="w-16 h-16 rounded-lg object-cover ring-1 ring-gray-200" />
                  ) : (
                    <div className="w-16 h-16 rounded-lg bg-navy/[0.04] flex items-center justify-center ring-1 ring-gray-200">
                      <span className="text-[10px] font-semibold text-slate">PDF</span>
                    </div>
                  )
                ) : (
                  <img src={API_ORIGIN + ev.url} alt="" className="w-16 h-16 rounded-lg object-cover ring-1 ring-gray-200" />
                )}
                {i === 0 ? (
                  <span className="absolute bottom-0.5 left-0.5 text-[8px] font-bold uppercase bg-navy/80 text-white px-1 py-0.5 rounded">{t("dash_cover_badge", lang)}</span>
                ) : null}
                <button
                  type="button"
                  onClick={() => handleRemove(i)}
                  title={t("dash_remove", lang)}
                  className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-swiss-red text-white text-xs flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  &#10005;
                </button>
              </div>
              {count > 1 ? (
                <div className="flex items-center justify-center gap-0.5 mt-1">
                  <button
                    type="button"
                    onClick={() => moveItem(i, -1)}
                    disabled={i === 0}
                    title={t("dash_move_left", lang)}
                    className="w-5 h-5 rounded flex items-center justify-center text-slate hover:text-navy hover:bg-navy/[0.06] disabled:opacity-20 disabled:cursor-not-allowed transition-colors"
                  >
                    &#8249;
                  </button>
                  <button
                    type="button"
                    onClick={() => moveToFront(i)}
                    disabled={i === 0}
                    title={t("dash_make_cover", lang)}
                    className="w-5 h-5 rounded flex items-center justify-center text-slate hover:text-gold hover:bg-gold/10 disabled:opacity-20 disabled:cursor-not-allowed transition-colors"
                  >
                    &#9733;
                  </button>
                  <button
                    type="button"
                    onClick={() => moveItem(i, 1)}
                    disabled={i === count - 1}
                    title={t("dash_move_right", lang)}
                    className="w-5 h-5 rounded flex items-center justify-center text-slate hover:text-navy hover:bg-navy/[0.06] disabled:opacity-20 disabled:cursor-not-allowed transition-colors"
                  >
                    &#8250;
                  </button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setIsDraggingOver(true);
        }}
        onDragLeave={() => setIsDraggingOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDraggingOver(false);
          handleAddFiles(e.dataTransfer.files);
        }}
        className={
          "flex items-center justify-center gap-2 border-2 border-dashed rounded-xl px-4 py-3 cursor-pointer transition-colors text-xs font-semibold " +
          (isDraggingOver ? "border-swiss-red bg-swiss-red/5 text-swiss-red" : "border-gray-200 hover:border-cyan text-cyan")
        }
      >
        <input
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp,application/pdf"
          hidden
          onChange={(e) => {
            handleAddFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4 shrink-0">
          <path d="M12 16V4M12 4L7 9M12 4l5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {uploading ? t("dash_uploading", lang) : t("dash_drag_drop", lang)}
      </label>
      {error ? <p className="text-xs text-swiss-red mt-1">{error}</p> : null}
    </div>
  );
}

function ProfileListEditor({ token, agencyId, title, description, items: initialItems, fieldKey, fields, emptyLabel, renderSummary, onSaved, lang }) {
  const [items, setItems] = useState(initialItems || []);
  const [showForm, setShowForm] = useState(false);
  const [editIndex, setEditIndex] = useState(null); // null = adding new, number = editing that index
  const [draft, setDraft] = useState({});
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState(null);
  const [error, setError] = useState("");

  function startAdd() {
    setDraft({});
    setEditIndex(null);
    setShowForm(true);
    setError("");
  }

  function startEdit(index) {
    const item = items[index];
    // Safety net for any item the backfill script hasn't touched yet -
    // builds a proper evidence array on the fly so the multi-file
    // uploader always has the shape it expects, even for old data.
    const needsMigration = !item.evidence && item.evidence_url;
    setDraft(
      needsMigration
        ? { ...item, evidence: [{ url: item.evidence_url, is_pdf: item.evidence_url.toLowerCase().endsWith(".pdf"), thumbnail_url: item.evidence_thumbnail_url || null, extracted_text: item.evidence_extracted_text || null }] }
        : { ...item }
    );
    setEditIndex(index);
    setShowForm(true);
    setError("");
  }

  async function persist(newItems) {
    setSaving(true);
    setError("");
    try {
      const updated = await updateMyProfile(token, { [fieldKey]: newItems });
      setItems(updated[fieldKey] || newItems);
      onSaved?.(updated);
      setShowForm(false);
    } catch (err) {
      setError(err.message || t("dash_err_save_generic", lang));
    } finally {
      setSaving(false);
    }
  }

  function handleSaveForm() {
    const missingRequired = fields.find((f) => f.required && !String(draft[f.key] || "").trim());
    if (missingRequired) {
      setError(`Please fill in "${missingRequired.label}".`);
      return;
    }
    const cleanDraft = {};
    fields.forEach((f) => {
      const value = draft[f.key];
      if (f.type === "multi_upload") {
        // An array of already-uploaded evidence entries - not text to
        // trim or a number to parse, just copy it through as-is.
        cleanDraft[f.key] = Array.isArray(value) ? value : [];
        return;
      }
      cleanDraft[f.key] = f.type === "number" ? (value ? Number(value) : null) : (value?.trim() || null);
      // The PDF thumbnail and the extracted text/description are both
      // stored under companion keys derived from an uploadable field
      // (evidence_url -> evidence_thumbnail_url / evidence_extracted_text)
      // that aren't themselves part of the declared fields list - without
      // this, they'd be captured during upload and shown in the live
      // preview, then silently dropped the moment the form is saved.
      if (f.uploadFileType && f.key.endsWith("_url")) {
        const thumbKey = f.key.replace(/_url$/, "_thumbnail_url");
        const textKey = f.key.replace(/_url$/, "_extracted_text");
        cleanDraft[thumbKey] = draft[thumbKey] || null;
        cleanDraft[textKey] = draft[textKey] || null;
      }
    });
    const newItems = editIndex === null ? [...items, cleanDraft] : items.map((it, i) => (i === editIndex ? cleanDraft : it));
    persist(newItems);
  }

  function handleRemove(index) {
    persist(items.filter((_, i) => i !== index));
  }

  return (
    <CardShell className="mb-6">
      <div className="flex items-center justify-between mb-1">
        <h2 className="text-lg font-semibold text-navy">{title}</h2>
        <button
          type="button"
          onClick={startAdd}
          className="text-xs font-semibold text-white bg-swiss-red hover:bg-swiss-red-hover px-3.5 py-1.5 rounded-full transition-colors"
        >
          {t("dash_add_btn", lang)}
        </button>
      </div>
      <p className="text-slate text-sm mb-4">{description}</p>

      {items.length === 0 && !showForm ? (
        <p className="text-sm text-slate/60 italic">{emptyLabel}</p>
      ) : null}

      {items.length > 0 ? (
        <div className="space-y-2 mb-4">
          {items.map((item, i) => (
            <div key={i} className="flex items-start justify-between gap-3 bg-gray-50 rounded-lg p-3">
              <div className="min-w-0">{renderSummary(item)}</div>
              <div className="flex gap-2 shrink-0">
                <button type="button" onClick={() => startEdit(i)} className="text-xs font-semibold text-cyan hover:underline">Edit</button>
                <button type="button" onClick={() => handleRemove(i)} className="text-xs font-semibold text-swiss-red hover:underline">Remove</button>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {showForm ? (
        <div className="bg-gray-50 rounded-xl p-4">
          <div className="space-y-3">
            {fields.map((f) => (
              <div key={f.key}>
                <label className="block text-xs font-bold text-navy uppercase tracking-widest mb-1">
                  {f.label}{f.required ? " *" : ""}
                </label>
                {f.type === "multi_upload" ? (
                  <MultiEvidenceUploader
                    token={token}
                    value={draft[f.key]}
                    onChange={(next) => setDraft((prev) => ({ ...prev, [f.key]: next }))}
                  />
                ) : f.type === "textarea" ? (
                  <textarea
                    value={draft[f.key] || ""}
                    onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
                    rows={3}
                    className="w-full rounded-lg border-2 border-gray-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gold"
                  />
                ) : (
                  <input
                    type={f.type === "number" ? "number" : "text"}
                    value={draft[f.key] || ""}
                    onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
                    className="w-full rounded-lg border-2 border-gray-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gold"
                  />
                )}
                {f.uploadFileType ? (
                  <div className="mt-1.5">
                    <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan hover:underline cursor-pointer">
                      <input
                        type="file"
                        accept={f.uploadFileType === "image_or_pdf" ? "image/png,image/jpeg,image/webp,application/pdf" : "image/png,image/jpeg,image/webp"}
                        hidden
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          setUploadingField(f.key);
                          setError("");
                          try {
                            const { url, thumbnail_url, extracted_text } = await uploadAgencyEvidence(token, file);
                            setDraft((prev) => ({
                              ...prev,
                              [f.key]: url,
                              // A PDF gets a real rendered preview image saved
                              // alongside it - stored under a derived key
                              // (evidence_url -> evidence_thumbnail_url) so the
                              // card can show an actual page-1 preview instead
                              // of a generic document icon. The real extracted
                              // text (PDF content, or an AI description of a
                              // screenshot) is captured the same way, so the
                              // Ask-Agency Q&A can answer using what's actually
                              // in the evidence, not just this form's summary.
                              ...(f.key.endsWith("_url")
                                ? {
                                    [f.key.replace(/_url$/, "_thumbnail_url")]: thumbnail_url || null,
                                    [f.key.replace(/_url$/, "_extracted_text")]: extracted_text || null,
                                  }
                                : {}),
                            }));
                          } catch (err) {
                            setError(err.message || t("dash_err_upload_failed", lang));
                          } finally {
                            setUploadingField(null);
                          }
                        }}
                      />
                      {uploadingField === f.key
                        ? "Uploading..."
                        : f.uploadFileType === "image_or_pdf"
                          ? "or upload an image or PDF as proof"
                          : "or upload an image"}
                    </label>
                    {draft[f.key] && draft[f.key].startsWith("/static/") ? (
                      draft[f.key].endsWith(".pdf") ? (
                        <div className="mt-2">
                          {draft[f.key.replace(/_url$/, "_thumbnail_url")] ? (
                            <a href={API_ORIGIN + draft[f.key]} target="_blank" rel="noopener noreferrer" className="block w-24">
                              <img
                                src={API_ORIGIN + draft[f.key.replace(/_url$/, "_thumbnail_url")]}
                                alt="PDF preview"
                                className="h-20 w-24 rounded-lg ring-1 ring-gray-200 object-cover hover:ring-swiss-red transition-all"
                              />
                            </a>
                          ) : null}
                          <a href={API_ORIGIN + draft[f.key]} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 text-xs font-semibold text-swiss-red mt-1.5 hover:underline">
                            &#128196; PDF attached - view it
                          </a>
                        </div>
                      ) : (
                        <img src={API_ORIGIN + draft[f.key]} alt="Uploaded evidence" className="mt-2 h-20 rounded-lg ring-1 ring-gray-200 object-cover" />
                      )
                    ) : null}
                    {f.uploadFileType && draft[f.key.replace(/_url$/, "_extracted_text")] ? (
                      <p className="flex items-center gap-1.5 text-[11px] font-semibold text-cyan mt-1.5">
                        <svg viewBox="0 0 24 24" fill="none" className="w-3 h-3 shrink-0">
                          <path d="M9 12l2 2 4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                          <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.6" />
                        </svg>
                        Content read - clients can now ask AI questions about this proof directly
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
          {error ? <p className="text-swiss-red text-xs mt-3">{error}</p> : null}
          <div className="flex gap-2 mt-4">
            <button
              type="button"
              onClick={handleSaveForm}
              disabled={saving}
              className="text-sm font-semibold text-white bg-swiss-red hover:bg-swiss-red-hover px-4 py-2 rounded-full transition-colors disabled:opacity-50"
            >
              {saving ? t("dash_saving", lang) : t("dash_save", lang)}
            </button>
            <button
              type="button"
              onClick={() => { setShowForm(false); setError(""); }}
              disabled={saving}
              className="text-sm font-semibold text-navy bg-white ring-1 ring-gray-200 hover:ring-navy px-4 py-2 rounded-full transition-colors"
            >
              {t("dash_cancel", lang)}
            </button>
          </div>
        </div>
      ) : null}
    </CardShell>
  );
}

function AgencyContentExtractor({ token, profile, onMerged, lang }) {
  const [status, setStatus] = useState("idle"); // idle | analyzing | done
  const [result, setResult] = useState(null);
  const [selected, setSelected] = useState({ case_studies: [], certifications: [], team_members: [] });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleFile(file) {
    if (!file) return;
    setStatus("analyzing");
    setError("");
    setResult(null);
    try {
      const data = await extractAgencyContentFromScreenshot(token, file);
      setResult(data);
      // Select everything found by default - easier to uncheck the odd
      // wrong one than to have to check everything manually.
      setSelected({
        case_studies: data.case_studies.map((_, i) => i),
        certifications: data.certifications.map((_, i) => i),
        team_members: data.team_members.map((_, i) => i),
      });
      setStatus("done");
    } catch (err) {
      setError(err.message || t("dash_err_analyse_screenshot", lang));
      setStatus("idle");
    }
  }

  function toggle(kind, index) {
    setSelected((prev) => ({
      ...prev,
      [kind]: prev[kind].includes(index) ? prev[kind].filter((i) => i !== index) : [...prev[kind], index],
    }));
  }

  async function handleAddSelected() {
    const totalSelected = selected.case_studies.length + selected.certifications.length + selected.team_members.length;
    if (totalSelected === 0) return;
    setSaving(true);
    setError("");
    try {
      const updates = {
        case_studies: [...(profile.case_studies || []), ...selected.case_studies.map((i) => result.case_studies[i])],
        certifications: [...(profile.certifications || []), ...selected.certifications.map((i) => result.certifications[i])],
        team_members: [...(profile.team_members || []), ...selected.team_members.map((i) => result.team_members[i])],
      };
      const updated = await updateMyProfile(token, updates);
      onMerged(updated);
      setResult(null);
      setStatus("idle");
    } catch (err) {
      setError(err.message || t("dash_err_save_generic", lang));
    } finally {
      setSaving(false);
    }
  }

  const totalFound = result ? result.case_studies.length + result.certifications.length + result.team_members.length : 0;
  const totalSelected = selected.case_studies.length + selected.certifications.length + selected.team_members.length;

  return (
    <CardShell className="mb-6">
      <h2 className="text-lg font-semibold text-navy mb-1">{t("dash_fill_automatically", lang)}</h2>
      <p className="text-slate text-sm mb-4">
        {t("dash_fill_automatically_body", lang)}
      </p>

      <label className="inline-flex items-center gap-2 text-sm font-semibold text-white bg-swiss-red hover:bg-swiss-red-hover px-4 py-2.5 rounded-full cursor-pointer transition-colors">
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          hidden
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
        {status === "analyzing" ? t("dash_analysing", lang) : t("dash_upload_file_btn", lang)}
      </label>

      {error ? <p className="text-swiss-red text-xs mt-3">{error}</p> : null}

      {status === "done" && result ? (
        totalFound === 0 ? (
          <p className="text-sm text-slate/60 italic mt-4">
            {t("dash_nothing_found", lang)}
          </p>
        ) : (
          <div className="mt-4 bg-gray-50 rounded-xl p-4 space-y-4">
            {result.team_members.length > 0 ? (
              <div>
                <p className="text-[11px] font-bold text-navy uppercase tracking-widest mb-1.5">{t("dash_team_members_found", lang)}</p>
                {result.team_members.map((item, i) => (
                  <label key={i} className="flex items-start gap-2 text-sm py-1">
                    <input type="checkbox" checked={selected.team_members.includes(i)} onChange={() => toggle("team_members", i)} className="accent-swiss-red mt-0.5" />
                    <span><strong>{item.name}</strong>{item.role ? ` \u2014 ${item.role}` : ""}</span>
                  </label>
                ))}
              </div>
            ) : null}
            {result.certifications.length > 0 ? (
              <div>
                <p className="text-[11px] font-bold text-navy uppercase tracking-widest mb-1.5">{t("dash_certifications_found", lang)}</p>
                {result.certifications.map((item, i) => (
                  <label key={i} className="flex items-start gap-2 text-sm py-1">
                    <input type="checkbox" checked={selected.certifications.includes(i)} onChange={() => toggle("certifications", i)} className="accent-swiss-red mt-0.5" />
                    <span><strong>{item.name}</strong>{item.issuer ? ` \u2014 ${item.issuer}` : ""}</span>
                  </label>
                ))}
              </div>
            ) : null}
            {result.case_studies.length > 0 ? (
              <div>
                <p className="text-[11px] font-bold text-navy uppercase tracking-widest mb-1.5">{t("dash_case_studies_found", lang)}</p>
                {result.case_studies.map((item, i) => (
                  <label key={i} className="flex items-start gap-2 text-sm py-1">
                    <input type="checkbox" checked={selected.case_studies.includes(i)} onChange={() => toggle("case_studies", i)} className="accent-swiss-red mt-0.5" />
                    <span><strong>{item.title}</strong>{item.result ? ` \u2014 ${item.result}` : ""}</span>
                  </label>
                ))}
              </div>
            ) : null}
            {result.limitations.length ? (
              <p className="text-[11px] text-slate/60 italic pt-1 border-t border-gray-200">{result.limitations.join(" ")}</p>
            ) : null}
            <button
              type="button"
              onClick={handleAddSelected}
              disabled={saving || totalSelected === 0}
              className="text-sm font-semibold text-white bg-swiss-red hover:bg-swiss-red-hover px-4 py-2 rounded-full transition-colors disabled:opacity-50"
            >
              {saving ? t("dash_adding", lang) : `${t("dash_add_selected_items", lang)} ${totalSelected} ${totalSelected === 1 ? t("dash_selected_item_singular", lang) : t("dash_selected_items_plural", lang)} ${t("dash_to_profile", lang)}`}
            </button>
          </div>
        )
      ) : null}
    </CardShell>
  );
}

// Phase D: self-service SEO/visibility check. Reuses the same diagnostic
// engine already proven on client-uploaded website screenshots, pointed at
// the agency's own site. Beyond just showing feedback, it cross-checks what
// the model actually saw on the live site against real gaps in the
// agency's own SwissAgency.io profile (using the three grounded booleans
// the backend returns, not free-text guessing) - so a mismatch turns into
// a concrete next action, not just something to read.
function SelfCheckCard({ token, profile, lang }) {
  const [status, setStatus] = useState("idle"); // idle | analyzing | done
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  async function handleFile(file) {
    if (!file) return;
    setStatus("analyzing");
    setError("");
    setResult(null);
    try {
      const data = await selfCheckAgencyWebsite(token, file);
      setResult(data);
      setStatus("done");
    } catch (err) {
      setError(err.message || t("dash_err_analyse_screenshot", lang));
      setStatus("idle");
    }
  }

  const profileGaps = result
    ? [
        result.case_studies_visible_on_site && !(profile.case_studies?.length)
          ? t("dash_gap_case_studies", lang)
          : null,
        result.certifications_visible_on_site && !(profile.certifications?.length)
          ? t("dash_gap_certifications", lang)
          : null,
        result.team_visible_on_site && !(profile.team_members?.length)
          ? t("dash_gap_team", lang)
          : null,
      ].filter(Boolean)
    : [];

  return (
    <CardShell className="mb-6">
      <h2 className="text-lg font-semibold text-navy mb-1">{t("dash_self_check_title", lang)}</h2>
      <p className="text-slate text-sm mb-4">
        {t("dash_self_check_body", lang)}
      </p>

      <label className="inline-flex items-center gap-2 text-sm font-semibold text-white bg-swiss-red hover:bg-swiss-red-hover px-4 py-2.5 rounded-full cursor-pointer transition-colors">
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          hidden
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
        {status === "analyzing" ? t("dash_analysing", lang) : t("dash_upload_screenshot", lang)}
      </label>

      {error ? <p className="text-swiss-red text-xs mt-3">{error}</p> : null}

      {status === "done" && result ? (
        <div className="mt-4 bg-gray-50 rounded-xl p-4 space-y-4">
          {result.summary ? <p className="text-sm text-navy">{result.summary}</p> : null}

          {result.visible_observations.length > 0 ? (
            <div>
              <p className="text-[11px] font-bold text-navy uppercase tracking-widest mb-1.5">{t("dash_what_stands_out", lang)}</p>
              <ul className="space-y-1.5">
                {result.visible_observations.map((item, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm">
                    <span className="text-slate/40 mt-0.5">&#9675;</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {profileGaps.length > 0 ? (
            <div className="border-t border-gray-200 pt-3">
              <p className="text-[11px] font-bold text-swiss-red uppercase tracking-widest mb-1.5">
                {t("dash_worth_adding", lang)}
              </p>
              <ul className="space-y-1.5">
                {profileGaps.map((gap, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm">
                    <span className="text-swiss-red mt-0.5">&#9679;</span>
                    <span>{gap}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : result.visible_observations.length > 0 ? (
            <div className="border-t border-gray-200 pt-3">
              <p className="text-sm text-navy">
                <span className="font-semibold">{t("dash_next_step", lang)}</span> {t("dash_next_step_body", lang)}
              </p>
            </div>
          ) : null}

          {result.limitations.length ? (
            <p className="text-[11px] text-slate/60 italic pt-1 border-t border-gray-200">{result.limitations.join(" ")}</p>
          ) : null}
        </div>
      ) : null}
    </CardShell>
  );
}

function ProfilePanel({ token, profile, services, onSaved, lang }) {
  const [logoPreviewFailed, setLogoPreviewFailed] = useState(false);
  const completeness = useMemo(() => computeProfileCompleteness(profile, services || []), [profile, services]);
  const initialNationwide = (profile.canton_coverage || "").trim().toUpperCase() === "ALL";
  const initialCantons = !initialNationwide && profile.canton_coverage
    ? profile.canton_coverage.split(",").map((c) => c.trim().toUpperCase())
    : [];
  const initialIndustries = profile.industries
    ? profile.industries.split(",").map((s) => s.trim()).filter(Boolean)
    : [];
  const initialContractTypes = profile.contract_types
    ? profile.contract_types.split(",").map((s) => s.trim()).filter(Boolean)
    : [];

  const [form, setForm] = useState({
    description: profile.description || "",
    website: profile.website || "",
    logo_url: profile.logo_url || "",
    cover_url: profile.cover_url || "",
    team_size: profile.team_size || "",
    founded_year: profile.founded_year || "",
    pricing_min: profile.pricing_min || "",
    pricing_max: profile.pricing_max || "",
    response_time_hours: profile.response_time_hours || "",
    no_lock_in: profile.no_lock_in || false,
    availability: profile.availability || "available",
    min_project_size: profile.min_project_size || "",
  });
  const [nationwide, setNationwide] = useState(initialNationwide);
  const [selectedCantons, setSelectedCantons] = useState(initialCantons);
  const [selectedIndustries, setSelectedIndustries] = useState(initialIndustries);
  const [selectedContractTypes, setSelectedContractTypes] = useState(initialContractTypes);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
    setSaved(false);
  }

  function toggleCanton(code) {
    setSelectedCantons((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
    setSaved(false);
  }

  function toggleIndustry(name) {
    setSelectedIndustries((prev) =>
      prev.includes(name) ? prev.filter((c) => c !== name) : [...prev, name]
    );
    setSaved(false);
  }

  function toggleContractType(value) {
    setSelectedContractTypes((prev) =>
      prev.includes(value) ? prev.filter((c) => c !== value) : [...prev, value]
    );
    setSaved(false);
  }

  async function handleSave(e) {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const canton_coverage = nationwide
        ? "ALL"
        : selectedCantons.length > 0
        ? selectedCantons.join(",")
        : null;

      const updated = await updateMyProfile(token, {
        description: form.description.trim() || null,
        website: form.website.trim() || null,
        logo_url: form.logo_url.trim() || null,
        cover_url: form.cover_url.trim() || null,
        team_size: form.team_size ? Number(form.team_size) : null,
        founded_year: form.founded_year ? Number(form.founded_year) : null,
        pricing_min: form.pricing_min ? Number(form.pricing_min) : null,
        pricing_max: form.pricing_max ? Number(form.pricing_max) : null,
        response_time_hours: form.response_time_hours ? Number(form.response_time_hours) : null,
        no_lock_in: form.no_lock_in,
        canton_coverage,
        availability: form.availability,
        min_project_size: form.min_project_size ? Number(form.min_project_size) : null,
        industries: selectedIndustries.length > 0 ? selectedIndustries.join(",") : null,
        contract_types: selectedContractTypes.length > 0 ? selectedContractTypes.join(",") : null,
      });
      onSaved(updated);
      setSaved(true);
    } catch (err) {
      setError(err.message || t("dash_err_save_profile", lang));
    } finally {
      setSaving(false);
    }
  }

  return (
    <CardShell className="mb-6">
      <h2 className="text-lg font-semibold text-navy mb-1">{t("dash_edit_profile", lang)}</h2>
      <p className="text-slate text-sm mb-5">
        {t("dash_edit_profile_body", lang)}
      </p>

      <ProfileCompletenessCard completeness={completeness} />

      <form onSubmit={handleSave} className="space-y-4">
        <div>
          <label className={labelClass}>Description</label>
          <textarea
            rows={3}
            value={form.description}
            onChange={(e) => update("description", e.target.value)}
            placeholder={t("dash_description_placeholder", lang)}
            className={inputClass}
          />
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>{t("dash_website_label", lang)}</label>
            <input value={form.website} onChange={(e) => update("website", e.target.value)} placeholder="https://youragency.com" className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>{t("dash_logo_url_label", lang)}</label>
            <div className="flex items-center gap-3">
              <input
                value={form.logo_url}
                onChange={(e) => { update("logo_url", e.target.value); setLogoPreviewFailed(false); }}
                placeholder="https://.../logo.png"
                className={inputClass}
              />
              <div className="w-14 h-14 shrink-0 rounded-xl ring-1 ring-gray-200 bg-white flex items-center justify-center overflow-hidden">
                {form.logo_url && !logoPreviewFailed ? (
                  <img
                    src={form.logo_url}
                    alt={t("dash_logo_preview_alt", lang)}
                    onError={() => setLogoPreviewFailed(true)}
                    className="w-full h-full object-contain p-1.5"
                  />
                ) : (
                  <span className="text-[10px] text-slate text-center px-1">
                    {form.logo_url ? t("dash_cant_load", lang) : t("dash_no_logo", lang)}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="grid sm:grid-cols-4 gap-4">
          <div>
            <label className={labelClass}>{t("dash_team_size_label", lang)}</label>
            <input type="number" value={form.team_size} onChange={(e) => update("team_size", e.target.value)} placeholder="10" className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>{t("dash_founded_label", lang)}</label>
            <input type="number" value={form.founded_year} onChange={(e) => update("founded_year", e.target.value)} placeholder="2019" className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>{t("dash_retainer_min_label", lang)}</label>
            <input type="number" value={form.pricing_min} onChange={(e) => update("pricing_min", e.target.value)} placeholder="2000" className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>{t("dash_retainer_max_label", lang)}</label>
            <input type="number" value={form.pricing_max} onChange={(e) => update("pricing_max", e.target.value)} placeholder="5000" className={inputClass} />
          </div>
        </div>

        <div>
          <label className={labelClass}>{t("dash_response_time_label", lang)}</label>
          <input
            type="number"
            value={form.response_time_hours}
            onChange={(e) => update("response_time_hours", e.target.value)}
            placeholder="4"
            className={inputClass + " sm:w-48"}
          />
          <p className="text-xs text-slate mt-1">{t("dash_response_time_hint", lang)}</p>
        </div>

        <button
          type="button"
          onClick={() => update("no_lock_in", !form.no_lock_in)}
          className="flex items-center gap-2.5"
        >
          <span className={"relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200 " + (form.no_lock_in ? "bg-swiss-red" : "bg-gray-300")}>
            <span
              className="inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform duration-200"
              style={{ transform: form.no_lock_in ? "translateX(18px)" : "translateX(4px)" }}
            ></span>
          </span>
          <span className="text-sm font-semibold text-navy">
            {t("dash_no_lockin_toggle", lang)}
            <span className="text-slate text-xs font-normal ml-1">{t("dash_no_lockin_hint", lang)}</span>
          </span>
        </button>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>{t("dash_current_availability", lang)}</label>
            <select
              value={form.availability}
              onChange={(e) => update("availability", e.target.value)}
              className={inputClass}
            >
              <option value="available">{t("dash_avail_available", lang)}</option>
              <option value="limited">{t("dash_avail_limited", lang)}</option>
              <option value="unavailable">{t("dash_avail_unavailable", lang)}</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>{t("dash_min_project_size", lang)}</label>
            <input
              type="number"
              value={form.min_project_size}
              onChange={(e) => update("min_project_size", e.target.value)}
              placeholder="e.g. 2000"
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label className={labelClass}>{t("dash_industries_label", lang)}</label>
          <div className="border-2 border-gray-200 rounded-xl p-3 grid grid-cols-2 sm:grid-cols-3 gap-1.5">
            {INDUSTRY_OPTIONS.map((name) => (
              <label key={name} className="flex items-center gap-1.5 text-xs text-navy cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedIndustries.includes(name)}
                  onChange={() => toggleIndustry(name)}
                  className="accent-swiss-red"
                />
                {name}
              </label>
            ))}
          </div>
        </div>

        <div>
          <label className={labelClass}>{t("dash_contract_types_label", lang)}</label>
          <div className="flex flex-wrap gap-2">
            {getContractTypeOptions(lang).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => toggleContractType(opt.value)}
                className={
                  "text-xs font-semibold px-3 py-2 rounded-full ring-1 transition-colors " +
                  (selectedContractTypes.includes(opt.value)
                    ? "bg-navy text-white ring-navy"
                    : "bg-white text-navy ring-gray-200 hover:ring-navy")
                }
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className={labelClass}>{t("dash_canton_coverage", lang)}</label>
          <button
            type="button"
            onClick={() => { setNationwide(!nationwide); setSaved(false); }}
            className="flex items-center gap-2.5 mb-3"
          >
            <span className={"relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200 " + (nationwide ? "bg-cyan" : "bg-gray-300")}>
              <span
                className="inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform duration-200"
                style={{ transform: nationwide ? "translateX(18px)" : "translateX(4px)" }}
              ></span>
            </span>
            <span className="text-sm font-semibold text-navy">{t("dash_serves_all_ch", lang)}</span>
          </button>

          {!nationwide ? (
            <div className="border-2 border-gray-200 rounded-xl p-3 max-h-40 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {CANTON_LIST.map(([code, name]) => (
                <label key={code} className="flex items-center gap-1.5 text-xs text-navy cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedCantons.includes(code)}
                    onChange={() => toggleCanton(code)}
                    className="accent-swiss-red"
                  />
                  {name}
                </label>
              ))}
            </div>
          ) : null}
          <p className="text-xs text-slate mt-1.5">
            {nationwide
              ? t("dash_canton_match_everywhere", lang)
              : selectedCantons.length > 0
              ? t("dash_canton_match_selected", lang) + " (" + profile.canton + ")."
              : t("dash_canton_match_home_only", lang) + " (" + profile.canton + ")."}
          </p>
        </div>

        {error ? <p className="text-swiss-red text-sm">{error}</p> : null}

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="bg-swiss-red hover:bg-swiss-red-hover text-white text-sm font-semibold px-5 py-2.5 rounded-full transition-all duration-200 hover:-translate-y-0.5 disabled:opacity-50"
          >
            {saving ? t("dash_saving", lang) : t("dash_save_profile", lang)}
          </button>
          {saved ? <span className="text-cyan text-sm font-semibold">{t("dash_saved_checkmark", lang)}</span> : null}
        </div>
      </form>
    </CardShell>
  );
}

function ServicesPanel({ token, agencyId, services, setServices, lang }) {
  const [form, setForm] = useState({ name: "", category: SERVICE_CATEGORIES[0], description: "", starting_price: "" });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function handleAdd(e) {
    e.preventDefault();
    if (!form.name.trim()) {
      setError(t("dash_err_name_empty", lang));
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const created = await createService(token, {
        name: form.name.trim(),
        category: form.category,
        description: form.description.trim() || null,
        starting_price: form.starting_price ? Number(form.starting_price) : null,
        agency_id: agencyId,
      });
      setServices((prev) => [...prev, created]);
      setForm({ name: "", category: SERVICE_CATEGORIES[0], description: "", starting_price: "" });
    } catch (err) {
      setError(err.message || t("dash_err_save_failed", lang));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <CardShell className="mb-6">
        <h2 className="text-lg font-semibold text-navy mb-4">{t("dash_your_services", lang)}</h2>

        {services.length === 0 ? (
          <p className="text-slate text-sm">
            {t("dash_no_services_body", lang)}
          </p>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3">
            {services.map((service) => (
              <ServiceItem
                key={service.id}
                service={service}
                token={token}
                onSaved={(updated) => setServices((prev) => prev.map((s) => (s.id === updated.id ? updated : s)))}
                onDeleted={(id) => setServices((prev) => prev.filter((s) => s.id !== id))}
              />
            ))}
          </div>
        )}
      </CardShell>

      <CardShell className="mb-8">
        <p className="text-xs font-bold text-navy uppercase tracking-widest mb-4">{t("dash_add_service", lang)}</p>
        <form onSubmit={handleAdd}>
          <div className="grid sm:grid-cols-2 gap-3 mb-3">
            <div>
              <label className={labelClass}>{t("dash_service_name", lang)}</label>
              <input
                className={inputClass}
                value={form.name}
                onChange={(e) => update("name", e.target.value)}
                placeholder="e.g. AI Chatbot Setup"
              />
            </div>
            <div>
              <label className={labelClass}>{t("dash_category_label", lang)}</label>
              <select className={inputClass} value={form.category} onChange={(e) => update("category", e.target.value)}>
                {SERVICE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid sm:grid-cols-[1fr_160px] gap-3 mb-3">
            <div>
              <label className={labelClass}>{t("dash_service_desc_optional", lang)}</label>
              <input
                className={inputClass}
                value={form.description}
                onChange={(e) => update("description", e.target.value)}
                placeholder={t("dash_whats_included_ph", lang)}
              />
            </div>
            <div>
              <label className={labelClass}>{t("dash_starting_price", lang)}</label>
              <input
                type="number"
                className={inputClass}
                value={form.starting_price}
                onChange={(e) => update("starting_price", e.target.value)}
                placeholder="500"
              />
            </div>
          </div>
          {error ? <p className="text-swiss-red text-sm mb-3">{error}</p> : null}
          <button
            type="submit"
            disabled={submitting}
            className="bg-swiss-red hover:bg-swiss-red-hover text-white text-sm font-semibold px-5 py-2.5 rounded-full transition-all duration-200 hover:-translate-y-0.5 disabled:opacity-50"
          >
            {submitting ? t("dash_adding_ellipsis", lang) : t("dash_add_service", lang)}
          </button>
        </form>
      </CardShell>
    </>
  );
}

function Dashboard() {
  const navigate = useNavigate();
  const lang = useLanguage();
  const STATUS_STYLES = getStatusStyles(lang);
  const STATUS_TABS = getStatusTabs(lang);
  const [profile, setProfile] = useState(null);
  const [services, setServices] = useState([]);
  const [leads, setLeads] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeStatus, setActiveStatus] = useState("all");
  const [emailProvider, setEmailProviderState] = useState(getEmailProviderPref());
  const [profileFormVersion, setProfileFormVersion] = useState(0);

  function handleEmailProviderChange(key) {
    setEmailProviderState(key);
    setEmailProviderPref(key);
  }

  const agencyName = localStorage.getItem("agency_name");
  const token = localStorage.getItem("access_token");

  useEffect(() => {
    if (!token) {
      navigate("/login");
      return;
    }

    Promise.all([getMyProfile(token), getMyLeads(token), getMyAnalytics(token)])
      .then(([profileData, leadsData, analyticsData]) => {
        setProfile(profileData);
        setServices(profileData.services || []);
        setLeads(leadsData);
        setAnalytics(analyticsData);
        setLoading(false);
      })
      .catch(() => {
        setError(t("dash_err_load_dashboard", lang));
        setLoading(false);
      });
  }, []);

  async function handleStatusChange(leadId, status) {
    const updated = await updateLeadStatus(token, leadId, status);
    setLeads((prev) => prev.map((l) => (l.id === leadId ? updated : l)));
  }

  function handleLogout() {
    localStorage.removeItem("access_token");
    localStorage.removeItem("agency_name");
    notifyAuthChanged();
    navigate("/login");
  }

  const filteredLeads = leads.filter((l) => activeStatus === "all" || l.status === activeStatus);

  function tabCount(status) {
    if (status === "all") return leads.length;
    return leads.filter((l) => l.status === status).length;
  }

  const dotBg = {
    backgroundImage: "radial-gradient(#c8cdd4 1px, transparent 1px)",
    backgroundSize: "22px 22px",
  };

  return (
    <div>
      {!loading && !error && profile ? (
        <DashboardHero
          agencyName={agencyName}
          logoUrl={profile.logo_url}
          agencyId={profile.id}
          services={services}
          analytics={analytics}
          onLogout={handleLogout}
          lang={lang}
        />
      ) : (
        <div className="bg-gradient-to-b from-navy to-navy-surface px-6 pb-24 pt-10">
          <div className="mx-auto max-w-7xl">
            <h1 className="text-2xl font-semibold text-warm-white">
              {t("dash_welcome", lang)} {agencyName}
            </h1>
          </div>
        </div>
      )}

      <div className="bg-gray-50" style={dotBg}>
        <div className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 sm:pt-10 lg:px-8">
          {loading && <p className="text-slate pt-6">{t("dash_loading_dashboard", lang)}</p>}
          {error && <p className="text-swiss-red bg-white rounded-2xl shadow-xl p-6">{error}</p>}

          {!loading && !error && profile ? (
            <>
              <AIProfileBuilder
                token={token}
                profile={profile}
                existingServices={services}
                onApplied={(result) => {
                  setProfile((prev) => ({ ...prev, ...result.profile, services: result.services }));
                  setServices(result.services || []);
                  setProfileFormVersion((value) => value + 1);
                }}
              />

              <ProfilePanel
                key={profileFormVersion}
                token={token}
                profile={profile}
                services={services}
                onSaved={(updated) => setProfile((prev) => ({ ...prev, ...updated }))}
                lang={lang}
              />

              <SelfCheckCard token={token} profile={profile} lang={lang} />

              <ServicesPanel token={token} agencyId={profile.id} services={services} setServices={setServices} lang={lang} />

              <AgencyContentExtractor
                token={token}
                profile={profile}
                onMerged={(updated) => {
                  setProfile((prev) => ({ ...prev, ...updated }));
                  setProfileFormVersion((value) => value + 1);
                }}
                lang={lang}
              />

              <ProfileListEditor
                token={token}
                agencyId={profile.id}
                title={t("dash_cs_title", lang)}
                description={t("dash_cs_description", lang)}
                items={profile.case_studies || []}
                key={profileFormVersion}
                fieldKey="case_studies"
                onSaved={(updated) => setProfile((prev) => ({ ...prev, ...updated }))}
                emptyLabel={t("dash_cs_empty", lang)}
                lang={lang}
                fields={[
                  { key: "title", label: t("dash_cs_field_title", lang), required: true, type: "text" },
                  { key: "client_name", label: t("dash_cs_field_client", lang), required: false, type: "text" },
                  { key: "summary", label: t("dash_cs_field_summary", lang), required: true, type: "textarea" },
                  { key: "result", label: t("dash_cs_field_result", lang), required: false, type: "text" },
                  { key: "evidence", label: t("dash_cs_field_evidence", lang), required: false, type: "multi_upload" },
                ]}
                renderSummary={(item) => {
                  // The cover file is evidence[0] on the new format - fall
                  // back to the old single-file fields for anything the
                  // backfill script hasn't touched yet (it shouldn't ever
                  // encounter this after the backfill has run, but this
                  // keeps the dashboard from breaking on stale data either way).
                  const cover = (item.evidence && item.evidence[0]) || (item.evidence_url ? {
                    url: item.evidence_url,
                    is_pdf: item.evidence_url.toLowerCase().endsWith(".pdf"),
                    thumbnail_url: item.evidence_thumbnail_url,
                  } : null);
                  const evidenceCount = (item.evidence && item.evidence.length) || (item.evidence_url ? 1 : 0);
                  return (
                    <div className="flex items-center gap-3">
                      {cover && !cover.is_pdf ? (
                        <a href={API_ORIGIN + cover.url} target="_blank" rel="noopener noreferrer" className="shrink-0">
                          <img src={API_ORIGIN + cover.url} alt="" className="w-12 h-12 rounded-lg object-cover ring-1 ring-gray-200 hover:ring-swiss-red transition-all" />
                        </a>
                      ) : cover && cover.is_pdf && cover.thumbnail_url ? (
                        <a href={API_ORIGIN + cover.url} target="_blank" rel="noopener noreferrer" className="shrink-0">
                          <img src={API_ORIGIN + cover.thumbnail_url} alt="" className="w-12 h-12 rounded-lg object-cover ring-1 ring-gray-200 hover:ring-swiss-red transition-all" />
                        </a>
                      ) : null}
                      <div>
                        <p className="text-sm font-semibold text-navy">{item.title}</p>
                        {item.client_name ? <p className="text-xs text-slate">{item.client_name}</p> : null}
                        {item.result ? <p className="text-xs text-cyan font-semibold mt-0.5">{item.result}</p> : null}
                        {evidenceCount > 0 ? (
                          <p className="text-xs font-semibold text-slate mt-0.5">
                            {evidenceCount} evidence file{evidenceCount === 1 ? "" : "s"} attached
                          </p>
                        ) : null}
                      </div>
                    </div>
                  );
                }}
              />

              <ProfileListEditor
                token={token}
                agencyId={profile.id}
                title={t("dash_cert_title", lang)}
                description={t("dash_cert_description", lang)}
                items={profile.certifications || []}
                key={profileFormVersion}
                fieldKey="certifications"
                onSaved={(updated) => setProfile((prev) => ({ ...prev, ...updated }))}
                emptyLabel={t("dash_cert_empty", lang)}
                lang={lang}
                fields={[
                  { key: "name", label: t("dash_cert_field_name", lang), required: true, type: "text" },
                  { key: "issuer", label: t("dash_cert_field_issuer", lang), required: false, type: "text" },
                  { key: "year", label: t("dash_cert_field_year", lang), required: false, type: "number" },
                  { key: "certificate_url", label: t("dash_cert_field_url", lang), required: false, type: "text", uploadFileType: "image_or_pdf" },
                ]}
                renderSummary={(item) => {
                  const isPdf = item.certificate_url && item.certificate_url.toLowerCase().endsWith(".pdf");
                  const isImage = item.certificate_url && item.certificate_url.startsWith("/static/") && !isPdf;
                  return (
                    <div className="flex items-center gap-3">
                      {isImage ? (
                        <a href={API_ORIGIN + item.certificate_url} target="_blank" rel="noopener noreferrer" className="shrink-0">
                          <img src={API_ORIGIN + item.certificate_url} alt="" className="w-12 h-12 rounded-lg object-cover ring-1 ring-gray-200 hover:ring-swiss-red transition-all" />
                        </a>
                      ) : null}
                      <div>
                        <p className="text-sm font-semibold text-navy">{item.name}</p>
                        <p className="text-xs text-slate">{[item.issuer, item.year].filter(Boolean).join(" \u2022 ")}</p>
                        {isPdf ? (
                          <a href={API_ORIGIN + item.certificate_url} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-swiss-red hover:underline">
                            &#128196; View certificate PDF
                          </a>
                        ) : null}
                      </div>
                    </div>
                  );
                }}
              />

              <ProfileListEditor
                token={token}
                agencyId={profile.id}
                title={t("dash_team_title", lang)}
                description={t("dash_team_description", lang)}
                items={profile.team_members || []}
                key={profileFormVersion}
                fieldKey="team_members"
                onSaved={(updated) => setProfile((prev) => ({ ...prev, ...updated }))}
                emptyLabel={t("dash_team_empty", lang)}
                lang={lang}
                fields={[
                  { key: "name", label: t("dash_team_field_name", lang), required: true, type: "text" },
                  { key: "role", label: t("dash_team_field_role", lang), required: false, type: "text" },
                  { key: "bio", label: t("dash_team_field_bio", lang), required: false, type: "textarea" },
                  { key: "photo_url", label: t("dash_team_field_photo", lang), required: false, type: "text", uploadFileType: "image" },
                ]}
                renderSummary={(item) => (
                  <div className="flex items-center gap-3">
                    {item.photo_url && item.photo_url.startsWith("/static/") ? (
                      <a href={API_ORIGIN + item.photo_url} target="_blank" rel="noopener noreferrer" className="shrink-0">
                        <img src={API_ORIGIN + item.photo_url} alt="" className="w-10 h-10 rounded-full object-cover ring-1 ring-gray-200 hover:ring-swiss-red transition-all" />
                      </a>
                    ) : null}
                    <div>
                      <p className="text-sm font-semibold text-navy">{item.name}</p>
                      {item.role ? <p className="text-xs text-slate">{item.role}</p> : null}
                    </div>
                  </div>
                )}
              />

              <CardShell className="mb-6">
                <div className="flex flex-wrap items-center gap-2 mb-4 pb-4 border-b border-gray-100">
                  <span className="text-xs font-bold text-navy uppercase tracking-widest">{t("dash_email_via", lang)}</span>
                  <select
                    value={emailProvider}
                    onChange={(e) => handleEmailProviderChange(e.target.value)}
                    className="text-xs font-semibold text-navy border-2 border-gray-200 rounded-full px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-gold focus:border-gold"
                  >
                    {Object.entries(EMAIL_PROVIDERS).map(([key, { label }]) => (
                      <option key={key} value={key}>{label}</option>
                    ))}
                  </select>
                  <span className="text-xs text-slate">{t("dash_email_saved_note", lang)}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {STATUS_TABS.map((tab) => (
                    <button
                      key={tab.value}
                      onClick={() => setActiveStatus(tab.value)}
                      className={
                        "text-xs font-semibold px-3.5 py-2 rounded-full transition-all duration-200 " +
                        (activeStatus === tab.value
                          ? "bg-swiss-red text-white shadow-md shadow-swiss-red/30"
                          : "bg-gray-100 text-navy hover:bg-gray-200")
                      }
                    >
                      {tab.label} ({tabCount(tab.value)})
                    </button>
                  ))}
                  {leads.length > 0 ? (
                    <button
                      onClick={() => exportLeadsCSV(filteredLeads)}
                      className="ml-auto text-xs font-semibold px-3.5 py-2 rounded-full bg-navy text-white hover:bg-swiss-red transition-all duration-200"
                    >
                      &#8681; {t("dash_export_csv", lang)} ({filteredLeads.length})
                    </button>
                  ) : null}
                </div>
              </CardShell>

              {filteredLeads.length === 0 ? (
                <div className="bg-white rounded-2xl shadow-[0_20px_45px_-25px_rgba(8,21,37,0.25)] ring-1 ring-black/5 p-8 text-center">
                  <p className="text-slate text-sm">
                    {leads.length === 0
                      ? t("dash_no_leads_yet", lang)
                      : t("dash_no_leads_status", lang)}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredLeads.map((lead) => (
                    <LeadCard key={lead.id} lead={lead} onStatusChange={handleStatusChange} emailProvider={emailProvider} lang={lang} />
                  ))}
                </div>
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default Dashboard;