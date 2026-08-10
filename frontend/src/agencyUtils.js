import { saveAgencyServer, unsaveAgencyServer, getMySavedAgencies } from "./api";

export const AVATAR_GRADIENTS = [
  "linear-gradient(135deg, #081525, #0E223D)",
  "linear-gradient(135deg, #E32636, #C9192B)",
  "linear-gradient(135deg, #C8A45D, #a5813f)",
  "linear-gradient(135deg, #36BFFA, #1a9fd8)",
];

// Your data has legacy inconsistencies (canton stored as full name in a
// couple of rows, language stored as "FR" instead of "French"). These maps
// let every page treat both forms as the same value.
export const CANTON_NAMES = {
  AG: "Aargau", AI: "Appenzell Innerrhoden", AR: "Appenzell Ausserrhoden", BE: "Bern",
  BL: "Basel-Landschaft", BS: "Basel-Stadt", FR: "Fribourg", GE: "Geneva", GL: "Glarus",
  GR: "Graubunden", JU: "Jura", LU: "Lucerne", NE: "Neuchatel", NW: "Nidwalden",
  OW: "Obwalden", SG: "St. Gallen", SH: "Schaffhausen", SO: "Solothurn", SZ: "Schwyz",
  TG: "Thurgau", TI: "Ticino", UR: "Uri", VD: "Vaud", VS: "Valais", ZG: "Zug", ZH: "Zurich",
};
const CANTON_NAME_TO_CODE = Object.fromEntries(
  Object.entries(CANTON_NAMES).map(([code, name]) => [name.toLowerCase(), code])
);

export function normalizeCanton(raw) {
  if (!raw) return "";
  const trimmed = raw.trim();
  if (CANTON_NAMES[trimmed.toUpperCase()]) return trimmed.toUpperCase();
  const byName = CANTON_NAME_TO_CODE[trimmed.toLowerCase()];
  return byName || trimmed;
}

const NATIONWIDE_VALUES = ["ALL", "SWITZERLAND", "NATIONWIDE", "CH"];

// Does this agency serve the given canton? Prefers canton_coverage (where
// they actually take clients) over canton (just their HQ location) - an
// agency headquartered in Geneva with coverage "ALL" should still match a
// Zurich filter. Falls back to HQ canton only when coverage isn't set.
export function agencyServesCanton(agency, cantonCode) {
  if (!cantonCode) return true;
  const coverage = (agency.canton_coverage || "").trim();
  if (!coverage) {
    return normalizeCanton(agency.canton) === cantonCode;
  }
  if (NATIONWIDE_VALUES.includes(coverage.toUpperCase())) return true;
  const coveredCantons = coverage.split(",").map((c) => normalizeCanton(c.trim()));
  return coveredCantons.includes(cantonCode);
}

export function agencyServesNationwide(agency) {
  const coverage = (agency.canton_coverage || "").trim().toUpperCase();
  return NATIONWIDE_VALUES.includes(coverage);
}

export const LANGUAGE_ORDER = ["English", "French", "German", "Italian"];
const LANGUAGE_MAP = {
  en: "English", english: "English",
  fr: "French", french: "French",
  de: "German", german: "German",
  it: "Italian", italian: "Italian",
};

export function normalizeLanguage(raw) {
  if (!raw) return "";
  return LANGUAGE_MAP[raw.trim().toLowerCase()] || raw.trim();
}

// ── Client (service seeker) auth state - kept fully separate from agency
// auth, its own localStorage keys and its own broadcast event.
const CLIENT_AUTH_EVENT = "swissagency:client-auth-changed";

export function getClientAuthState() {
  const token = localStorage.getItem("client_access_token");
  const clientName = localStorage.getItem("client_name");
  const clientIdRaw = localStorage.getItem("client_id");
  return {
    isLoggedIn: !!token,
    token,
    clientName: clientName || "",
    clientId: clientIdRaw ? Number(clientIdRaw) : null,
  };
}

export function notifyClientAuthChanged() {
  window.dispatchEvent(new Event(CLIENT_AUTH_EVENT));
}

export function onClientAuthChange(callback) {
  window.addEventListener(CLIENT_AUTH_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(CLIENT_AUTH_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

export function getInitials(name) {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

// ── Category color system. One fixed color per service category, used
// everywhere that category shows up (service badges, "Hired for" tags,
// etc.) so the same category always reads the same way across the site.
// Kept separate from the brand accent colors (red/gold/cyan/navy), which
// stay reserved for primary actions and selection state.
export const CATEGORY_COLORS = {
  "Artificial Intelligence": "#8B5CF6",
  "AI Automation": "#36BFFA",
  "AI Chatbot": "#14B8A6",
  "Appointment Automation": "#F59E0B",
  "Web Design": "#C8A45D",
  "Paid Ads": "#F97316",
  "SEO": "#6366F1",
  "Social Media": "#EC4899",
  "Email Marketing": "#E11D48",
  "Lead Generation": "#22C55E",
  "Content Marketing": "#0EA5E9",
  "Branding & Design": "#D946EF",
};

export function getCategoryColor(category) {
  return CATEGORY_COLORS[category] || "#0E223D";
}

// ── Saved / shortlisted agencies, stored client-side in localStorage.
// No account needed - lets a visitor browse now and decide later.
const SAVED_KEY = "swissagency_saved_ids";
const SAVED_EVENT = "swissagency:saved-changed";

// ── Agency auth state (login/logout), broadcast the same way saved-agency
// changes are, so the header can react without a hard page reload.
const AUTH_EVENT = "swissagency:auth-changed";

export function getAuthState() {
  const token = localStorage.getItem("access_token");
  const agencyName = localStorage.getItem("agency_name");
  return { isLoggedIn: !!token, agencyName: agencyName || "" };
}

export function notifyAuthChanged() {
  window.dispatchEvent(new Event(AUTH_EVENT));
}

export function onAuthChange(callback) {
  window.addEventListener(AUTH_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(AUTH_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

export function getSavedIds() {
  try {
    const raw = localStorage.getItem(SAVED_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function isSaved(id) {
  return getSavedIds().includes(id);
}

export function toggleSaved(id) {
  const current = getSavedIds();
  const wasSaved = current.includes(id);
  const next = wasSaved ? current.filter((x) => x !== id) : [...current, id];
  localStorage.setItem(SAVED_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(SAVED_EVENT));

  const { isLoggedIn, token } = getClientAuthState();
  if (isLoggedIn) {
    const syncCall = wasSaved ? unsaveAgencyServer(token, id) : saveAgencyServer(token, id);
    syncCall.catch(() => {
      // Best-effort sync - the local toggle already reflects the change,
      // and it'll reconcile again next time saved agencies are loaded.
    });
  }

  return next;
}

export function onSavedChange(callback) {
  window.addEventListener(SAVED_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(SAVED_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

// Called right after a client logs in. Anyone who saved agencies while
// browsing anonymously shouldn't lose them just because they logged in -
// this pushes any local-only saves up to their new account, then sets
// localStorage to the full merged list.
export async function claimAnonymousSaves(token) {
  try {
    const localIds = getSavedIds();
    const serverAgencies = await getMySavedAgencies(token);
    const serverIds = serverAgencies.map((a) => a.id);
    const toPush = localIds.filter((id) => !serverIds.includes(id));
    await Promise.all(toPush.map((id) => saveAgencyServer(token, id).catch(() => null)));
    const merged = Array.from(new Set([...serverIds, ...localIds]));
    localStorage.setItem(SAVED_KEY, JSON.stringify(merged));
    window.dispatchEvent(new Event(SAVED_EVENT));
  } catch {
    // Non-fatal - worst case, saved agencies just reflect local state until next sync.
  }
}

// ── "New activity" tracking for a client's own leads (My Requests badge).
// Compares each lead's current status against the last status the client
// actually saw. A brand-new lead establishes a baseline silently (not
// counted as "activity" the first time it's seen) so this doesn't spam
// existing history the moment the feature ships; only real status changes
// after that count, and the count persists until markLeadsSeen() runs
// (which happens when the client visits /my-requests).
const SEEN_LEADS_KEY = "swissagency_seen_lead_statuses";
const LEAD_ACTIVITY_EVENT = "swissagency:lead-activity-changed";

function getSeenLeadStatuses() {
  try {
    const raw = localStorage.getItem(SEEN_LEADS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function getLeadActivityCount(leads) {
  const seen = getSeenLeadStatuses();
  const nextSnapshot = { ...seen };
  let count = 0;
  let sawNewLead = false;

  leads.forEach((lead) => {
    if (!(lead.id in seen)) {
      nextSnapshot[lead.id] = lead.status;
      sawNewLead = true;
    } else if (seen[lead.id] !== lead.status) {
      count += 1;
    }
  });

  if (sawNewLead) {
    localStorage.setItem(SEEN_LEADS_KEY, JSON.stringify(nextSnapshot));
  }
  return count;
}

export function markLeadsSeen(leads) {
  const snapshot = {};
  leads.forEach((lead) => {
    snapshot[lead.id] = lead.status;
  });
  localStorage.setItem(SEEN_LEADS_KEY, JSON.stringify(snapshot));
  window.dispatchEvent(new Event(LEAD_ACTIVITY_EVENT));
}

export function onLeadActivityChange(callback) {
  window.addEventListener(LEAD_ACTIVITY_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(LEAD_ACTIVITY_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}
// Rule-based profile completeness for the agency's own dashboard - same
// weighting spirit as the AI Profile Builder's draft completion score,
// adapted for the live saved profile. Pure calculation, no AI involved,
// so it's always accurate and instantly explainable.
export function computeProfileCompleteness(profile, services) {
  const serviceCount = (services || []).length;
  const descriptionWordCount = String(profile.description || "").trim().split(/\s+/).filter(Boolean).length;

  const items = [
    { label: "Add a description (100+ words)", weight: 12, complete: descriptionWordCount >= 100, why: "The first thing clients read on your profile." },
    { label: "Add your logo", weight: 8, complete: Boolean(profile.logo_url?.trim()), why: "Profiles with a logo get noticed faster in the directory." },
    { label: "List at least 2 services", weight: 13, complete: serviceCount >= 2, why: "Services are how clients and the AI Advisor find you at all." },
    { label: "Set your industries", weight: 6, complete: Boolean(profile.industries?.trim()), why: "Helps you match clients in sectors you actually know." },
    { label: "Set your founding year", weight: 4, complete: Boolean(profile.founded_year), why: "Builds credibility with new clients." },
    { label: "Set your team size", weight: 4, complete: Boolean(profile.team_size), why: "Helps clients judge if you fit their project scale." },
    { label: "Set your monthly retainer range", weight: 8, complete: Boolean(profile.pricing_min), why: "Filters out clients whose budget doesn't fit before they even contact you." },
    { label: "Set a minimum project size", weight: 6, complete: Boolean(profile.min_project_size), why: "Stops small, unsuitable leads from reaching you." },
    { label: "Set your typical response time", weight: 6, complete: Boolean(profile.response_time_hours), why: "Fast-responder badges are shown across the whole site." },
    { label: "Set your current availability", weight: 5, complete: Boolean(profile.availability), why: "Keeps you from getting leads you can't take on right now." },
    { label: "Set your contract types", weight: 6, complete: Boolean(profile.contract_types?.trim()), why: "Lets clients filter by how you like to work." },
    { label: "Set your canton coverage", weight: 5, complete: Boolean(profile.canton_coverage?.trim()), why: "Determines which location-based searches you show up in." },
    { label: "Add a case study", weight: 6, complete: Boolean(profile.case_studies?.length), why: "Real proof of results builds trust faster than claims." },
    { label: "Add a certification", weight: 4, complete: Boolean(profile.certifications?.length), why: "Signals credibility for clients comparing several agencies." },
    { label: "Add your team", weight: 3, complete: Boolean(profile.team_members?.length), why: "Puts a face to the agency clients are about to work with." },
    { label: "Add your website", weight: 4, complete: Boolean(profile.website?.trim()), why: "Lets clients verify you before reaching out." },
  ];

  const percent = Math.min(100, items.reduce((sum, i) => sum + (i.complete ? i.weight : 0), 0));
  return { percent, items };
}