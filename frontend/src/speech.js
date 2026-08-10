// Shared browser text-to-speech, used anywhere Claude needs to speak a
// question or answer aloud (AI Advisor, Ask-Agency box, Project Builder).
// Free browser speechSynthesis, tuned (slower rate, warmer pitch, best
// available voice for the selected language) - there's a real quality
// ceiling vs. paid neural voices, accepted deliberately for now.
//
// MULTI-LANGUAGE NOTE: speak() now takes a `lang` argument
// ("en" | "fr" | "de" | "it", defaults to "en"). Voice AVAILABILITY is
// entirely OS/browser-dependent and outside this app's control - Windows,
// macOS, and mobile browsers all ship a different set of installed
// system voices, and there's no way to guarantee a French/German/Italian
// voice is actually present on any given visitor's machine the way an
// English one almost always is. pickVoiceForLanguage() always returns
// SOMETHING (falling back through language family, then any voice, then
// null) so speech never hard-fails - but on a system with no French
// voice installed, a French utterance will still come out in whatever
// the browser's own default fallback voice is, not silently do nothing.
// This is a real limitation to verify on your own machine per language,
// the same way every other voice feature in this project has been.

let cachedVoices = [];
if (typeof window !== "undefined" && "speechSynthesis" in window) {
  const loadVoices = () => { cachedVoices = window.speechSynthesis.getVoices(); };
  loadVoices();
  window.speechSynthesis.onvoiceschanged = loadVoices;
}

// BCP-47 language prefix and a preferred-voice-name shortlist per
// language. Names are drawn from the voices commonly shipped by Windows,
// macOS, and Chrome/Edge's own bundled voices - a system missing all of
// these still gets SOME voice in the right language family via the
// "first voice starting with this prefix" fallback below, just not a
// hand-picked one.
const LANGUAGE_VOICE_CONFIG = {
  en: { prefix: "en", preferredNames: ["female", "zira", "samantha", "victoria", "susan", "hazel", "google us english", "google uk english female", "moira", "tessa", "karen"] },
  fr: { prefix: "fr", preferredNames: ["female", "amelie", "audrey", "google francais", "denise", "julie", "celine"] },
  de: { prefix: "de", preferredNames: ["female", "anna", "petra", "google deutsch", "helena", "katja"] },
  it: { prefix: "it", preferredNames: ["female", "alice", "google italiano", "elsa", "federica"] },
};

function normLang(lang) {
  return LANGUAGE_VOICE_CONFIG[lang] ? lang : "en";
}

export function pickFemaleVoice(lang = "en") {
  return pickVoiceForLanguage(lang);
}

export function pickVoiceForLanguage(lang = "en") {
  const l = normLang(lang);
  const config = LANGUAGE_VOICE_CONFIG[l];
  const voices = cachedVoices.length ? cachedVoices : window.speechSynthesis.getVoices();

  const languageVoices = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith(config.prefix));

  for (const name of config.preferredNames) {
    const match = languageVoices.find((v) => v.name.toLowerCase().includes(name));
    if (match) return match;
  }
  // No preferred name matched, but a voice in the right language exists -
  // still better than silently falling through to a wrong-language voice.
  if (languageVoices.length > 0) return languageVoices[0];

  // Genuinely no voice for this language on this system - fall back to
  // any English voice (very likely present) rather than an arbitrary
  // wrong-language voice, then to whatever's first, then to nothing (the
  // browser's own default) rather than throwing.
  const englishVoices = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith("en"));
  if (englishVoices.length > 0) return englishVoices[0];
  return voices[0] || null;
}

export function speak(text, onEnd, lang = "en") {
  if (!("speechSynthesis" in window)) {
    if (onEnd) onEnd();
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  const voice = pickVoiceForLanguage(lang);
  if (voice) utterance.voice = voice;
  utterance.rate = 0.92;
  utterance.pitch = 1.08;
  if (onEnd) utterance.onend = onEnd;
  window.speechSynthesis.speak(utterance);
}

export function stopSpeaking() {
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
}