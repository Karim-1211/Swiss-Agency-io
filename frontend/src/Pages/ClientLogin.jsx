import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { loginClient } from "../api";
import NetworkBackground from "../NetworkBackground";
import { FloatingIcon, FloatingIconStyles, IconChat, IconRobot, IconSpark, IconBolt } from "../FloatingIcons";
import { notifyClientAuthChanged, claimAnonymousSaves } from "../agencyUtils";
import { t, useLanguage } from "../i18n";
import NeuralGlowBackground from "../NeuralGlowBackground";

const inputClass =
  "w-full rounded-xl border-2 border-gray-200 bg-white px-3.5 py-3 text-sm text-navy focus:outline-none focus:ring-2 focus:ring-gold focus:border-gold transition-colors";
const labelClass = "block text-xs font-bold text-navy uppercase tracking-widest mb-1.5";

const HERO_ICONS = [
  { Icon: IconChat, top: "12%", left: "8%", size: 44, tint: "#36BFFA", duration: "8s", delay: "0s" },
  { Icon: IconRobot, top: "18%", left: "88%", size: 46, tint: "#E32636", duration: "9s", delay: "0.6s" },
  { Icon: IconSpark, top: "70%", left: "10%", size: 38, tint: "#C8A45D", duration: "7.5s", delay: "1.2s" },
  { Icon: IconBolt, top: "75%", left: "90%", size: 36, tint: "#36BFFA", duration: "8.5s", delay: "0.3s" },
];

function ClientLogin() {
  const navigate = useNavigate();
  const lang = useLanguage();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const data = await loginClient(email, password);
      if (data.success) {
        localStorage.setItem("client_access_token", data.access_token);
        localStorage.setItem("client_name", data.name);
        localStorage.setItem("client_id", String(data.client_id));
        notifyClientAuthChanged();
        await claimAnonymousSaves(data.access_token);
        navigate("/");
      } else {
        setError(data.message || t("auth_incorrect", lang));
      }
    } catch {
      setError(t("auth_connection_error", lang));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="relative min-h-screen bg-gradient-to-b from-navy to-navy-surface overflow-hidden flex items-center justify-center px-6 py-16">
      <NetworkBackground opacity={0.5} />
      <NeuralGlowBackground opacity={0.6} cx={420} cy={260} />
      <FloatingIconStyles />
      {HERO_ICONS.map((cfg, i) => (
        <FloatingIcon key={i} {...cfg} />
      ))}
      <div className="absolute top-10 right-10 w-72 h-72 rounded-full bg-cyan/20 blur-[100px] pointer-events-none"></div>
      <div className="absolute bottom-0 left-10 w-64 h-64 rounded-full bg-gold/20 blur-[100px] pointer-events-none"></div>

      <div className="relative z-10 max-w-md w-full">
        <div className="text-center mb-8">
          <p className="text-cyan text-xs font-semibold tracking-widest uppercase mb-3">{t("clientlogin_eyebrow", lang)}</p>
          <h1 className="text-3xl font-semibold text-warm-white mb-2">{t("clientlogin_title", lang)}</h1>
          <p className="text-sm" style={{ color: "#c3cad3" }}>
            {t("clientlogin_subtitle", lang)}
          </p>
        </div>

        <div className="bg-white rounded-2xl shadow-2xl overflow-hidden">
          <div className="h-1.5" style={{ background: "linear-gradient(90deg, #E32636, #C8A45D, #36BFFA)" }}></div>
          <div className="p-8">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className={labelClass}>{t("auth_email", lang)}</label>
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  type="email"
                  placeholder="you@example.com"
                  className={inputClass}
                  required
                />
              </div>
              <div>
                <label className={labelClass}>{t("auth_password", lang)}</label>
                <input
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  type="password"
                  placeholder="********"
                  className={inputClass}
                  required
                />
              </div>

              {error && <p className="text-swiss-red text-sm">{error}</p>}

              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-swiss-red hover:bg-swiss-red-hover text-white font-semibold py-3 rounded-full transition disabled:opacity-50"
              >
                {submitting ? t("auth_logging_in", lang) : t("auth_log_in", lang)}
              </button>
            </form>

            <p className="text-center text-sm text-slate mt-6">
              {t("clientlogin_new_here", lang)}{" "}
              <Link to="/client-signup" className="font-semibold text-swiss-red hover:underline">
                {t("clientlogin_create_account_link", lang)}
              </Link>
            </p>
            <p className="text-center text-xs text-slate mt-3">
              {t("clientlogin_own_agency", lang)}{" "}
              <Link to="/login" className="font-semibold text-cyan hover:underline">
                {t("clientlogin_agency_login_link", lang)}
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ClientLogin;