import { useState } from "react";
import InfoPageHero from "../InfoPageHero";
import { t, useLanguage } from "../i18n";

const dotBg = {
  backgroundImage: "radial-gradient(#c8cdd4 1px, transparent 1px)",
  backgroundSize: "22px 22px",
};

function FaqItem({ q, a }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="bg-white rounded-xl shadow-md ring-1 ring-black/5 overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between gap-4 text-left px-5 py-4"
      >
        <span className="font-semibold text-navy text-sm">{q}</span>
        <span className={"text-slate transition-transform duration-200 shrink-0 " + (open ? "rotate-45" : "")}>
          +
        </span>
      </button>
      {open ? (
        <div className="px-5 pb-4">
          <p className="text-slate text-sm leading-relaxed">{a}</p>
        </div>
      ) : null}
    </div>
  );
}

function Help() {
  const lang = useLanguage();
  const FAQS = [
    { q: t("help_faq_q1", lang), a: t("help_faq_a1", lang) },
    { q: t("help_faq_q2", lang), a: t("help_faq_a2", lang) },
    { q: t("help_faq_q3", lang), a: t("help_faq_a3", lang) },
    { q: t("help_faq_q4", lang), a: t("help_faq_a4", lang) },
    { q: t("help_faq_q5", lang), a: t("help_faq_a5", lang) },
    { q: t("help_faq_q6", lang), a: t("help_faq_a6", lang) },
  ];

  return (
    <div>
      <InfoPageHero eyebrow={t("help_eyebrow", lang)} title={t("help_title", lang)} subtitle={t("help_subtitle", lang)} />

      <section className="bg-gray-50" style={dotBg}>
        <main className="max-w-2xl mx-auto py-16 px-6">
          <div className="space-y-3">
            {FAQS.map((item) => (
              <FaqItem key={item.q} q={item.q} a={item.a} />
            ))}
          </div>

          <div className="text-center mt-10">
            <p className="text-slate text-sm mb-3">{t("help_still_question", lang)}</p>
            <a
              href="mailto:hello@swissagency.io"
              className="inline-block bg-swiss-red text-white text-sm font-semibold px-6 py-3 rounded-full transition-all duration-200 hover:brightness-110"
            >
              {t("help_contact_us", lang)}
            </a>
          </div>
        </main>
      </section>
    </div>
  );
}

export default Help;