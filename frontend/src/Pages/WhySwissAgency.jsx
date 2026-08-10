import { Link } from "react-router-dom";
import InfoPageHero from "../InfoPageHero";
import { t, useLanguage } from "../i18n";

const dotBg = {
  backgroundImage: "radial-gradient(#c8cdd4 1px, transparent 1px)",
  backgroundSize: "22px 22px",
};

function IconCheck(props) {
  return (
    <svg viewBox="0 0 16 16" fill="none" {...props}>
      <path d="M3 8.5L6.2 11.7L13 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ListBlock({ title, items, color }) {
  return (
    <div className="bg-white rounded-2xl shadow-[0_25px_60px_-25px_rgba(8,21,37,0.3)] ring-1 ring-black/5 overflow-hidden">
      <div className="h-1.5" style={{ background: "linear-gradient(90deg, #E32636, #C8A45D, #36BFFA)" }}></div>
      <div className="p-7">
        <h2 className="text-xl font-semibold text-navy mb-5">{title}</h2>
        <ul className="space-y-4">
          {items.map((text) => (
            <li key={text} className="flex gap-3">
              <div
                className="w-6 h-6 rounded-lg flex items-center justify-center text-white shrink-0 mt-0.5"
                style={{ backgroundColor: color }}
              >
                <IconCheck className="w-3.5 h-3.5" />
              </div>
              <p className="text-slate text-sm leading-relaxed">{text}</p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function WhySwissAgency() {
  const lang = useLanguage();
  const FOR_BUSINESSES = [t("why_biz_item1", lang), t("why_biz_item2", lang), t("why_biz_item3", lang)];
  const FOR_AGENCIES = [t("why_agency_item1", lang), t("why_agency_item2", lang), t("why_agency_item3", lang)];

  return (
    <div>
      <InfoPageHero
        eyebrow={t("why_eyebrow", lang)}
        title={t("why_title", lang)}
        subtitle={t("why_subtitle", lang)}
      />

      <section className="bg-gray-50" style={dotBg}>
        <main className="max-w-4xl mx-auto py-16 px-6">
          <div className="grid md:grid-cols-2 gap-8 -mt-24 relative z-10">
            <ListBlock title={t("for_businesses", lang)} items={FOR_BUSINESSES} color="#E32636" />
            <ListBlock title={t("for_agencies", lang)} items={FOR_AGENCIES} color="#36BFFA" />
          </div>

          <div className="text-center mt-14">
            <p className="text-navy font-semibold mb-4">{t("why_ready", lang)}</p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link
                to="/agencies"
                className="bg-swiss-red text-white text-sm font-semibold px-6 py-3 rounded-full transition-all duration-200 hover:brightness-110"
              >
                {t("browse_agencies_btn", lang)}
              </Link>
              <Link
                to="/signup"
                className="bg-white ring-1 ring-gray-200 text-navy text-sm font-semibold px-6 py-3 rounded-full transition-all duration-200 hover:bg-navy hover:text-white"
              >
                {t("list_your_agency", lang)}
              </Link>
            </div>
          </div>
        </main>
      </section>
    </div>
  );
}

export default WhySwissAgency;