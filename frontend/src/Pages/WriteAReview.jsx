import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getAgencies } from "../api";
import InfoPageHero from "../InfoPageHero";
import { getInitials, AVATAR_GRADIENTS, normalizeCanton } from "../agencyUtils";
import { t, useLanguage } from "../i18n";

const dotBg = {
  backgroundImage: "radial-gradient(#c8cdd4 1px, transparent 1px)",
  backgroundSize: "22px 22px",
};

function WriteAReview() {
  const lang = useLanguage();
  const [agencies, setAgencies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    getAgencies({}).then((data) => {
      setAgencies(data);
      setLoading(false);
    });
  }, []);

  const filtered = agencies.filter((a) => {
    if (!searchTerm) return false;
    const term = searchTerm.toLowerCase();
    return a.name.toLowerCase().includes(term) || a.city.toLowerCase().includes(term);
  });

  return (
    <div>
      <InfoPageHero
        eyebrow={t("writeareview_eyebrow", lang)}
        title={t("writeareview_title", lang)}
        subtitle={t("writeareview_subtitle", lang)}
      />

      <section className="bg-gray-50" style={dotBg}>
        <main className="max-w-2xl mx-auto py-16 px-6">
          <div className="relative -mt-24 mb-6 relative z-10">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate">&#128269;</span>
            <input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={t("writeareview_search_placeholder", lang)}
              className="w-full bg-white rounded-full pl-11 pr-5 py-3.5 text-sm shadow-[0_20px_45px_-15px_rgba(8,21,37,0.3)] ring-1 ring-black/5 focus:outline-none focus:ring-2 focus:ring-gold"
            />
          </div>

          {loading ? (
            <p className="text-slate text-sm text-center">{t("writeareview_loading", lang)}</p>
          ) : !searchTerm ? (
            <p className="text-slate text-sm text-center">{t("writeareview_start_typing", lang)}</p>
          ) : filtered.length === 0 ? (
            <p className="text-slate text-sm text-center">{t("writeareview_no_match", lang)} "{searchTerm}".</p>
          ) : (
            <div className="space-y-3">
              {filtered.map((agency, index) => (
                <Link
                  key={agency.id}
                  to={"/agencies/" + agency.id}
                  className="flex items-center gap-4 bg-white rounded-xl shadow-md ring-1 ring-black/5 p-4 hover:shadow-lg transition-shadow duration-200"
                >
                  <div
                    className="w-11 h-11 rounded-xl flex items-center justify-center text-white font-bold text-sm shrink-0"
                    style={{ backgroundImage: AVATAR_GRADIENTS[index % AVATAR_GRADIENTS.length] }}
                  >
                    {getInitials(agency.name)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-navy text-sm">{agency.name}</p>
                    <p className="text-slate text-xs">{agency.city}, {normalizeCanton(agency.canton)}</p>
                  </div>
                  <span className="text-swiss-red text-sm font-semibold shrink-0">{t("writeareview_review_link", lang)}</span>
                </Link>
              ))}
            </div>
          )}
        </main>
      </section>
    </div>
  );
}

export default WriteAReview;