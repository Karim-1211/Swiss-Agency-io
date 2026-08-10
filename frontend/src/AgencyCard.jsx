import { Link } from "react-router-dom";
import { useState } from "react";
import { AVATAR_GRADIENTS, normalizeCanton, normalizeLanguage, getInitials, isSaved, toggleSaved, agencyServesNationwide } from "./agencyUtils";

const TILT_CLASS =
  "transition-transform duration-300 ease-out [transform-style:preserve-3d] hover:[transform:perspective(700px)_rotateX(-4deg)_rotateY(0deg)_scale(1.035)]";

function IconBolt(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" {...props}>
      <path d="M13 2L4.5 14H11L9.5 22L19.5 9H13L13 2Z" fill="currentColor" />
    </svg>
  );
}
function IconCheck(props) {
  return (
    <svg viewBox="0 0 16 16" fill="none" {...props}>
      <path d="M3 8.5L6.2 11.7L13 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function StarRating({ rating, count }) {
  if (!rating) {
    return (
      <span
        className="text-[10px] font-semibold tracking-wide uppercase px-2 py-0.5 rounded-full"
        style={{ color: "#C8A45D", backgroundColor: "rgba(200,164,93,0.15)" }}
      >
        New
      </span>
    );
  }
  const full = Math.round(rating);
  return (
    <div className="flex items-center justify-center gap-1.5">
      <span style={{ color: "#C8A45D", letterSpacing: "1px" }}>
        {"\u2605".repeat(full)}
        <span style={{ opacity: 0.25 }}>{"\u2605".repeat(5 - full)}</span>
      </span>
      <span className="text-xs text-slate">
        {rating.toFixed(1)}
        {count > 0 ? " (" + count + ")" : ""}
      </span>
    </div>
  );
}

function IconHeart(props) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M12 20.5S3.5 15.2 3.5 9.4C3.5 6.4 5.9 4 8.8 4C10.4 4 11.6 4.8 12 5.7C12.4 4.8 13.6 4 15.2 4C18.1 4 20.5 6.4 20.5 9.4C20.5 15.2 12 20.5 12 20.5Z" />
    </svg>
  );
}

// Shows the agency's real logo when one is set and loads successfully;
// falls back to the gradient-initials avatar otherwise - both for
// agencies with no logo_url at all, and for ones where the URL is set
// but the image fails to load (broken link, 404, etc).
function AgencyAvatar({ agency, gradient, size = "w-16 h-16", textSize = "text-lg" }) {
  const [imgFailed, setImgFailed] = useState(false);
  const showLogo = agency.logo_url && !imgFailed;

  return (
    <div
      className={
        size + " rounded-2xl flex items-center justify-center font-bold shadow-lg transition-transform duration-300 group-hover:scale-105 overflow-hidden " +
        (showLogo ? "bg-white ring-1 ring-black/5" : "text-white " + textSize)
      }
      style={showLogo ? undefined : { backgroundImage: gradient }}
    >
      {showLogo ? (
        <img
          src={agency.logo_url}
          alt=""
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain p-2.5"
        />
      ) : (
        getInitials(agency.name)
      )}
    </div>
  );
}

function AgencyCard({ agency, index = 0, style, selected, onToggleCompare, selectionDisabled }) {
  const [saved, setSaved] = useState(() => isSaved(agency.id));
  const gradient = AVATAR_GRADIENTS[index % AVATAR_GRADIENTS.length];

  function handleToggleSave(e) {
    e.preventDefault();
    e.stopPropagation();
    toggleSaved(agency.id);
    setSaved((prev) => !prev);
  }

  return (
    <div style={style} className="h-full relative">
      <button
        type="button"
        onClick={handleToggleSave}
        title={saved ? "Remove from saved" : "Save this agency"}
        className={
          "absolute z-20 w-8 h-8 rounded-full flex items-center justify-center transition-all duration-200 " +
          (agency.is_featured ? "top-16 right-4" : "top-4 right-4") +
          (saved
            ? " bg-swiss-red text-white shadow-md shadow-swiss-red/40 scale-105"
            : " bg-white/90 backdrop-blur ring-1 ring-gray-300 text-gray-300 hover:text-swiss-red hover:ring-swiss-red/40")
        }
      >
        <IconHeart className="w-4 h-4" fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" />
      </button>

      {onToggleCompare ? (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onToggleCompare(agency.id);
          }}
          disabled={selectionDisabled}
          title={selectionDisabled ? "You can compare up to 3 agencies at a time" : "Add to comparison"}
          className={
            "absolute top-4 left-4 z-20 w-7 h-7 rounded-lg flex items-center justify-center transition-all duration-200 " +
            (selected
              ? "bg-swiss-red text-white shadow-md shadow-swiss-red/40"
              : "bg-white/90 backdrop-blur ring-1 ring-gray-300 text-transparent hover:ring-navy/40") +
            (selectionDisabled && !selected ? " opacity-40 cursor-not-allowed" : "")
          }
        >
          <IconCheck className="w-3.5 h-3.5" />
        </button>
      ) : null}

      <Link
        to={"/agencies/" + agency.id}
        className={
          "group flex flex-col items-center text-center h-full rounded-2xl overflow-hidden bg-white ring-1 ring-black/5 px-7 pt-8 pb-6 shadow-[0_25px_55px_-28px_rgba(8,21,37,0.35)] hover:shadow-[0_30px_65px_-20px_rgba(8,21,37,0.5)] hover:ring-black/10 " +
          (selected ? "ring-2 ring-swiss-red/50 " : "") +
          TILT_CLASS
        }
      >
        <div
          className="absolute top-0 left-0 right-0 h-1.5"
          style={{ background: "linear-gradient(90deg, #E32636, #C8A45D, #36BFFA)" }}
        ></div>

        {agency.is_featured ? (
          <span className="absolute top-6 right-6 bg-gold text-white text-xs font-semibold px-3 py-1 rounded-full shadow-md">
            Featured
          </span>
        ) : null}

        <div className="relative mb-5">
          <div
            className="absolute inset-0 rounded-2xl blur-lg opacity-40 scale-110"
            style={{ backgroundImage: gradient }}
          ></div>
          <div className="relative">
            <AgencyAvatar agency={agency} gradient={gradient} />
          </div>
        </div>

        <h3 className="text-xl font-semibold text-navy mb-1">{agency.name}</h3>
        <p className="text-slate text-sm mb-1">
          {agency.city}, {normalizeCanton(agency.canton)} - {normalizeLanguage(agency.language)}
        </p>
        {agencyServesNationwide(agency) ? (
          <p className="text-[11px] font-semibold text-swiss-red mb-2">&#128506; Serves all of Switzerland</p>
        ) : (
          <div className="mb-2" />
        )}

        {agency.response_time_hours != null ? (
          agency.response_time_hours <= 4 ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-white bg-gradient-to-r from-cyan to-[#1a9fd8] px-2.5 py-1 rounded-full mb-3 shadow-sm shadow-cyan/30">
              <IconBolt className="w-3 h-3" />
              Fast responder - ~{agency.response_time_hours}h
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate bg-gray-100 px-2.5 py-1 rounded-full mb-3">
              Responds in ~{agency.response_time_hours}h
            </span>
          )
        ) : null}

        {agency.description ? (
          <p className="text-slate text-sm mb-4 line-clamp-2 max-w-[280px]">{agency.description}</p>
        ) : (
          <div className="mb-4" />
        )}

        <div className="mt-auto w-full pt-4 border-t border-gray-100 flex flex-col items-center gap-2.5">
          <StarRating rating={agency.average_rating} count={agency.review_count} />
          {agency.no_lock_in ? (
            <span className="text-[11px] font-semibold text-cyan bg-cyan/10 px-2.5 py-1 rounded-full">
              No lock-in
            </span>
          ) : null}
        </div>
      </Link>
    </div>
  );
}

export default AgencyCard;