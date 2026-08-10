import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getAgencies } from "../api";
import { getSavedIds, onSavedChange, getClientAuthState, onClientAuthChange } from "../agencyUtils";
import AgencyCard from "../AgencyCard";
import { t, useLanguage } from "../i18n";

function Saved() {
  const lang = useLanguage();
  const [agencies, setAgencies] = useState([]);
  const [savedIds, setSavedIds] = useState(getSavedIds());
  const [loading, setLoading] = useState(true);
  const [auth, setAuth] = useState(getClientAuthState());

  useEffect(() => {
    getAgencies({}).then((data) => {
      setAgencies(data);
      setLoading(false);
    });
  }, []);

  useEffect(() => {
    return onSavedChange(() => setSavedIds(getSavedIds()));
  }, []);

  useEffect(() => {
    return onClientAuthChange(() => setAuth(getClientAuthState()));
  }, []);

  const savedAgencies = agencies.filter((a) => savedIds.includes(a.id));

  return (
    <div className="bg-gray-50 min-h-screen">
      <section className="bg-gradient-to-b from-navy to-navy-surface px-6 pt-16 pb-14">
        <div className="max-w-4xl mx-auto text-center">
          <p className="text-cyan text-xs font-semibold tracking-widest uppercase mb-3">
            {t("saved_eyebrow", lang)}
          </p>
          <h1 className="text-3xl sm:text-4xl font-semibold text-warm-white mb-3">
            {t("saved_title", lang)}
          </h1>
          <p className="text-base" style={{ color: "#c3cad3" }}>
            {auth.isLoggedIn
              ? t("saved_subtitle_loggedin", lang)
              : savedAgencies.length > 0
              ? t("saved_subtitle_has_items", lang)
              : t("saved_subtitle_empty", lang)}
          </p>
          {!auth.isLoggedIn ? (
            <Link
              to="/client-login"
              className="inline-block mt-4 text-xs font-semibold text-cyan hover:underline"
            >
              {t("saved_login_prompt", lang)}
            </Link>
          ) : null}
        </div>
      </section>

      <main className="max-w-5xl mx-auto px-6 -mt-10 pb-20">
        {loading ? (
          <p className="text-slate text-center">{t("loading", lang)}</p>
        ) : savedAgencies.length === 0 ? (
          <div className="bg-white rounded-2xl shadow-[0_25px_60px_-25px_rgba(8,21,37,0.25)] ring-1 ring-black/5 text-center py-16 px-6">
            <p className="text-navy font-semibold mb-1">{t("saved_empty_title", lang)}</p>
            <p className="text-slate text-sm mb-6">
              {t("saved_empty_body", lang)}
            </p>
            <Link
              to="/agencies"
              className="inline-block bg-swiss-red text-white text-sm font-semibold px-5 py-2.5 rounded-full transition-all duration-200 hover:brightness-110"
            >
              {t("browse_agencies_btn", lang)}
            </Link>
          </div>
        ) : (
          <div className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 items-stretch">
            {savedAgencies.map((agency, index) => (
              <AgencyCard key={agency.id} agency={agency} index={index} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

export default Saved;