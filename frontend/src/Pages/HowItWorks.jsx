import { Link } from "react-router-dom";
import InfoPageHero from "../InfoPageHero";
import { t, useLanguage } from "../i18n";

const dotBg = {
  backgroundImage: "radial-gradient(#c8cdd4 1px, transparent 1px)",
  backgroundSize: "22px 22px",
};

function StepList({ steps, accent }) {
  return (
    <div className="space-y-5">
      {steps.map((step, i) => (
        <div key={step.title} className="flex gap-4">
          <div
            className="w-9 h-9 rounded-full flex items-center justify-center text-white font-bold text-sm shrink-0"
            style={{ backgroundColor: accent }}
          >
            {i + 1}
          </div>
          <div>
            <p className="font-semibold text-navy">{step.title}</p>
            <p className="text-slate text-sm mt-1 leading-relaxed">{step.body}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function HowItWorks() {
  const lang = useLanguage();
  const BUSINESS_STEPS = [
    { title: t("hiw_biz_step1_title", lang), body: t("hiw_biz_step1_body", lang) },
    { title: t("hiw_biz_step2_title", lang), body: t("hiw_biz_step2_body", lang) },
    { title: t("hiw_biz_step3_title", lang), body: t("hiw_biz_step3_body", lang) },
  ];
  const AGENCY_STEPS = [
    { title: t("hiw_agency_step1_title", lang), body: t("hiw_agency_step1_body", lang) },
    { title: t("hiw_agency_step2_title", lang), body: t("hiw_agency_step2_body", lang) },
    { title: t("hiw_agency_step3_title", lang), body: t("hiw_agency_step3_body", lang) },
  ];

  return (
    <div>
      <InfoPageHero
        eyebrow={t("hiw_eyebrow", lang)}
        title={t("hiw_title", lang)}
        subtitle={t("hiw_subtitle", lang)}
      />

      <section className="bg-gray-50" style={dotBg}>
        <main className="max-w-4xl mx-auto py-16 px-6">
          <div className="grid md:grid-cols-2 gap-8 -mt-24 relative z-10">
            <div className="bg-white rounded-2xl shadow-[0_25px_60px_-25px_rgba(8,21,37,0.3)] ring-1 ring-black/5 overflow-hidden">
              <div className="h-1.5" style={{ background: "linear-gradient(90deg, #E32636, #C8A45D, #36BFFA)" }}></div>
              <div className="p-7">
                <h2 className="text-xl font-semibold text-navy mb-6">{t("for_businesses", lang)}</h2>
                <StepList steps={BUSINESS_STEPS} accent="#E32636" />
                <Link
                  to="/agencies"
                  className="inline-block mt-7 text-sm font-semibold text-swiss-red hover:underline"
                >
                  {t("hiw_start_browsing", lang)}
                </Link>
              </div>
            </div>

            <div className="bg-white rounded-2xl shadow-[0_25px_60px_-25px_rgba(8,21,37,0.3)] ring-1 ring-black/5 overflow-hidden">
              <div className="h-1.5" style={{ background: "linear-gradient(90deg, #E32636, #C8A45D, #36BFFA)" }}></div>
              <div className="p-7">
                <h2 className="text-xl font-semibold text-navy mb-6">{t("for_agencies", lang)}</h2>
                <StepList steps={AGENCY_STEPS} accent="#36BFFA" />
                <Link
                  to="/signup"
                  className="inline-block mt-7 text-sm font-semibold text-swiss-red hover:underline"
                >
                  {t("hiw_list_agency", lang)}
                </Link>
              </div>
            </div>
          </div>
        </main>
      </section>
    </div>
  );
}

export default HowItWorks;