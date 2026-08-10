// Shared voice-answer matching, used by AIAdvisor.jsx (the quiz),
// AgencyProfile.jsx (the Ask-Agency box), and GuidedProjectBuilder.jsx.
// Extracted here once several places needed the same canton/budget/yes-no
// matching rather than three separate copies slowly drifting apart from
// each other.
//
// MULTI-LANGUAGE NOTE (SwissAgency.io language feature, voice layer):
// Every matching function now takes an optional `lang` argument
// ("en" | "fr" | "de" | "it", defaulting to "en" for any caller not yet
// updated to pass it). Two different kinds of "language-awareness" are at
// play here, and they're handled differently on purpose:
//   - matchAffirmation/matchRejection/matchCanton/matchBudget check for
//     FIXED concepts (yes, no, a specific canton, a number) that are
//     never passed in as options - these need real per-language word
//     lists, defined below.
//   - matchGeneric/matchMulti compare a transcript against a list of
//     OPTIONS the caller already passes in (e.g. STEPS[...].options) -
//     once those options are translated at the call site, these two
//     functions work correctly in any language without changes of their
//     own, since they're just comparing normalized text either way. Only
//     the conjunction word used to split "X and Y" needed a per-language
//     version, added below.
// KNOWN_MISHEARDS started life as a list built entirely from real
// mishearings reported during this project's English-only testing.
// French/German/Italian entries below are seeded with an obvious
// starting guess or two, but honestly start mostly EMPTY - the same
// class of transcription quirks that took real usage to discover in
// English are very likely waiting, undiscovered, in the other three
// languages. This needs real voice testing in each language to fill in,
// the same way the English list was built.
import { CANTON_NAMES } from "./agencyUtils";

const SUPPORTED_LANGUAGES = ["en", "fr", "de", "it"];

function normLang(lang) {
  return SUPPORTED_LANGUAGES.includes(lang) ? lang : "en";
}

export function normalizeText(s) {
  return s
    .toLowerCase()
    .replace(/ß/g, "ss") // German eszett doesn't decompose via NFD like an accent does - without
    // this it would just get stripped by the character-class filter below, turning e.g.
    // "dreißig" (30) into two meaningless fragments ("drei" + "ig") instead of "dreissig"
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "") // fold accents: "Zürich" -> "zurich", "Genève" -> "geneve"
    .replace(/['']/g, "") // join contractions first - "don't" -> "dont", not "don" + "t"
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// ── Yes / No ──
// French deliberately does NOT include a general-purpose "si" entry.
// French "si" is a special affirmative used ONLY to contradict a
// negatively-phrased question ("Vous n'avez pas de site web ?" - "Si,
// nous en avons un.") - treating it as a normal yes here would make it
// fire on every French question, including ones where "si" wasn't even
// said as agreement (e.g. "si c'est possible" = "if it's possible").
// None of this app's current voice questions are phrased in the negative
// in French, so "si" is deliberately left unmatched rather than guessed
// at - a real but narrow gap to revisit if a negatively-phrased French
// question is ever added.
const AFFIRMATION_WORDS = {
  en: ["yes", "yeah", "yep", "yup", "correct", "right", "confirm"],
  fr: ["oui", "ouais", "exact", "voila", "daccord", "correct"],
  de: ["ja", "jawohl", "genau", "richtig", "stimmt", "korrekt"],
  it: ["si", "esatto", "giusto", "corretto", "va bene", "certo"],
};

const REJECTION_WORDS = {
  en: ["no", "nope", "nah", "wrong", "incorrect", "cancel"],
  fr: ["non", "faux", "incorrect", "annuler"],
  de: ["nein", "falsch", "abbrechen", "nicht", "inkorrekt"],
  it: ["no", "sbagliato", "errato", "annulla"],
};

const REJECTION_PHRASES = {
  en: ["not quite", "thats wrong", "try again", "not that", "not right"],
  fr: ["pas tout a fait", "cest faux", "pas ca", "pas correct"],
  de: ["nicht ganz", "das stimmt nicht", "nicht das", "nicht richtig"],
  it: ["non proprio", "e sbagliato", "non e cosi", "non corretto"],
};

export function matchRejection(transcript, lang = "en") {
  const l = normLang(lang);
  const t = normalizeText(transcript);
  const words = t.split(" ").filter(Boolean);
  const signals = REJECTION_WORDS[l];
  const phrases = REJECTION_PHRASES[l];
  return signals.some((w) => words.includes(w)) || phrases.some((p) => t.includes(p));
}

export function matchAffirmation(transcript, lang = "en") {
  const l = normLang(lang);
  const t = normalizeText(transcript);
  const words = t.split(" ").filter(Boolean);
  const signals = AFFIRMATION_WORDS[l];
  return signals.some((w) => words.includes(w));
}

function levenshtein(a, b) {
  const m = a.length, n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = new Array(n + 1);
  for (let j = 0; j <= n; j++) dp[j] = j;
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      dp[j] = a[i - 1] === b[j - 1] ? prev : 1 + Math.min(prev, dp[j], dp[j - 1]);
      prev = temp;
    }
  }
  return dp[n];
}

export function textSimilarity(a, b) {
  if (!a || !b) return 0;
  return 1 - levenshtein(a, b) / Math.max(a.length, b.length);
}

// Word-boundary-safe "does this phrase appear in this text" check. Plain
// .includes() is dangerous here: "Zurich" contains the letters "uri" as a
// substring, so a naive check would match it to the canton "Uri" even
// with a perfect transcription. Requires the phrase to be its own whole
// word/words, not just present as adjacent characters.
export function containsPhrase(haystack, phrase) {
  if (!phrase) return false;
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|\\s)${escaped}(\\s|$)`).test(haystack);
}

// Known real-world mishearings from actual usage, mapped to the option
// they were actually meant to be, PER LANGUAGE. This isn't a general fix
// - text-distance fuzzy matching genuinely cannot catch phonetic
// confusions (e.g. "lock in" vs "walk-in" share almost no letters despite
// sounding somewhat alike), so this list grows over time as specific
// mishearings get reported, rather than trying to solve it
// algorithmically. The English entries are real reports from this
// project's own usage; fr/de/it are close to empty on purpose - see the
// file-level note above.
const KNOWN_MISHEARDS = {
  en: {
    "lock in": "Walk-in / local",
    "lockin": "Walk-in / local",
    "log in": "Walk-in / local",
    "walk in": "Walk-in / local",
  },
  fr: {},
  de: {},
  it: {},
};

export function matchGeneric(transcript, options, lang = "en") {
  const l = normLang(lang);
  const t = normalizeText(transcript);
  const misheards = KNOWN_MISHEARDS[l];
  if (misheards[t] && options.includes(misheards[t])) {
    return misheards[t];
  }
  for (const opt of options) {
    const optNorm = normalizeText(opt);
    if (t === optNorm || containsPhrase(t, optNorm) || containsPhrase(optNorm, t)) return opt;
  }
  const tWords = new Set(t.split(" ").filter(Boolean));
  let best = null;
  let bestScore = 0;
  for (const opt of options) {
    const optNorm = normalizeText(opt);
    const optWords = optNorm.split(" ").filter(Boolean);
    const overlap = optWords.filter((w) => tWords.has(w)).length / optWords.length;
    const fuzzy = optNorm.length >= 5 ? textSimilarity(t, optNorm) : 0;
    const score = Math.max(overlap, fuzzy);
    if (score > bestScore) {
      bestScore = score;
      best = opt;
    }
  }
  return bestScore >= 0.45 ? best : null;
}

// The conjunction used when someone lists several options in one breath
// ("German and French", "allemand et francais") - only needed for
// splitting the transcript into candidate tokens; the options themselves
// are compared with plain normalized text either way, in whatever
// language the caller already translated them to.
const CONJUNCTION_WORD = { en: "and", fr: "et", de: "und", it: "e" };

export function matchMulti(transcript, options, lang = "en") {
  const l = normLang(lang);
  const t = normalizeText(transcript);
  const exact = options.filter((opt) => containsPhrase(t, normalizeText(opt)));
  if (exact.length > 0) return exact;
  const conj = CONJUNCTION_WORD[l];
  const tokens = t.split(new RegExp(`\\s+${conj}\\s+|,|\\s+`)).filter(Boolean);
  const found = [];
  for (const token of tokens) {
    let best = null;
    let bestScore = 0;
    for (const opt of options) {
      const score = textSimilarity(token, normalizeText(opt));
      if (score > bestScore) {
        bestScore = score;
        best = opt;
      }
    }
    if (best && bestScore >= 0.5 && !found.includes(best)) found.push(best);
  }
  return found.length > 0 ? found : null;
}

export const CANTON_OPTIONS = Object.entries(CANTON_NAMES).sort((a, b) => a[1].localeCompare(b[1]));

// Real spoken forms of each canton's name, per language - only cantons
// with a genuinely different name in that language get an entry; the
// rest fall back to CANTON_NAMES' own (German/official-ish) label, which
// normalizeText already accent-folds. These are the standard written
// forms in each language (the forms Whisper's own training data uses) -
// not verified against real pronunciation the way the English matching
// logic was verified against your own actual voice earlier in this
// project. Treat this list as a solid starting point that needs the same
// real-mic testing pass before being trusted the way the English path is.
const CANTON_SPOKEN_NAMES = {
  GE: { fr: ["geneve"], de: ["genf"], it: ["ginevra"] },
  BE: { fr: ["berne"], de: ["bern"], it: ["berna"] },
  FR: { fr: ["fribourg"], de: ["freiburg"], it: ["friburgo"] },
  VS: { fr: ["valais"], de: ["wallis"], it: ["vallese"] },
  VD: { fr: ["vaud"], de: ["waadt"], it: ["vaud"] },
  NE: { fr: ["neuchatel"], de: ["neuenburg"], it: ["neuchatel"] },
  GR: { fr: ["grisons"], de: ["graubunden"], it: ["grigioni"] },
  ZH: { fr: ["zurich"], de: ["zurich"], it: ["zurigo"] },
  LU: { fr: ["lucerne"], de: ["luzern"], it: ["lucerna"] },
  TI: { fr: ["tessin"], de: ["tessin"], it: ["ticino"] },
  BS: { fr: ["bale ville"], de: ["basel stadt"], it: ["basilea citta"] },
  BL: { fr: ["bale campagne"], de: ["basel landschaft"], it: ["basilea campagna"] },
  SG: { fr: ["saint gall"], de: ["sankt gallen", "st gallen"], it: ["san gallo"] },
  SO: { fr: ["soleure"], de: ["solothurn"], it: ["soletta"] },
  TG: { fr: ["thurgovie"], de: ["thurgau"], it: ["turgovia"] },
  AG: { fr: ["argovie"], de: ["aargau"], it: ["argovia"] },
  SH: { fr: ["schaffhouse"], de: ["schaffhausen"], it: ["sciaffusa"] },
  SZ: { fr: ["schwytz"], de: ["schwyz"], it: ["svitto"] },
  ZG: { fr: ["zoug"], de: ["zug"], it: ["zugo"] },
  GL: { fr: ["glaris"], de: ["glarus"], it: ["glarona"] },
  JU: { fr: ["jura"], de: ["jura"], it: ["giura"] },
  NW: { fr: ["nidwald"], de: ["nidwalden"], it: ["nidvaldo"] },
  OW: { fr: ["obwald"], de: ["obwalden"], it: ["obvaldo"] },
  UR: { fr: ["uri"], de: ["uri"], it: ["uri"] },
  AI: { fr: ["appenzell rhodes interieures"], de: ["appenzell innerrhoden"], it: ["appenzello interno"] },
  AR: { fr: ["appenzell rhodes exterieures"], de: ["appenzell ausserrhoden"], it: ["appenzello esterno"] },
};

const NO_PREFERENCE_PHRASES = {
  en: [
    "doesnt matter", "does not matter", "any canton", "anywhere",
    "all of switzerland", "all switzerland", "all over switzerland",
    "no preference", "not important", "no specific canton", "not specific",
    "not particular", "doesnt have to be specific", "wherever",
  ],
  fr: [
    "peu importe", "nimporte quel canton", "nimporte ou",
    "toute la suisse", "partout en suisse", "aucune preference",
    "pas important", "pas de canton specifique", "pas particulier",
  ],
  de: [
    "spielt keine rolle", "irgendein kanton", "egal welcher kanton",
    "ganze schweiz", "uberall in der schweiz", "keine praferenz",
    "nicht wichtig", "kein bestimmter kanton",
  ],
  it: [
    "non importa", "qualsiasi cantone", "ovunque",
    "tutta la svizzera", "in tutta la svizzera", "nessuna preferenza",
    "non importante", "nessun cantone specifico",
  ],
};

const SWITZERLAND_WORD = { en: "switzerland", fr: "suisse", de: "schweiz", it: "svizzera" };

const NO_PREFERENCE_LABEL = {
  en: "Any canton - all of Switzerland",
  fr: "Nimporte quel canton - toute la Suisse",
  de: "Beliebiger Kanton - ganze Schweiz",
  it: "Qualsiasi cantone - tutta la Svizzera",
};

export function matchCanton(transcript, lang = "en") {
  const l = normLang(lang);
  const t = normalizeText(transcript);
  const tWords = t.split(" ").filter(Boolean);

  const noPreferencePhrases = NO_PREFERENCE_PHRASES[l];
  if (noPreferencePhrases.some((p) => t === p || containsPhrase(t, p))) {
    return { value: "", label: NO_PREFERENCE_LABEL[l] };
  }
  if (containsPhrase(t, SWITZERLAND_WORD[l])) {
    return { value: "", label: NO_PREFERENCE_LABEL[l] };
  }

  // Try this language's real spoken form for each canton first (e.g. a
  // German speaker saying "Genf" for Geneva) - falls back to the
  // official CANTON_NAMES label (used directly for en/whatever cantons
  // have no distinct translated form).
  for (const [code, name] of CANTON_OPTIONS) {
    const localForms = (CANTON_SPOKEN_NAMES[code] && CANTON_SPOKEN_NAMES[code][l]) || [];
    const nameNorm = normalizeText(name);
    const candidates = [nameNorm, ...localForms.map(normalizeText)];
    for (const candidate of candidates) {
      if (t === candidate || tWords.join(" ") === candidate || containsPhrase(t, candidate)) {
        return { value: code, label: name };
      }
    }
  }

  let best = null;
  let bestScore = 0;
  for (const [code, name] of CANTON_OPTIONS) {
    const localForms = (CANTON_SPOKEN_NAMES[code] && CANTON_SPOKEN_NAMES[code][l]) || [];
    const candidates = [normalizeText(name), ...localForms.map(normalizeText)];
    for (const candidate of candidates) {
      if (candidate.length < 5) continue;
      const score = textSimilarity(t, candidate);
      if (score > bestScore) {
        bestScore = score;
        best = [code, name];
      }
    }
  }
  return bestScore >= 0.6 ? { value: best[0], label: best[1] } : null;
}

// Chrome's/Whisper's speech-to-text doesn't always convert spoken numbers
// into digits - "two thousand five hundred" can come through as literal
// words rather than "2,500". Without this, any budget answer spoken as
// words instead of digits silently failed to match anything. In
// practice, digits typed as actual numerals in the transcript (Whisper
// frequently does write "500" rather than "five hundred", regardless of
// spoken language) are caught by the digit regex in matchBudget below,
// which needs NO per-language changes at all - the word-number maps here
// are the secondary fallback for when it doesn't.
const NUMBER_WORDS = {
  en: {
    zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
    ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
    sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
    twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
    hundred: 100, thousand: 1000,
  },
  // French tens above 60 are compound phrases (soixante-dix = 70,
  // quatre-vingt = 80, quatre-vingt-dix = 90) that don't sum word-by-word
  // the way the rest of the map does - normalizeText turns the hyphens
  // into spaces, so these are pre-merged into single tokens by
  // _mergeCompoundNumberWords() before the summation loop runs, using the
  // literal (space-joined) phrase as the map key.
  fr: {
    zero: 0, un: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9,
    dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15,
    seize: 16, "dix sept": 17, "dix huit": 18, "dix neuf": 19,
    vingt: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60,
    "soixante dix": 70, "quatre vingt": 80, "quatre vingt dix": 90,
    cent: 100, mille: 1000,
  },
  // German number words are frequently written as one compound word
  // ("fünfhundert", "zweitausend") rather than several - normalizeText
  // doesn't (and can't, without real morphological analysis) split those
  // apart. The exact round numbers this app's budget brackets actually
  // need (500 / 1000 / 2500 / 5000) are listed directly as whole-word
  // entries so the common cases work; anything spoken in an unusual
  // compound outside this list falls through to the digit-regex path
  // instead of being silently misread.
  de: {
    null: 0, eins: 1, ein: 1, zwei: 2, drei: 3, vier: 4, funf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9,
    zehn: 10, elf: 11, zwolf: 12, dreizehn: 13, vierzehn: 14, funfzehn: 15,
    sechzehn: 16, siebzehn: 17, achtzehn: 18, neunzehn: 19,
    zwanzig: 20, dreissig: 30, vierzig: 40, funfzig: 50, sechzig: 60, siebzig: 70, achtzig: 80, neunzig: 90,
    hundert: 100, tausend: 1000,
    funfhundert: 500, tausendfunfhundert: 1500,
    zweitausend: 2000, zweitausendfunfhundert: 2500,
    funftausend: 5000,
  },
  it: {
    zero: 0, uno: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9,
    dieci: 10, undici: 11, dodici: 12, tredici: 13, quattordici: 14, quindici: 15,
    sedici: 16, diciassette: 17, diciotto: 18, diciannove: 19,
    venti: 20, trenta: 30, quaranta: 40, cinquanta: 50, sessanta: 60, settanta: 70, ottanta: 80, novanta: 90,
    cento: 100, mille: 1000,
    cinquecento: 500, duemila: 2000, duemilacinquecento: 2500, cinquemila: 5000,
  },
};

// Merges known multi-word French compounds ("soixante dix", etc.) into
// single lookup keys before word-by-word parsing, so e.g. "soixante dix"
// resolves to 70 instead of being summed as 60 then separately as 10
// (which would happen to give the right total here by coincidence, but
// "quatre vingt" as 4 then 20 would wrongly sum to 24 instead of the
// correct 80 - multiplication, not addition, is what quatre-vingt means).
function mergeCompoundNumberWords(normalized, lang) {
  if (lang !== "fr") return normalized;
  return normalized
    .replace(/\bquatre vingt dix\b/g, "quatre_vingt_dix")
    .replace(/\bquatre vingt\b/g, "quatre_vingt")
    .replace(/\bsoixante dix\b/g, "soixante_dix")
    .replace(/\bdix sept\b/g, "dix_sept")
    .replace(/\bdix huit\b/g, "dix_huit")
    .replace(/\bdix neuf\b/g, "dix_neuf");
}

function parseWordNumbers(transcript, lang) {
  const wordMap = NUMBER_WORDS[lang];
  // The map's multi-word keys use real spaces; the merge step above
  // produces underscore-joined tokens for French so a simple whitespace
  // split can find them as one token - translate back to the map's
  // space-separated key form for lookup.
  const merged = mergeCompoundNumberWords(normalizeText(transcript), lang);
  const words = merged.split(" ").filter(Boolean).map((w) => w.replace(/_/g, " "));
  const found = [];
  let current = 0;
  let sawAny = false;
  for (const w of words) {
    if (!(w in wordMap)) {
      if (sawAny) { found.push(current); current = 0; sawAny = false; }
      continue;
    }
    sawAny = true;
    const val = wordMap[w];
    if (val === 100) current = (current || 1) * 100;
    else if (val === 1000) { current = (current || 1) * 1000; found.push(current); current = 0; sawAny = false; }
    else current += val;
  }
  if (sawAny) found.push(current);
  return found;
}

// Same 5 buckets matching.py's BUDGET_BOUNDS uses on the backend - the
// underlying VALUES/thresholds are identical in every language (this is
// what gets sent to the backend), only the display/spoken labels differ.
// Kept as a flat English array too (BUDGET_RANGES) for any caller not yet
// updated to pass a language - existing behavior is preserved exactly.
const BUDGET_RANGES_BY_LANG = {
  en: ["Under CHF 500", "CHF 500-1,000", "CHF 1,000-2,500", "CHF 2,500-5,000", "CHF 5,000+"],
  fr: ["Moins de CHF 500", "CHF 500-1'000", "CHF 1'000-2'500", "CHF 2'500-5'000", "CHF 5'000+"],
  de: ["Unter CHF 500", "CHF 500-1.000", "CHF 1.000-2.500", "CHF 2.500-5.000", "CHF 5.000+"],
  it: ["Meno di CHF 500", "CHF 500-1.000", "CHF 1.000-2.500", "CHF 2.500-5.000", "CHF 5.000+"],
};

export const BUDGET_RANGES = BUDGET_RANGES_BY_LANG.en;
export function getBudgetRanges(lang = "en") {
  return BUDGET_RANGES_BY_LANG[normLang(lang)];
}

export function matchBudget(transcript, lang = "en") {
  const l = normLang(lang);
  const ranges = BUDGET_RANGES_BY_LANG[l];
  const digitNumbers = (transcript.match(/\d[\d,'.]*/g) || []).map((n) =>
    parseInt(n.replace(/[,'.]/g, ""), 10)
  );
  const numbers = [...digitNumbers, ...parseWordNumbers(transcript, l)];
  if (numbers.length > 0) {
    const max = Math.max(...numbers);
    if (max <= 500) return ranges[0];
    if (max <= 1000) return ranges[1];
    if (max <= 2500) return ranges[2];
    if (max <= 5000) return ranges[3];
    return ranges[4];
  }
  return matchGeneric(transcript, ranges, l);
}