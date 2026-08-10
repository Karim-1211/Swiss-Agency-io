import { useEffect, useState } from "react";
import { BrowserRouter, Routes, Route, Link } from "react-router-dom";
import Home from "./Pages/Home";
import Login from "./Pages/Login";
import Signup from "./Pages/Signup";
import Dashboard from "./Pages/Dashboard";
import AgencyProfile from "./Pages/AgencyProfile";
import Agencies from "./Pages/Agencies";
import Compare from "./Pages/Compare";
import Saved from "./Pages/Saved";
import Admin from "./Pages/Admin";
import WhySwissAgency from "./Pages/WhySwissAgency";
import HowItWorks from "./Pages/HowItWorks";
import Help from "./Pages/Help";
import WriteAReview from "./Pages/WriteAReview";
import Contact from "./Pages/Contact";
import ClientLogin from "./Pages/ClientLogin";
import ClientSignup from "./Pages/ClientSignup";
import MyRequests from "./Pages/MyRequests";
import AIAdvisor from "./Pages/AIAdvisor";
import PostProject from "./Pages/PostProject";
import Projects, { ProjectDetail } from "./Pages/Projects";
import AgencyProjects from "./Pages/AgencyProjects";
import Footer from "./Footer";
import ChatWidget from "./ChatWidget";
import {
  getSavedIds,
  onSavedChange,
  getAuthState,
  onAuthChange,
  notifyAuthChanged,
  getClientAuthState,
  onClientAuthChange,
  notifyClientAuthChanged,
  getLeadActivityCount,
  onLeadActivityChange,
} from "./agencyUtils";
import { getMyClientLeads } from "./api";
import { useLanguage, setLanguage, t, SUPPORTED_LANGUAGES, LANGUAGE_LABELS } from "./i18n";

function App() {
  const [savedCount, setSavedCount] = useState(0);
  const [auth, setAuth] = useState(getAuthState());
  const [clientAuth, setClientAuth] = useState(getClientAuthState());
  const [leadActivityCount, setLeadActivityCount] = useState(0);
  const lang = useLanguage();

  useEffect(() => {
    setSavedCount(getSavedIds().length);
    return onSavedChange(() => setSavedCount(getSavedIds().length));
  }, []);

  useEffect(() => {
    setAuth(getAuthState());
    return onAuthChange(() => setAuth(getAuthState()));
  }, []);

  useEffect(() => {
    setClientAuth(getClientAuthState());
    return onClientAuthChange(() => setClientAuth(getClientAuthState()));
  }, []);

  function refreshLeadActivity() {
    const { isLoggedIn, token } = getClientAuthState();
    if (!isLoggedIn) {
      setLeadActivityCount(0);
      return;
    }
    getMyClientLeads(token)
      .then((leads) => setLeadActivityCount(getLeadActivityCount(leads)))
      .catch(() => setLeadActivityCount(0));
  }

  useEffect(() => {
    refreshLeadActivity();
    const offAuth = onClientAuthChange(refreshLeadActivity);
    const offActivity = onLeadActivityChange(refreshLeadActivity);
    return () => {
      offAuth();
      offActivity();
    };
  }, []);

  function handleLogout() {
    localStorage.removeItem("access_token");
    localStorage.removeItem("agency_name");
    notifyAuthChanged();
    window.location.href = "/";
  }

  function handleClientLogout() {
    localStorage.removeItem("client_access_token");
    localStorage.removeItem("client_name");
    localStorage.removeItem("client_id");
    notifyClientAuthChanged();
    window.location.href = "/";
  }

  return (
    <BrowserRouter>
      <div className="min-h-screen flex flex-col">
        <header className="sticky top-0 z-50 w-full bg-white/95 backdrop-blur-md shadow-[0_1px_0_rgba(11,21,36,0.07),0_12px_24px_-18px_rgba(11,21,36,0.25)]">
          <div className="h-[3px] w-full" style={{ background: "linear-gradient(90deg, #E32636, #C8A45D, #36BFFA)" }}></div>
          <div className="flex items-center justify-between max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5">
          <Link to="/" className="text-lg font-semibold text-navy tracking-tight shrink-0">
            SwissAgency<span className="text-swiss-red">.io</span>
          </Link>
          <nav className="flex items-center gap-x-2.5 gap-y-2 lg:gap-x-3.5 text-sm font-medium flex-wrap min-w-0">
            <Link to="/agencies" className="text-slate hover:text-navy transition">{t("browse_agencies", lang)}</Link>
            <Link to="/saved" className="text-slate hover:text-navy transition flex items-center gap-1.5">
              {t("saved", lang)}
              {savedCount > 0 ? (
                <span className="bg-swiss-red text-white text-[10px] font-bold w-4.5 h-4.5 min-w-[18px] px-1 rounded-full flex items-center justify-center">
                  {savedCount}
                </span>
              ) : null}
            </Link>

            {clientAuth.isLoggedIn ? (
              <>
                <Link to="/my-requests" className="text-slate hover:text-navy transition flex items-center gap-1.5">
                  {t("my_requests", lang)}
                  {leadActivityCount > 0 ? (
                    <span className="bg-swiss-red text-white text-[10px] font-bold w-4.5 h-4.5 min-w-[18px] px-1 rounded-full flex items-center justify-center">
                      {leadActivityCount}
                    </span>
                  ) : null}
                </Link>
                <button onClick={handleClientLogout} className="text-slate hover:text-navy transition">
                  {t("log_out", lang)}
                </button>
              </>
            ) : (
              <Link to="/client-login" className="text-slate hover:text-navy transition">
                {t("log_in", lang)}
              </Link>
            )}

            <span className="w-px h-4 bg-gray-200 hidden sm:inline-block"></span>

            <Link
              to="/post-project"
              className="hidden sm:flex items-center gap-1.5 border-[1.5px] border-cyan text-cyan hover:bg-cyan hover:text-white font-semibold px-3.5 py-1.5 rounded-full transition-colors"
            >
              <svg viewBox="0 0 24 24" fill="none" className="w-3.5 h-3.5">
                <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
              {t("post_your_project", lang)}
            </Link>

            {auth.isLoggedIn ? (
              <>
                <span className="text-slate hidden xl:inline">
                  Hi, <span className="font-semibold text-navy">{auth.agencyName}</span>
                </span>
                {/* High-visibility, deliberately - this is where new
                    inbound work lives for an agency, and a plain text
                    link was too easy to miss in a row of other nav
                    items. The pulsing glow ring draws the eye without
                    needing to be read first, the way a notification dot
                    does, but for an entire nav item rather than a badge. */}
                <Link
                  to="/projects-for-you"
                  className="projects-for-you-flash hidden sm:flex items-center gap-1.5 text-white text-xs font-extrabold px-3.5 py-1.5 rounded-full transition-transform hover:scale-105"
                >
                  <svg viewBox="0 0 24 24" fill="none" className="w-3.5 h-3.5">
                    <path d="M13 2L4 14h6l-1 8 9-12h-6l1-8z" fill="currentColor" />
                  </svg>
                  {t("projects_for_you", lang)}
                </Link>
                <button onClick={handleLogout} className="text-slate hover:text-navy transition">
                  {t("log_out", lang)}
                </button>
              </>
            ) : (
              <Link to="/login" className="text-slate hover:text-navy transition hidden sm:inline">{t("agency_login", lang)}</Link>
            )}

            {/* PAUSED (temporary) - language dropdown hidden while the
                language feature is on hold (two voice pages still need
                finishing). TO RESUME: change "false &&" below back to
                "true &&" or remove the wrapper entirely - nothing else
                needs to change, the dropdown itself is untouched. */}
            {false && (
            <div className="relative group">
              <select
                value={lang}
                onChange={(e) => setLanguage(e.target.value)}
                className="appearance-none cursor-pointer text-xs font-bold text-navy bg-navy/[0.06] hover:bg-navy/[0.12] ring-1 ring-navy/10 rounded-full pl-3.5 pr-7 py-2 transition-colors focus:outline-none focus:ring-2 focus:ring-gold"
                aria-label="Language"
              >
                {SUPPORTED_LANGUAGES.map((code) => (
                  <option key={code} value={code}>{code.toUpperCase()} {"\u00b7"} {LANGUAGE_LABELS[code]}</option>
                ))}
              </select>
              <svg viewBox="0 0 24 24" fill="none" className="w-3 h-3 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-navy/50">
                <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            )}

            {auth.isLoggedIn ? (
              <Link
                to="/dashboard"
                className="bg-swiss-red hover:bg-swiss-red-hover text-white px-4 py-2 rounded-full font-semibold transition"
              >
                {t("dashboard", lang)}
              </Link>
            ) : (
              <Link
                to="/signup"
                className="bg-swiss-red hover:bg-swiss-red-hover text-white px-4 py-2 rounded-full font-semibold transition"
              >
                {t("list_your_agency", lang)}
              </Link>
            )}
          </nav>
          </div>
        </header>

        <div className="flex-1">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/agencies" element={<Agencies />} />
            <Route path="/compare" element={<Compare />} />
            <Route path="/saved" element={<Saved />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/client-login" element={<ClientLogin />} />
            <Route path="/client-signup" element={<ClientSignup />} />
            <Route path="/my-requests" element={<MyRequests />} />
            <Route path="/ai-advisor" element={<AIAdvisor />} />
            <Route path="/post-project" element={<PostProject />} />
            <Route path="/projects" element={<Projects />} />
            <Route path="/projects/:id" element={<ProjectDetail />} />
            <Route path="/projects-for-you" element={<AgencyProjects />} />
            <Route path="/why-swissagency" element={<WhySwissAgency />} />
            <Route path="/how-it-works" element={<HowItWorks />} />
            <Route path="/help" element={<Help />} />
            <Route path="/write-a-review" element={<WriteAReview />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/agencies/:id" element={<AgencyProfile />} />
          </Routes>
        </div>
      </div>

      <Footer />
      <ChatWidget />

      <style>{`
        .projects-for-you-flash {
          background: linear-gradient(135deg, #F6A623, #E32636);
          background-size: 200% 200%;
          animation: pfy-gradient 2.4s ease-in-out infinite, pfy-glow 1.8s ease-in-out infinite;
        }
        @keyframes pfy-gradient {
          0% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }
        @keyframes pfy-glow {
          0%, 100% { box-shadow: 0 0 0 0 rgba(227,38,54,0.45); }
          50% { box-shadow: 0 0 0 6px rgba(227,38,54,0); }
        }
      `}</style>
    </BrowserRouter>
  );
}

export default App;