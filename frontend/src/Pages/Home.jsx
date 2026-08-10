import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getAgencies, getRecentReviews } from "../api";
import Quiz from "../Quiz";
import Hero3D from "../Hero3D";
import ReviewsCarousel from "../ReviewsCarousel";
import AgencyCard from "../AgencyCard";
import { AVATAR_GRADIENTS, getInitials, CATEGORY_COLORS } from "../agencyUtils";
import { t, useLanguage } from "../i18n";

const CATEGORIES = [
  { name: "Artificial Intelligence", trending: true },
  { name: "AI Automation", trending: true },
  { name: "AI Chatbot", trending: true },
  { name: "Appointment Automation", trending: true },
  { name: "Web Design", trending: false },
  { name: "Paid Ads", trending: false },
  { name: "SEO", trending: false },
  { name: "Social Media", trending: false },
  { name: "Email Marketing", trending: true },
  { name: "Lead Generation", trending: false },
  { name: "Content Marketing", trending: false },
  { name: "Branding & Design", trending: false },
];

// One simple, recognizable line-icon path per category - reused from
// icon vocabulary already established elsewhere in this project (the
// sparkle here is the exact same path as the AI Advisor's own icon)
// rather than inventing a new visual language just for this grid.
const CATEGORY_ICON_PATHS = {
  "Artificial Intelligence": "M12 3L13.8 9.2L20 11L13.8 12.8L12 19L10.2 12.8L4 11L10.2 9.2L12 3Z",
  "AI Automation": "M12 8a4 4 0 100 8 4 4 0 000-8zm8.94 3a7.97 7.97 0 00-.62-2.39l1.6-1.24-2-3.46-1.87.75a8.06 8.06 0 00-2.07-1.2L15.5 1h-4l-.48 2.46a8.06 8.06 0 00-2.07 1.2l-1.87-.75-2 3.46 1.6 1.24A7.97 7.97 0 003.06 11H1v2h2.06a7.97 7.97 0 00.62 2.39l-1.6 1.24 2 3.46 1.87-.75a8.06 8.06 0 002.07 1.2L8.5 23h4l.48-2.46a8.06 8.06 0 002.07-1.2l1.87.75 2-3.46-1.6-1.24a7.97 7.97 0 00.62-2.39H23v-2h-2.06z",
  "AI Chatbot": "M4 4h16a1 1 0 011 1v11a1 1 0 01-1 1H9l-5 4v-4H4a1 1 0 01-1-1V5a1 1 0 011-1z",
  "Appointment Automation": "M7 3v3M17 3v3M4 9h16M5 6h14a1 1 0 011 1v13a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1z",
  "Web Design": "M4 5h16a1 1 0 011 1v12a1 1 0 01-1 1H4a1 1 0 01-1-1V6a1 1 0 011-1zM3 9h18",
  "Paid Ads": "M3 11v2a1 1 0 001 1h2l5 4V6L6 10H4a1 1 0 00-1 1zm14.5 -3a5 5 0 010 8M15 10a2.5 2.5 0 010 4",
  "SEO": "M11 4a7 7 0 100 14 7 7 0 000-14zm10 17l-5.6-5.6",
  "Social Media": "M9 11a3 3 0 100-6 3 3 0 000 6zm7-1a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM2 20c0-3.3 3.1-6 7-6s7 2.7 7 6M15.5 14.5c3 .3 5.5 2.6 5.5 5.5",
  "Email Marketing": "M3 6h18v12a1 1 0 01-1 1H4a1 1 0 01-1-1V6zM3 6l9 7 9-7",
  "Lead Generation": "M3 4h18l-7 9v6l-4 2v-8L3 4z",
  "Content Marketing": "M6 3h9l5 5v13a1 1 0 01-1 1H6a1 1 0 01-1-1V4a1 1 0 011-1zM14 3v5h5M8 13h8M8 17h5",
  "Branding & Design": "M4 20l4-1 11-11-3-3L5 16l-1 4zM15 5l3 3",
};

// Query text follows the selected language (it's what a person would
// actually type); the fake result data (agency names, canton codes, CHF
// pricing) stays as-is regardless of language, same as everywhere else
// structural/factual data is kept separate from translated prose.
function getDemoQueries(lang) {
  return [
    {
      query: t("home_demo_query1", lang),
      results: [
        { name: "SEOX GmbH", meta: "Bern, BE - CHF 100-160/mo" },
        { name: "Zumo SEO", meta: "Winterthur, ZH - CHF 100-155/mo" },
      ],
    },
    {
      query: t("home_demo_query2", lang),
      results: [
        { name: "Fire8 Online Marketing", meta: "Zurich, ZH - CHF 95-150/mo" },
        { name: "Swiss Helden", meta: "Zurich, ZH - CHF 90-145/mo" },
      ],
    },
    {
      query: t("home_demo_query3", lang),
      results: [{ name: "MediaCharge", meta: "Basel, BS - CHF 90-140/mo" }],
    },
    {
      query: t("home_demo_query4", lang),
      results: [{ name: "iGrowth GmbH", meta: "Baar, ZG - CHF 110-160/mo" }],
    },
  ];
}

// The same purple-to-cyan gradient used everywhere the AI Growth Advisor
// appears throughout the app (its avatar bubble, the sparkle icon, etc.) -
// reused here deliberately so this reads as the same feature, not a new one.
const AI_GRADIENT = "linear-gradient(135deg, #8B5CF6, #36BFFA)";

// Shows the agency's real logo when set and it loads successfully; falls
// back to the gradient-initials avatar otherwise - same pattern used on
// AgencyCard, AgencyProfile, and Compare.
function SpotlightAvatar({ agency, gradient }) {
  const [imgFailed, setImgFailed] = useState(false);
  const showLogo = agency.logo_url && !imgFailed;

  return (
    <div
      className={
        "w-14 h-14 rounded-xl flex items-center justify-center font-bold text-base mb-4 shadow-md overflow-hidden " +
        (showLogo ? "bg-white" : "text-white")
      }
      style={showLogo ? undefined : { backgroundImage: gradient }}
    >
      {showLogo ? (
        <img
          src={agency.logo_url}
          alt=""
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain p-1.5"
        />
      ) : (
        getInitials(agency.name)
      )}
    </div>
  );
}

function StarRating({ rating, count }) {
  const stars = rating > 0 ? "*".repeat(Math.round(rating)) : "New";
  const label = rating > 0 ? rating.toFixed(1) + (count > 0 ? " (" + count + ")" : "") : "";
  return (
    <div className="flex items-center justify-center gap-1 text-xs text-slate">
      <span style={{ color: "#C8A45D" }}>{stars}</span>
      <span>{label}</span>
    </div>
  );
}

function useTypewriterDemo(demoQueries) {
  const [demoIndex, setDemoIndex] = useState(0);
  const [typedLength, setTypedLength] = useState(0);
  const [showResults, setShowResults] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    const current = demoQueries[demoIndex].query;

    if (!showResults && typedLength < current.length) {
      timerRef.current = setTimeout(function () {
        setTypedLength(typedLength + 1);
      }, 45);
    } else if (!showResults && typedLength >= current.length) {
      timerRef.current = setTimeout(function () {
        setShowResults(true);
      }, 350);
    } else if (showResults) {
      timerRef.current = setTimeout(function () {
        setShowResults(false);
        setTypedLength(0);
        setDemoIndex(function (prev) {
          return (prev + 1) % demoQueries.length;
        });
      }, 2400);
    }

    return function () {
      clearTimeout(timerRef.current);
    };
  }, [demoIndex, typedLength, showResults, demoQueries]);

  return {
    typedText: demoQueries[demoIndex].query.slice(0, typedLength),
    results: demoQueries[demoIndex].results,
    showResults,
  };
}

function useVoiceSearch(onResult) {
  const [listening, setListening] = useState(false);
  const [supported, setSupported] = useState(false);
  const [error, setError] = useState("");
  const recognitionRef = useRef(null);
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;

  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;
    setSupported(true);

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setError("");
      setListening(true);
    };
    recognition.onend = () => setListening(false);
    recognition.onerror = (event) => {
      setListening(false);
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setError("blocked");
      } else if (event.error === "no-speech") {
        setError("nospeech");
      } else {
        setError("unavailable");
      }
    };
    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      onResultRef.current(transcript);
    };

    recognitionRef.current = recognition;
    return () => recognition.abort();
  }, []);

  function start() {
    if (!recognitionRef.current || listening) return;
    try {
      recognitionRef.current.start();
    } catch {
      // Already running - ignore, user can retry.
    }
  }

  return { supported, listening, start, error };
}

function Home() {
  const navigate = useNavigate();
  const lang = useLanguage();
  const [agencies, setAgencies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [reviews, setReviews] = useState([]);
  const [mounted, setMounted] = useState(false);
  const [spotlightDisplayIndex, setSpotlightDisplayIndex] = useState(0);
  const [spotlightPhase, setSpotlightPhase] = useState("idle");
  const demoQueries = getDemoQueries(lang);
  const demo = useTypewriterDemo(demoQueries);
  const voice = useVoiceSearch((transcript) => setSearchTerm(transcript));

  const previewQuery = searchTerm || demo.typedText;
  const previewResults = (() => {
    const words = previewQuery.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
    if (words.length === 0) return [];
    return agencies
      .filter((a) => {
        const haystack = (a.name + " " + a.city + " " + (a.description || "")).toLowerCase();
        return words.some((w) => haystack.includes(w));
      })
      .slice(0, 3);
  })();

  useEffect(() => {
    getRecentReviews(6).then(setReviews);
  }, []);

  useEffect(() => {
    if (window.location.hash === "#quiz") {
      const el = document.getElementById("quiz");
      if (el) {
        setTimeout(() => el.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
      }
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    getAgencies({}).then((data) => {
      setAgencies(data);
      setLoading(false);
      setTimeout(function () {
        setMounted(true);
      }, 30);
    });
  }, []);

  useEffect(() => {
    if (agencies.length === 0) return undefined;
    const interval = setInterval(function () {
      setSpotlightPhase("exiting");
    }, 2800);
    return function () {
      clearInterval(interval);
    };
  }, [agencies]);

  useEffect(() => {
    if (spotlightPhase === "exiting") {
      const t = setTimeout(function () {
        setSpotlightDisplayIndex(function (prev) {
          return (prev + 1) % agencies.length;
        });
        setSpotlightPhase("entering");
      }, 600);
      return function () {
        clearTimeout(t);
      };
    }
    if (spotlightPhase === "entering") {
      const t = setTimeout(function () {
        setSpotlightPhase("idle");
      }, 30);
      return function () {
        clearTimeout(t);
      };
    }
    return undefined;
  }, [spotlightPhase, agencies.length]);

  const topAgencies = agencies
    .slice()
    .sort((a, b) => (b.average_rating || 0) - (a.average_rating || 0) || (b.review_count || 0) - (a.review_count || 0))
    .slice(0, 6);

  function cardWrapperStyle(index) {
    const delay = (index % 6) * 80;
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

  function goToDirectory(params) {
    const query = new URLSearchParams(params).toString();
    navigate(query ? "/agencies?" + query : "/agencies");
  }

  function handleSearchSubmit(e) {
    e.preventDefault();
    goToDirectory(searchTerm ? { search: searchTerm } : {});
  }

  function spotlightStyle() {
    if (spotlightPhase === "exiting") {
      return {
        opacity: 0,
        transform: "perspective(1200px) translateX(-140px) rotateY(-35deg)",
        transition: "opacity 0.6s ease-out, transform 0.6s cubic-bezier(0.2, 0.8, 0.2, 1)",
      };
    }
    if (spotlightPhase === "entering") {
      return {
        opacity: 0,
        transform: "perspective(1200px) translateX(140px) rotateY(35deg)",
        transition: "none",
      };
    }
    return {
      opacity: 1,
      transform: "perspective(1200px) translateX(0px) rotateY(0deg)",
      transition: "opacity 0.6s ease-out, transform 0.6s cubic-bezier(0.2, 0.8, 0.2, 1)",
    };
  }

  const dotBg = {
    backgroundImage: "radial-gradient(#c8cdd4 1px, transparent 1px)",
    backgroundSize: "22px 22px",
  };

  const heroGridBg = {
    backgroundImage:
      "linear-gradient(rgba(200,164,93,0.15) 1px, transparent 1px), linear-gradient(90deg, rgba(200,164,93,0.15) 1px, transparent 1px)",
    backgroundSize: "32px 32px",
  };

  const spotlightAgency = agencies[spotlightDisplayIndex];

  return (
    <div>
    <section className="relative bg-gradient-to-b from-navy to-navy-surface px-6 py-20 overflow-hidden">
        <div className="absolute inset-0 pointer-events-none" style={heroGridBg}></div>
        <div className="absolute top-10 right-10 w-72 h-72 rounded-full bg-cyan/20 blur-[100px] pointer-events-none"></div>
        <div className="absolute bottom-0 left-10 w-64 h-64 rounded-full bg-gold/20 blur-[100px] pointer-events-none"></div>

        <div className="max-w-7xl mx-auto grid lg:grid-cols-2 gap-16 xl:gap-24 items-center relative z-10 px-2 sm:px-0">
          <div>
            <p className="text-cyan text-xs font-semibold tracking-widest uppercase mb-4">
              {t("home_hero_eyebrow", lang)}
            </p>
            <h1 className="text-4xl sm:text-5xl font-semibold text-warm-white mb-5 leading-tight">
              {t("home_hero_title_line1", lang)}<br />{t("home_hero_title_line2", lang)}
            </h1>
            <p className="text-base max-w-xl mb-8" style={{ color: "#c3cad3" }}>
              {t("home_hero_subtitle", lang)}
            </p>

            <form onSubmit={handleSearchSubmit} className="flex gap-2 mb-1">
              <div className="relative flex-1">
                <input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={t("home_search_eg", lang) + ' "' + demo.typedText + '"'}
                  className="w-full bg-white/95 rounded-full pl-5 pr-14 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-gold transition-shadow"
                />
                {voice.supported ? (
                  <button
                    type="button"
                    onClick={voice.start}
                    title={voice.listening ? t("home_voice_listening", lang) : t("home_voice_search", lang)}
                    className={
                      "absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full flex items-center justify-center transition-all duration-200 text-white shadow-md " +
                      (voice.listening
                        ? "bg-swiss-red-hover ring-4 ring-swiss-red/30 animate-pulse"
                        : "bg-swiss-red hover:bg-swiss-red-hover hover:scale-105")
                    }
                  >
                    <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5">
                      <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
                      <path d="M5.5 11.5C5.5 15.09 8.41 18 12 18C15.59 18 18.5 15.09 18.5 11.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                      <path d="M12 18V21M9 21H15" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                    </svg>
                  </button>
                ) : null}
              </div>
              <button
                type="submit"
                className="bg-gold text-white text-sm font-semibold px-5 py-3 rounded-full transition-all duration-200 hover:brightness-110 hover:shadow-lg hover:shadow-gold/40 hover:-translate-y-0.5"
              >
                {t("home_search_btn", lang)}
              </button>
            </form>

            {voice.error ? (
              <p className="text-xs text-gold mb-3">{t("home_voice_err_" + voice.error, lang)}</p>
            ) : (
              <div className="mb-3" />
            )}

            <div className="flex items-center gap-3 mb-6">
              <div className="h-px flex-1 bg-white/10"></div>
              <span className="text-[11px] font-semibold tracking-widest uppercase" style={{ color: "#8a94a3" }}>{t("home_or", lang)}</span>
              <div className="h-px flex-1 bg-white/10"></div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4 mb-8">
            <Link
              to="/ai-advisor"
              className="advisor-bar group relative flex items-start gap-3 rounded-2xl p-4 transition-all duration-300 hover:-translate-y-1 hover:scale-[1.015] overflow-visible ring-1 ring-transparent hover:ring-swiss-red/30"
            >
              <span className="absolute inset-0 rounded-2xl overflow-hidden">
                <span className="advisor-shine"></span>
              </span>
              {[
                { top: "6%", left: "14%", size: 9, delay: "0s", color: "#ffffff" },
                { top: "70%", left: "8%", size: 6, delay: "0.5s", color: "#FDF6E7" },
                { top: "-10%", left: "42%", size: 7, delay: "1.1s", color: "#ffffff" },
                { top: "80%", left: "55%", size: 8, delay: "0.3s", color: "#FDF6E7" },
                { top: "10%", left: "88%", size: 10, delay: "0.9s", color: "#ffffff" },
                { top: "60%", left: "95%", size: 6, delay: "1.5s", color: "#ffffff" },
              ].map((s, i) => (
                <span
                  key={i}
                  className="sparkle-twinkle absolute pointer-events-none"
                  style={{ top: s.top, left: s.left, width: s.size, height: s.size, animationDelay: s.delay }}
                >
                  <svg viewBox="0 0 24 24" fill={s.color} className="w-full h-full">
                    <path d="M12 0 L14.2 9.8 L24 12 L14.2 14.2 L12 24 L9.8 14.2 L0 12 L9.8 9.8 Z" />
                  </svg>
                </span>
              ))}
              <span className="relative w-9 h-9 rounded-full flex items-center justify-center shrink-0">
                <span className="absolute inset-0 rounded-full animate-ping opacity-25" style={{ background: AI_GRADIENT }}></span>
                <span className="relative w-9 h-9 rounded-full flex items-center justify-center text-white shadow-lg ring-2 ring-white/70" style={{ background: AI_GRADIENT }}>
                  <svg viewBox="0 0 24 24" fill="none" className="w-4.5 h-4.5">
                    <path d="M12 3L13.8 9.2L20 11L13.8 12.8L12 19L10.2 12.8L4 11L10.2 9.2L12 3Z" fill="currentColor" />
                  </svg>
                </span>
              </span>
              <span className="relative text-left flex-1 min-w-0">
                <span className="block text-navy text-sm font-bold group-hover:text-swiss-red transition-colors duration-300">{t("home_advisor_q", lang)}</span>
                <span className="block text-xs mt-0.5 font-semibold leading-snug" style={{ color: "#7a5f28" }}>{t("home_advisor_sub", lang)}</span>
              </span>
              <svg viewBox="0 0 24 24" fill="none" className="relative w-4.5 h-4.5 text-navy/40 group-hover:text-swiss-red group-hover:translate-x-0.5 transition-all duration-200 shrink-0 mt-2">
                <path d="M9 5L16 12L9 19" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Link>

            {/* Equal prominence, deliberately - the curated Advisor above
                and this broadcast-style board are two different, both
                legitimate ways to find an agency, not a primary path and
                an afterthought. Distinct navy/cyan styling (vs the
                advisor's gold) keeps them visually distinguishable rather
                than looking like duplicate CTAs. */}
            <Link
              to="/post-project"
              className="group relative flex items-start gap-3 rounded-2xl p-4 transition-all duration-300 hover:-translate-y-1 hover:scale-[1.015] ring-1 ring-white/10 hover:ring-cyan/40"
              style={{ background: "linear-gradient(135deg, #1B2A41, #0F1B2E)" }}
            >
              <span className="relative w-9 h-9 rounded-full flex items-center justify-center shrink-0" style={{ background: "linear-gradient(135deg, #36BFFA, #1B8FD1)" }}>
                <svg viewBox="0 0 24 24" fill="none" className="w-4.5 h-4.5 text-white">
                  <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                </svg>
              </span>
              <span className="relative text-left flex-1 min-w-0">
                <span className="block text-white text-sm font-bold group-hover:text-cyan transition-colors duration-300">{t("home_project_q", lang)}</span>
                <span className="block text-xs mt-0.5 font-semibold text-white/70 leading-snug">{t("home_project_sub", lang)}</span>
              </span>
              <svg viewBox="0 0 24 24" fill="none" className="relative w-4.5 h-4.5 text-white/40 group-hover:text-cyan group-hover:translate-x-0.5 transition-all duration-200 shrink-0 mt-2">
                <path d="M9 5L16 12L9 19" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Link>
            </div>
            <style>{`
              .advisor-bar {
                background: linear-gradient(135deg, #F6DFAE, #EAC474);
                animation: advisor-glow 2.6s ease-in-out infinite;
              }
              .advisor-bar:hover {
                animation: advisor-glow-hover 1.4s ease-in-out infinite;
              }
              .advisor-shine {
                position: absolute;
                top: -20%;
                left: -70%;
                width: 45%;
                height: 140%;
                background: linear-gradient(100deg, transparent 0%, rgba(255,255,255,0.05) 30%, rgba(255,255,255,0.85) 50%, rgba(255,255,255,0.05) 70%, transparent 100%);
                transform: skewX(-18deg);
                animation: advisor-sweep 2.6s ease-in-out infinite;
                pointer-events: none;
              }
              .advisor-bar:hover .advisor-shine {
                animation: advisor-sweep 1.3s ease-in-out infinite;
              }
              .sparkle-twinkle {
                animation: sparkle-twinkle 2.2s ease-in-out infinite;
                transform-origin: center;
              }
              @keyframes sparkle-twinkle {
                0%, 100% { opacity: 0; transform: scale(0) rotate(0deg); }
                50% { opacity: 1; transform: scale(1) rotate(50deg); }
              }
              @keyframes advisor-sweep {
                0% { left: -70%; }
                60% { left: 130%; }
                100% { left: 130%; }
              }
              @keyframes advisor-glow {
                0%, 100% { box-shadow: 0 10px 20px -12px rgba(200,164,93,0.5); }
                50% { box-shadow: 0 12px 26px -10px rgba(200,164,93,0.75), 0 0 12px 1px rgba(200,164,93,0.35); }
              }
              @keyframes advisor-glow-hover {
                0%, 100% { box-shadow: 0 12px 24px -10px rgba(227,38,54,0.35), 0 0 10px 1px rgba(200,164,93,0.4); }
                50% { box-shadow: 0 14px 30px -8px rgba(227,38,54,0.45), 0 0 16px 2px rgba(200,164,93,0.5); }
              }
            `}</style>

            </div>

          <div className="relative">
            <div className="absolute -top-4 left-1/2 -translate-x-1/2 z-10">
              <span className="inline-flex items-center gap-2 bg-white shadow-[0_8px_20px_-8px_rgba(0,0,0,0.3)] ring-1 ring-black/5 rounded-full pl-2.5 pr-3.5 py-1.5">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                </span>
                <span className="text-navy text-[10px] font-bold tracking-widest uppercase">{t("home_matching_live", lang)}</span>
              </span>
            </div>
            <div className="bg-white rounded-2xl shadow-[0_40px_90px_-15px_rgba(0,0,0,0.6)] overflow-hidden mt-4 relative ring-1 ring-black/5">
              <div className="bg-gray-100 px-4 py-2.5 flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-red-400"></span>
                <span className="w-2.5 h-2.5 rounded-full bg-yellow-400"></span>
                <span className="w-2.5 h-2.5 rounded-full bg-green-400"></span>
                <span className="ml-3 bg-white text-slate text-xs rounded-full px-3 py-0.5">swissagency.io/search</span>
              </div>
              <div className="p-5 min-h-[220px] relative">
                <div className="flex items-center gap-2 bg-gray-50 rounded-full px-4 py-2.5 mb-4">
                  <span className="text-slate">&#128269;</span>
                  <span className="text-navy text-sm">
                    {previewQuery}
                    {!searchTerm ? <span className="animate-pulse">|</span> : null}
                  </span>
                </div>
                <div className="space-y-2">
                  {previewResults.length > 0
                    ? previewResults.map(function (agency, i) {
                        return (
                          <Link
                            to={"/agencies/" + agency.id}
                            key={agency.id}
                            className="flex items-center gap-3 bg-gray-50 ring-1 ring-gray-200 rounded-xl px-4 py-3 shadow-sm transition-all duration-500 hover:bg-white hover:ring-swiss-red/30"
                            style={{ transitionDelay: i * 100 + "ms" }}
                          >
                            <span
                              className="w-8 h-8 rounded-lg flex items-center justify-center text-white font-bold text-xs shrink-0"
                              style={{ backgroundImage: AVATAR_GRADIENTS[i % AVATAR_GRADIENTS.length] }}
                            >
                              {getInitials(agency.name)}
                            </span>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-semibold text-navy truncate">{agency.name}</p>
                              <p className="text-xs text-slate truncate">
                                {agency.city}, {agency.canton}
                                {agency.pricing_min ? " - CHF " + agency.pricing_min + "-" + agency.pricing_max + "/mo" : ""}
                              </p>
                            </div>
                            <span className="text-xs font-semibold text-swiss-red shrink-0">{t("home_view", lang)}</span>
                          </Link>
                        );
                      })
                    : (
                      <p className="text-slate text-xs px-1 pt-2">
                        {loading ? t("home_loading_agencies", lang) : t("home_no_live_matches", lang)}
                      </p>
                    )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Real, honest numbers only - "vetted agencies" is the actual
            live count already loaded on this page, "cantons covered" is
            a true structural fact about the platform (Switzerland has
            exactly 26, and every one is supported), and "service
            categories" is the real count of the list below. Deliberately
            NOT copying invented numbers like a specific project count or
            satisfaction percentage this platform doesn't actually have
            data for - a trust section that states something false is
            worse than no trust section at all. */}
        <div className="max-w-7xl mx-auto mt-16 relative z-10">
          <p className="text-[10px] font-bold tracking-widest uppercase text-center mb-5" style={{ color: "#8a94a3" }}>{t("home_trusted_by", lang)}</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-12">
            {[
              [agencies.length > 0 ? agencies.length + "+" : "\u2014", t("home_stat_agencies", lang)],
              ["26", t("home_stat_cantons", lang)],
              [String(CATEGORIES.length), t("home_stat_categories", lang)],
              [t("home_stat_free", lang), t("home_stat_free_sub", lang)],
            ].map(([value, label]) => (
              <div key={label} className="text-center">
                <p className="text-2xl font-bold text-white">{value}</p>
                <p className="text-[11px] mt-0.5" style={{ color: "#8a94a3" }}>{label}</p>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-3xl shadow-[0_30px_70px_-25px_rgba(0,0,0,0.5)] ring-1 ring-black/5 p-5 sm:p-6">
            <p className="text-base font-bold text-navy mb-4">{t("home_popular_services", lang)}</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {CATEGORIES.map((cat) => {
                const color = CATEGORY_COLORS[cat.name] || "#0E223D";
                return (
                  <button
                    key={cat.name}
                    onClick={() => goToDirectory({ service: cat.name })}
                    className="relative flex flex-col items-center gap-1.5 text-center px-2 py-2.5 rounded-xl ring-1 ring-black/5 hover:ring-black/10 hover:-translate-y-0.5 transition-all duration-200"
                    style={{ backgroundColor: color + "0D" }}
                  >
                    {cat.trending ? (
                      <span className="absolute top-1 right-1 bg-swiss-red text-white text-[7px] font-extrabold px-1 py-0.5 rounded-full">{t("home_new_badge", lang)}</span>
                    ) : null}
                    <span
                      className="w-8 h-8 rounded-lg flex items-center justify-center"
                      style={{ backgroundColor: color + "1F" }}
                    >
                      <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" style={{ color }}>
                        <path d={CATEGORY_ICON_PATHS[cat.name]} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </span>
                    <span className="text-[11px] font-semibold text-navy leading-tight">{cat.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {spotlightAgency ? (
        <section className="relative bg-navy-surface px-6 py-16 overflow-hidden">
          <div className="absolute top-0 right-0 w-96 h-96 rounded-full bg-swiss-red/10 blur-[120px] pointer-events-none"></div>
          <div className="max-w-5xl mx-auto grid lg:grid-cols-2 gap-10 items-center relative z-10">
            <div>
              <span className="inline-block bg-white/10 text-cyan text-xs font-semibold tracking-widest uppercase px-3 py-1.5 rounded-full mb-4 transition-colors duration-200 hover:bg-swiss-red/20 hover:text-white">
                {t("home_featured_badge", lang)}
              </span>
              <h2 className="text-3xl font-semibold text-warm-white mb-4">
                {t("home_spotlight_title_pre", lang)} <span className="text-swiss-red">{t("home_spotlight_title_highlight", lang)}</span>
              </h2>
              <p className="text-sm max-w-md" style={{ color: "#c3cad3" }}>
                {t("home_spotlight_subtitle", lang)}
              </p>
            </div>

            <div className="relative h-64 flex items-center justify-center" style={{ perspective: "1200px" }}>
              <div className="absolute w-80 h-48 bg-swiss-red/10 rounded-2xl -rotate-6 translate-x-8"></div>
              <div className="absolute w-80 h-48 bg-swiss-red/15 rounded-2xl rotate-3 -translate-x-6"></div>
              <div
                style={spotlightStyle()}
                className="relative w-80 bg-white rounded-2xl shadow-2xl ring-2 ring-swiss-red/15 p-6 flex flex-col items-center text-center"
              >
                <SpotlightAvatar
                  agency={spotlightAgency}
                  gradient={AVATAR_GRADIENTS[spotlightDisplayIndex % AVATAR_GRADIENTS.length]}
                />
                <StarRating rating={spotlightAgency.average_rating} count={spotlightAgency.review_count} />
                <h3 className="text-lg font-semibold text-navy mt-2">{spotlightAgency.name}</h3>
                <p className="text-sm text-slate">{spotlightAgency.city}, {spotlightAgency.canton}</p>
                <Link
                  to={"/agencies/" + spotlightAgency.id}
                  className="inline-block mt-4 bg-navy text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition-all duration-200 hover:bg-swiss-red hover:-translate-y-0.5 hover:shadow-lg"
                >
                  {t("home_visit_profile", lang)}
                </Link>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      <div id="quiz" className="max-w-3xl mx-auto -mt-10 px-6 relative z-10">
        <div className="bg-white rounded-2xl shadow-xl">
          <Quiz />
        </div>
      </div>

      <section className="relative bg-gray-50" style={dotBg}>
        <main className="max-w-5xl mx-auto py-20 px-6 relative z-10">
          <div className="flex items-center justify-between mb-1">
            <h2 className="text-2xl font-semibold text-navy">{t("home_top_rated", lang)}</h2>
            <Link
              to="/agencies"
              className="hidden sm:inline-block text-sm font-semibold text-swiss-red hover:underline"
            >
              {t("home_view_all", lang)}
            </Link>
          </div>
          <p className="text-slate text-sm mb-10">{t("home_top_rated_subtitle", lang)}</p>

          {loading && <p className="text-slate">{t("home_loading_agencies", lang)}</p>}
          {!loading && topAgencies.length === 0 && (
            <p className="text-slate">{t("home_no_agencies_yet", lang)}</p>
          )}

          <div className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 pb-4 items-stretch">
            {topAgencies.map((agency, index) => (
              <AgencyCard key={agency.id} agency={agency} index={index} style={cardWrapperStyle(index)} />
            ))}
          </div>

          <div className="text-center mt-4 sm:hidden">
            <Link
              to="/agencies"
              className="inline-block bg-swiss-red text-white text-sm font-semibold px-6 py-3 rounded-full transition-all duration-200 hover:brightness-110"
            >
              {t("home_view_all", lang)}
            </Link>
          </div>
          <div className="text-center mt-10 hidden sm:block">
            <Link
              to="/agencies"
              className="inline-block bg-white ring-1 ring-gray-200 text-navy text-sm font-semibold px-6 py-3 rounded-full transition-all duration-200 hover:bg-navy hover:text-white hover:-translate-y-0.5 hover:shadow-lg"
            >
              {t("home_browse_full_directory", lang)}
            </Link>
          </div>

          {reviews.length > 0 ? (
            <div className="mt-16">
              <h2 className="text-2xl font-semibold text-navy mb-6">{t("home_recent_reviews", lang)}</h2>
              <ReviewsCarousel reviews={reviews} background="gray-50" />
            </div>
          ) : null}
        </main>
      </section>
    </div>
  );
}

export default Home;