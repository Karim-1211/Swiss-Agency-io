import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { getAgencies, getServices, getSimilarServices, getSynonyms } from "../api";
import AgencyCard from "../AgencyCard";
import {
  AVATAR_GRADIENTS,
  CANTON_NAMES,
  LANGUAGE_ORDER,
  normalizeCanton,
  normalizeLanguage,
  getInitials,
  agencyServesCanton,
  getCategoryColor,
} from "../agencyUtils";
import { t, useLanguage } from "../i18n";

const CATEGORIES = [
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

function getSortOptions(lang) {
  return [
    { value: "rating", label: t("sort_rating", lang) },
    { value: "response", label: t("sort_response", lang) },
    { value: "newest", label: t("sort_newest", lang) },
    { value: "name", label: t("sort_name", lang) },
  ];
}

const PAGE_SIZE = 9;

const SEARCH_STOPWORDS = new Set([
  "who", "what", "where", "when", "how", "why", "which",
  "provide", "provides", "providing", "offer", "offers", "offering",
  "service", "services", "agency", "agencies", "company", "companies",
  "the", "and", "for", "with", "that", "this", "are", "is",
  "need", "needs", "looking", "want", "wants", "find", "help",
  "can", "you", "your", "some", "any", "please", "would", "like",
]);

// Shows a real logo (with graceful fallback to the gradient-initials
// avatar) anywhere a small agency avatar appears outside the main
// AgencyCard grid - the spotlight marquee and the Smart Matches cards.
function SmallAvatar({ logoUrl, name, gradient, className }) {
  const [imgFailed, setImgFailed] = useState(false);
  const showLogo = logoUrl && !imgFailed;

  return (
    <div
      className={
        className +
        " flex items-center justify-center overflow-hidden " +
        (showLogo ? "bg-white" : "text-white")
      }
      style={showLogo ? undefined : { backgroundImage: gradient }}
    >
      {showLogo ? (
        <img src={logoUrl} alt="" onError={() => setImgFailed(true)} className="w-full h-full object-contain p-1.5" />
      ) : (
        getInitials(name)
      )}
    </div>
  );
}

function StarRating({ rating, count, dark, center, lang }) {
  if (!rating) {
    return (
      <span
        className="text-[10px] font-semibold tracking-wide uppercase px-2 py-0.5 rounded-full"
        style={{ color: "#C8A45D", backgroundColor: "rgba(200,164,93,0.15)" }}
      >
        {t("new_badge", lang)}
      </span>
    );
  }
  const full = Math.round(rating);
  return (
    <div className={"flex items-center gap-1.5" + (center ? " justify-center" : "")}>
      <span style={{ color: "#C8A45D", letterSpacing: "1px" }}>
        {"\u2605".repeat(full)}
        <span style={{ opacity: 0.25 }}>{"\u2605".repeat(5 - full)}</span>
      </span>
      <span className={"text-xs " + (dark ? "text-white/70" : "text-slate")}>
        {rating.toFixed(1)}
        {count > 0 ? " (" + count + ")" : ""}
      </span>
    </div>
  );
}

// ── Small line-icon set used for the floating hero/marquee atmosphere and
// the filter field labels.
function IconSpark(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" {...props}>
      <path d="M12 2L13.6 9.2L21 12L13.6 14.8L12 22L10.4 14.8L3 12L10.4 9.2L12 2Z" fill="currentColor" />
    </svg>
  );
}
function IconChat(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" {...props}>
      <path d="M4 4.5H20V16.5H8.5L4 20.5V4.5Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
      <circle cx="9" cy="10.5" r="1.1" fill="currentColor" />
      <circle cx="12" cy="10.5" r="1.1" fill="currentColor" />
      <circle cx="15" cy="10.5" r="1.1" fill="currentColor" />
    </svg>
  );
}
function IconSocial(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" {...props}>
      <circle cx="6" cy="12" r="2.3" fill="currentColor" />
      <circle cx="18" cy="6" r="2.3" fill="currentColor" />
      <circle cx="18" cy="18" r="2.3" fill="currentColor" />
      <path d="M8.1 10.8L15.9 7.2M8.1 13.2L15.9 16.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
function IconSeo(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" {...props}>
      <circle cx="10.5" cy="10.5" r="6" stroke="currentColor" strokeWidth="1.8" />
      <path d="M15 15L20.5 20.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M7.2 11.3L9.2 8.3L11 10.2L13.3 6.3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function IconBolt(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" {...props}>
      <path d="M13 2L4.5 14H11L9.5 22L19.5 9H13L13 2Z" fill="currentColor" />
    </svg>
  );
}
function IconMegaphone(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" {...props}>
      <path d="M3.5 9.5V14.5H6L15 18.5V5.5L6 9.5H3.5Z" fill="currentColor" />
      <path d="M17.5 8.3C18.7 9.6 18.7 14.4 17.5 15.7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
function IconRobot(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" {...props}>
      <rect x="5" y="8.5" width="14" height="11" rx="3" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="9.5" cy="14" r="1.2" fill="currentColor" />
      <circle cx="14.5" cy="14" r="1.2" fill="currentColor" />
      <path d="M12 8.5V5.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="12" cy="4.3" r="1.1" fill="currentColor" />
      <path d="M2.5 12.5H5M19 12.5H21.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
function IconDots(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" {...props}>
      <circle cx="5" cy="12" r="2.2" fill="currentColor" />
      <circle cx="12" cy="12" r="2.2" fill="currentColor" opacity="0.72" />
      <circle cx="19" cy="12" r="2.2" fill="currentColor" opacity="0.42" />
    </svg>
  );
}
function IconPin(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" {...props}>
      <path d="M12 21S5 14.4 5 9.8C5 6 8.1 3 12 3S19 6 19 9.8C19 14.4 12 21 12 21Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="12" cy="9.6" r="2.2" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}
function IconGlobe(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" {...props}>
      <circle cx="12" cy="12" r="8.2" stroke="currentColor" strokeWidth="1.6" />
      <path d="M3.8 12H20.2M12 3.8C14.2 6.2 15.3 9 15.3 12C15.3 15 14.2 17.8 12 20.2C9.8 17.8 8.7 15 8.7 12C8.7 9 9.8 6.2 12 3.8Z" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}
function IconSort(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" {...props}>
      <path d="M7 5V19M7 19L4 16M7 19L10 16" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M17 19V5M17 5L14 8M17 5L20 8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function IconChevron(props) {
  return (
    <svg viewBox="0 0 12 8" fill="none" {...props}>
      <path d="M1 1L6 6L11 1" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const FLOATING_ICONS = [
  { Icon: IconSpark, top: "8%", left: "6%", size: 46, tint: "#C8A45D", duration: "7.5s", delay: "0s" },
  { Icon: IconChat, top: "12%", left: "90%", size: 50, tint: "#36BFFA", duration: "8.5s", delay: "0.6s" },
  { Icon: IconBolt, top: "34%", left: "3%", size: 34, tint: "#C8A45D", duration: "6.6s", delay: "1.6s" },
  { Icon: IconMegaphone, top: "32%", left: "95%", size: 36, tint: "#E32636", duration: "8s", delay: "0.9s" },
  { Icon: IconRobot, top: "58%", left: "5%", size: 44, tint: "#E32636", duration: "9.2s", delay: "1.3s" },
  { Icon: IconSeo, top: "60%", left: "93%", size: 44, tint: "#36BFFA", duration: "7.8s", delay: "0.3s" },
  { Icon: IconSocial, top: "83%", left: "9%", size: 40, tint: "#E32636", duration: "9s", delay: "1.1s" },
  { Icon: IconDots, top: "85%", left: "89%", size: 38, tint: "#36BFFA", duration: "7.2s", delay: "1.8s" },
];

const SPOTLIGHT_FLOATING_ICONS = [
  { Icon: IconSpark, top: "8%", left: "12%", size: 52, tint: "#C8A45D", duration: "8s", delay: "0s" },
  { Icon: IconRobot, top: "10%", left: "86%", size: 56, tint: "#E32636", duration: "9.5s", delay: "0.8s" },
  { Icon: IconDots, top: "80%", left: "16%", size: 44, tint: "#36BFFA", duration: "7s", delay: "1.4s" },
  { Icon: IconSeo, top: "82%", left: "82%", size: 48, tint: "#C8A45D", duration: "8.6s", delay: "0.5s" },
];

function FloatingIcon({ Icon, top, left, size, tint, duration, delay, faded }) {
  return (
    <div
      className={
        "absolute hidden sm:flex items-center justify-center rounded-2xl swiss-float pointer-events-none " +
        (faded ? "opacity-40 blur-[1px]" : "")
      }
      style={{
        top,
        left,
        width: size,
        height: size,
        zIndex: faded ? 0 : undefined,
        background: "linear-gradient(145deg, rgba(255,255,255,0.14), rgba(255,255,255,0.04))",
        border: "1px solid rgba(255,255,255,0.16)",
        boxShadow: "0 12px 30px -6px " + tint + "55, inset 0 1px 0 rgba(255,255,255,0.2)",
        animationDuration: duration,
        animationDelay: delay,
        backdropFilter: "blur(2px)",
      }}
    >
      <Icon style={{ color: tint, width: size * 0.5, height: size * 0.5 }} />
    </div>
  );
}

function Agencies() {
  const navigate = useNavigate();
  const lang = useLanguage();
  const SORT_OPTIONS = getSortOptions(lang);
  const [searchParams] = useSearchParams();

  const [agencies, setAgencies] = useState([]);
  const [servicesByAgency, setServicesByAgency] = useState({});
  const [loading, setLoading] = useState(true);
  const [mounted, setMounted] = useState(false);

  // Pre-fill filters from the URL, so links like /agencies?service=SEO or
  // /agencies?search=zurich (e.g. from the homepage) land already filtered.
  const [searchTerm, setSearchTerm] = useState(searchParams.get("search") || "");
  const [canton, setCanton] = useState(searchParams.get("canton") || "");
  const [language, setLanguage] = useState(searchParams.get("language") || "");
  const [service, setService] = useState(searchParams.get("service") || "");
  const [noLockInOnly, setNoLockInOnly] = useState(false);
  const [sortBy, setSortBy] = useState("rating");
  const [page, setPage] = useState(1);
  const [compareIds, setCompareIds] = useState([]);
  const [similarServices, setSimilarServices] = useState([]);
  const [synonyms, setSynonyms] = useState([]);

  useEffect(() => {
    getSynonyms().then(setSynonyms).catch(() => setSynonyms([]));
  }, []);
  const [loadingSimilar, setLoadingSimilar] = useState(false);

  useEffect(() => {
    if (!searchTerm.trim()) {
      setSimilarServices([]);
      return undefined;
    }
    setLoadingSimilar(true);
    const timeout = setTimeout(() => {
      getSimilarServices(searchTerm, 8)
        .then((results) => {
          setSimilarServices(results);
          setLoadingSimilar(false);
        })
        .catch(() => {
          setSimilarServices([]);
          setLoadingSimilar(false);
        });
    }, 400);
    return () => clearTimeout(timeout);
  }, [searchTerm]);

  function toggleCompare(id) {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) return prev;
      return [...prev, id];
    });
  }

  function goToCompare() {
    navigate("/compare?ids=" + compareIds.join(","));
  }

  const compareAgencyObjects = compareIds
    .map((id) => agencies.find((a) => a.id === id))
    .filter(Boolean);

  useEffect(() => {
    setLoading(true);
    getAgencies({}).then((data) => {
      setAgencies(data);
      setLoading(false);
      setTimeout(() => setMounted(true), 30);
    });
    getServices()
      .then((rows) => {
        const map = {};
        rows.forEach((row) => {
          if (!map[row.agency_id]) map[row.agency_id] = [];
          map[row.agency_id].push(row);
        });
        setServicesByAgency(map);
      })
      .catch(() => setServicesByAgency({}));
  }, []);

  useEffect(() => {
    setPage(1);
  }, [searchTerm, canton, language, service, noLockInOnly, sortBy]);

  const cantonOptions = useMemo(() => {
    const set = new Set(agencies.map((a) => normalizeCanton(a.canton)).filter(Boolean));
    return Array.from(set).sort((a, b) => (CANTON_NAMES[a] || a).localeCompare(CANTON_NAMES[b] || b));
  }, [agencies]);

  const filteredAgencies = useMemo(() => {
    let result = agencies.filter((agency) => {
      if (canton && !agencyServesCanton(agency, canton)) return false;
      if (language && normalizeLanguage(agency.language) !== language) return false;
      if (noLockInOnly && !agency.no_lock_in) return false;
      const agencyServices = servicesByAgency[agency.id] || [];
      if (service) {
        if (!agencyServices.some((s) => s.category === service)) return false;
      }
      if (searchTerm) {
        const term = searchTerm.toLowerCase();
        const words = term.split(/\s+/).filter((w) => w.length > 2 && !SEARCH_STOPWORDS.has(w));

        const serviceText = agencyServices.map((s) => s.name + " " + s.category + " " + (s.description || "")).join(" ");
        const haystack = (
          agency.name + " " + agency.city + " " + (agency.description || "") + " " + serviceText
        ).toLowerCase();
        const literalMatch = words.length === 0 || words.some((w) => haystack.includes(w));

        const matchedCategories = synonyms
          .filter((s) => term.includes(s.term))
          .map((s) => s.category);
        const synonymMatch = matchedCategories.some((cat) => agencyServices.some((s) => s.category === cat));

        if (!literalMatch && !synonymMatch) return false;
      }
      return true;
    });

    result = result.slice().sort((a, b) => {
      if (sortBy === "rating") return (b.average_rating || 0) - (a.average_rating || 0);
      if (sortBy === "response") {
        const ar = a.response_time_hours ?? Infinity;
        const br = b.response_time_hours ?? Infinity;
        return ar - br;
      }
      if (sortBy === "newest") return (b.founded_year || 0) - (a.founded_year || 0);
      if (sortBy === "name") return a.name.localeCompare(b.name);
      return 0;
    });

    return result;
  }, [agencies, canton, language, noLockInOnly, service, servicesByAgency, searchTerm, sortBy, synonyms]);

  const spotlightAgencies = useMemo(() => {
    return agencies
      .slice()
      .sort((a, b) => (b.average_rating || 0) - (a.average_rating || 0) || (b.review_count || 0) - (a.review_count || 0))
      .slice(0, 8);
  }, [agencies]);

  const totalPages = Math.max(1, Math.ceil(filteredAgencies.length / PAGE_SIZE));
  const pagedAgencies = filteredAgencies.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  // Smart Matches is deliberately independent of the keyword-filtered grid
  // below - it shows the AI's own meaning-based ranking, on its own terms,
  // even if some of the same agencies also appear in the exact-match list.
  const similarSuggestions = similarServices
    .filter((s, i, arr) => arr.findIndex((x) => x.agency_id === s.agency_id) === i)
    .slice(0, 5);

  const hasActiveFilters = canton || language || service || noLockInOnly || searchTerm;

  function clearFilters() {
    setCanton("");
    setLanguage("");
    setService("");
    setNoLockInOnly(false);
    setSearchTerm("");
  }

  function cardWrapperStyle(index) {
    const delay = (index % 9) * 60;
    if (mounted) {
      return {
        opacity: 1,
        transform: "translateY(0px) scale(1)",
        transition: "opacity 0.5s ease-out, transform 0.5s cubic-bezier(0.2, 0.8, 0.2, 1)",
        transitionDelay: delay + "ms",
      };
    }
    return {
      opacity: 0,
      transform: "translateY(22px) scale(0.98)",
      transition: "opacity 0.5s ease-out, transform 0.5s cubic-bezier(0.2, 0.8, 0.2, 1)",
      transitionDelay: delay + "ms",
    };
  }

  const dotBg = {
    backgroundImage: "radial-gradient(#c8cdd4 1px, transparent 1px)",
    backgroundSize: "22px 22px",
  };

  const selectClass =
    "appearance-none text-sm rounded-xl border-2 border-gray-200 bg-white pl-3.5 pr-9 py-2.5 text-navy font-semibold focus:outline-none focus:ring-2 focus:ring-gold focus:border-gold hover:border-navy/30 transition-colors";

  function pillClass(isActive) {
    if (isActive) {
      return "text-sm font-semibold px-4 py-2 rounded-full transition-all duration-200 bg-gradient-to-r from-swiss-red to-swiss-red-hover text-white shadow-lg shadow-swiss-red/40 ring-2 ring-swiss-red/40 scale-105";
    }
    return "text-sm font-semibold px-4 py-2 rounded-full transition-all duration-200 bg-navy/[0.04] text-navy ring-2 ring-navy/15 hover:bg-navy hover:text-white hover:ring-navy hover:-translate-y-0.5 hover:shadow-lg";
  }

  function FieldLabel({ icon, children }) {
    return (
      <span className="flex items-center gap-1.5 text-xs font-bold text-navy uppercase tracking-widest mb-1.5">
        <span className="text-swiss-red">{icon}</span>
        {children}
      </span>
    );
  }

  return (
    <div>
      <style>{`
        @keyframes swiss-marquee {
          from { transform: translateX(0); }
          to { transform: translateX(-50%); }
        }
        .swiss-marquee-track {
          animation: swiss-marquee 34s linear infinite;
        }
        .swiss-marquee-track:hover {
          animation-play-state: paused;
        }
        @keyframes swiss-float {
          0%, 100% { transform: translateY(0px) rotate(0deg); }
          50% { transform: translateY(-16px) rotate(5deg); }
        }
        .swiss-float {
          animation-name: swiss-float;
          animation-timing-function: ease-in-out;
          animation-iteration-count: infinite;
        }
        @keyframes swiss-drift {
          0%, 100% { transform: translate(0px, 0px) scale(1); }
          50% { transform: translate(26px, -22px) scale(1.12); }
        }
        .swiss-drift {
          animation-name: swiss-drift;
          animation-timing-function: ease-in-out;
          animation-iteration-count: infinite;
        }
      `}</style>

      <section className="relative bg-gradient-to-b from-navy to-navy-surface px-6 pt-20 pb-14 overflow-hidden">
        <div className="absolute inset-0 pointer-events-none opacity-[0.07]" style={{
          backgroundImage: "linear-gradient(rgba(200,164,93,0.6) 1px, transparent 1px), linear-gradient(90deg, rgba(200,164,93,0.6) 1px, transparent 1px)",
          backgroundSize: "36px 36px",
        }}></div>
        <div className="absolute top-4 right-6 w-80 h-80 rounded-full bg-cyan/25 blur-[110px] pointer-events-none swiss-drift" style={{ animationDuration: "13s" }}></div>
        <div className="absolute bottom-0 left-6 w-72 h-72 rounded-full bg-gold/25 blur-[110px] pointer-events-none swiss-drift" style={{ animationDuration: "16s", animationDelay: "2s" }}></div>
        <div className="absolute top-1/3 left-1/2 -translate-x-1/2 w-96 h-64 rounded-full bg-swiss-red/15 blur-[120px] pointer-events-none swiss-drift" style={{ animationDuration: "18s", animationDelay: "1s" }}></div>

        {FLOATING_ICONS.map((cfg, i) => (
          <FloatingIcon key={i} {...cfg} />
        ))}

        <div className="max-w-2xl mx-auto relative z-10 text-center">
          <p className="text-cyan text-xs font-semibold tracking-widest uppercase mb-3">
            {t("agencies_eyebrow", lang)}
          </p>
          <h1 className="text-3xl sm:text-4xl font-semibold text-warm-white mb-4">
            {t("agencies_title", lang)}
          </h1>
          <p className="text-base mb-8 mx-auto" style={{ color: "#c3cad3" }}>
            {t("agencies_subtitle", lang)}
          </p>

          <div className="relative max-w-xl mx-auto">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate">&#128269;</span>
            <input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={t("agencies_search_placeholder", lang)}
              className="w-full bg-white/95 rounded-full pl-11 pr-5 py-3.5 text-sm shadow-[0_20px_45px_-15px_rgba(0,0,0,0.5)] focus:outline-none focus:ring-2 focus:ring-gold transition-shadow"
            />
          </div>
        </div>
      </section>

      {spotlightAgencies.length > 0 ? (
        <section className="relative py-12 overflow-hidden border-t border-white/5" style={{ background: "radial-gradient(ellipse at 20% 20%, rgba(227,38,54,0.28), transparent 48%), radial-gradient(ellipse at 80% 15%, rgba(54,191,250,0.26), transparent 48%), radial-gradient(ellipse at 50% 90%, rgba(200,164,93,0.22), transparent 50%), #0B1B30" }}>
          <div className="absolute inset-0 pointer-events-none opacity-[0.05]" style={{
            backgroundImage: "radial-gradient(#ffffff 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}></div>
          <div className="absolute top-6 left-1/4 w-52 h-52 rounded-full bg-gold/15 blur-[90px] pointer-events-none swiss-drift" style={{ animationDuration: "14s" }}></div>
          <div className="absolute bottom-4 right-1/4 w-60 h-60 rounded-full bg-swiss-red/15 blur-[100px] pointer-events-none swiss-drift" style={{ animationDuration: "17s", animationDelay: "1.5s" }}></div>

          {SPOTLIGHT_FLOATING_ICONS.map((cfg, i) => (
            <FloatingIcon key={i} {...cfg} faded />
          ))}

          <div className="max-w-5xl mx-auto px-6 mb-6 flex items-center justify-center relative z-10">
            <span className="inline-block bg-white/10 text-cyan text-xs font-semibold tracking-widest uppercase px-3 py-1.5 rounded-full ring-1 ring-white/10">
              {t("agencies_top_rated_badge", lang)}
            </span>
          </div>
          <div className="overflow-hidden relative">
            <div className="absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-[#0B1B30] to-transparent z-10 pointer-events-none"></div>
            <div className="absolute inset-y-0 right-0 w-16 bg-gradient-to-l from-[#0B1B30] to-transparent z-10 pointer-events-none"></div>
            <div className="flex gap-5 w-max swiss-marquee-track px-6">
              {[...spotlightAgencies, ...spotlightAgencies].map((agency, i) => (
                <Link
                  key={agency.id + "-" + i}
                  to={"/agencies/" + agency.id}
                  className="relative w-64 shrink-0 rounded-2xl overflow-hidden p-6 flex flex-col items-center text-center bg-white/[0.14] backdrop-blur-xl ring-1 ring-white/25 shadow-[0_20px_45px_-15px_rgba(0,0,0,0.55)] hover:bg-white/[0.20] hover:ring-white/40 hover:-translate-y-1.5 transition-all duration-300"
                >
                  <div
                    className="absolute top-0 left-0 right-0 h-1"
                    style={{ background: "linear-gradient(90deg, #E32636, #C8A45D, #36BFFA)" }}
                  ></div>
                  <SmallAvatar
                    logoUrl={agency.logo_url}
                    name={agency.name}
                    gradient={AVATAR_GRADIENTS[i % AVATAR_GRADIENTS.length]}
                    className="w-12 h-12 rounded-xl font-bold text-sm mb-3 shadow-md"
                  />
                  <p className="text-warm-white font-semibold text-sm mb-1">{agency.name}</p>
                  <p className="text-xs mb-3" style={{ color: "#aab4c2" }}>
                    {agency.city}, {normalizeCanton(agency.canton)}
                  </p>
                  <StarRating rating={agency.average_rating} count={agency.review_count} dark center lang={lang} />
                </Link>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <section className="bg-gray-50" style={dotBg}>
        <main className="max-w-5xl mx-auto py-14 px-6">
          {searchTerm.trim() && (loadingSimilar || similarSuggestions.length > 0) ? (
            <div
              className="rounded-2xl overflow-hidden mb-8 ring-1 ring-violet-200"
              style={{ background: "linear-gradient(135deg, rgba(139,92,246,0.06), rgba(54,191,250,0.06))" }}
            >
              <div className="p-6">
                <div className="flex items-center gap-2 mb-1">
                  <span
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-white text-xs shrink-0"
                    style={{ background: "linear-gradient(135deg, #8B5CF6, #36BFFA)" }}
                  >
                    &#10024;
                  </span>
                  <p className="text-sm font-bold text-navy">{t("agencies_smart_matches_for", lang)} "{searchTerm}"</p>
                </div>
                <p className="text-slate text-xs mb-5 ml-9">
                  {t("agencies_smart_matches_desc", lang)}
                </p>

                {loadingSimilar ? (
                  <p className="text-slate text-sm ml-9">{t("agencies_finding_related", lang)}</p>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {similarSuggestions.map((s, i) => {
                      const categoryColor = getCategoryColor(s.service_category);
                      return (
                        <Link
                          key={s.service_id}
                          to={"/agencies/" + s.agency_id}
                          className="bg-white rounded-xl shadow-md ring-1 ring-black/5 p-4 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200"
                        >
                          <SmallAvatar
                            logoUrl={s.agency_logo_url}
                            name={s.agency_name}
                            gradient={AVATAR_GRADIENTS[i % AVATAR_GRADIENTS.length]}
                            className="w-9 h-9 rounded-lg font-bold text-xs mb-3 shadow-sm"
                          />
                          <p className="font-semibold text-navy text-sm mb-1">{s.service_name}</p>
                          <span
                            className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full mb-2"
                            style={{ color: categoryColor, backgroundColor: categoryColor + "1A" }}
                          >
                            {s.service_category}
                          </span>
                          <p className="text-xs text-slate">
                            {s.agency_name} - {s.agency_city}, {normalizeCanton(s.agency_canton)}
                          </p>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : null}

          <div className="bg-white rounded-2xl shadow-[0_25px_60px_-25px_rgba(8,21,37,0.25)] ring-1 ring-black/5 overflow-hidden mb-10">
            <div
              className="h-1.5"
              style={{ background: "linear-gradient(90deg, #E32636, #C8A45D, #36BFFA)" }}
            ></div>
            <div className="p-6">
              <p className="text-xs font-bold text-navy uppercase tracking-widest mb-3">
                {t("agencies_filter_by_service", lang)}
              </p>
              <div className="flex flex-wrap gap-2.5 mb-6">
                {CATEGORIES.map((cat) => (
                  <button key={cat} onClick={() => setService(service === cat ? "" : cat)} className={pillClass(service === cat)}>
                    {cat}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-end gap-5 pt-5 border-t border-gray-100">
                <div>
                  <FieldLabel icon={<IconPin className="w-3.5 h-3.5" />}>{t("agencies_canton", lang)}</FieldLabel>
                  <div className="relative">
                    <select value={canton} onChange={(e) => setCanton(e.target.value)} className={selectClass}>
                      <option value="">{t("agencies_all_cantons", lang)}</option>
                      {cantonOptions.map((c) => (
                        <option key={c} value={c}>
                          {(CANTON_NAMES[c] || c) + " (" + c + ")"}
                        </option>
                      ))}
                    </select>
                    <IconChevron className="w-3 h-3 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-navy" />
                  </div>
                </div>

                <div>
                  <FieldLabel icon={<IconGlobe className="w-3.5 h-3.5" />}>{t("agencies_language", lang)}</FieldLabel>
                  <div className="relative">
                    <select value={language} onChange={(e) => setLanguage(e.target.value)} className={selectClass}>
                      <option value="">{t("agencies_all_languages", lang)}</option>
                      {LANGUAGE_ORDER.map((l) => (
                        <option key={l} value={l}>{l}</option>
                      ))}
                    </select>
                    <IconChevron className="w-3 h-3 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-navy" />
                  </div>
                </div>

                <div>
                  <FieldLabel icon={<IconSort className="w-3.5 h-3.5" />}>{t("agencies_sort_by", lang)}</FieldLabel>
                  <div className="relative">
                    <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className={selectClass}>
                      {SORT_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                    <IconChevron className="w-3 h-3 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-navy" />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setNoLockInOnly(!noLockInOnly)}
                  aria-pressed={noLockInOnly}
                  className="flex items-center gap-2.5 pb-2.5"
                  title={t("agencies_no_lockin_title", lang)}
                >
                  <span
                    className={
                      "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200 " +
                      (noLockInOnly ? "bg-swiss-red" : "bg-gray-300")
                    }
                  >
                    <span
                      className="inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform duration-200"
                      style={{ transform: noLockInOnly ? "translateX(18px)" : "translateX(4px)" }}
                    ></span>
                  </span>
                  <span className="text-sm font-semibold text-navy">
                    {t("agencies_no_lockin_only", lang)}
                    <span className="text-slate text-xs font-normal ml-1">{t("agencies_cancel_anytime", lang)}</span>
                  </span>
                </button>

                {hasActiveFilters ? (
                  <button onClick={clearFilters} className="text-xs font-bold text-swiss-red hover:underline pb-2.5 ml-auto">
                    {t("agencies_clear_filters", lang)}
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          <p className="text-slate text-sm mb-6 text-center">
            {loading
              ? t("agencies_loading", lang)
              : filteredAgencies.length +
                " " + (filteredAgencies.length === 1 ? t("agencies_found_singular", lang) : t("agencies_found_plural", lang)) +
                (totalPages > 1 ? " - " + t("agencies_page_of", lang) + " " + page + " " + t("agencies_of", lang) + " " + totalPages : "")}
          </p>

          {!loading && filteredAgencies.length === 0 ? (
            <div className="text-center py-20 bg-white rounded-2xl ring-1 ring-black/5">
              <p className="text-navy font-semibold mb-1">{t("agencies_none_match", lang)}</p>
              <p className="text-slate text-sm mb-5">{t("agencies_widen_search", lang)}</p>
              <button
                onClick={clearFilters}
                className="bg-swiss-red text-white text-sm font-semibold px-5 py-2.5 rounded-full transition-all duration-200 hover:brightness-110"
              >
                {t("agencies_clear_filters", lang)}
              </button>
            </div>
          ) : (
            <div className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 pb-10 items-stretch">
              {pagedAgencies.map((agency, index) => (
                <AgencyCard
                  key={agency.id}
                  agency={agency}
                  index={index}
                  style={cardWrapperStyle(index)}
                  selected={compareIds.includes(agency.id)}
                  onToggleCompare={toggleCompare}
                  selectionDisabled={compareIds.length >= 3 && !compareIds.includes(agency.id)}
                />
              ))}
            </div>
          )}

          {totalPages > 1 ? (
            <div className="flex items-center justify-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="text-sm font-semibold px-4 py-2 rounded-full ring-1 ring-gray-200 text-navy disabled:opacity-30 disabled:cursor-not-allowed hover:bg-navy hover:text-white hover:-translate-y-0.5 transition-all duration-200"
              >
                {t("agencies_prev", lang)}
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                <button
                  key={p}
                  onClick={() => setPage(p)}
                  className={
                    p === page
                      ? "w-9 h-9 rounded-full text-sm font-semibold bg-swiss-red text-white shadow-md shadow-swiss-red/30"
                      : "w-9 h-9 rounded-full text-sm font-semibold text-navy ring-1 ring-gray-200 hover:bg-gray-100"
                  }
                >
                  {p}
                </button>
              ))}
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="text-sm font-semibold px-4 py-2 rounded-full ring-1 ring-gray-200 text-navy disabled:opacity-30 disabled:cursor-not-allowed hover:bg-navy hover:text-white hover:-translate-y-0.5 transition-all duration-200"
              >
                {t("agencies_next", lang)}
              </button>
            </div>
          ) : null}
        </main>
      </section>

      {compareAgencyObjects.length > 0 ? (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-4 bg-navy rounded-full shadow-[0_20px_50px_-10px_rgba(0,0,0,0.5)] ring-1 ring-white/10 pl-4 pr-2 py-2">
          <div className="flex items-center -space-x-2">
            {compareAgencyObjects.map((agency, i) => (
              <div
                key={agency.id}
                className="relative w-9 h-9 rounded-full flex items-center justify-center text-white font-bold text-xs shadow-md ring-2 ring-navy"
                style={{ backgroundImage: AVATAR_GRADIENTS[i % AVATAR_GRADIENTS.length] }}
                title={agency.name}
              >
                {getInitials(agency.name)}
                <button
                  type="button"
                  onClick={() => toggleCompare(agency.id)}
                  className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-white text-navy text-[10px] font-bold flex items-center justify-center shadow"
                  aria-label={"Remove " + agency.name}
                >
                  &#10005;
                </button>
              </div>
            ))}
          </div>
          <span className="text-white/70 text-xs font-medium pr-1">
            {compareAgencyObjects.length} {t("agencies_selected_of_3", lang)}
          </span>
          <button
            type="button"
            onClick={goToCompare}
            disabled={compareAgencyObjects.length < 2}
            className="bg-swiss-red text-white text-sm font-semibold px-5 py-2.5 rounded-full transition-all duration-200 hover:brightness-110 hover:-translate-y-0.5 disabled:opacity-40 disabled:cursor-not-allowed disabled:translate-y-0 disabled:hover:brightness-100"
          >
            {t("agencies_compare_btn", lang)}
          </button>
        </div>
      ) : null}
    </div>
  );
}

export default Agencies;