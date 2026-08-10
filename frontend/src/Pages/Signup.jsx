import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { signupAgency } from "../api";
import { CANTON_NAMES, LANGUAGE_ORDER } from "../agencyUtils";
import { t, useLanguage } from "../i18n";
import NetworkBackground from "../NetworkBackground";
import NeuralGlowBackground from "../NeuralGlowBackground";
import {
  FloatingIcon,
  FloatingIconStyles,
  IconChat,
  IconSpark,
  IconTarget,
  IconStarShape,
  IconBars,
} from "../FloatingIcons";

const CANTON_OPTIONS = Object.entries(CANTON_NAMES).sort((a, b) => a[1].localeCompare(b[1]));

const inputClass =
  "w-full rounded-xl border-2 border-gray-200 bg-white px-3.5 py-3 text-sm text-navy focus:outline-none focus:ring-2 focus:ring-gold focus:border-gold transition-colors";
const labelClass = "block text-xs font-bold text-navy uppercase tracking-widest mb-1.5";

function IconCheck(props) {
  return (
    <svg viewBox="0 0 16 16" fill="none" {...props}>
      <path d="M3 8.5L6.2 11.7L13 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const HERO_ICONS = [
  { Icon: IconSpark, top: "10%", left: "5%", size: 44, tint: "#C8A45D", duration: "7.5s", delay: "0s" },
  { Icon: IconChat, top: "14%", left: "93%", size: 46, tint: "#36BFFA", duration: "8.5s", delay: "0.6s" },
];

function getHeroPillars(lang) {
  return [
    { Icon: IconTarget, title: t("signup_pillar1_title", lang), body: t("signup_pillar1_body", lang), color: "#E32636" },
    { Icon: IconStarShape, title: t("signup_pillar2_title", lang), body: t("signup_pillar2_body", lang), color: "#C8A45D" },
    { Icon: IconBars, title: t("signup_pillar3_title", lang), body: t("signup_pillar3_body", lang), color: "#36BFFA" },
  ];
}

const VALUE_PROP_ICON_GRADIENTS = [
  "linear-gradient(135deg, #E32636, #C9192B)",
  "linear-gradient(135deg, #C8A45D, #a5813f)",
  "linear-gradient(135deg, #36BFFA, #1a9fd8)",
  "linear-gradient(135deg, #081525, #0E223D)",
];

function getValueProps(lang) {
  return [
    { title: t("signup_vp1_title", lang), body: t("signup_vp1_body", lang) },
    { title: t("signup_vp2_title", lang), body: t("signup_vp2_body", lang) },
    { title: t("signup_vp3_title", lang), body: t("signup_vp3_body", lang) },
    { title: t("signup_vp4_title", lang), body: t("signup_vp4_body", lang) },
  ];
}

function Signup() {
  const navigate = useNavigate();
  const lang = useLanguage();
  const HERO_PILLARS = getHeroPillars(lang);
  const VALUE_PROPS = getValueProps(lang);
  const [form, setForm] = useState({
    name: "", email: "", city: "", canton: "", language: "", website: "", password: "",
  });
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);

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
      await signupAgency(form);
      setSuccess(true);
    } catch (err) {
      setError(err.message || t("auth_signup_failed", lang));
    } finally {
      setSubmitting(false);
    }
  }

  const dotBg = {
    backgroundImage: "radial-gradient(#c8cdd4 1px, transparent 1px)",
    backgroundSize: "22px 22px",
  };

  if (success) {
    return (
      <div className="relative min-h-screen bg-gradient-to-b from-navy to-navy-surface overflow-hidden px-6 py-16 flex items-center justify-center">
        <NetworkBackground opacity={0.5} />
        <FloatingIconStyles />
        <div className="absolute top-10 right-10 w-72 h-72 rounded-full bg-cyan/20 blur-[100px] pointer-events-none"></div>
        <div className="absolute bottom-0 left-10 w-64 h-64 rounded-full bg-gold/20 blur-[100px] pointer-events-none"></div>
        <div className="relative z-10 max-w-md w-full">
          <div className="bg-white rounded-2xl shadow-2xl overflow-hidden text-center">
            <div className="h-1.5" style={{ background: "linear-gradient(90deg, #E32636, #C8A45D, #36BFFA)" }}></div>
            <div className="p-8">
              <div className="w-14 h-14 rounded-2xl bg-cyan/10 text-cyan flex items-center justify-center mx-auto mb-5">
                <IconCheck className="w-6 h-6" />
              </div>
              <h1 className="text-xl font-semibold text-navy mb-2">{t("signup_success_title", lang)}</h1>
              <p className="text-slate text-sm mb-6">
                {form.name} {t("signup_success_body", lang)}
              </p>
              <Link
                to="/login"
                className="inline-block bg-swiss-red hover:bg-swiss-red-hover text-white font-semibold px-6 py-3 rounded-full transition"
              >
                {t("signup_go_to_login", lang)}
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <FloatingIconStyles />

      <section className="relative bg-gradient-to-b from-navy to-navy-surface px-6 pt-16 pb-20 overflow-hidden">
        <NetworkBackground opacity={0.5} />
        <NeuralGlowBackground opacity={0.5} cx={600} cy={200} />
        {HERO_ICONS.map((cfg, i) => (
          <FloatingIcon key={i} {...cfg} />
        ))}
        <div className="absolute top-10 right-10 w-72 h-72 rounded-full bg-cyan/20 blur-[100px] pointer-events-none"></div>
        <div className="absolute bottom-0 left-10 w-64 h-64 rounded-full bg-gold/20 blur-[100px] pointer-events-none"></div>

        <div className="max-w-2xl mx-auto text-center relative z-10">
          <p className="text-cyan text-sm font-bold tracking-widest uppercase mb-4">{t("signup_join_directory", lang)}</p>
          <h1 className="text-4xl sm:text-5xl font-bold text-warm-white mb-4">{t("list_your_agency", lang)}</h1>
          <div
            className="w-20 h-1.5 rounded-full mx-auto mb-5"
            style={{ background: "linear-gradient(90deg, #E32636, #C8A45D, #36BFFA)" }}
          ></div>
          <p className="text-base mb-12" style={{ color: "#d3dae3" }}>
            {t("signup_hero_subtitle", lang)}
          </p>

          <div className="flex flex-wrap justify-center gap-x-12 gap-y-8">
            {HERO_PILLARS.map(({ Icon, title, body, color }) => (
              <div key={title} className="w-40 text-center">
                <div
                  className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-lg"
                  style={{ backgroundColor: color, boxShadow: "0 12px 25px -6px " + color + "80" }}
                >
                  <Icon className="w-6 h-6 text-white" />
                </div>
                <p className="text-warm-white font-bold text-base">{title}</p>
                <p className="text-sm mt-1 leading-relaxed" style={{ color: "#aab4c2" }}>{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-gray-50" style={dotBg}>
        <div className="max-w-5xl mx-auto px-6 -mt-10 pb-16 relative z-10">
          <div className="grid lg:grid-cols-[1fr_1.2fr] gap-8 items-stretch">
            <div className="bg-white rounded-2xl shadow-[0_25px_60px_-25px_rgba(8,21,37,0.3)] ring-1 ring-black/5 overflow-hidden flex flex-col">
              <div className="h-1.5" style={{ background: "linear-gradient(90deg, #E32636, #C8A45D, #36BFFA)" }}></div>
              <div className="p-7 flex-1 flex flex-col">
                <p className="text-xs font-bold text-swiss-red uppercase tracking-widest mb-2 text-center">{t("signup_why_join", lang)}</p>
                <h2 className="text-2xl font-semibold text-navy mb-7 leading-snug text-center">
                  {t("signup_built_for", lang)}
                </h2>

                <div className="grid grid-cols-2 gap-x-4 gap-y-7 flex-1">
                  {VALUE_PROPS.map((item, index) => (
                    <div key={item.title} className="text-center">
                      <div
                        className="w-12 h-12 rounded-2xl flex items-center justify-center text-white shadow-lg mx-auto mb-3"
                        style={{ backgroundImage: VALUE_PROP_ICON_GRADIENTS[index % VALUE_PROP_ICON_GRADIENTS.length] }}
                      >
                        <IconCheck className="w-5 h-5" />
                      </div>
                      <p className="font-semibold text-navy text-sm">{item.title}</p>
                      <p className="text-slate text-xs mt-1 leading-relaxed">{item.body}</p>
                    </div>
                  ))}
                </div>

                <div className="mt-7 pt-6 border-t border-gray-100">
                  <p className="text-sm text-slate leading-relaxed text-center">
                    {t("signup_setup_note", lang)}
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl shadow-[0_25px_60px_-25px_rgba(8,21,37,0.3)] ring-1 ring-black/5 overflow-hidden flex flex-col">
              <div className="h-1.5" style={{ background: "linear-gradient(90deg, #E32636, #C8A45D, #36BFFA)" }}></div>
              <div className="p-8">
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label className={labelClass}>{t("signup_agency_name", lang)}</label>
                    <input name="name" placeholder="e.g. DeepTechArt" onChange={handleChange} className={inputClass} required />
                  </div>
                  <div>
                    <label className={labelClass}>{t("auth_email", lang)}</label>
                    <input name="email" type="email" placeholder="info@agency.com" onChange={handleChange} className={inputClass} required />
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className={labelClass}>{t("signup_city", lang)}</label>
                      <input name="city" placeholder="e.g. Geneva" onChange={handleChange} className={inputClass} required />
                    </div>
                    <div>
                      <label className={labelClass}>{t("signup_canton", lang)}</label>
                      <select name="canton" onChange={handleChange} className={inputClass} defaultValue="" required>
                        <option value="" disabled>{t("signup_select_canton", lang)}</option>
                        {CANTON_OPTIONS.map(([code, cantonName]) => (
                          <option key={code} value={code}>{cantonName} ({code})</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className={labelClass}>{t("signup_primary_language", lang)}</label>
                    <select name="language" onChange={handleChange} className={inputClass} defaultValue="" required>
                      <option value="" disabled>{t("signup_select_language", lang)}</option>
                      {LANGUAGE_ORDER.map((lang) => (
                        <option key={lang} value={lang}>{lang}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className={labelClass}>{t("signup_website_optional", lang)}</label>
                    <input name="website" placeholder="https://youragency.com" onChange={handleChange} className={inputClass} />
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className={labelClass}>{t("auth_password", lang)}</label>
                      <input name="password" type="password" placeholder="********" onChange={handleChange} className={inputClass} required />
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

                  <p className="text-center text-sm text-slate">
                    {t("signup_already_listed", lang)}{" "}
                    <Link to="/login" className="font-semibold text-swiss-red hover:underline">
                      {t("auth_log_in", lang)}
                    </Link>
                  </p>
                </form>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export default Signup;