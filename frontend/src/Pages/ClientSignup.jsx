import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { signupClient, loginClient } from "../api";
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

function ClientSignup() {
  const navigate = useNavigate();
  const lang = useLanguage();
  const [form, setForm] = useState({ name: "", email: "", phone: "", password: "" });
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function handleChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    if (form.password.length < 6) {
      setError(t("auth_password_min", lang));
      return;
    }
    if (form.password !== confirmPassword) {
      setError(t("auth_passwords_no_match", lang));
      return;
    }

    setSubmitting(true);
    try {
      await signupClient(form);
      // No approval gate for seekers - log straight in after signup.
      const loginData = await loginClient(form.email, form.password);
      if (loginData.success) {
        localStorage.setItem("client_access_token", loginData.access_token);
        localStorage.setItem("client_name", loginData.name);
        localStorage.setItem("client_id", String(loginData.client_id));
        notifyClientAuthChanged();
        await claimAnonymousSaves(loginData.access_token);
        navigate("/");
      } else {
        navigate("/client-login");
      }
    } catch (err) {
      setError(err.message || t("auth_signup_failed", lang));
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
          <p className="text-cyan text-xs font-semibold tracking-widest uppercase mb-3">{t("clientsignup_eyebrow", lang)}</p>
          <h1 className="text-3xl font-semibold text-warm-white mb-2">{t("clientsignup_title", lang)}</h1>
          <p className="text-sm" style={{ color: "#c3cad3" }}>
            {t("clientsignup_subtitle", lang)}
          </p>
        </div>

        <div className="bg-white rounded-2xl shadow-2xl overflow-hidden">
          <div className="h-1.5" style={{ background: "linear-gradient(90deg, #E32636, #C8A45D, #36BFFA)" }}></div>
          <div className="p-8">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className={labelClass}>{t("clientsignup_your_name", lang)}</label>
                <input name="name" value={form.name} onChange={handleChange} placeholder="Jane Muller" className={inputClass} required />
              </div>
              <div>
                <label className={labelClass}>{t("auth_email", lang)}</label>
                <input name="email" type="email" value={form.email} onChange={handleChange} placeholder="you@example.com" className={inputClass} required />
              </div>
              <div>
                <label className={labelClass}>{t("clientsignup_phone_optional", lang)}</label>
                <input name="phone" value={form.phone} onChange={handleChange} placeholder="076 000 00 00" className={inputClass} />
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>{t("auth_password", lang)}</label>
                  <input name="password" type="password" value={form.password} onChange={handleChange} placeholder="********" className={inputClass} required />
                </div>
                <div>
                  <label className={labelClass}>{t("auth_confirm_password", lang)}</label>
                  <input
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    type="password"
                    placeholder="********"
                    className={inputClass}
                    required
                  />
                </div>
              </div>

              {error && <p className="text-swiss-red text-sm">{error}</p>}

              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-swiss-red hover:bg-swiss-red-hover text-white font-semibold py-3 rounded-full transition disabled:opacity-50"
              >
                {submitting ? t("auth_creating_account", lang) : t("auth_create_account", lang)}
              </button>
            </form>

            <p className="text-center text-sm text-slate mt-6">
              {t("clientsignup_already_have_account", lang)}{" "}
              <Link to="/client-login" className="font-semibold text-swiss-red hover:underline">
                {t("auth_log_in", lang)}
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ClientSignup;