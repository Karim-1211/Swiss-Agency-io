import { Fragment, useEffect, useMemo, useState } from "react";
import { useSearchParams, useNavigate, Link } from "react-router-dom";
import { compareAgencies } from "../api";
import NetworkBackground from "../NetworkBackground";
import { FloatingIconStyles, IconTarget, IconStarShape, IconBars } from "../FloatingIcons";
import { t, tf, useLanguage } from "../i18n";

const AVATAR_GRADIENTS = [
  "linear-gradient(135deg, #081525, #0E223D)",
  "linear-gradient(135deg, #E32636, #C9192B)",
  "linear-gradient(135deg, #C8A45D, #a5813f)",
  "linear-gradient(135deg, #36BFFA, #1a9fd8)",
];

function getHeroPillars(lang) {
  return [
    { Icon: IconBars, title: t("compare_pillar1_title", lang), body: t("compare_pillar1_body", lang), color: "#E32636" },
    { Icon: IconStarShape, title: t("compare_pillar2_title", lang), body: t("compare_pillar2_body", lang), color: "#C8A45D" },
    { Icon: IconTarget, title: t("compare_pillar3_title", lang), body: t("compare_pillar3_body", lang), color: "#36BFFA" },
  ];
}

function getAvailabilityLabel(lang) {
  return {
    available: t("compare_available_now", lang),
    limited: t("compare_limited", lang),
    unavailable: t("compare_unavailable", lang),
  };
}

function getInitials(name) {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

// Shows the agency's real logo when set and it loads successfully; falls
// back to the gradient-initials avatar otherwise - same pattern used on
// AgencyCard and AgencyProfile, so a logo looks consistent everywhere.
function CompareAvatar({ agency, gradient, className }) {
  const [imgFailed, setImgFailed] = useState(false);
  const showLogo = agency.logo_url && !imgFailed;

  return (
    <div
      className={
        className +
        " flex items-center justify-center overflow-hidden " +
        (showLogo ? "bg-white" : "text-white")
      }
      style={showLogo ? undefined : { backgroundImage: gradient }}
    >
      {showLogo ? (
        <img
          src={agency.logo_url}
          alt=""
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain p-1.5"
        />
      ) : (
        getInitials(agency.name)
      )}
    </div>
  );
}

function StarRow({ rating, count, lang }) {
  if (!rating) {
    return <span className="text-xs text-slate">{t("compare_no_reviews", lang)}</span>;
  }
  const full = Math.round(rating);
  return (
    <span className="text-sm">
      <span style={{ color: "#C8A45D", letterSpacing: "1px" }}>
        {"\u2605".repeat(full)}
        <span style={{ opacity: 0.25 }}>{"\u2605".repeat(5 - full)}</span>
      </span>
      <span className="text-slate text-xs ml-1.5">
        {rating.toFixed(1)}{count > 0 ? " (" + count + ")" : ""}
      </span>
    </span>
  );
}

function Value({ children, best, lang }) {
  if (best) {
    return (
      <span
        className="inline-flex items-center gap-1.5 text-sm font-bold text-white px-3 py-1.5 rounded-full shadow-md"
        style={{ background: "linear-gradient(135deg, #C8A45D, #a5813f)", boxShadow: "0 6px 14px -4px #C8A45D99" }}
      >
        {children} <span className="text-[10px] font-bold uppercase tracking-wide">{t("compare_best_badge", lang)}</span>
      </span>
    );
  }
  return <span className="text-sm text-navy">{children}</span>;
}

// Builds an honest, data-grounded summary sentence - every claim traces
// directly to a real field difference between the compared agencies.
function buildSummary(agencies, lang) {
  const parts = [];

  const withResponse = agencies.filter((a) => a.response_time_hours != null);
  const fastest = withResponse.length
    ? withResponse.reduce((best, a) => (a.response_time_hours < best.response_time_hours ? a : best))
    : null;
  const responseVaries = withResponse.length > 1 &&
    new Set(withResponse.map((a) => a.response_time_hours)).size > 1;
  if (fastest && responseVaries) {
    parts.push(tf("compare_summary_fastest", { name: fastest.name, hours: fastest.response_time_hours }, lang));
  }

  const withPrice = agencies.filter((a) => a.pricing_min != null);
  const cheapest = withPrice.length
    ? withPrice.reduce((best, a) => (a.pricing_min < best.pricing_min ? a : best))
    : null;
  if (cheapest && cheapest.id !== fastest?.id) {
    parts.push(tf("compare_summary_cheapest", { name: cheapest.name, price: cheapest.pricing_min }, lang));
  }

  const mostServices = agencies.reduce(
    (best, a) => ((a.services?.length || 0) > (best.services?.length || 0) ? a : best),
    agencies[0]
  );
  if ((mostServices.services?.length || 0) > 0) {
    const servicesVary = new Set(agencies.map((a) => a.services?.length || 0)).size > 1;
    if (servicesVary) {
      parts.push(tf("compare_summary_most_services", { name: mostServices.name, count: mostServices.services.length }, lang));
    }
  }

  const noLockIn = agencies.filter((a) => a.no_lock_in);
  if (noLockIn.length > 0 && noLockIn.length < agencies.length) {
    parts.push(tf("compare_summary_no_lockin", { names: noLockIn.map((a) => a.name).join(" " + t("compare_and", lang) + " ") }, lang));
  }

  if (parts.length === 0) {
    return t("compare_summary_fallback", lang);
  }
  return parts.join(". ") + ".";
}

function Compare() {
  const lang = useLanguage();
  const HERO_PILLARS = getHeroPillars(lang);
  const AVAILABILITY_LABEL = getAvailabilityLabel(lang);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const idsParam = searchParams.get("ids") || "";

  const [agencies, setAgencies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [openMobileId, setOpenMobileId] = useState(null);

  useEffect(() => {
    if (!idsParam) {
      setError(t("compare_no_agencies", lang));
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    compareAgencies(idsParam)
      .then((data) => {
        setAgencies(data.agencies || []);
        setLoading(false);
        setOpenMobileId((data.agencies || [])[0]?.id ?? null);
      })
      .catch((err) => {
        setError(err.message || t("compare_load_failed", lang));
        setLoading(false);
      });
  }, [idsParam]);

  function removeAgency(id) {
    const remaining = agencies.filter((a) => a.id !== id).map((a) => a.id);
    if (remaining.length < 2) {
      navigate("/agencies");
      return;
    }
    navigate("/compare?ids=" + remaining.join(","));
  }

  const bestRatingId = useMemo(() => {
    const rated = agencies.filter((a) => a.average_rating > 0);
    if (rated.length === 0) return null;
    return rated.reduce((best, a) => (a.average_rating > best.average_rating ? a : best)).id;
  }, [agencies]);

  const bestResponseId = useMemo(() => {
    const withResponse = agencies.filter((a) => a.response_time_hours != null);
    if (withResponse.length === 0) return null;
    return withResponse.reduce((best, a) => (a.response_time_hours < best.response_time_hours ? a : best)).id;
  }, [agencies]);

  const bestPriceId = useMemo(() => {
    const withPrice = agencies.filter((a) => a.pricing_min != null);
    if (withPrice.length === 0) return null;
    return withPrice.reduce((best, a) => (a.pricing_min < best.pricing_min ? a : best)).id;
  }, [agencies]);

  const summary = useMemo(() => (agencies.length >= 2 ? buildSummary(agencies, lang) : ""), [agencies, lang]);

  if (loading) {
    return <p className="max-w-4xl mx-auto py-16 px-6 text-slate text-center">{t("compare_loading", lang)}</p>;
  }

  if (error || agencies.length < 2) {
    return (
      <div className="max-w-xl mx-auto py-20 px-6 text-center">
        <p className="text-navy font-semibold mb-2">
          {error || t("compare_select_at_least_2", lang)}
        </p>
        <Link
          to="/agencies"
          className="inline-block mt-2 bg-swiss-red text-white text-sm font-semibold px-5 py-2.5 rounded-full transition-all duration-200 hover:brightness-110"
        >
          {t("compare_browse_agencies", lang)}
        </Link>
      </div>
    );
  }

  const gridCols = `200px repeat(${agencies.length}, minmax(160px, 1fr))`;

  const METRIC_ROWS = [
    {
      key: "rating",
      label: t("compare_row_rating", lang),
      render: (agency) => (
        <div className="flex items-center gap-2">
          <StarRow rating={agency.average_rating} count={agency.review_count} lang={lang} />
          {agency.id === bestRatingId && agency.average_rating > 0 ? (
            <span
              className="text-[10px] font-bold uppercase tracking-wide text-white px-2 py-1 rounded-full shadow-md"
              style={{ background: "linear-gradient(135deg, #C8A45D, #a5813f)" }}
            >
              {t("compare_best_badge", lang)}
            </span>
          ) : null}
        </div>
      ),
    },
    { key: "language", label: t("compare_row_language", lang), render: (agency) => <Value lang={lang}>{agency.language}</Value> },
    {
      key: "retainer",
      label: t("compare_row_retainer", lang),
      render: (agency) =>
        agency.pricing_min || agency.pricing_max ? (
          <Value best={agency.id === bestPriceId} lang={lang}>CHF {agency.pricing_min}&ndash;{agency.pricing_max}/mo</Value>
        ) : (
          <span className="text-slate text-xs">{t("compare_not_listed", lang)}</span>
        ),
    },
    {
      label: t("compare_row_response", lang),
      render: (agency) =>
        agency.response_time_hours != null ? (
          <Value best={agency.id === bestResponseId} lang={lang}>~{agency.response_time_hours}h</Value>
        ) : (
          <span className="text-slate text-xs">{t("compare_not_listed", lang)}</span>
        ),
    },
    {
      key: "availability",
      label: t("compare_row_availability", lang),
      render: (agency) =>
        AVAILABILITY_LABEL[agency.availability] ? (
          <span className="text-sm text-navy">{AVAILABILITY_LABEL[agency.availability]}</span>
        ) : (
          <span className="text-slate text-xs">{t("compare_not_listed", lang)}</span>
        ),
    },
    {
      key: "team_size",
      label: t("compare_row_team_size", lang),
      render: (agency) => agency.team_size ? <Value lang={lang}>{agency.team_size} {t("compare_people", lang)}</Value> : <span className="text-slate text-xs">{t("compare_not_listed", lang)}</span>,
    },
    {
      key: "founded",
      label: t("compare_row_founded", lang),
      render: (agency) => agency.founded_year ? <Value lang={lang}>{agency.founded_year}</Value> : <span className="text-slate text-xs">{t("compare_not_listed", lang)}</span>,
    },
    {
      key: "lockin",
      label: t("compare_row_lockin", lang),
      render: (agency) => (
        <span className="text-sm text-navy">
          {agency.no_lock_in ? t("compare_cancel_anytime", lang) : t("compare_fixed_term", lang)}
        </span>
      ),
    },
    {
      key: "services",
      label: t("compare_row_services", lang),
      render: (agency) =>
        agency.services && agency.services.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {agency.services.map((s) => (
              <span key={s.id} className="text-[11px] font-medium text-navy bg-gray-50 ring-1 ring-gray-200 px-2.5 py-1 rounded-full">
                {s.category}
              </span>
            ))}
          </div>
        ) : (
          <span className="text-slate text-xs">{t("compare_not_listed", lang)}</span>
        ),
    },
  ];

  return (
    <div className="bg-[#E9EDF5] min-h-screen">
      <section className="relative bg-gradient-to-b from-navy to-navy-surface px-6 pt-16 pb-20 overflow-hidden">
        <NetworkBackground opacity={0.5} />
        <FloatingIconStyles />
        <div className="absolute top-10 right-10 w-72 h-72 rounded-full bg-cyan/20 blur-[100px] pointer-events-none"></div>
        <div className="absolute bottom-0 left-10 w-64 h-64 rounded-full bg-gold/20 blur-[100px] pointer-events-none"></div>

        <div className="max-w-3xl mx-auto text-center relative z-10">
          <p className="text-cyan text-xs font-bold tracking-widest uppercase mb-3">
            {t("compare_eyebrow", lang)}
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold text-warm-white mb-3">
            {t("compare_title", lang)}
          </h1>
          <div
            className="w-16 h-1.5 rounded-full mx-auto mb-5"
            style={{ background: "linear-gradient(90deg, #E32636, #C8A45D, #36BFFA)" }}
          ></div>
          <p className="text-base mb-10" style={{ color: "#d3dae3" }}>
            {t("compare_subtitle", lang)}
          </p>

          <div className="flex flex-wrap justify-center gap-x-10 gap-y-6 mb-10">
            {HERO_PILLARS.map(({ Icon, title, body, color }) => (
              <div key={title} className="w-36 text-center">
                <div
                  className="w-12 h-12 rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-lg"
                  style={{ backgroundColor: color, boxShadow: "0 10px 22px -6px " + color + "80" }}
                >
                  <Icon className="w-5 h-5 text-white" />
                </div>
                <p className="text-warm-white font-bold text-sm">{title}</p>
                <p className="text-xs mt-1 leading-relaxed" style={{ color: "#9aa5b3" }}>{body}</p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap justify-center gap-3">
            <Link
              to="/agencies"
              className="text-sm font-semibold text-navy bg-white hover:bg-gray-100 px-5 py-2.5 rounded-full transition-all duration-200"
            >
              {t("compare_again", lang)}
            </Link>
            <Link
              to="/ai-advisor"
              className="text-sm font-semibold text-white px-5 py-2.5 rounded-full transition-all duration-200 hover:-translate-y-0.5"
              style={{ background: "linear-gradient(135deg, #8B5CF6, #36BFFA)" }}
            >
              {t("compare_ask_advisor", lang)}
            </Link>
          </div>
        </div>
      </section>

      <main className="max-w-6xl mx-auto px-6 -mt-10 pb-20 relative z-10">
        <div className="bg-white rounded-2xl shadow-[0_25px_60px_-25px_rgba(8,21,37,0.3)] ring-1 ring-black/5 p-6 mb-6">
          <div className="flex items-start gap-3">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center text-white text-base shrink-0 shadow-md"
              style={{ background: "linear-gradient(135deg, #8B5CF6, #36BFFA)" }}
            >
              &#10024;
            </div>
            <div>
              <p className="text-xs font-bold text-navy uppercase tracking-widest mb-1.5">{t("compare_summary_label", lang)}</p>
              <p className="text-sm text-slate leading-relaxed">{summary}</p>
            </div>
          </div>
        </div>

        {/* Desktop/tablet: one CSS grid - header cards and every data row
            share the exact same column tracks, which is what actually
            guarantees alignment (an HTML table split across thead/tbody
            can size columns independently per section, which is what
            caused the misalignment before). */}
        <div className="hidden sm:block rounded-2xl shadow-[0_35px_80px_-20px_rgba(8,21,37,0.55)] ring-1 ring-black/10 bg-white overflow-hidden">
          {/* Card row - its own grid, so its height never leaks into the rows below */}
          <div className="grid" style={{ gridTemplateColumns: gridCols }}>
            <div className="bg-navy/10"></div>
            {agencies.map((agency, i) => (
              <div key={agency.id} className="border-l border-gray-100 first:border-l-0 flex flex-col">
                <div className="h-1.5" style={{ background: "linear-gradient(90deg, #E32636, #C8A45D, #36BFFA)" }}></div>
                <div className="p-4 text-center relative flex flex-col flex-1">
                  <button
                    onClick={() => removeAgency(agency.id)}
                    className="absolute top-3 right-2 text-slate hover:text-swiss-red text-xs w-6 h-6 rounded-full hover:bg-gray-100 transition-colors"
                    aria-label={t("compare_remove_prefix", lang) + " " + agency.name}
                  >
                    &#10005;
                  </button>
                  <CompareAvatar
                    agency={agency}
                    gradient={AVATAR_GRADIENTS[i % AVATAR_GRADIENTS.length]}
                    className="w-12 h-12 rounded-2xl font-bold text-sm mb-2.5 mx-auto shadow-md"
                  />
                  <p className="font-semibold text-navy text-sm">{agency.name}</p>
                  <p className="text-xs text-slate mt-0.5">{agency.city}, {agency.canton}</p>
                  <p className="text-xs text-slate mt-2 leading-relaxed">
                    {agency.response_time_hours != null ? `~${agency.response_time_hours}h reply` : null}
                    {agency.response_time_hours != null && AVAILABILITY_LABEL[agency.availability] ? " \u00B7 " : null}
                    {AVAILABILITY_LABEL[agency.availability] || null}
                  </p>
                  {/* mt-auto anchors the buttons to the same position in every card, regardless of how much text sits above */}
                  <div className="flex flex-col items-stretch gap-2 mt-auto pt-3">
                    <Link
                      to={"/agencies/" + agency.id}
                      className="text-xs font-semibold text-navy bg-gray-50 hover:bg-gray-100 ring-1 ring-gray-200 px-3 py-2 rounded-full transition-colors"
                    >
                      {t("compare_view_profile", lang)}
                    </Link>
                    <Link
                      to={"/agencies/" + agency.id + "#contact"}
                      className="text-xs font-semibold text-white bg-swiss-red hover:bg-swiss-red-hover px-3 py-2 rounded-full transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:shadow-swiss-red/30"
                    >
                      {t("compare_contact", lang)}
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Metric rows - a separate grid with the same column widths, so it starts fresh instead of inheriting the card row's height */}
          <div className="grid" style={{ gridTemplateColumns: gridCols }}>
            {METRIC_ROWS.map((row, rowIndex) => {
              const tint = rowIndex % 2 === 1 ? "bg-gray-100" : "bg-white";
              const isServices = row.key === "services";
              return (
                <Fragment key={row.key}>
                  <div className={"px-5 py-4 border-t border-navy/10 bg-navy/10 flex items-center " + (isServices ? "items-start pt-5" : "")}>
                    <span className="text-sm font-bold text-navy">{row.label}</span>
                  </div>
                  {agencies.map((agency) => (
                    <div
                      key={agency.id}
                      className={
                        "px-5 py-4 border-t border-gray-200 flex justify-center text-center transition-colors duration-150 hover:bg-gray-200/60 shadow-[inset_1px_0_0_rgba(8,21,37,0.06)] " +
                        tint + " " +
                        (isServices ? "items-start pt-5" : "items-center")
                      }
                    >
                      {row.render(agency)}
                    </div>
                  ))}
                </Fragment>
              );
            })}
          </div>
        </div>

        {/* Mobile: stacked, tap to expand */}
        <div className="sm:hidden space-y-3">
          {agencies.map((agency, i) => {
            const isOpen = openMobileId === agency.id;
            return (
              <div key={agency.id} className="bg-white rounded-2xl shadow-[0_20px_45px_-20px_rgba(8,21,37,0.3)] ring-1 ring-black/5 overflow-hidden">
                <div className="h-1.5" style={{ background: "linear-gradient(90deg, #E32636, #C8A45D, #36BFFA)" }}></div>
                <button onClick={() => setOpenMobileId(isOpen ? null : agency.id)} className="w-full flex items-center gap-3 p-4 text-left">
                  <CompareAvatar
                    agency={agency}
                    gradient={AVATAR_GRADIENTS[i % AVATAR_GRADIENTS.length]}
                    className="w-11 h-11 rounded-xl font-bold text-sm shrink-0 shadow-md"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-navy text-sm">{agency.name}</p>
                    <p className="text-xs text-slate">{agency.city}, {agency.canton}</p>
                  </div>
                  <span className={"text-slate transition-transform duration-200 " + (isOpen ? "rotate-180" : "")}>&#9660;</span>
                </button>

                {isOpen ? (
                  <div className="px-4 pb-4 space-y-3">
                    {METRIC_ROWS.map((row) => (
                      <div key={row.key} className="flex items-center justify-between border-t border-gray-100 pt-2.5">
                        <span className="text-xs font-semibold text-slate">{row.label}</span>
                        <div className="text-right">{row.render(agency)}</div>
                      </div>
                    ))}
                    <div className="flex gap-2 pt-2">
                      <Link to={"/agencies/" + agency.id} className="flex-1 text-center text-xs font-semibold text-navy bg-gray-50 ring-1 ring-gray-200 px-3 py-2.5 rounded-full">
                        {t("compare_view_profile", lang)}
                      </Link>
                      <Link to={"/agencies/" + agency.id + "#contact"} className="flex-1 text-center text-xs font-semibold text-white bg-swiss-red px-3 py-2.5 rounded-full">
                        {t("compare_contact", lang)}
                      </Link>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        <div className="text-center mt-8">
          <Link to="/agencies" className="text-sm font-semibold text-swiss-red hover:underline">
            {t("compare_back_link", lang)}
          </Link>
        </div>
      </main>
    </div>
  );
}

export default Compare;