import { useEffect, useMemo, useState } from "react";
import {
  analyseAgencyWebsite,
  applyAgencyProfileDraft,
  regenerateAgencyProfileField,
} from "./api";
import { getHeroConfig, getServiceIcon } from "./agencyHero";
import { t, useLanguage } from "./i18n";

const INDUSTRY_OPTIONS = [
  "Hospitality",
  "Retail",
  "Healthcare",
  "Real Estate",
  "B2B SaaS",
  "E-commerce",
  "Finance",
  "Education",
  "Construction",
  "Legal",
  "Manufacturing",
  "Non-profit",
];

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


function inferServiceCategory(name, description = "", currentCategory = "") {
  const exactName = String(name || "").trim().toLowerCase();
  const exact = {
    "artificial intelligence": "Artificial Intelligence",
    "ai automation": "AI Automation",
    "ai chatbot": "AI Chatbot",
    "appointment automation": "Appointment Automation",
    "web design": "Web Design",
    "paid ads": "Paid Ads",
    "seo": "SEO",
    "social media": "Social Media",
    "email marketing": "Email Marketing",
    "lead generation": "Lead Generation",
    "content marketing": "Content Marketing",
    "branding & design": "Branding & Design",
  };
  if (exact[exactName]) return exact[exactName];

  const primary = `${name || ""} ${description || ""}`.toLowerCase();
  const fallback = String(currentCategory || "").trim();
  const rules = [
    ["AI Chatbot", ["ai chatbot", "chatbot", "chat bot", "conversational ai", "virtual assistant"]],
    ["Appointment Automation", ["appointment automation", "booking automation", "scheduling automation", "automated booking"]],
    ["Artificial Intelligence", ["artificial intelligence", "machine learning", "generative ai", "ai consulting", "ai optimization", "ai optimisation", "answer engine optimization", "answer engine optimisation"]],
    ["AI Automation", ["ai automation", "workflow automation", "process automation", "crm automation", "ai agent"]],
    ["SEO", ["technical seo", "keyword research", "seo content", "local seo", "link building", "organic search", "search engine", "seo"]],
    ["Paid Ads", ["google ads", "meta ads", "paid ads", "paid advertising", "ppc", "media buying", "performance marketing"]],
    ["Web Design", ["web design", "web development", "website development", "landing page", "ux design", "ui design"]],
    ["Social Media", ["social media", "community management", "instagram marketing", "linkedin marketing", "social content"]],
    ["Email Marketing", ["email marketing", "email campaign", "newsletter", "email automation", "drip campaign", "mailchimp", "klaviyo"]],
    ["Lead Generation", ["lead generation", "lead gen", "demand generation", "b2b leads", "sales prospecting"]],
    ["Content Marketing", ["content marketing", "content writing", "copywriting", "blog writing", "content strategy"]],
    ["Branding & Design", ["graphic design", "brand identity", "branding", "logo design", "visual identity"]],
  ];
  for (const [category, terms] of rules) {
    if (terms.some((term) => primary.includes(term))) return category;
  }
  return SERVICE_CATEGORIES.includes(fallback) ? fallback : "Artificial Intelligence";
}

function normalizeGeneratedServices(items = []) {
  return items.map((service) => ({
    ...service,
    category: inferServiceCategory(
      service?.name,
      service?.description,
      service?.category,
    ),
  }));
}

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-navy " +
  "shadow-sm transition focus:border-cyan focus:outline-none focus:ring-4 focus:ring-cyan/10";

const labelClass =
  "block text-[11px] font-bold uppercase tracking-[0.14em] text-slate mb-2";

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function getConfidenceDetails(value, lang) {
  if (value === null || value === undefined || value === "") {
    return {
      percent: null,
      label: t("apb_conf_owner", lang),
      classes: "bg-slate-100 text-slate ring-slate-200",
    };
  }

  const percent = clamp(
    Math.round(Number(value) * 100),
    0,
    100,
  );

  if (percent >= 80) {
    return {
      percent,
      label: t("apb_conf_high", lang),
      classes:
        "bg-emerald-50 text-emerald-700 ring-emerald-200",
    };
  }

  if (percent >= 55) {
    return {
      percent,
      label: t("apb_conf_review", lang),
      classes:
        "bg-amber-50 text-amber-700 ring-amber-200",
    };
  }

  return {
    percent,
    label: t("apb_conf_needs", lang),
    classes: "bg-rose-50 text-rose-700 ring-rose-200",
  };
}

function ConfidenceBadge({ value, showPercent = true, lang }) {
  const details = getConfidenceDetails(value, lang);

  return (
    <span
      className={
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 " +
        "text-[10px] font-bold ring-1 " +
        details.classes
      }
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />

      {details.label}

      {showPercent && details.percent !== null
        ? ` · ${details.percent}%`
        : ""}
    </span>
  );
}

function SectionCard({
  eyebrow,
  title,
  description,
  action,
  children,
  className = "",
}) {
  return (
    <section
      className={
        "rounded-3xl border border-slate-200 bg-white p-5 " +
        "shadow-[0_18px_55px_-42px_rgba(8,21,37,.45)] " +
        "sm:p-6 " +
        className
      }
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          {eyebrow ? (
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-cyan">
              {eyebrow}
            </p>
          ) : null}

          <h3 className="mt-1 text-lg font-semibold text-navy">
            {title}
          </h3>

          {description ? (
            <p className="mt-1 max-w-3xl text-sm leading-6 text-slate">
              {description}
            </p>
          ) : null}
        </div>

        {action ? <div className="shrink-0">{action}</div> : null}
      </div>

      <div className="mt-5">{children}</div>
    </section>
  );
}

function ProgressStep({ done, active, children }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50 p-4">
      <span
        className={
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-full " +
          "text-xs font-bold " +
          (done
            ? "bg-emerald-500 text-white"
            : active
              ? "animate-pulse bg-cyan text-white"
              : "bg-slate-200 text-slate")
        }
      >
        {done ? "✓" : active ? "•" : ""}
      </span>

      <span
        className={
          active || done
            ? "text-sm font-semibold text-navy"
            : "text-sm text-slate"
        }
      >
        {children}
      </span>
    </div>
  );
}

function SourceLink({ url }) {
  if (!url) return null;

  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="inline-flex max-w-full items-center gap-1.5 text-xs font-medium text-cyan hover:underline"
      title={url}
    >
      <span aria-hidden="true">↗</span>
      <span className="truncate">{url}</span>
    </a>
  );
}

function ServiceDraftCard({
  service,
  index,
  onChange,
  onRemove,
  onRegenerate,
  regenerating,
  lang,
}) {
  const [showEvidence, setShowEvidence] = useState(false);

  function update(field, value) {
    onChange(index, {
      ...service,
      [field]: value,
    });
  }

  return (
    <article className="flex h-full flex-col rounded-3xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate">
            {t("apb_detected_service", lang)}
          </p>

          <div className="mt-2">
            <ConfidenceBadge value={service.confidence} lang={lang} />
          </div>
        </div>

        <div className="flex items-center gap-2">
        <button type="button" onClick={() => onRegenerate(index)} disabled={regenerating} className="rounded-full px-3 py-1.5 text-xs font-semibold text-cyan transition hover:bg-cyan/10 disabled:opacity-50">{regenerating ? t("apb_writing", lang) : t("apb_regenerate", lang)}</button>
        <button
          type="button"
          onClick={() => onRemove(index)}
          className="rounded-full px-3 py-1.5 text-xs font-semibold text-slate transition hover:bg-rose-50 hover:text-swiss-red"
        >
          {t("apb_remove", lang)}
        </button>
        </div>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <div>
          <label className={labelClass}>{t("apb_service_name", lang)}</label>

          <input
            className={inputClass}
            value={service.name || ""}
            onChange={(event) => {
              const nextName = event.target.value;
              onChange(index, {
                ...service,
                name: nextName,
                category: inferServiceCategory(
                  nextName,
                  service.description,
                  service.category,
                ),
              });
            }}
            placeholder={t("apb_name_example", lang)}
          />
        </div>

        <div>
          <label className={labelClass}>{t("dash_category_label", lang)}</label>

          <select
            className={inputClass}
            value={
              service.category || SERVICE_CATEGORIES[0]
            }
            onChange={(event) =>
              update("category", event.target.value)
            }
          >
            {SERVICE_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-4 flex-1">
        <label className={labelClass}>
          {t("apb_service_description", lang)}
        </label>

        <textarea
          className={`${inputClass} min-h-[112px] resize-y`}
          value={service.description || ""}
          onChange={(event) => {
            const nextDescription = event.target.value;
            onChange(index, {
              ...service,
              description: nextDescription,
              category: inferServiceCategory(
                service.name,
                nextDescription,
                service.category,
              ),
            });
          }}
          placeholder={t("apb_describe_service", lang)}
        />
      </div>

      {service.source_urls?.length ? (
        <div className="mt-4 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={() =>
              setShowEvidence((current) => !current)
            }
            className="text-xs font-semibold text-cyan hover:underline"
          >
            {showEvidence
              ? t("apb_hide_evidence", lang)
              : `${t("apb_view_evidence", lang)} (${service.source_urls.length})`}
          </button>

          {showEvidence ? (
            <div className="mt-3 space-y-2 rounded-2xl bg-slate-50 p-3">
              {service.source_urls.map((url) => (
                <SourceLink key={url} url={url} />
              ))}
            </div>
          ) : null}
        </div>
      ) : (
        <p className="mt-4 border-t border-slate-100 pt-4 text-xs text-amber-700">
          {t("apb_no_source_url", lang)}
        </p>
      )}
    </article>
  );
}

function CompletionPanel({ completion, lang }) {
  return (
    <div className="min-w-[190px] rounded-3xl bg-navy p-5 text-white shadow-xl">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/55">
            {t("apb_profile_completion", lang)}
          </p>

          <p className="mt-2 text-3xl font-bold">
            {completion}%
          </p>
        </div>

        <span className="text-2xl" aria-hidden="true">
          ✦
        </span>
      </div>

      <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-gradient-to-r from-cyan via-gold to-swiss-red transition-all duration-500"
          style={{
            width: `${completion}%`,
          }}
        />
      </div>

      <p className="mt-3 text-xs leading-5 text-white/60">
        {t("apb_complete_missing", lang)}
      </p>
    </div>
  );
}

function HeroPreviewGraphic({ type }) {
  if (type === "seo") {
    return <div className="absolute bottom-3 right-4 flex h-12 items-end gap-1 opacity-80">{[18, 27, 23, 34, 42, 50].map((height, index) => <span key={index} className="w-2 rounded-t-full bg-white/70" style={{ height }} />)}</div>;
  }
  if (type === "ads") {
    return <div className="absolute bottom-4 right-4 flex items-end gap-2"><div className="rounded-xl border border-white/10 bg-white/10 px-3 py-2 backdrop-blur"><p className="text-[8px] uppercase tracking-widest text-white/50">ROAS</p><p className="text-sm font-bold text-white">4.2x</p></div><div className="rounded-xl border border-white/10 bg-white/10 px-3 py-2 backdrop-blur"><p className="text-[8px] uppercase tracking-widest text-white/50">Growth</p><p className="text-sm font-bold text-white">+28%</p></div></div>;
  }
  if (type === "web") {
    return <div className="absolute bottom-3 right-4 w-28 rounded-xl border border-white/20 bg-white/10 p-2 backdrop-blur"><div className="flex gap-1"><span className="h-1.5 w-1.5 rounded-full bg-red-300" /><span className="h-1.5 w-1.5 rounded-full bg-yellow-300" /><span className="h-1.5 w-1.5 rounded-full bg-green-300" /></div><div className="mt-2 grid grid-cols-3 gap-1"><div className="col-span-2 h-6 rounded bg-white/20" /><div className="h-6 rounded bg-white/10" /></div></div>;
  }
  if (type === "social") {
    return <div className="absolute bottom-4 right-4 flex gap-2">{["♥", "✦", "↗"].map((icon) => <span key={icon} className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-xs text-white backdrop-blur">{icon}</span>)}</div>;
  }
  if (["ai", "chatbot", "booking"].includes(type)) {
    return <div className="absolute bottom-3 right-4 flex items-center gap-1.5">{["✦", "→", type === "booking" ? "▦" : "◌"].map((icon, index) => <span key={`${icon}-${index}`} className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-xs text-white backdrop-blur">{icon}</span>)}</div>;
  }
  return <div className="absolute bottom-4 right-4 grid grid-cols-2 gap-1.5">{["S", "C", "T", "G"].map((label) => <span key={label} className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-[9px] font-bold text-white backdrop-blur">{label}</span>)}</div>;
}

function DirectoryPreview({ profile, services, agencyName, lang }) {
  const hero = getHeroConfig(services);
  const visibleServices = services.filter((service) => service.name?.trim()).slice(0, 3);
  const industries = profile.industries || [];

  return (
    <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
      <div className="relative min-h-[148px] overflow-hidden p-5" style={{ background: hero.background }}>
        <div className="absolute inset-0 opacity-20" style={{ backgroundImage: "radial-gradient(rgba(255,255,255,.8) 1px, transparent 1px)", backgroundSize: "18px 18px" }} />
        <div className="absolute -right-10 -top-12 h-32 w-32 rounded-full blur-3xl" style={{ backgroundColor: hero.primary, opacity: 0.25 }} />
        <div className="relative z-10 flex items-start gap-3">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/20 bg-white shadow-lg">
            {profile.logo_url ? <img src={profile.logo_url} alt="" className="h-full w-full object-contain p-2" /> : <span className="text-xl font-bold text-navy">{(agencyName || "A").slice(0, 1)}</span>}
          </div>
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/10 px-2 py-1 backdrop-blur"><span className="text-xs">{hero.icon}</span><span className="text-[8px] font-bold uppercase tracking-[0.14em] text-white/70">{hero.label}</span></div>
            <p className="mt-2 truncate text-lg font-semibold text-white">{agencyName || t("apb_your_agency", lang)}</p>
            <p className="mt-0.5 line-clamp-1 text-xs text-white/65">{profile.short_tagline || t("apb_generated_tagline", lang)}</p>
          </div>
        </div>
        <HeroPreviewGraphic type={hero.type} />
      </div>
      <div className="p-5">
        <p className="line-clamp-4 text-sm leading-6 text-slate">{profile.description || t("apb_description_placeholder", lang)}</p>
        {visibleServices.length ? <div className="mt-4 flex flex-wrap gap-2">{visibleServices.map((service, index) => <span key={`${service.name}-${index}`} className="inline-flex items-center gap-1.5 rounded-full bg-cyan/10 px-3 py-1.5 text-xs font-semibold text-cyan"><span>{getServiceIcon(service)}</span>{service.name}</span>)}</div> : null}
        {industries.length ? <p className="mt-4 text-xs text-slate">{t("apb_industries_prefix", lang)} {industries.slice(0, 3).join(", ")}</p> : null}
        <button type="button" className="mt-5 w-full rounded-full bg-navy px-4 py-2.5 text-sm font-semibold text-white">{t("apb_view_agency_profile", lang)}</button>
      </div>
    </div>
  );
}

function SearchPreview({ draft, agencyName, lang }) {
  const title =
    draft.seo_title ||
    `${agencyName || "Agency"} | SwissAgency.io`;

  const description =
    draft.meta_description ||
    draft.description ||
    t("apb_description_placeholder", lang);

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate">
        {t("apb_search_preview", lang)}
      </p>

      <p className="mt-4 truncate text-xs text-emerald-700">
        swissagency.io › agencies ›{" "}
        {(agencyName || "your-agency")
          .toLowerCase()
          .replaceAll(" ", "-")}
      </p>

      <p className="mt-1 text-xl font-medium leading-snug text-[#1a0dab]">
        {title.slice(0, 60)}
      </p>

      <p className="mt-2 line-clamp-3 text-sm leading-6 text-slate">
        {description.slice(0, 160)}
      </p>

      <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
        <div className="rounded-2xl bg-slate-50 p-3">
          <span className="text-slate">{t("apb_title_label", lang)}</span>

          <strong className="mt-1 block text-navy">
            {title.length}/60
          </strong>
        </div>

        <div className="rounded-2xl bg-slate-50 p-3">
          <span className="text-slate">{t("apb_description_label", lang)}</span>

          <strong className="mt-1 block text-navy">
            {description.length}/160
          </strong>
        </div>
      </div>
    </div>
  );
}

export default function AIProfileBuilder({
  token,
  profile,
  existingServices,
  onApplied,
}) {
  const lang = useLanguage();
  const [website, setWebsite] = useState(
    profile.website || "",
  );

  const [stage, setStage] = useState("intro");
  // Purely cosmetic pacing for the loading screen - there's no real
  // step-by-step status coming from the backend (it's one blocking
  // request), so this simulates plausible progress over roughly the
  // typical wait time rather than leaving the UI looking frozen.
  const [analysingStepIndex, setAnalysingStepIndex] = useState(0);
  useEffect(() => {
    if (stage !== "analysing") {
      setAnalysingStepIndex(0);
      return;
    }
    const timers = [
      setTimeout(() => setAnalysingStepIndex(1), 8000),
      setTimeout(() => setAnalysingStepIndex(2), 20000),
      setTimeout(() => setAnalysingStepIndex(3), 35000),
    ];
    return () => timers.forEach(clearTimeout);
  }, [stage]);
  const [error, setError] = useState("");
  const [profileImport, setProfileImport] =
    useState(null);
  const [draft, setDraft] = useState(null);
  const [services, setServices] = useState([]);
  const [applying, setApplying] = useState(false);
  const [regenerating, setRegenerating] = useState("");

  const [replaceServices, setReplaceServices] =
    useState(existingServices.length === 0);

  const confidence = draft?.field_confidence || {};

  const agencyName =
    profile.name ||
    profile.agency_name ||
    t("apb_your_agency", lang);

  const completion = useMemo(() => {
    if (!draft) return 0;

    const descriptionWordCount = String(draft.description || "").trim().split(/\s+/).filter(Boolean).length;
    const reviewedServices = services.filter((service) => service.name?.trim() && service.category?.trim() && service.description?.trim());
    const servicesWithEvidence = reviewedServices.filter((service) => Array.isArray(service.source_urls) && service.source_urls.length > 0);

    const checks = [
      { weight: 12, complete: descriptionWordCount >= 100 && descriptionWordCount <= 220 },
      { weight: 5, complete: Boolean(draft.logo_url?.trim()) },
      { weight: 4, complete: Boolean(draft.website?.trim()) },
      { weight: 13, complete: reviewedServices.length >= 2 },
      { weight: 5, complete: reviewedServices.length > 0 && servicesWithEvidence.length >= Math.ceil(reviewedServices.length / 2) },
      { weight: 6, complete: Boolean(draft.industries?.length) },
      { weight: 4, complete: Boolean(draft.founded_year) },
      { weight: 4, complete: Boolean(draft.team_size) },
      { weight: 5, complete: Boolean(draft.seo_title && draft.meta_description) },
      { weight: 8, complete: Boolean(profile.pricing_min) },
      { weight: 8, complete: Boolean(profile.min_project_size) },
      { weight: 6, complete: Boolean(profile.response_time_hours || profile.response_time) },
      { weight: 6, complete: Boolean(profile.availability) },
      { weight: 6, complete: Boolean(profile.contract_types) },
      { weight: 5, complete: Boolean(profile.canton_coverage || profile.cantons_served) },
      { weight: 3, complete: Boolean(profile.city || profile.canton) },
      { weight: 5, complete: Boolean(draft.case_studies?.length) },
      { weight: 3, complete: Boolean(draft.certifications?.length) },
      { weight: 3, complete: Boolean(draft.team_members?.length) },
    ];

    return Math.min(100, checks.reduce((score, check) => score + (check.complete ? check.weight : 0), 0));
  }, [draft, services, profile]);

  async function handleAnalyse() {
    setError("");

    if (!website.trim()) {
      setError(t("apb_err_enter_website", lang));
      return;
    }

    setStage("analysing");

    try {
      const result = await analyseAgencyWebsite(
        token,
        website.trim(),
      );

      if (result.status === "failed") {
        throw new Error(
          result.error_message ||
            t("apb_err_analysis_failed", lang),
        );
      }

      const generated = result.generated_profile || {};

      setProfileImport(result);

      setDraft({
        description:
          generated.description ||
          profile.description ||
          "",
        website:
          generated.website || website.trim(),
        logo_url:
          generated.logo_url || profile.logo_url || "",
        team_size:
          generated.team_size ?? profile.team_size ?? "",
        founded_year:
          generated.founded_year ??
          profile.founded_year ??
          "",
        industries:
          generated.industries ||
          (profile.industries
            ? profile.industries
                .split(",")
                .map((item) => item.trim())
                .filter(Boolean)
            : []),
        short_tagline: generated.short_tagline || "",
        seo_title: generated.seo_title || "",
        meta_description:
          generated.meta_description || "",
        logo_candidates:
          generated.logo_candidates || [],
        warnings:
          generated.warnings ||
          result.warnings ||
          [],
        field_confidence:
          generated.field_confidence || {},
        source_pages:
          generated.source_pages ||
          result.source_pages ||
          [],
        case_studies: generated.case_studies || [],
        certifications: generated.certifications || [],
        team_members: generated.team_members || [],
      });

      setServices(normalizeGeneratedServices(generated.services || []));
      setStage("review");
    } catch (err) {
      setError(
        err.message ||
          t("apb_err_analyse_website", lang),
      );

      setStage("intro");
    }
  }

  function updateDraft(field, value) {
    setDraft((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function toggleIndustry(industry) {
    setDraft((current) => {
      const selected = current.industries || [];

      return {
        ...current,
        industries: selected.includes(industry)
          ? selected.filter(
              (item) => item !== industry,
            )
          : [...selected, industry],
      };
    });
  }

  function updateService(index, nextService) {
    setServices((current) =>
      current.map((service, itemIndex) =>
        itemIndex === index
          ? nextService
          : service,
      ),
    );
  }

  function removeService(index) {
    setServices((current) =>
      current.filter(
        (_, itemIndex) => itemIndex !== index,
      ),
    );
  }

  function addService() {
    setServices((current) => [
      ...current,
      {
        name: "",
        category: "SEO",
        description: "",
        confidence: null,
        source_urls: [],
      },
    ]);
  }

  function updateCollection(field, index, key, value) {
    setDraft((current) => ({
      ...current,
      [field]: (current[field] || []).map((item, itemIndex) =>
        itemIndex === index ? { ...item, [key]: value } : item
      ),
    }));
  }

  function addCollectionItem(field, item) {
    setDraft((current) => ({ ...current, [field]: [...(current[field] || []), item] }));
  }

  function removeCollectionItem(field, index) {
    setDraft((current) => ({ ...current, [field]: (current[field] || []).filter((_, itemIndex) => itemIndex !== index) }));
  }

  async function handleRegenerate(field, serviceIndex = null) {
    if (!profileImport?.id) return;
    const key = serviceIndex === null ? field : `${field}-${serviceIndex}`;
    setRegenerating(key);
    setError("");
    try {
      const result = await regenerateAgencyProfileField(token, profileImport.id, {
        field,
        service_index: serviceIndex,
        instruction: "Make it specific, professional and concise while preserving only supported facts.",
        current_profile: { ...draft, services },
      });
      if (field === "service_description") {
        updateService(serviceIndex, { ...services[serviceIndex], description: result.value });
      } else {
        updateDraft(field, result.value);
      }
    } catch (err) {
      setError(err.message || t("apb_err_regenerate", lang));
    } finally {
      setRegenerating("");
    }
  }

  async function handleApply() {
    setError("");
    setApplying(true);

    try {
      const result =
        await applyAgencyProfileDraft(
          token,
          profileImport.id,
          {
            profile: {
              description:
                draft.description.trim() || null,
              website:
                draft.website.trim() || null,
              logo_url:
                draft.logo_url.trim() || null,
              team_size: draft.team_size
                ? Number(draft.team_size)
                : null,
              founded_year: draft.founded_year
                ? Number(draft.founded_year)
                : null,
              industries:
                draft.industries || [],
              case_studies: draft.case_studies || [],
              certifications: draft.certifications || [],
              team_members: draft.team_members || [],
              profile_seo: {
                short_tagline: draft.short_tagline || null,
                seo_title: draft.seo_title || null,
                meta_description: draft.meta_description || null,
              },
            },
            services: services
              .filter((service) =>
                service.name?.trim(),
              )
              .map((service) => ({
                name: service.name.trim(),
                category: service.category,
                description:
                  service.description?.trim() ||
                  null,
                confidence:
                  service.confidence ?? null,
                source_urls:
                  service.source_urls || [],
              })),
            replace_services: replaceServices,
          },
        );

      setStage("success");
      onApplied(result);
    } catch (err) {
      setError(
        err.message ||
          t("apb_err_apply", lang),
      );
    } finally {
      setApplying(false);
    }
  }

  if (stage === "success") {
    return (
      <div className="mb-8 overflow-hidden rounded-[32px] border border-slate-200 bg-white shadow-xl">
        <div className="h-1.5 bg-gradient-to-r from-swiss-red via-gold to-cyan" />

        <div className="p-8 text-center sm:p-12">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500 text-2xl text-white shadow-lg">
            ✓
          </div>

          <h2 className="mt-5 text-2xl font-semibold text-navy">
            Your AI profile draft was applied
          </h2>

          <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-slate">
            Review the normal profile form below, add
            pricing, availability and other commercial
            information, then save your final changes.
          </p>

          <button
            type="button"
            onClick={() => setStage("intro")}
            className="mt-6 rounded-full border border-slate-200 px-5 py-2.5 text-sm font-semibold text-navy transition hover:bg-slate-50"
          >
            Analyse website again
          </button>
        </div>
      </div>
    );
  }

  if (stage === "analysing") {
    return (
      <div className="mb-8 overflow-hidden rounded-[32px] border border-slate-200 bg-white shadow-xl">
        <style>{`
          @keyframes loading-slide {
            0% { transform: translateX(-100%); }
            50% { transform: translateX(150%); }
            100% { transform: translateX(150%); }
          }
        `}</style>
        <div className="h-1.5 bg-gradient-to-r from-swiss-red via-gold to-cyan" />

        <div className="p-7 sm:p-10">
          <div className="flex items-center gap-5">
            <div className="flex h-14 w-14 shrink-0 animate-pulse items-center justify-center rounded-2xl bg-gradient-to-br from-cyan to-violet-500 text-2xl text-white shadow-lg">
              ✦
            </div>

            <div>
              <h2 className="text-2xl font-semibold text-navy">
                Building your profile draft
              </h2>

              <p className="mt-1 text-sm leading-6 text-slate">
                Website crawling and AI analysis usually takes under a
                minute, occasionally longer for larger sites.
              </p>
            </div>
          </div>

          <div className="mt-6 h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div className="h-full w-1/3 animate-[loading-slide_1.4s_ease-in-out_infinite] rounded-full bg-gradient-to-r from-swiss-red via-gold to-cyan" />
          </div>

          <div className="mt-8 grid gap-4 md:grid-cols-2">
            <ProgressStep done>
              Website connected
            </ProgressStep>

            <ProgressStep done={analysingStepIndex > 1} active={analysingStepIndex === 1}>
              Reading important public pages
            </ProgressStep>

            <ProgressStep done={analysingStepIndex > 2} active={analysingStepIndex === 2}>
              Identifying services and industries
            </ProgressStep>

            <ProgressStep active={analysingStepIndex >= 3}>
              Writing the editable profile draft
            </ProgressStep>
          </div>
        </div>
      </div>
    );
  }

  if (stage === "review" && draft) {
    return (
      <div className="mb-10 overflow-hidden rounded-[34px] border border-slate-200 bg-[#f7f9fc] shadow-[0_30px_90px_-55px_rgba(8,21,37,.55)]">
        <div className="h-1.5 bg-gradient-to-r from-swiss-red via-gold to-cyan" />

        <div className="p-5 sm:p-7 lg:p-9">
          <header className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-3xl">
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-cyan">
                AI Profile Builder
              </p>

              <h2 className="mt-2 text-2xl font-semibold text-navy sm:text-3xl">
                Review your generated profile
              </h2>

              <p className="mt-2 text-sm leading-6 text-slate">
                Review the AI suggestions, check their
                evidence and edit anything inaccurate.
                Nothing is published automatically.
              </p>
            </div>

            <CompletionPanel
              completion={completion}
              lang={lang}
            />
          </header>

          {draft.warnings?.length ? (
            <div className="mt-7 rounded-3xl border border-amber-200 bg-amber-50 p-5">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-amber-800">
                Information requiring confirmation
              </p>

              <ul className="mt-3 grid gap-2 text-sm leading-6 text-amber-950 lg:grid-cols-2">
                {draft.warnings.map(
                  (warning, index) => (
                    <li
                      key={`${warning}-${index}`}
                      className="flex gap-2"
                    >
                      <span aria-hidden="true">•</span>
                      <span>{warning}</span>
                    </li>
                  ),
                )}
              </ul>
            </div>
          ) : null}

          <div className="mt-7 grid items-start gap-7 xl:grid-cols-[minmax(0,1fr)_340px]">
            <main className="min-w-0 space-y-6">
              <SectionCard
                eyebrow={t("apb_eyebrow_story", lang)}
                title={t("apb_section_description", lang)}
                description={t("apb_desc_story", lang)}
                action={
                  <div className="flex items-center gap-2">
                    <ConfidenceBadge
                      value={confidence.description}
                    />
                    <button
                      type="button"
                      onClick={() => handleRegenerate("description")}
                      disabled={regenerating === "description"}
                      className="rounded-full border border-cyan/30 px-3 py-1.5 text-[11px] font-semibold text-cyan disabled:opacity-50"
                    >
                      {regenerating === "description" ? "Regenerating…" : "Regenerate"}
                    </button>
                  </div>
                }
              >
                <textarea
                  className={`${inputClass} min-h-[210px] resize-y text-[15px] leading-7`}
                  value={draft.description}
                  onChange={(event) =>
                    updateDraft(
                      "description",
                      event.target.value,
                    )
                  }
                />

                <div className="mt-3 flex flex-col gap-2 text-xs text-slate sm:flex-row sm:items-center sm:justify-between">
                  <span>
                    Recommended length: 100–180 words
                  </span>

                  <span
                    className={
                      draft.description
                        .trim()
                        .split(/\s+/)
                        .filter(Boolean).length >= 100
                        ? "font-semibold text-emerald-700"
                        : "font-semibold text-amber-700"
                    }
                  >
                    {
                      draft.description
                        .trim()
                        .split(/\s+/)
                        .filter(Boolean).length
                    }{" "}
                    words
                  </span>
                </div>
              </SectionCard>

              <SectionCard
                eyebrow={t("apb_eyebrow_search", lang)}
                title={t("apb_section_seo", lang)}
                description={t("apb_desc_search", lang)}
              >
                <div className="space-y-5">
                  {[
                    ["short_tagline", t("apb_field_short_tagline", lang), 120],
                    ["seo_title", "SEO title", 60],
                    ["meta_description", t("apb_field_meta_description", lang), 160],
                  ].map(([field, label, maxLength]) => (
                    <div key={field}>
                      <div className="mb-2 flex items-center justify-between gap-3">
                        <label className={`${labelClass} mb-0`}>{label}</label>
                        <button type="button" onClick={() => handleRegenerate(field)} disabled={regenerating === field} className="rounded-full border border-cyan/30 px-3 py-1.5 text-[11px] font-semibold text-cyan disabled:opacity-50">{regenerating === field ? "Regenerating…" : "Regenerate"}</button>
                      </div>
                      {field === "meta_description" ? (
                        <textarea className={`${inputClass} min-h-24`} maxLength={maxLength} value={draft[field] || ""} onChange={(event) => updateDraft(field, event.target.value)} />
                      ) : (
                        <input className={inputClass} maxLength={maxLength} value={draft[field] || ""} onChange={(event) => updateDraft(field, event.target.value)} />
                      )}
                      <p className="mt-1 text-right text-[11px] text-slate">{String(draft[field] || "").length}/{maxLength}</p>
                    </div>
                  ))}
                </div>
              </SectionCard>

              <SectionCard
                eyebrow={t("apb_eyebrow_business", lang)}
                title={t("apb_section_website_brand", lang)}
                description={t("apb_desc_business", lang)}
              >
                <div className="grid gap-5 md:grid-cols-2">
                  <div>
                    <label className={labelClass}>
                      Website
                    </label>

                    <input
                      className={inputClass}
                      value={draft.website}
                      onChange={(event) =>
                        updateDraft(
                          "website",
                          event.target.value,
                        )
                      }
                    />
                  </div>

                  <div>
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <label
                        className={`${labelClass} mb-0`}
                      >
                        Logo URL
                      </label>

                      <ConfidenceBadge
                        value={confidence.logo_url}
                        showPercent={false}
                      />
                    </div>

                    <input
                      className={inputClass}
                      value={draft.logo_url}
                      onChange={(event) =>
                        updateDraft(
                          "logo_url",
                          event.target.value,
                        )
                      }
                    />
                  </div>
                </div>

                {draft.logo_candidates?.length ? (
                  <div className="mt-6">
                    <label className={labelClass}>
                      Detected brand images
                    </label>

                    <div className="grid grid-cols-3 gap-3 sm:grid-cols-5 md:grid-cols-6">
                      {draft.logo_candidates.map(
                        (logo) => (
                          <button
                            key={logo}
                            type="button"
                            onClick={() =>
                              updateDraft(
                                "logo_url",
                                logo,
                              )
                            }
                            className={
                              "relative flex h-20 items-center justify-center overflow-hidden rounded-2xl border-2 bg-white p-3 transition " +
                              (draft.logo_url === logo
                                ? "border-swiss-red shadow-md"
                                : "border-slate-200 hover:border-cyan")
                            }
                            title={t("apb_use_image", lang)}
                          >
                            <img
                              src={logo}
                              alt=""
                              className="h-full w-full object-contain"
                            />

                            {draft.logo_url === logo ? (
                              <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-swiss-red text-[10px] text-white">
                                ✓
                              </span>
                            ) : null}
                          </button>
                        ),
                      )}
                    </div>
                  </div>
                ) : null}
              </SectionCard>

              <SectionCard
                eyebrow="Organisation"
                title={t("apb_section_agency_info", lang)}
                description={t("apb_desc_required", lang)}
              >
                <div className="grid gap-5 md:grid-cols-2">
                  <div>
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <label
                        className={`${labelClass} mb-0`}
                      >
                        Team size
                      </label>

                      <ConfidenceBadge
                        value={confidence.team_size}
                        showPercent={false}
                      />
                    </div>

                    <input
                      type="number"
                      min="1"
                      className={inputClass}
                      value={draft.team_size}
                      onChange={(event) =>
                        updateDraft(
                          "team_size",
                          event.target.value,
                        )
                      }
                      placeholder={t("apb_confirm_manually", lang)}
                    />
                  </div>

                  <div>
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <label
                        className={`${labelClass} mb-0`}
                      >
                        Founded year
                      </label>

                      <ConfidenceBadge
                        value={
                          confidence.founded_year
                        }
                        showPercent={false}
                      />
                    </div>

                    <input
                      type="number"
                      min="1900"
                      max={new Date().getFullYear()}
                      className={inputClass}
                      value={draft.founded_year}
                      onChange={(event) =>
                        updateDraft(
                          "founded_year",
                          event.target.value,
                        )
                      }
                      placeholder={t("apb_confirm_manually", lang)}
                    />
                  </div>
                </div>
              </SectionCard>

              <SectionCard
                eyebrow={t("apb_eyebrow_market", lang)}
                title={t("apb_section_industries", lang)}
                description={t("apb_desc_market", lang)}
              >
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {INDUSTRY_OPTIONS.map(
                    (industry) => {
                      const selected = (
                        draft.industries || []
                      ).includes(industry);

                      return (
                        <label
                          key={industry}
                          className={
                            "flex cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 text-sm transition " +
                            (selected
                              ? "border-cyan bg-cyan/5 font-semibold text-navy"
                              : "border-slate-200 bg-white text-slate hover:border-cyan/50")
                          }
                        >
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={() =>
                              toggleIndustry(industry)
                            }
                            className="h-4 w-4 accent-swiss-red"
                          />

                          {industry}
                        </label>
                      );
                    },
                  )}
                </div>
              </SectionCard>

              <SectionCard
                eyebrow={t("apb_eyebrow_also_found", lang)}
                title={t("apb_section_case_studies", lang)}
                description={t("apb_desc_also_found", lang)}
              >
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-xs font-bold uppercase tracking-widest text-slate-500 mb-2">
                      Case studies ({(draft.case_studies || []).length})
                    </p>
                    {(draft.case_studies || []).length > 0 ? (
                      <ul className="space-y-1 text-sm text-navy">
                        {draft.case_studies.map((cs, i) => <li key={i}>&#8226; {cs.title}</li>)}
                      </ul>
                    ) : (
                      <p className="text-sm text-slate">None found - add manually from your dashboard if you have verifiable results.</p>
                    )}
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-xs font-bold uppercase tracking-widest text-slate-500 mb-2">
                      Certifications ({(draft.certifications || []).length})
                    </p>
                    {(draft.certifications || []).length > 0 ? (
                      <ul className="space-y-1 text-sm text-navy">
                        {draft.certifications.map((c, i) => <li key={i}>&#8226; {c.name}</li>)}
                      </ul>
                    ) : (
                      <p className="text-sm text-slate">None found - add manually from your dashboard if you have any.</p>
                    )}
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-xs font-bold uppercase tracking-widest text-slate-500 mb-2">
                      Team ({(draft.team_members || []).length})
                    </p>
                    {(draft.team_members || []).length > 0 ? (
                      <ul className="space-y-1 text-sm text-navy">
                        {draft.team_members.map((t, i) => <li key={i}>&#8226; {t.name}{t.role ? ` (${t.role})` : ""}</li>)}
                      </ul>
                    ) : (
                      <p className="text-sm text-slate">None found - a screenshot of your team page often works better than a text crawl for this.</p>
                    )}
                  </div>
                </div>
              </SectionCard>

              <SectionCard
                eyebrow="Capabilities"
                title={t("apb_section_services", lang)}
                description={t("apb_desc_services", lang)}
                action={
                  <button
                    type="button"
                    onClick={addService}
                    className="rounded-full border border-swiss-red/20 bg-swiss-red/5 px-4 py-2 text-xs font-semibold text-swiss-red transition hover:bg-swiss-red hover:text-white"
                  >
                    + Add service
                  </button>
                }
              >
                {services.length ? (
                  <div className="grid gap-5 2xl:grid-cols-2">
                    {services.map(
                      (service, index) => (
                        <ServiceDraftCard
                          key={`${service.name}-${index}`}
                          service={service}
                          index={index}
                          onChange={updateService}
                          onRemove={removeService}
                          onRegenerate={(serviceIndex) => handleRegenerate("service_description", serviceIndex)}
                          regenerating={regenerating === `service_description-${index}`}
                          lang={lang}
                        />
                      ),
                    )}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center">
                    <p className="text-sm font-semibold text-navy">
                      {t("apb_no_services_detected", lang)}
                    </p>

                    <p className="mt-1 text-xs text-slate">
                      {t("apb_add_manually", lang)}
                    </p>
                  </div>
                )}

                {existingServices.length > 0 ? (
                  <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <input
                      type="checkbox"
                      checked={replaceServices}
                      onChange={(event) =>
                        setReplaceServices(
                          event.target.checked,
                        )
                      }
                      className="mt-1 h-4 w-4 accent-swiss-red"
                    />

                    <span>
                      <span className="block text-sm font-semibold text-navy">
                        {t("apb_replace_services", lang)}
                      </span>

                      <span className="mt-1 block text-xs leading-5 text-slate">
                        {t("apb_keep_existing_hint", lang)}
                      </span>
                    </span>
                  </label>
                ) : null}
              </SectionCard>

              <SectionCard
                eyebrow={t("apb_owner_input_eyebrow", lang)}
                title={t("apb_section_still_required", lang)}
                description={t("apb_owner_input_desc", lang)}
              >
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {[
                    t("apb_item_pricing", lang),
                    t("apb_item_min_project", lang),
                    t("apb_item_response_time", lang),
                    t("apb_item_availability", lang),
                    t("apb_item_contract_types", lang),
                    t("apb_item_canton_coverage", lang),
                  ].map((item) => (
                    <div
                      key={item}
                      className="flex items-center gap-3 rounded-2xl bg-cyan/5 px-4 py-3 text-sm font-medium text-navy"
                    >
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-xs text-cyan shadow-sm">
                        !
                      </span>

                      {item}
                    </div>
                  ))}
                </div>
              </SectionCard>
            </main>

            <aside className="space-y-5 xl:sticky xl:top-6">
              <DirectoryPreview
                profile={draft}
                services={services}
                agencyName={agencyName}
                lang={lang}
              />

              <SearchPreview
                draft={draft}
                agencyName={agencyName}
                lang={lang}
              />

              {draft.source_pages?.length ? (
                <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate">
                    Website pages analysed
                  </p>

                  <div className="mt-4 space-y-3">
                    {draft.source_pages
                      .slice(0, 8)
                      .map((source, index) => {
                        const url =
                          typeof source === "string"
                            ? source
                            : source.url;

                        return (
                          <div
                            key={`${url}-${index}`}
                            className="rounded-2xl bg-slate-50 p-3"
                          >
                            <SourceLink url={url} />
                          </div>
                        );
                      })}
                  </div>
                </div>
              ) : null}
            </aside>
          </div>

          {error ? (
            <div className="mt-7 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-700">
              {error}
            </div>
          ) : null}

          <footer className="mt-8 flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-navy">
                Ready to use this draft?
              </p>

              <p className="mt-1 text-xs leading-5 text-slate">
                Applying saves these reviewed fields to
                your agency profile. You can still edit
                them afterwards.
              </p>
            </div>

            <div className="flex flex-col-reverse gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => setStage("intro")}
                className="rounded-full border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-navy transition hover:bg-slate-50"
              >
                Start again
              </button>

              <button
                type="button"
                onClick={handleApply}
                disabled={applying}
                className="rounded-full bg-swiss-red px-7 py-3 text-sm font-semibold text-white shadow-lg shadow-swiss-red/20 transition hover:-translate-y-0.5 hover:bg-swiss-red-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                {applying
                  ? t("apb_applying", lang)
                  : t("apb_apply_draft", lang)}
              </button>
            </div>
          </footer>
        </div>
      </div>
    );
  }

  return (
    <div className="relative mb-8 overflow-hidden rounded-[34px] bg-gradient-to-br from-[#071524] via-[#10243d] to-[#171a34] text-white shadow-[0_35px_90px_-42px_rgba(8,21,37,.75)]">
      <div
        className="absolute inset-0 opacity-25"
        style={{
          backgroundImage:
            "radial-gradient(rgba(54,191,250,.55) 1px, transparent 1px)",
          backgroundSize: "24px 24px",
        }}
      />

      <div className="relative grid items-center gap-8 p-7 sm:p-9 lg:grid-cols-[1fr_0.9fr] lg:p-11">
        <div className="max-w-xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-cyan shadow-[0_0_12px_#36BFFA]" />

            <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/65">
              AI Profile Builder
            </span>
          </div>

          <h2 className="mt-5 text-3xl font-semibold leading-tight sm:text-4xl">
            Build your agency profile from your website
          </h2>

          <p className="mt-4 text-sm leading-7 text-white/65 sm:text-base">
            We analyse selected public pages, generate a
            structured profile draft and let you review
            every important detail before anything is
            applied.
          </p>

          <div className="mt-6 grid gap-2 text-xs text-white/65 sm:grid-cols-2">
            {[
              t("apb_benefit_editable", lang),
              t("apb_benefit_no_auto_publish", lang),
              t("apb_benefit_real_sources", lang),
              t("apb_benefit_ai_powered", lang),
            ].map((item) => (
              <span
                key={item}
                className="rounded-full border border-white/10 bg-white/[0.05] px-3 py-2"
              >
                ✓ {item}
              </span>
            ))}
          </div>
        </div>

        <div className="rounded-3xl border border-white/10 bg-white/[0.075] p-6 shadow-2xl backdrop-blur-xl">
          <label className="mb-2 block text-[11px] font-bold uppercase tracking-widest text-white/65">
            Agency website
          </label>

          <input
            value={website}
            onChange={(event) =>
              setWebsite(event.target.value)
            }
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                handleAnalyse();
              }
            }}
            placeholder="https://youragency.com"
            className="w-full rounded-2xl border border-white/10 bg-white px-4 py-3.5 text-sm text-navy shadow-lg focus:outline-none focus:ring-4 focus:ring-cyan/20"
          />

          {error ? (
            <p className="mt-2 text-xs text-red-300">
              {error}
            </p>
          ) : null}

          <button
            type="button"
            onClick={handleAnalyse}
            className="mt-4 w-full rounded-2xl bg-swiss-red py-3.5 font-semibold text-white shadow-lg shadow-swiss-red/20 transition hover:-translate-y-0.5 hover:bg-swiss-red-hover"
          >
            Analyse my website
          </button>

          <p className="mt-3 text-xs leading-5 text-white/45">
            Only public pages are read. Nothing changes
            until you review and confirm the generated
            draft.
          </p>
        </div>
      </div>
    </div>
  );
}