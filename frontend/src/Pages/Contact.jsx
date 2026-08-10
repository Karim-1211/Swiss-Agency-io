import InfoPageHero from "../InfoPageHero";
import { t, useLanguage } from "../i18n";

const dotBg = {
  backgroundImage: "radial-gradient(#c8cdd4 1px, transparent 1px)",
  backgroundSize: "22px 22px",
};

function Contact() {
  const lang = useLanguage();
  const CONTACT_OPTIONS = [
    { title: t("contact_opt1_title", lang), body: t("contact_opt1_body", lang), subject: "Password reset request" },
    { title: t("contact_opt2_title", lang), body: t("contact_opt2_body", lang), subject: "Support request" },
    { title: t("contact_opt3_title", lang), body: t("contact_opt3_body", lang), subject: "Agency partnership inquiry" },
    { title: t("contact_opt4_title", lang), body: t("contact_opt4_body", lang), subject: "Issue report" },
  ];

  return (
    <div>
      <InfoPageHero
        eyebrow={t("contact_eyebrow", lang)}
        title={t("contact_title", lang)}
        subtitle={t("contact_subtitle", lang)}
      />

      <section className="bg-gray-50" style={dotBg}>
        <main className="max-w-3xl mx-auto py-16 px-6">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5 -mt-24 relative z-10">
            {CONTACT_OPTIONS.map((option) => (
              <a
                key={option.title}
                href={"mailto:hello@swissagency.io?subject=" + encodeURIComponent(option.subject)}
                className="bg-white rounded-2xl shadow-[0_25px_60px_-25px_rgba(8,21,37,0.3)] ring-1 ring-black/5 overflow-hidden hover:-translate-y-1 transition-transform duration-200"
              >
                <div className="h-1.5" style={{ background: "linear-gradient(90deg, #E32636, #C8A45D, #36BFFA)" }}></div>
                <div className="p-6">
                  <p className="font-semibold text-navy mb-2">{option.title}</p>
                  <p className="text-slate text-sm leading-relaxed mb-4">{option.body}</p>
                  <span className="text-swiss-red text-sm font-semibold">{t("contact_email_us", lang)}</span>
                </div>
              </a>
            ))}
          </div>

          <p className="text-center text-slate text-sm mt-10">
            {t("contact_reach_directly", lang)}{" "}
            <a href="mailto:hello@swissagency.io" className="font-semibold text-swiss-red hover:underline">
              hello@swissagency.io
            </a>
          </p>
        </main>
      </section>
    </div>
  );
}

export default Contact;