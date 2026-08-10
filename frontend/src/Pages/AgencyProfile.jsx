import { useEffect, useRef, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { getAgency, submitReview, getSimilarToService, createLead, askAgencyQuestion, transcribeAudio } from "../api";
import ReviewsCarousel from "../ReviewsCarousel";
import { getCategoryColor, getInitials, AVATAR_GRADIENTS } from "../agencyUtils";
import { getAgencyHeroType, getServiceIcon } from "../agencyHero";
import { useAudioRecorder } from "../useAudioRecorder";
import { matchAffirmation, matchRejection } from "../voiceMatch";
import { speak, stopSpeaking } from "../speech";

// Backend runs on a fixed local port in dev - uploaded image URLs come
// back as relative "/static/..." paths, so they need this prefix to
// actually resolve from the frontend's own origin.
const API_ORIGIN = "http://127.0.0.1:8001";


function IconTeam(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" {...props}>
      <circle cx="9" cy="8" r="3" stroke="currentColor" strokeWidth="1.6" />
      <path d="M3.5 19c0-3 2.5-5 5.5-5s5.5 2 5.5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="16.5" cy="8.5" r="2.3" stroke="currentColor" strokeWidth="1.5" />
      <path d="M14.5 12.5c2.5 0.3 4.5 2 4.5 4.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
function IconCalendar(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" {...props}>
      <rect x="3.5" y="5" width="17" height="15" rx="2.5" stroke="currentColor" strokeWidth="1.6" />
      <path d="M3.5 9.5H20.5" stroke="currentColor" strokeWidth="1.6" />
      <path d="M8 3V6.5M16 3V6.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
function IconTag(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" {...props}>
      <path d="M11.5 3.5H6.5C5 3.5 3.5 5 3.5 6.5V11.5C3.5 12.2 3.8 12.9 4.3 13.4L12.6 21.7C13.3 22.4 14.5 22.4 15.2 21.7L20.7 16.2C21.4 15.5 21.4 14.3 20.7 13.6L12.4 5.3C11.9 4.8 11.2 4.5 10.5 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="8" cy="8.5" r="1.3" fill="currentColor" />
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




const HERO_THEMES = {
  ai: {
    eyebrow: "AI & AUTOMATION",
    title: (name) => `Build smarter systems with ${name}`,
    subtitle:
      "Explore AI agents, workflow automation and intelligent customer experiences.",
    accent: ["#36BFFA", "#8B5CF6", "#E32636"],
  },
  seo: {
    eyebrow: "SEARCH GROWTH",
    title: (name) => `Strengthen organic visibility with ${name}`,
    subtitle:
      "Review search strategy, content expertise and technical SEO capabilities.",
    accent: ["#36BFFA", "#1F9D70", "#C8A45D"],
  },
  web: {
    eyebrow: "DIGITAL EXPERIENCE",
    title: (name) => `Design better digital experiences with ${name}`,
    subtitle:
      "Explore web design, development and conversion-focused delivery.",
    accent: ["#8B5CF6", "#36BFFA", "#E32636"],
  },
  ads: {
    eyebrow: "PERFORMANCE MARKETING",
    title: (name) => `Turn media spend into momentum with ${name}`,
    subtitle:
      "Review campaign strategy, tracking and paid acquisition capabilities.",
    accent: ["#E32636", "#C8A45D", "#36BFFA"],
  },
  social: {
    eyebrow: "SOCIAL GROWTH",
    title: (name) => `Create stronger brand engagement with ${name}`,
    subtitle:
      "Explore content, community and social campaign capabilities.",
    accent: ["#E32636", "#8B5CF6", "#36BFFA"],
  },
  general: {
    eyebrow: "AGENCY PROFILE",
    title: (name) => `Discover how ${name} supports business growth`,
    subtitle:
      "Review services, strengths, pricing signals and collaboration details.",
    accent: ["#36BFFA", "#C8A45D", "#E32636"],
  },
};

function HeroShell({ agency, theme, children, className = "" }) {
  return (
    <section
      className={
        "relative overflow-hidden px-6 pt-10 pb-24 sm:pb-28 " + className
      }
    >
      <div className="relative z-20 max-w-5xl mx-auto">
        <Link
          to="/agencies"
          className="inline-flex items-center gap-2 text-sm text-cyan hover:text-white transition-colors"
        >
          <span aria-hidden="true">←</span>
          Back to all agencies
        </Link>
      </div>

      {children}

      <div className="relative z-20 max-w-3xl mx-auto text-center pt-12 sm:pt-16">
        <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.07] px-3.5 py-1.5 backdrop-blur-xl">
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{
              backgroundColor: theme.accent[0],
              boxShadow: `0 0 12px ${theme.accent[0]}`,
            }}
          />
          <span className="text-[11px] font-bold tracking-[0.18em] uppercase text-white/70">
            {theme.eyebrow}
          </span>
        </div>

        <h1 className="mt-5 text-3xl sm:text-5xl font-semibold tracking-tight text-white leading-tight">
          {theme.title(agency.name)}
        </h1>

        <p className="mt-4 text-sm sm:text-base leading-relaxed text-white/60 max-w-xl mx-auto">
          {theme.subtitle}
        </p>
      </div>
    </section>
  );
}

function AIHero({ agency, theme }) {
  return (
    <HeroShell
      agency={agency}
      theme={theme}
      className="bg-gradient-to-br from-[#061321] via-[#0b1d35] to-[#211840]"
    >
      <div className="absolute inset-0 agency-ai-grid opacity-45" />
      <div className="absolute left-[8%] top-[31%] hidden lg:block agency-floating-card">
        <div className="agency-mini-card">
          <span className="agency-dot bg-cyan" />
          AI Agent
        </div>
      </div>
      <div className="absolute left-[18%] top-[62%] hidden lg:block agency-floating-card agency-delay-1">
        <div className="agency-mini-card">
          <span className="agency-dot bg-gold" />
          CRM Workflow
        </div>
      </div>
      <div className="absolute right-[8%] top-[31%] hidden lg:block agency-floating-card agency-delay-2">
        <div className="agency-mini-card">
          <span className="agency-dot bg-swiss-red" />
          Voice & Chat
        </div>
      </div>
      <div className="absolute right-[18%] top-[62%] hidden lg:block agency-floating-card agency-delay-3">
        <div className="agency-mini-card">
          <span className="agency-dot bg-cyan" />
          Smart Routing
        </div>
      </div>

      <svg className="absolute inset-0 w-full h-full" viewBox="0 0 1440 430" fill="none" preserveAspectRatio="none">
        <defs>
          <linearGradient id="aiLine" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#36BFFA" stopOpacity="0.08" />
            <stop offset="50%" stopColor="#8B5CF6" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#E32636" stopOpacity="0.08" />
          </linearGradient>
        </defs>
        <g stroke="url(#aiLine)" strokeWidth="1.5">
          <path className="agency-flow-path" d="M145 140 C330 140 430 200 610 215" />
          <path className="agency-flow-path agency-delay-1" d="M265 320 C420 320 520 245 610 215" />
          <path className="agency-flow-path agency-delay-2" d="M1295 140 C1110 140 1010 200 830 215" />
          <path className="agency-flow-path agency-delay-3" d="M1175 320 C1020 320 920 245 830 215" />
        </g>
      </svg>

      <div className="absolute left-1/2 top-[46%] -translate-x-1/2 hidden md:flex">
        <div className="relative w-24 h-24 rounded-full border border-cyan/30 bg-white/[0.06] backdrop-blur-xl shadow-[0_0_65px_rgba(54,191,250,0.18)]">
          <div className="absolute inset-2 rounded-full border border-violet-400/30 animate-[spin_14s_linear_infinite]" />
          <div className="absolute inset-4 rounded-full bg-gradient-to-br from-cyan/20 via-white/5 to-swiss-red/20 flex items-center justify-center text-white">
            <svg viewBox="0 0 64 64" className="w-12 h-12" fill="none">
              <path d="M30 12C22 12 17 17 17 24c-4 2-6 6-6 10 0 6 5 11 11 11h3c1 5 5 8 10 8 6 0 11-5 11-11 5-2 8-6 8-11 0-6-5-11-11-11-2-5-7-8-13-8Z" stroke="currentColor" strokeWidth="2"/>
              <path d="M24 24c4-4 12-4 16 0M22 34c6 4 14 4 20 0M31 17v31" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
              <circle cx="23" cy="29" r="2.2" fill="#36BFFA"/>
              <circle cx="41" cy="29" r="2.2" fill="#E32636"/>
              <circle cx="32" cy="42" r="2.2" fill="#C8A45D"/>
            </svg>
          </div>
        </div>
      </div>
    </HeroShell>
  );
}

function SEOHero({ agency, theme }) {
  return (
    <HeroShell
      agency={agency}
      theme={theme}
      className="bg-gradient-to-br from-[#06191d] via-[#092a32] to-[#10243a]"
    >
      <div className="absolute inset-0 agency-seo-grid opacity-40" />

      <div className="absolute left-[7%] top-[23%] hidden lg:block w-56 rounded-2xl border border-emerald-300/20 bg-white/[0.06] p-4 backdrop-blur-xl shadow-2xl">
        <p className="text-[10px] uppercase tracking-[0.18em] text-white/45">Search visibility</p>
        <div className="mt-3 flex items-end gap-1 h-16">
          {[22, 34, 29, 44, 57, 68, 82].map((height, index) => (
            <span
              key={index}
              className="flex-1 rounded-t-sm bg-gradient-to-t from-cyan/30 to-emerald-300/80"
              style={{ height }}
            />
          ))}
        </div>
      </div>

      <div className="absolute right-[7%] top-[25%] hidden lg:block w-60 rounded-2xl border border-cyan/20 bg-white/[0.055] p-4 backdrop-blur-xl shadow-2xl">
        <div className="flex items-center justify-between">
          <p className="text-[10px] uppercase tracking-[0.18em] text-white/45">Keyword movement</p>
          <span className="text-xs font-semibold text-emerald-300">+28%</span>
        </div>
        <div className="mt-4 space-y-3">
          {["Local discovery", "Technical health", "Content reach"].map((label, index) => (
            <div key={label}>
              <div className="flex justify-between text-[10px] text-white/55">
                <span>{label}</span>
                <span>{[86, 74, 68][index]}%</span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan to-emerald-300"
                  style={{ width: `${[86, 74, 68][index]}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      <svg className="absolute left-1/2 top-[42%] -translate-x-1/2 w-[420px] h-[120px] hidden md:block" viewBox="0 0 420 120" fill="none">
        <path d="M8 94C70 85 96 45 154 55C210 64 237 28 287 34C333 40 360 17 412 12" stroke="url(#seoCurve)" strokeWidth="3" strokeLinecap="round"/>
        <defs>
          <linearGradient id="seoCurve" x1="0" y1="0" x2="420" y2="0">
            <stop stopColor="#36BFFA"/>
            <stop offset="0.52" stopColor="#1F9D70"/>
            <stop offset="1" stopColor="#C8A45D"/>
          </linearGradient>
        </defs>
      </svg>
    </HeroShell>
  );
}

function WebHero({ agency, theme }) {
  return (
    <HeroShell
      agency={agency}
      theme={theme}
      className="bg-gradient-to-br from-[#0a1026] via-[#15193d] to-[#241638]"
    >
      <div className="absolute inset-0 agency-web-grid opacity-35" />

      <div className="absolute left-[7%] top-[24%] hidden lg:block agency-browser-card rotate-[-5deg]">
        <div className="agency-browser-bar">
          <span /><span /><span />
        </div>
        <div className="p-4">
          <div className="h-4 w-24 rounded bg-white/15" />
          <div className="mt-4 grid grid-cols-2 gap-2">
            <div className="h-20 rounded-lg bg-gradient-to-br from-violet-400/30 to-cyan/20" />
            <div className="space-y-2">
              <div className="h-3 rounded bg-white/15" />
              <div className="h-3 rounded bg-white/10" />
              <div className="h-8 rounded-lg bg-swiss-red/35 mt-4" />
            </div>
          </div>
        </div>
      </div>

      <div className="absolute right-[7%] top-[27%] hidden lg:block agency-browser-card rotate-[5deg]">
        <div className="agency-browser-bar">
          <span /><span /><span />
        </div>
        <div className="p-4">
          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2 h-20 rounded-lg bg-gradient-to-br from-cyan/25 to-violet-400/25" />
            <div className="h-20 rounded-lg bg-white/10" />
          </div>
          <div className="mt-3 h-3 rounded bg-white/15" />
          <div className="mt-2 h-3 w-3/4 rounded bg-white/10" />
        </div>
      </div>

      <div className="absolute left-1/2 top-[44%] -translate-x-1/2 hidden md:grid grid-cols-3 gap-3">
        {["UX", "UI", "CRO"].map((label, index) => (
          <div
            key={label}
            className="w-14 h-14 rounded-2xl border border-white/10 bg-white/[0.065] backdrop-blur-xl flex items-center justify-center text-xs font-bold text-white shadow-xl agency-floating-card"
            style={{ animationDelay: `${index * -1.5}s` }}
          >
            {label}
          </div>
        ))}
      </div>
    </HeroShell>
  );
}

function AdsHero({ agency, theme }) {
  return (
    <HeroShell
      agency={agency}
      theme={theme}
      className="bg-gradient-to-br from-[#170b16] via-[#251324] to-[#12243b]"
    >
      <div className="absolute inset-0 agency-ads-grid opacity-35" />

      <div className="absolute left-[6%] top-[24%] hidden lg:block w-60 rounded-2xl border border-swiss-red/20 bg-white/[0.06] p-4 backdrop-blur-xl shadow-2xl">
        <div className="flex justify-between">
          <span className="text-[10px] uppercase tracking-[0.18em] text-white/45">Campaign performance</span>
          <span className="text-xs text-gold">Live</span>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {[
            ["CTR", "6.8%"],
            ["ROAS", "4.2x"],
            ["CPL", "CHF 38"],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl bg-white/[0.07] px-2 py-3 text-center">
              <p className="text-[9px] text-white/45">{label}</p>
              <p className="mt-1 text-sm font-bold text-white">{value}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="absolute right-[6%] top-[24%] hidden lg:block w-60 rounded-2xl border border-gold/20 bg-white/[0.055] p-4 backdrop-blur-xl shadow-2xl">
        <p className="text-[10px] uppercase tracking-[0.18em] text-white/45">Conversion funnel</p>
        <div className="mt-4 space-y-2">
          {[
            ["Reach", "100%"],
            ["Clicks", "62%"],
            ["Leads", "31%"],
            ["Sales", "14%"],
          ].map(([label, width], index) => (
            <div key={label} className="flex items-center gap-3">
              <span className="w-10 text-[10px] text-white/50">{label}</span>
              <div className="h-7 rounded-lg bg-gradient-to-r from-swiss-red/45 to-gold/35" style={{ width }} />
            </div>
          ))}
        </div>
      </div>

      <svg className="absolute left-1/2 top-[46%] -translate-x-1/2 w-[360px] h-[100px] hidden md:block" viewBox="0 0 360 100" fill="none">
        <path d="M4 78L62 54L112 63L170 30L224 42L286 18L356 8" stroke="#E32636" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
        {[4,62,112,170,224,286,356].map((x, index) => (
          <circle key={x} cx={x} cy={[78,54,63,30,42,18,8][index]} r="4" fill={index % 2 ? "#C8A45D" : "#36BFFA"} />
        ))}
      </svg>
    </HeroShell>
  );
}

function SocialHero({ agency, theme }) {
  return (
    <HeroShell
      agency={agency}
      theme={theme}
      className="bg-gradient-to-br from-[#160b1e] via-[#25133a] to-[#10283b]"
    >
      <div className="absolute inset-0 agency-social-grid opacity-35" />

      <div className="absolute left-[8%] top-[22%] hidden lg:block agency-social-card rotate-[-6deg]">
        <div className="h-28 rounded-xl bg-gradient-to-br from-violet-400/35 to-cyan/20" />
        <div className="mt-3 h-3 rounded bg-white/15" />
        <div className="mt-2 h-3 w-2/3 rounded bg-white/10" />
      </div>

      <div className="absolute right-[8%] top-[23%] hidden lg:block agency-social-card rotate-[6deg]">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-swiss-red/50 to-violet-400/50" />
          <div className="flex-1">
            <div className="h-3 rounded bg-white/15" />
            <div className="mt-2 h-2 w-2/3 rounded bg-white/10" />
          </div>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {[1,2,3].map((item) => (
            <div key={item} className="h-14 rounded-lg bg-white/[0.07]" />
          ))}
        </div>
      </div>

      <div className="absolute left-1/2 top-[45%] -translate-x-1/2 hidden md:flex gap-5">
        {[
          ["♥", "18.4k"],
          ["✦", "3.2k"],
          ["↗", "+42%"],
        ].map(([icon, value], index) => (
          <div
            key={value}
            className="rounded-2xl border border-white/10 bg-white/[0.065] px-4 py-3 backdrop-blur-xl shadow-xl text-center agency-floating-card"
            style={{ animationDelay: `${index * -1.3}s` }}
          >
            <p className="text-base text-white">{icon}</p>
            <p className="mt-1 text-xs font-bold text-white">{value}</p>
          </div>
        ))}
      </div>
    </HeroShell>
  );
}

function GeneralHero({ agency, theme }) {
  return (
    <HeroShell
      agency={agency}
      theme={theme}
      className="bg-gradient-to-br from-[#071524] via-[#10243d] to-[#182033]"
    >
      <div className="absolute inset-0 agency-general-grid opacity-35" />

      <div className="absolute left-[7%] top-[29%] hidden lg:grid grid-cols-2 gap-3">
        {["Strategy", "Creative", "Technology", "Growth"].map((label, index) => (
          <div
            key={label}
            className="w-28 rounded-xl border border-white/10 bg-white/[0.055] px-3 py-3 text-[11px] font-semibold text-white/75 backdrop-blur-xl agency-floating-card"
            style={{ animationDelay: `${index * -1.1}s` }}
          >
            <span className="mr-2 text-cyan">●</span>
            {label}
          </div>
        ))}
      </div>

      <div className="absolute right-[7%] top-[25%] hidden lg:block w-60 rounded-2xl border border-white/10 bg-white/[0.055] p-5 backdrop-blur-xl shadow-2xl">
        <p className="text-[10px] uppercase tracking-[0.18em] text-white/45">Agency strengths</p>
        <div className="mt-4 space-y-3">
          {[
            ["Capability depth", 82],
            ["Collaboration", 76],
            ["Delivery speed", 88],
          ].map(([label, score]) => (
            <div key={label}>
              <div className="flex justify-between text-[10px] text-white/55">
                <span>{label}</span>
                <span>{score}%</span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div className="h-full rounded-full bg-gradient-to-r from-cyan via-gold to-swiss-red" style={{ width: `${score}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </HeroShell>
  );
}

function AgencyHero({ agency }) {
  const type = getAgencyHeroType(agency.services || []);
  const theme = HERO_THEMES[type];

  if (type === "ai") return <AIHero agency={agency} theme={theme} />;
  if (type === "seo") return <SEOHero agency={agency} theme={theme} />;
  if (type === "web") return <WebHero agency={agency} theme={theme} />;
  if (type === "ads") return <AdsHero agency={agency} theme={theme} />;
  if (type === "social") return <SocialHero agency={agency} theme={theme} />;
  return <GeneralHero agency={agency} theme={theme} />;
}

function StatTile({ icon, tint, label, value }) {
  return (
    <div className="rounded-xl p-4 flex items-start gap-3" style={{ backgroundColor: tint + "14" }}>
      <div
        className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
        style={{ backgroundColor: tint + "22", color: tint }}
      >
        {icon}
      </div>
      <div>
        <p className="text-slate text-xs">{label}</p>
        <p className="font-semibold text-navy mt-0.5">{value}</p>
      </div>
    </div>
  );
}

// Phase E: scoped agency Q&A. Grounded strictly in this one agency's own
// real profile data (services, description, case studies, certifications,
// team, reviews) - never a general knowledge base. Lets a prospective
// client get a real answer before deciding whether to reach out at all.
function AskAgencyBox({ agencyId, agencyName }) {
  const [messages, setMessages] = useState([]); // { role: "user" | "agency", content }
  const [question, setQuestion] = useState("");
  const [status, setStatus] = useState("idle"); // idle | asking
  const [error, setError] = useState("");
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [handsFree, setHandsFree] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState(null); // transcript awaiting a yes/no, or null
  const recorder = useAudioRecorder(transcribeAudio);
  const scrollRef = useRef(null);
  const handsFreeRef = useRef(false);
  const retryCountRef = useRef(0);
  const pollTimerRef = useRef(null);
  const fallbackTimerRef = useRef(null);
  const pendingConfirmRef = useRef(null);
  pendingConfirmRef.current = pendingConfirm;
  const MAX_AUTO_RETRIES = 3;
  // Below this, a mis-transcription is likely enough that answering it
  // anyway would waste the person's time on a question they didn't
  // actually ask - better to ask them to repeat it than guess.
  const MIN_CONFIDENCE = 0.55;

  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    const interval = setInterval(() => setIsSpeaking(window.speechSynthesis.speaking), 200);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  useEffect(() => {
    return () => {
      stopSpeaking();
      recorder.cancel();
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
      if (fallbackTimerRef.current) clearTimeout(fallbackTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Whisper's raw output often skips capitalization/punctuation on short
  // utterances - this is a real, if modest, gap: fix what's cheaply fixable
  // (capitalize the first letter, add a "?" if nothing else is there, since
  // this box is specifically for asking questions) rather than pretend the
  // transcript is publication-ready as-is.
  function formatTranscript(text) {
    let t = text.trim();
    if (!t) return t;
    t = t.charAt(0).toUpperCase() + t.slice(1);
    if (!/[.!?]$/.test(t)) t += "?";
    return t;
  }

  async function submitQuestion(questionText) {
    const q = (questionText ?? question).trim();
    if (!q || status === "asking") return;
    setStatus("asking");
    setError("");
    setQuestion("");
    setPendingConfirm(null);
    retryCountRef.current = 0;
    // Every question and answer stays in the thread - this is a running
    // conversation with this one agency, not a single-shot box that
    // forgets the last exchange the moment a new question comes in.
    setMessages((prev) => [...prev, { role: "user", content: q }, { role: "agency", content: "" }]);
    try {
      const fullAnswer = await askAgencyQuestion(agencyId, q, (_chunk, fullSoFar) => {
        setMessages((prev) => {
          const updated = prev.slice();
          updated[updated.length - 1] = { role: "agency", content: fullSoFar };
          return updated;
        });
      });
      setStatus("idle");
      speakThenAutoListen(fullAnswer);
    } catch (err) {
      setError(err.message || "Could not get an answer right now.");
      setStatus("idle");
      // Drop the empty placeholder bubble on failure - the question the
      // person asked stays visible, there just isn't an answer for it.
      setMessages((prev) => prev.slice(0, -1));
      if (handsFreeRef.current) startListening();
    }
  }

  // Chrome's speechSynthesis has a known, real reliability problem: the
  // utterance's onend event silently fails to fire sometimes (more often
  // than it should), which was exactly why hands-free felt inconsistent -
  // "sometimes I need to tap the mic, sometimes I don't." Relying on a
  // single event for something this important isn't robust enough, so
  // this uses three independent ways to detect "done speaking," and
  // whichever fires first wins - the others are no-ops after that.
  function speakThenAutoListen(text) {
    if (!handsFreeRef.current) {
      speak(text);
      return;
    }
    if (!("speechSynthesis" in window)) {
      startListening();
      return;
    }
    let fired = false;
    const fire = () => {
      if (fired) return;
      fired = true;
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
      if (fallbackTimerRef.current) clearTimeout(fallbackTimerRef.current);
      startListening();
    };
    speak(text, fire); // layer 1: the normal onend event
    pollTimerRef.current = setInterval(() => {
      // layer 2: actually poll the real speaking state as a backup, in
      // case onend didn't fire even though speech genuinely finished
      if (!window.speechSynthesis.speaking) fire();
    }, 200);
    const estimatedMs = Math.max(2500, text.length * 65); // ~15 chars/sec read-aloud rate, plus buffer
    fallbackTimerRef.current = setTimeout(fire, estimatedMs + 3000); // layer 3: hard timeout, catches everything else
  }

  function handleVoiceResult(data) {
    const transcript = (data.transcript || "").trim();

    // A transcribed question is waiting on "is this the right question?"
    // - every question here is free text with no fixed options to check
    // it against, so this is the same real risk the AI Advisor's
    // open-ended question has, just on EVERY question instead of one.
    // Fully hands-free: it starts listening again immediately for a
    // spoken yes/no, no tap required either way.
    if (pendingConfirmRef.current !== null) {
      if (matchAffirmation(transcript)) {
        const confirmed = pendingConfirmRef.current;
        setPendingConfirm(null);
        submitQuestion(confirmed);
        return;
      }
      if (matchRejection(transcript)) {
        setPendingConfirm(null);
        setQuestion("");
        setError("No problem - please ask your question again.");
        retryOrGiveUp();
        return;
      }
      // Didn't hear a clear yes or no. This used to silently treat the
      // unclear response as a brand new question, replacing whatever was
      // pending - but if the "yes" itself got mis-transcribed into
      // something unrecognizable, that would silently overwrite a
      // perfectly good pending question with garbage, which could then
      // go on to actually get sent. Never replace a pending confirmation
      // on an unclear response - just ask again and keep listening,
      // leaving the original question exactly as it was.
      setError('Please say "yes" or "no" to confirm.');
      setTimeout(() => startListening(), 400);
      return;
    }

    // Confidence is Whisper's own signal, not something we're guessing at
    // - a low-confidence transcript answered anyway is exactly what
    // wastes time: a real answer to a question that wasn't actually
    // asked. Below the threshold, treat it the same as not catching
    // anything, rather than even offering it up for confirmation.
    if (!transcript || (data.confidence != null && data.confidence < MIN_CONFIDENCE)) {
      setError("Didn't catch that clearly - please try again or type your question.");
      retryOrGiveUp();
      return;
    }
    const formatted = formatTranscript(transcript);
    setQuestion(formatted);
    setError("");
    retryCountRef.current = 0;
    setPendingConfirm(formatted);
    setTimeout(() => startListening(), 400);
  }

  function retryOrGiveUp() {
    retryCountRef.current += 1;
    if (handsFreeRef.current && retryCountRef.current <= MAX_AUTO_RETRIES) {
      setTimeout(() => startListening(), 500);
    }
  }

  function startListening() {
    if (recorder.state !== "idle") return;
    stopSpeaking();
    setError("");
    // Asking an actual question is open-ended - a 2-second pause to think
    // mid-sentence is completely normal conversational behavior, not a
    // sign of being done. Only the yes/no confirmation step (a single
    // word) benefits from the fast default; the question itself needs
    // real room to breathe - both in pause tolerance and in the overall
    // time budget, since a detailed question can run well past a cap
    // sized for a short answer.
    const isOpenQuestion = pendingConfirmRef.current === null;
    const silenceMs = isOpenQuestion ? 3000 : undefined;
    const maxRecordMs = isOpenQuestion ? 120000 : undefined;
    recorder.start(handleVoiceResult, (message) => setError(message), silenceMs, maxRecordMs);
  }

  function toggleHandsFree() {
    const next = !handsFree;
    handsFreeRef.current = next;
    setHandsFree(next);
    if (next) {
      startListening();
    } else {
      recorder.cancel();
    }
  }

  function toggleRecording() {
    if (recorder.state === "recording") {
      recorder.stop();
      return;
    }
    if (recorder.state !== "idle") return;
    // Tapping the mic manually at least once is what turns hands-free on
    // - from then on, no more tapping is needed for the rest of this
    // conversation, matching what was asked for directly.
    if (!handsFreeRef.current) {
      handsFreeRef.current = true;
      setHandsFree(true);
    }
    startListening();
  }

  function handleAsk(e) {
    e.preventDefault();
    submitQuestion();
  }

  return (
    <div className="mt-8 bg-navy/[0.03] ring-1 ring-navy/10 rounded-2xl p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3 mb-1">
        <p className="text-xs font-bold text-navy uppercase tracking-widest">Ask {agencyName}</p>
        {recorder.supported ? (
          <button
            type="button"
            onClick={toggleHandsFree}
            title={handsFree ? "Turn off hands-free listening" : "Turn on hands-free listening"}
            className={
              "shrink-0 flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full transition-colors " +
              (handsFree ? "bg-swiss-red text-white" : "bg-navy/[0.06] text-slate hover:bg-navy/10")
            }
          >
            <svg viewBox="0 0 24 24" fill="none" className="w-3 h-3">
              <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
              <path d="M5.5 11.5C5.5 15.09 8.41 18 12 18C15.59 18 18.5 15.09 18.5 11.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
            {handsFree ? "Hands-free on" : "Hands-free off"}
          </button>
        ) : null}
      </div>
      <p className="text-slate text-sm mb-4">
        Have a specific question before reaching out? Ask it here - answered honestly using {agencyName}'s
        own profile, not a generic AI guess.
      </p>

      {messages.length > 0 ? (
        <div ref={scrollRef} className="max-h-80 overflow-y-auto mb-4 pr-1">
          {messages.map((m, i) =>
            m.role === "user" ? (
              <div key={i} className="flex justify-end mb-3">
                <div className="bg-swiss-red text-white rounded-2xl rounded-tr-sm px-4 py-2.5 max-w-[85%] text-sm">
                  {m.content}
                </div>
              </div>
            ) : (
              <div key={i} className="flex gap-2.5 mb-3">
                <div
                  className="w-7 h-7 rounded-full flex items-center justify-center text-white text-xs shrink-0 shadow-sm"
                  style={{ background: "linear-gradient(135deg, #8B5CF6, #36BFFA)" }}
                >
                  &#10024;
                </div>
                <div className="flex flex-col items-start max-w-[85%]">
                  <div className="bg-white rounded-2xl rounded-tl-sm shadow-sm ring-1 ring-black/5 px-4 py-2.5 text-sm text-navy">
                    {m.content ? (
                      <>
                        {m.content}
                        {status === "asking" && i === messages.length - 1 ? (
                          <span className="inline-block w-1.5 h-4 bg-navy/40 ml-0.5 align-middle animate-pulse"></span>
                        ) : null}
                      </>
                    ) : (
                      <span className="flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-navy/30 animate-bounce" style={{ animationDelay: "0ms" }}></span>
                        <span className="w-1.5 h-1.5 rounded-full bg-navy/30 animate-bounce" style={{ animationDelay: "120ms" }}></span>
                        <span className="w-1.5 h-1.5 rounded-full bg-navy/30 animate-bounce" style={{ animationDelay: "240ms" }}></span>
                      </span>
                    )}
                  </div>
                  {m.content && i === messages.length - 1 && status === "idle" && "speechSynthesis" in window ? (
                    <button
                      type="button"
                      onClick={() => (isSpeaking ? stopSpeaking() : speak(m.content))}
                      title={isSpeaking ? "Stop reading aloud" : "Read aloud"}
                      className={
                        "mt-1.5 flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-full transition-colors " +
                        (isSpeaking ? "bg-swiss-red text-white" : "bg-navy/[0.06] text-navy hover:bg-navy/10")
                      }
                    >
                      {isSpeaking ? (
                        <svg viewBox="0 0 24 24" fill="none" className="w-3.5 h-3.5">
                          <rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor" />
                        </svg>
                      ) : (
                        <svg viewBox="0 0 24 24" fill="none" className="w-3.5 h-3.5">
                          <path d="M11 5L6 9H3V15H6L11 19V5Z" fill="currentColor" />
                          <path d="M15.5 8.5C16.5 9.5 17 10.7 17 12C17 13.3 16.5 14.5 15.5 15.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                        </svg>
                      )}
                      {isSpeaking ? "Stop" : "Listen"}
                    </button>
                  ) : null}
                </div>
              </div>
            )
          )}
        </div>
      ) : null}

      {pendingConfirm !== null ? (
        <div className="bg-cyan/10 ring-1 ring-cyan/30 rounded-xl p-3.5 mb-3">
          <p className="text-sm text-navy mb-1">
            Heard: <span className="italic">"{pendingConfirm}"</span>
          </p>
          <p className="text-sm text-navy mb-3">
            Is that the right question? <span className="text-slate font-normal">(say "yes" or "no", or use the buttons)</span>
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                const confirmed = pendingConfirm;
                setPendingConfirm(null);
                submitQuestion(confirmed);
              }}
              className="flex-1 bg-swiss-red hover:bg-swiss-red-hover text-white text-sm font-semibold py-2 rounded-full transition-colors"
            >
              Yes, ask it
            </button>
            <button
              type="button"
              onClick={() => {
                setPendingConfirm(null);
                setQuestion("");
              }}
              className="flex-1 bg-white ring-1 ring-navy/15 hover:bg-navy/[0.04] text-navy text-sm font-semibold py-2 rounded-full transition-colors"
            >
              No, redo it
            </button>
          </div>
        </div>
      ) : null}

      <form onSubmit={handleAsk} className="flex flex-col sm:flex-row gap-3">
        <div className="flex-1 relative">
          <input
            type="text"
            value={question}
            onChange={(e) => {
              setQuestion(e.target.value);
              // Typing means they're taking over manually - drop any
              // pending voice confirmation so it doesn't fire on top of
              // whatever they're now typing.
              if (pendingConfirm !== null) setPendingConfirm(null);
            }}
            placeholder={
              recorder.state === "recording"
                ? "Listening - tap again when you're done..."
                : recorder.state === "transcribing"
                ? "Transcribing..."
                : messages.length > 0
                ? "Ask a follow-up..."
                : "e.g. Do they have experience with e-commerce sites?"
            }
            maxLength={500}
            className="w-full rounded-full border border-navy/10 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-swiss-red/40 pr-14"
          />
          {recorder.supported ? (
            <button
              type="button"
              onClick={toggleRecording}
              disabled={recorder.state === "transcribing"}
              title={recorder.state === "recording" ? "Stop recording" : "Ask by voice"}
              className={
                "absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full flex items-center justify-center transition-all disabled:opacity-50 shadow-sm " +
                (recorder.state === "recording" ? "bg-swiss-red text-white" : "bg-navy text-white hover:bg-navy/90")
              }
              style={
                recorder.state === "recording"
                  ? { boxShadow: `0 0 0 ${5 + recorder.audioLevel * 10}px rgba(227,38,54,${0.15 + recorder.audioLevel * 0.18})` }
                  : undefined
              }
            >
              {recorder.state === "transcribing" ? (
                <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5 animate-spin">
                  <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" strokeDasharray="40" strokeLinecap="round" opacity="0.7" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5">
                  <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
                  <path d="M5.5 11.5C5.5 15.09 8.41 18 12 18C15.59 18 18.5 15.09 18.5 11.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
              )}
            </button>
          ) : null}
        </div>
        <button
          type="submit"
          disabled={status === "asking" || !question.trim()}
          className="inline-flex items-center justify-center gap-2 bg-swiss-red hover:bg-swiss-red-hover text-white text-sm font-semibold px-5 py-2.5 rounded-full transition-colors disabled:opacity-50 shrink-0"
        >
          {status === "asking" ? "Asking..." : "Ask"}
        </button>
      </form>

      {error ? <p className="text-swiss-red text-xs mt-3">{error}</p> : null}
    </div>
  );
}

function StarPicker({ value, onChange }) {
  const [hover, setHover] = useState(0);
  return (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange(n)}
          onMouseEnter={() => setHover(n)}
          onMouseLeave={() => setHover(0)}
          className="text-2xl leading-none transition-transform duration-150 hover:scale-110"
          style={{ color: (hover || value) >= n ? "#C8A45D" : "#e2e5e9" }}
          aria-label={n + " star" + (n > 1 ? "s" : "")}
        >
          &#9733;
        </button>
      ))}
    </div>
  );
}

function ReviewForm({ agency, onSubmitted }) {
  const serviceCategories = Array.from(
    new Set((agency.services || []).map((s) => s.category).filter(Boolean))
  );

  const [form, setForm] = useState({
    reviewer_name: "",
    reviewer_company: "",
    rating: 5,
    service_used: serviceCategories[0] || "",
    project_description: "",
    review_text: "",
    result_metric: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.reviewer_name.trim() || !form.review_text.trim()) {
      setError("Please add your name and a short review.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const created = await submitReview(agency.id, {
        reviewer_name: form.reviewer_name.trim(),
        reviewer_company: form.reviewer_company.trim() || null,
        rating: form.rating,
        service_used: form.service_used || null,
        project_description: form.project_description.trim() || null,
        review_text: form.review_text.trim(),
        result_metric: form.result_metric.trim() || null,
        agency_id: agency.id,
      });
      onSubmitted(created);
      setSuccess(true);
      setForm({
        reviewer_name: "",
        reviewer_company: "",
        rating: 5,
        service_used: serviceCategories[0] || "",
        project_description: "",
        review_text: "",
        result_metric: "",
      });
    } catch (err) {
      setError(err.message || "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const inputClass =
    "w-full rounded-xl border-2 border-gray-200 bg-white px-3.5 py-2.5 text-sm text-navy focus:outline-none focus:ring-2 focus:ring-gold focus:border-gold transition-colors";
  const labelClass = "block text-xs font-bold text-navy uppercase tracking-widest mb-1.5";

  return (
    <div className="bg-white rounded-2xl shadow-[0_25px_60px_-25px_rgba(8,21,37,0.25)] ring-1 ring-black/5 overflow-hidden">
      <div
        className="h-1.5"
        style={{ background: "linear-gradient(90deg, #E32636, #C8A45D, #36BFFA)" }}
      ></div>
      <div className="p-6">
        <h3 className="text-lg font-semibold text-navy mb-1">Worked with {agency.name}?</h3>
        <p className="text-slate text-sm mb-5">Share what you hired them for and how it went.</p>

        {success ? (
          <div className="bg-cyan/10 text-cyan text-sm font-medium rounded-xl px-4 py-3 mb-5 flex items-center justify-between">
            Thanks — your review was submitted.
            <button onClick={() => setSuccess(false)} className="text-xs font-semibold underline">
              Write another
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Your name</label>
                <input
                  className={inputClass}
                  value={form.reviewer_name}
                  onChange={(e) => update("reviewer_name", e.target.value)}
                  placeholder="Jane Muller"
                />
              </div>
              <div>
                <label className={labelClass}>Company (optional)</label>
                <input
                  className={inputClass}
                  value={form.reviewer_company}
                  onChange={(e) => update("reviewer_company", e.target.value)}
                  placeholder="Muller & Co"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4 items-end">
              <div>
                <label className={labelClass}>Rating</label>
                <StarPicker value={form.rating} onChange={(n) => update("rating", n)} />
              </div>
              <div>
                <label className={labelClass}>Hired for</label>
                {serviceCategories.length > 0 ? (
                  <select
                    className={inputClass}
                    value={form.service_used}
                    onChange={(e) => update("service_used", e.target.value)}
                  >
                    {serviceCategories.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    className={inputClass}
                    value={form.service_used}
                    onChange={(e) => update("service_used", e.target.value)}
                    placeholder="e.g. SEO, Web Design"
                  />
                )}
              </div>
            </div>

            <div>
              <label className={labelClass}>What was the project?</label>
              <textarea
                className={inputClass}
                rows={2}
                value={form.project_description}
                onChange={(e) => update("project_description", e.target.value)}
                placeholder="Rebuilt our on-page SEO ahead of a product launch"
              />
            </div>

            <div>
              <label className={labelClass}>Your review</label>
              <textarea
                className={inputClass}
                rows={3}
                value={form.review_text}
                onChange={(e) => update("review_text", e.target.value)}
                placeholder="What was it like working with them?"
              />
            </div>

            <div>
              <label className={labelClass}>Result (optional)</label>
              <input
                className={inputClass}
                value={form.result_metric}
                onChange={(e) => update("result_metric", e.target.value)}
                placeholder="e.g. Organic traffic +42% in 3 months"
              />
            </div>

            {error ? <p className="text-swiss-red text-sm">{error}</p> : null}

            <button
              type="submit"
              disabled={submitting}
              className="bg-swiss-red hover:bg-swiss-red-hover text-white text-sm font-semibold px-5 py-2.5 rounded-full transition-all duration-200 hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed disabled:translate-y-0"
            >
              {submitting ? "Submitting..." : "Submit review"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

function ContactAgencyForm({ agency }) {
  const [form, setForm] = useState({
    contactName: "", businessName: "", email: "", phone: "", website: "", serviceId: "", message: "",
  });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (!form.contactName.trim() || !form.businessName.trim() || !form.email.trim()) {
      setError("Please add your name, company name, and email.");
      return;
    }
    setSending(true);
    try {
      const selectedService = agency.services.find((s) => String(s.id) === form.serviceId);
      await createLead({
        contact_name: form.contactName,
        business_name: form.businessName,
        contact_email: form.email,
        phone: form.phone || null,
        company_website: form.website || null,
        matched_category: selectedService ? selectedService.category : null,
        message: form.message || null,
        agency_id: agency.id,
      });
      setSent(true);
    } catch (err) {
      setError(err.message || "Could not send your request. Please try again.");
    } finally {
      setSending(false);
    }
  }

  if (sent) {
    return (
      <div id="contact" className="bg-cyan/10 text-cyan text-sm font-medium rounded-xl px-5 py-4">
        Your request was sent to {agency.name}. They'll reach out to you directly.
      </div>
    );
  }

  return (
    <div id="contact" className="bg-white rounded-2xl shadow-[0_25px_60px_-25px_rgba(8,21,37,0.25)] ring-1 ring-black/5 overflow-hidden scroll-mt-24">
      <div className="h-1.5" style={{ background: "linear-gradient(90deg, #E32636, #C8A45D, #36BFFA)" }}></div>
      <div className="p-6">
        <h2 className="text-lg font-semibold text-navy mb-1">Contact {agency.name}</h2>
        <p className="text-slate text-sm mb-5">Send your details directly - no quiz or diagnosis needed.</p>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid sm:grid-cols-2 gap-3">
            <input
              placeholder="Your name"
              value={form.contactName}
              onChange={(e) => update("contactName", e.target.value)}
              className="rounded-lg border-2 border-gray-200 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-gold"
            />
            <input
              placeholder="Company name"
              value={form.businessName}
              onChange={(e) => update("businessName", e.target.value)}
              className="rounded-lg border-2 border-gray-200 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-gold"
            />
            <input
              placeholder="you@company.com"
              value={form.email}
              onChange={(e) => update("email", e.target.value)}
              className="rounded-lg border-2 border-gray-200 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-gold"
            />
            <input
              placeholder="Phone (optional)"
              value={form.phone}
              onChange={(e) => update("phone", e.target.value)}
              className="rounded-lg border-2 border-gray-200 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-gold"
            />
          </div>

          {agency.services.length > 0 ? (
            <select
              value={form.serviceId}
              onChange={(e) => update("serviceId", e.target.value)}
              className="w-full rounded-lg border-2 border-gray-200 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-gold"
            >
              <option value="">Which service are you interested in? (optional)</option>
              {agency.services.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          ) : null}

          <textarea
            placeholder="Tell them a bit about what you need (optional)"
            value={form.message}
            onChange={(e) => update("message", e.target.value)}
            rows={3}
            className="w-full rounded-lg border-2 border-gray-200 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-gold resize-none"
          />

          {error ? <p className="text-swiss-red text-xs">{error}</p> : null}

          <button
            type="submit"
            disabled={sending}
            className="w-full bg-swiss-red hover:bg-swiss-red-hover text-white font-semibold py-3 rounded-full transition disabled:opacity-50"
          >
            {sending ? "Sending..." : "Send my request"}
          </button>
        </form>
      </div>
    </div>
  );
}

// Shows the agency's real logo when set and it loads successfully; falls
// back to the gradient-initials avatar otherwise - both when there's no
// logo_url at all, and when the URL is set but the image fails to load.
function ProfileLogo({ agency }) {
  const [imgFailed, setImgFailed] = useState(false);
  const showLogo = agency.logo_url && !imgFailed;
  const gradient = AVATAR_GRADIENTS[agency.id % AVATAR_GRADIENTS.length];

  return (
    <div
      className={
        "w-20 h-20 rounded-2xl flex items-center justify-center shrink-0 shadow-[0_18px_35px_-15px_rgba(8,21,37,0.5)] ring-4 ring-white overflow-hidden " +
        (showLogo ? "bg-white" : "text-white text-xl font-bold")
      }
      style={showLogo ? undefined : { backgroundImage: gradient }}
    >
      {showLogo ? (
        <img
          src={agency.logo_url}
          alt=""
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain p-2.5"
        />
      ) : (
        getInitials(agency.name)
      )}
    </div>
  );
}

// A case study can carry several evidence files now - this normalizes
// both the current format (evidence: [...]) and the old single-file
// format from before multi-file support existed, so every other piece of
// code only ever has to deal with one shape.
// Distinguishes a real proof file (local upload, or a direct link to an
// image/PDF) from a bare webpage link that isn't actually renderable as
// an image - defends against any bad evidence data (e.g. a website-crawl
// citation URL) still slipping through, without needing to trust that
// the backfill has already cleaned every agency's data.
function isRenderableEvidenceUrl(url) {
  if (!url) return false;
  if (url.startsWith("/static/")) return true;
  return /\.(png|jpe?g|webp|pdf)(\?.*)?$/i.test(url);
}

function getCaseStudyEvidence(cs) {
  if (cs.evidence && cs.evidence.length > 0) return cs.evidence;
  if (cs.evidence_url) {
    return [{
      url: cs.evidence_url,
      is_pdf: cs.evidence_url.toLowerCase().endsWith(".pdf"),
      thumbnail_url: cs.evidence_thumbnail_url || null,
      extracted_text: cs.evidence_extracted_text || null,
    }];
  }
  return [];
}

function CaseStudyDetailModal({ caseStudy, evidenceIndex, onEvidenceIndexChange, onClose }) {
  const [expanded, setExpanded] = useState(false);
  const evidence = getCaseStudyEvidence(caseStudy);
  const current = evidence[evidenceIndex] || null;
  const currentHref = current ? (current.url.startsWith("/static/") ? API_ORIGIN + current.url : current.url) : null;
  const currentRenderable = current ? isRenderableEvidenceUrl(current.url) : false;

  useEffect(() => {
    function handleKey(e) {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight" && evidenceIndex < evidence.length - 1) onEvidenceIndexChange(evidenceIndex + 1);
      if (e.key === "ArrowLeft" && evidenceIndex > 0) onEvidenceIndexChange(evidenceIndex - 1);
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [evidenceIndex, evidence.length, onClose, onEvidenceIndexChange]);

  return (
    <div className="fixed inset-0 z-50 bg-navy/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div
        className={"bg-white rounded-2xl shadow-2xl w-full overflow-y-auto transition-all " + (expanded ? "max-w-4xl max-h-[92vh]" : "max-w-2xl max-h-[85vh]")}
        onClick={(e) => e.stopPropagation()}
      >
        {evidence.length > 0 ? (
          <div className="relative bg-navy/[0.04]">
            {expanded && current.is_pdf && currentHref ? (
              // A real, scrollable, zoomable PDF view, in-app - staying in
              // the modal (rather than a new tab) is exactly what keeps
              // next/prev usable while looking at the full document.
              <iframe src={currentHref} title={caseStudy.title} className="w-full h-[70vh] border-0" />
            ) : expanded && currentRenderable ? (
              <img src={currentHref} alt="" className="w-full max-h-[70vh] object-contain bg-navy/[0.06]" />
            ) : current.is_pdf ? (
              current.thumbnail_url ? (
                <img src={API_ORIGIN + current.thumbnail_url} alt="" className="w-full h-72 object-contain" />
              ) : (
                <div className="w-full h-72 flex flex-col items-center justify-center gap-2">
                  <svg viewBox="0 0 24 24" fill="none" className="w-12 h-12 text-swiss-red/70">
                    <path d="M6 2h9l5 5v15a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z" stroke="currentColor" strokeWidth="1.4" />
                    <path d="M15 2v5h5" stroke="currentColor" strokeWidth="1.4" />
                  </svg>
                  <span className="text-sm font-semibold text-slate">PDF document</span>
                </div>
              )
            ) : currentRenderable ? (
              <img src={currentHref} alt="" className="w-full h-72 object-contain" />
            ) : (
              <div className="w-full h-72 flex flex-col items-center justify-center gap-2">
                <svg viewBox="0 0 24 24" fill="none" className="w-12 h-12 text-slate/40">
                  <path d="M13.5 6H6a1 1 0 00-1 1v10a1 1 0 001 1h12a1 1 0 001-1v-7.5L13.5 6z" stroke="currentColor" strokeWidth="1.4" />
                </svg>
                <span className="text-sm font-semibold text-slate">External link</span>
              </div>
            )}

            {evidence.length > 1 ? (
              <>
                <button
                  type="button"
                  disabled={evidenceIndex === 0}
                  onClick={() => onEvidenceIndexChange(evidenceIndex - 1)}
                  className="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 shadow-sm ring-1 ring-black/5 flex items-center justify-center text-navy disabled:opacity-30 hover:bg-white transition-colors"
                >
                  <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4"><path d="M15 18l-6-6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </button>
                <button
                  type="button"
                  disabled={evidenceIndex === evidence.length - 1}
                  onClick={() => onEvidenceIndexChange(evidenceIndex + 1)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 shadow-sm ring-1 ring-black/5 flex items-center justify-center text-navy disabled:opacity-30 hover:bg-white transition-colors"
                >
                  <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4"><path d="M9 18l6-6-6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </button>
                <span className="absolute bottom-2 left-1/2 -translate-x-1/2 text-xs font-semibold bg-navy/80 text-white px-2.5 py-1 rounded-full">
                  {evidenceIndex + 1} / {evidence.length}
                </span>
              </>
            ) : null}

            <button
              type="button"
              onClick={onClose}
              className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-white/90 shadow-sm ring-1 ring-black/5 flex items-center justify-center text-navy hover:bg-swiss-red hover:text-white transition-colors"
            >
              <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4"><path d="M18 6L6 18M6 6l12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
            </button>
          </div>
        ) : null}

        <div className="p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-lg font-semibold text-navy">{caseStudy.title}</p>
              {caseStudy.client_name ? <p className="text-sm text-slate mt-0.5">{caseStudy.client_name}</p> : null}
            </div>
            {evidence.length === 0 ? (
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-navy/[0.06] flex items-center justify-center text-navy hover:bg-swiss-red hover:text-white transition-colors shrink-0"
              >
                <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4"><path d="M18 6L6 18M6 6l12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
              </button>
            ) : null}
          </div>
          <p className="text-sm text-navy/80 mt-3 whitespace-pre-line">{caseStudy.summary}</p>
          {caseStudy.result ? <p className="text-sm font-semibold text-cyan mt-3">{caseStudy.result}</p> : null}
          {currentHref ? (
            <div className="flex items-center gap-4 mt-4">
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-swiss-red hover:underline"
              >
                {expanded ? "Show smaller preview" : "View full file here"}
              </button>
              <a href={currentHref} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate hover:text-navy hover:underline">
                Open in new tab &#8599;
              </a>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function AgencyProfile() {
  const { id } = useParams();
  const [agency, setAgency] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showAllServices, setShowAllServices] = useState(false);
  const [expandedServiceId, setExpandedServiceId] = useState(null);
  const [similarByService, setSimilarByService] = useState({});
  const [loadingSimilarId, setLoadingSimilarId] = useState(null);
  const [showAllCaseStudies, setShowAllCaseStudies] = useState(false);
  const [activeCaseStudyIndex, setActiveCaseStudyIndex] = useState(null);
  const [activeEvidenceIndex, setActiveEvidenceIndex] = useState(0);
  const CASE_STUDIES_PREVIEW_COUNT = 3; // matches the 3-column grid exactly -
  // one row, not two, so "See all" only appears once there's genuinely more
  // than a single row can show.

  async function toggleSimilar(serviceId) {
    if (expandedServiceId === serviceId) {
      setExpandedServiceId(null);
      return;
    }
    setExpandedServiceId(serviceId);
    if (!similarByService[serviceId]) {
      setLoadingSimilarId(serviceId);
      try {
        const results = await getSimilarToService(serviceId, 3);
        setSimilarByService((prev) => ({ ...prev, [serviceId]: results }));
      } finally {
        setLoadingSimilarId(null);
      }
    }
  }

  useEffect(() => {
    getAgency(id)
      .then((data) => {
        setAgency(data);
        setLoading(false);
      })
      .catch(() => {
        setError("Could not load this agency.");
        setLoading(false);
      });
  }, [id]);

  useEffect(() => {
    if (!loading && agency && window.location.hash === "#contact") {
      const el = document.getElementById("contact");
      if (el) {
        setTimeout(() => el.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
      }
    }
  }, [loading, agency]);

  function handleReviewSubmitted(newReview) {
    setAgency((prev) => ({ ...prev, reviews: [newReview, ...prev.reviews] }));
  }

  if (loading) return <p className="max-w-3xl mx-auto py-12 px-6 text-slate">Loading agency...</p>;
  if (error) return <p className="max-w-3xl mx-auto py-12 px-6 text-swiss-red">{error}</p>;

  const SERVICES_PREVIEW_COUNT = 4;
  const visibleServices = showAllServices ? agency.services : agency.services.slice(0, SERVICES_PREVIEW_COUNT);
  const sortedReviews = agency.reviews.slice().sort((a, b) => b.id - a.id);

  const dotBg = {
    backgroundImage: "radial-gradient(#c8cdd4 1px, transparent 1px)",
    backgroundSize: "22px 22px",
  };

  return (
    <div>
      <AgencyHero agency={agency} />

      {/* Everything below the hero now sits on the same premium dotted
          background used across the rest of the site (Home, directory),
          instead of plain white - the info card still floats on top of it
          with a negative margin overlapping the hero, unchanged. */}
      <div className="relative bg-gray-50" style={dotBg}>
        <div className="max-w-5xl mx-auto px-6 -mt-16 sm:-mt-20 relative z-20">
          <div className="bg-white/95 backdrop-blur-xl rounded-[28px] shadow-[0_35px_90px_-35px_rgba(8,21,37,0.55)] overflow-hidden relative ring-1 ring-white/60">
            <div
              className="h-1.5"
              style={{ background: "linear-gradient(90deg, #E32636, #C8A45D, #36BFFA)" }}
            ></div>
            <div className="p-6 sm:p-8">
              {agency.is_featured && (
                <span className="absolute top-6 right-6 sm:top-8 sm:right-8 bg-gradient-to-r from-gold to-[#a5813f] text-white text-[11px] font-bold tracking-wide px-3 py-1.5 rounded-full shadow-lg">
                  Featured agency
                </span>
              )}

              <div className="flex flex-col sm:flex-row sm:items-start gap-5 pr-0 sm:pr-28">
                <ProfileLogo agency={agency} />

                <div className="min-w-0">
                  <h2 className="text-2xl sm:text-3xl font-semibold text-navy">{agency.name}</h2>
                  <div className="flex flex-wrap items-center gap-2 mt-2 text-sm text-slate">
                    <span>{agency.city}, {agency.canton}</span>
                    <span className="w-1 h-1 rounded-full bg-slate/40" />
                    <span>{agency.language}</span>
                    {agency.availability ? (
                      <>
                        <span className="w-1 h-1 rounded-full bg-slate/40" />
                        <span className="inline-flex items-center gap-1.5 text-cyan font-semibold">
                          <span className="w-1.5 h-1.5 rounded-full bg-cyan" />
                          {agency.availability}
                        </span>
                      </>
                    ) : null}
                  </div>
                </div>
              </div>

              {agency.description && (
                <p className="text-navy/75 mt-6 leading-relaxed max-w-3xl whitespace-pre-line text-justify">{agency.description}</p>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6">
                {agency.team_size ? (
                  <StatTile icon={<IconTeam className="w-4.5 h-4.5" />} tint="#0E223D" label="Team size" value={agency.team_size} />
                ) : null}
                {agency.founded_year ? (
                  <StatTile icon={<IconCalendar className="w-4.5 h-4.5" />} tint="#C8A45D" label="Founded" value={agency.founded_year} />
                ) : null}
                {(agency.pricing_min || agency.pricing_max) ? (
                  <StatTile
                    icon={<IconTag className="w-4.5 h-4.5" />}
                    tint="#E32636"
                    label="Monthly retainer"
                    value={"CHF " + agency.pricing_min + "\u2013" + agency.pricing_max + "/mo"}
                  />
                ) : null}
                {agency.response_time_hours ? (
                  <StatTile icon={<IconBolt className="w-4.5 h-4.5" />} tint="#36BFFA" label="Response time" value={agency.response_time_hours + "h"} />
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-3 mt-7">
                <a
                  href="#contact"
                  className="inline-flex items-center justify-center gap-2 bg-swiss-red hover:bg-swiss-red-hover text-white text-sm font-semibold px-5 py-3 rounded-full transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg"
                >
                  Start a conversation
                  <span aria-hidden="true">→</span>
                </a>

                {agency.website ? (
                  <a
                    href={agency.website}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center gap-2 bg-navy/[0.06] hover:bg-navy hover:text-white text-navy text-sm font-semibold px-5 py-3 rounded-full ring-1 ring-navy/10 transition-all duration-200 hover:-translate-y-0.5"
                  >
                    Visit website
                    <span aria-hidden="true">↗</span>
                  </a>
                ) : null}
              </div>

              <AskAgencyBox agencyId={agency.id} agencyName={agency.name} />
            </div>
          </div>

          <div className="mt-10">
            <h2 className="text-lg font-semibold text-navy mb-4">
              Services {agency.services.length > 0 ? <span className="text-slate font-normal text-sm">({agency.services.length})</span> : null}
            </h2>
            {agency.services.length === 0 ? (
              <p className="text-slate text-sm">No services listed yet.</p>
            ) : null}
            <div className="grid gap-4 sm:grid-cols-2">
              {visibleServices.map((service) => {
                const categoryColor = getCategoryColor(service.category);
                return (
                  <div
                    key={service.id}
                    className="relative bg-white rounded-xl shadow-md p-5 pl-6 overflow-hidden"
                  >
                    <div
                      className="absolute left-0 top-0 bottom-0 w-1.5"
                      style={{ backgroundColor: categoryColor }}
                    ></div>
                    <div className="flex items-start gap-3">
                      <span
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg"
                        style={{ color: categoryColor, backgroundColor: categoryColor + "1A" }}
                        aria-hidden="true"
                      >
                        {getServiceIcon(service)}
                      </span>
                      <div>
                        <p className="font-semibold text-navy">{service.name}</p>
                        <span
                          className="inline-block text-[11px] font-semibold px-2.5 py-1 rounded-full mt-1.5"
                          style={{ color: categoryColor, backgroundColor: categoryColor + "1A" }}
                        >
                          {service.category}
                        </span>
                      </div>
                    </div>
                    {service.description ? (
                      <p className="text-sm text-navy/70 mt-3 whitespace-pre-line">{service.description}</p>
                    ) : null}
                    {service.starting_price ? (
                      <p className="text-sm font-semibold text-cyan mt-3">From CHF {service.starting_price}</p>
                    ) : null}

                    <button
                      onClick={() => toggleSimilar(service.id)}
                      className="text-xs font-semibold text-swiss-red hover:underline mt-3 flex items-center gap-1"
                    >
                      &#10024; {expandedServiceId === service.id ? "Hide similar services" : "Similar services"}
                    </button>

                    {expandedServiceId === service.id ? (
                      <div className="mt-3 pt-3 border-t border-gray-100 space-y-2">
                        {loadingSimilarId === service.id ? (
                          <p className="text-xs text-slate">Finding similar services...</p>
                        ) : (similarByService[service.id] || []).length === 0 ? (
                          <p className="text-xs text-slate">No similar services found yet.</p>
                        ) : (
                          (similarByService[service.id] || []).map((s, i) => (
                            <Link
                              key={s.service_id}
                              to={"/agencies/" + s.agency_id}
                              className="flex items-center gap-2.5 bg-gray-50 rounded-lg px-3 py-2 hover:bg-gray-100 transition-colors"
                            >
                              <div
                                className="w-7 h-7 rounded-lg flex items-center justify-center text-white font-bold text-[10px] shrink-0"
                                style={{ backgroundImage: AVATAR_GRADIENTS[i % AVATAR_GRADIENTS.length] }}
                              >
                                {getInitials(s.agency_name)}
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-navy truncate">{s.service_name}</p>
                                <p className="text-[11px] text-slate truncate">{s.agency_name} - {s.agency_city}</p>
                              </div>
                            </Link>
                          ))
                        )}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
            {agency.services.length > SERVICES_PREVIEW_COUNT ? (
              <div className="text-center mt-5">
                <button
                  onClick={() => setShowAllServices((v) => !v)}
                  className="text-sm font-semibold text-swiss-red hover:underline"
                >
                  {showAllServices ? "Show fewer services" : "See all " + agency.services.length + " services \u2192"}
                </button>
              </div>
            ) : null}
          </div>

          {agency.case_studies && agency.case_studies.length > 0 ? (
            <div className="mt-10">
              <h2 className="text-lg font-semibold text-navy mb-4">
                Case studies {agency.case_studies.length > 1 ? <span className="text-slate font-normal text-sm">({agency.case_studies.length})</span> : null}
              </h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {(showAllCaseStudies ? agency.case_studies : agency.case_studies.slice(0, CASE_STUDIES_PREVIEW_COUNT)).map((cs, i) => {
                  const evidence = getCaseStudyEvidence(cs);
                  const cover = evidence[0] || null;
                  const coverHref = cover ? (cover.url.startsWith("/static/") ? API_ORIGIN + cover.url : cover.url) : null;
                  return (
                    <button
                      type="button"
                      key={i}
                      onClick={() => {
                        setActiveCaseStudyIndex(i);
                        setActiveEvidenceIndex(0);
                      }}
                      className="text-left bg-white rounded-2xl shadow-[0_20px_45px_-25px_rgba(8,21,37,0.3)] ring-1 ring-black/5 overflow-hidden hover:shadow-[0_24px_50px_-20px_rgba(8,21,37,0.4)] hover:-translate-y-0.5 transition-all duration-200 group"
                    >
                      {cover ? (
                        <div className="relative">
                          {cover.is_pdf ? (
                            cover.thumbnail_url ? (
                              <div className="relative">
                                <img src={API_ORIGIN + cover.thumbnail_url} alt="" className="w-full h-32 object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                                <span className="absolute bottom-1.5 left-1.5 text-[9px] font-bold tracking-wide uppercase bg-navy/80 text-white px-1.5 py-0.5 rounded-full">PDF</span>
                              </div>
                            ) : (
                              <div className="w-full h-32 bg-navy/[0.035] flex items-center justify-center">
                                <svg viewBox="0 0 24 24" fill="none" className="w-7 h-7 text-swiss-red/70">
                                  <path d="M6 2h9l5 5v15a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z" stroke="currentColor" strokeWidth="1.4" />
                                  <path d="M15 2v5h5" stroke="currentColor" strokeWidth="1.4" />
                                </svg>
                              </div>
                            )
                          ) : isRenderableEvidenceUrl(cover.url) ? (
                            <img src={coverHref} alt="" className="w-full h-32 object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                          ) : (
                            <div className="w-full h-32 bg-navy/[0.035] flex items-center justify-center">
                              <svg viewBox="0 0 24 24" fill="none" className="w-7 h-7 text-slate/50">
                                <path d="M13.5 6H6a1 1 0 00-1 1v10a1 1 0 001 1h12a1 1 0 001-1v-7.5L13.5 6z" stroke="currentColor" strokeWidth="1.4" />
                              </svg>
                            </div>
                          )}
                          {evidence.length > 1 ? (
                            <span className="absolute top-1.5 right-1.5 text-[10px] font-bold bg-white/90 text-navy px-1.5 py-0.5 rounded-full shadow-sm">
                              +{evidence.length - 1}
                            </span>
                          ) : null}
                        </div>
                      ) : null}
                      <div className="p-4">
                        <p className="font-semibold text-navy text-sm">{cs.title}</p>
                        {cs.client_name ? <p className="text-xs text-slate mt-0.5">{cs.client_name}</p> : null}
                        <p className="text-xs text-navy/60 mt-1.5 line-clamp-2">{cs.summary}</p>
                        {cs.result ? <p className="text-xs font-semibold text-cyan mt-1.5">{cs.result}</p> : null}
                      </div>
                    </button>
                  );
                })}
              </div>
              {!showAllCaseStudies && agency.case_studies.length > CASE_STUDIES_PREVIEW_COUNT ? (
                <button
                  type="button"
                  onClick={() => setShowAllCaseStudies(true)}
                  className="mt-4 text-sm font-semibold text-swiss-red hover:underline"
                >
                  See all {agency.case_studies.length} case studies &#8594;
                </button>
              ) : null}
            </div>
          ) : null}

          {activeCaseStudyIndex !== null ? (
            <CaseStudyDetailModal
              caseStudy={agency.case_studies[activeCaseStudyIndex]}
              evidenceIndex={activeEvidenceIndex}
              onEvidenceIndexChange={setActiveEvidenceIndex}
              onClose={() => setActiveCaseStudyIndex(null)}
            />
          ) : null}

          {agency.certifications && agency.certifications.length > 0 ? (
            <div className="mt-10">
              <h2 className="text-lg font-semibold text-navy mb-4">Certifications</h2>
              <div className="flex flex-wrap gap-2">
                {agency.certifications.map((cert, i) => {
                  const certUrl = cert.certificate_url;
                  const hasProof = Boolean(certUrl);
                  const proofHref = certUrl && certUrl.startsWith("/static/") ? API_ORIGIN + certUrl : certUrl;
                  const badge = (
                    <span className="text-sm font-medium text-navy bg-gold/10 ring-1 ring-gold/25 px-3.5 py-2 rounded-full inline-flex items-center gap-1.5">
                      {cert.name}{cert.issuer ? ` \u00b7 ${cert.issuer}` : ""}{cert.year ? ` \u00b7 ${cert.year}` : ""}
                      {hasProof ? <span className="text-swiss-red">&#10003;</span> : null}
                    </span>
                  );
                  return hasProof ? (
                    <a key={i} href={proofHref} target="_blank" rel="noopener noreferrer" className="hover:opacity-80 transition-opacity" title="View proof">
                      {badge}
                    </a>
                  ) : (
                    <span key={i}>{badge}</span>
                  );
                })}
              </div>
            </div>
          ) : null}

          {agency.team_members && agency.team_members.length > 0 ? (
            <div className="mt-10">
              <h2 className="text-lg font-semibold text-navy mb-4">Team</h2>
              <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
                {agency.team_members.map((member, i) => (
                  <div key={i} className="flex items-center gap-3 bg-white rounded-2xl shadow-[0_20px_45px_-25px_rgba(8,21,37,0.3)] ring-1 ring-black/5 p-4">
                    {member.photo_url ? (
                      <img src={member.photo_url} alt="" className="w-12 h-12 rounded-full object-cover shrink-0" />
                    ) : (
                      <div
                        className="w-12 h-12 rounded-full flex items-center justify-center text-white font-bold text-sm shrink-0"
                        style={{ backgroundImage: AVATAR_GRADIENTS[i % AVATAR_GRADIENTS.length] }}
                      >
                        {getInitials(member.name)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="font-semibold text-navy text-sm truncate">{member.name}</p>
                      {member.role ? <p className="text-xs text-slate truncate">{member.role}</p> : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <div className="mt-10 mb-10">
            <ContactAgencyForm agency={agency} />
          </div>

          <div className="mt-10">
            <h2 className="text-lg font-semibold text-navy mb-4">
              Reviews {agency.reviews.length > 0 ? <span className="text-slate font-normal text-sm">({agency.reviews.length})</span> : null}
            </h2>
            {agency.reviews.length === 0 ? (
              <p className="text-slate text-sm mb-6">No reviews yet — be the first to share your experience.</p>
            ) : (
              <div className="mb-8">
                <ReviewsCarousel reviews={sortedReviews} />
              </div>
            )}
          </div>

          <div className="pb-16">
            <ReviewForm agency={agency} onSubmitted={handleReviewSubmitted} />
          </div>
        </div>
      </div>
      <style>{`
        .agency-ai-grid,
        .agency-seo-grid,
        .agency-web-grid,
        .agency-ads-grid,
        .agency-social-grid,
        .agency-general-grid {
          background-size: 44px 44px;
          mask-image: linear-gradient(to bottom, black 0%, rgba(0,0,0,.72) 65%, transparent 100%);
        }

        .agency-ai-grid {
          background-image:
            linear-gradient(rgba(139,92,246,.06) 1px, transparent 1px),
            linear-gradient(90deg, rgba(54,191,250,.05) 1px, transparent 1px);
        }

        .agency-seo-grid {
          background-image:
            linear-gradient(rgba(31,157,112,.055) 1px, transparent 1px),
            linear-gradient(90deg, rgba(54,191,250,.045) 1px, transparent 1px);
        }

        .agency-web-grid {
          background-image:
            linear-gradient(rgba(139,92,246,.055) 1px, transparent 1px),
            linear-gradient(90deg, rgba(255,255,255,.035) 1px, transparent 1px);
        }

        .agency-ads-grid {
          background-image:
            linear-gradient(rgba(227,38,54,.05) 1px, transparent 1px),
            linear-gradient(90deg, rgba(200,164,93,.035) 1px, transparent 1px);
        }

        .agency-social-grid {
          background-image:
            linear-gradient(rgba(139,92,246,.055) 1px, transparent 1px),
            linear-gradient(90deg, rgba(54,191,250,.035) 1px, transparent 1px);
        }

        .agency-general-grid {
          background-image:
            linear-gradient(rgba(255,255,255,.035) 1px, transparent 1px),
            linear-gradient(90deg, rgba(255,255,255,.035) 1px, transparent 1px);
        }

        .agency-mini-card {
          min-width: 128px;
          border-radius: 14px;
          border: 1px solid rgba(255,255,255,.12);
          background: linear-gradient(145deg, rgba(255,255,255,.09), rgba(255,255,255,.035));
          padding: 11px 13px;
          color: rgba(255,255,255,.82);
          font-size: 11px;
          font-weight: 700;
          backdrop-filter: blur(16px);
          box-shadow: 0 18px 40px rgba(0,0,0,.18);
        }

        .agency-dot {
          display: inline-block;
          width: 7px;
          height: 7px;
          border-radius: 999px;
          margin-right: 8px;
          box-shadow: 0 0 12px currentColor;
        }

        .agency-flow-path {
          stroke-dasharray: 8 14;
          animation: agencyFlowDash 9s linear infinite;
        }

        .agency-floating-card {
          animation: agencyNodeFloat 6s ease-in-out infinite;
        }

        .agency-delay-1 { animation-delay: -1.5s; }
        .agency-delay-2 { animation-delay: -3s; }
        .agency-delay-3 { animation-delay: -4.5s; }

        .agency-browser-card {
          width: 240px;
          border-radius: 18px;
          border: 1px solid rgba(255,255,255,.12);
          background: rgba(255,255,255,.06);
          backdrop-filter: blur(16px);
          box-shadow: 0 22px 60px rgba(0,0,0,.25);
        }

        .agency-browser-bar {
          display: flex;
          gap: 6px;
          padding: 10px 12px;
          border-bottom: 1px solid rgba(255,255,255,.08);
        }

        .agency-browser-bar span {
          width: 7px;
          height: 7px;
          border-radius: 999px;
          background: rgba(255,255,255,.22);
        }

        .agency-social-card {
          width: 230px;
          border-radius: 20px;
          border: 1px solid rgba(255,255,255,.12);
          background: rgba(255,255,255,.06);
          padding: 16px;
          backdrop-filter: blur(16px);
          box-shadow: 0 22px 60px rgba(0,0,0,.25);
        }

        @keyframes agencyFlowDash {
          to { stroke-dashoffset: -88; }
        }

        @keyframes agencyNodeFloat {
          0%, 100% { transform: translate3d(0, 0, 0); }
          50% { transform: translate3d(0, -8px, 0); }
        }

        @media (prefers-reduced-motion: reduce) {
          .agency-flow-path,
          .agency-floating-card {
            animation: none !important;
          }
        }
      `}</style>
    </div>
  );
}

export default AgencyProfile;