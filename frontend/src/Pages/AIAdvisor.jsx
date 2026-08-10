import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  startAdvisorConversation,
  logAdvisorMessage,
  finalizeAdvisorConversation,
  createMultiAgencyLead,
  compareAgencies,
  selectAgency,
  draftProposal,
  finalizeProposal,
  analyzeAdvisorImage,
  analyzeAdvisorGBP,
  transcribeAudio,
} from "../api";
import { useAudioRecorder } from "../useAudioRecorder";
import { normalizeText, matchAffirmation, matchRejection, containsPhrase, textSimilarity, matchGeneric, matchMulti, matchCanton, matchBudget, CANTON_OPTIONS, BUDGET_RANGES } from "../voiceMatch";
import { speak, stopSpeaking } from "../speech";
import { CANTON_NAMES, getCategoryColor, getClientAuthState } from "../agencyUtils";
import InfoPageHero from "../InfoPageHero";

const dotBg = {
  backgroundImage: "radial-gradient(#c8cdd4 1px, transparent 1px)",
  backgroundSize: "22px 22px",
};

const MAX_AGENCIES_PER_REQUEST = 3; // must match schemas.MAX_MULTI_REQUEST_AGENCIES on the backend
const CONFIRM_WINDOW_MS = 2500;

const STEPS = [
  {
    key: "challenge",
    type: "text",
    question: "Tell me about your business and the biggest challenge you're facing right now.",
  },
  { key: "has_website", type: "choice", question: "Do you already have a website?", options: ["Yes", "No"] },
  {
    key: "gbp_active",
    type: "choice",
    question: "Is your Google Business Profile active and up to date?",
    options: ["Yes", "No", "Not sure"],
  },
  {
    key: "customer_source",
    type: "choice",
    question: "Where do most of your customers come from today?",
    options: ["Word of mouth", "Walk-in / local", "Online search", "Social media", "Referrals", "Not sure"],
  },
  {
    key: "languages",
    type: "multi",
    question: "Which languages do your customers mainly speak?",
    options: ["German", "French", "Italian", "English"],
  },
  {
    key: "goal_speed",
    type: "choice",
    question: "Are you looking for quick results, or long-term sustainable growth?",
    options: ["Quick results", "Long-term growth", "Both"],
  },
  { key: "budget_range", type: "choice", question: "What's your monthly marketing budget?", options: BUDGET_RANGES },
  {
    key: "running_ads",
    type: "choice",
    question: "Are you currently running any paid advertising?",
    options: ["Yes", "No"],
  },
  { key: "canton", type: "canton", question: "Last one - do you want an agency from a specific canton, or does it not matter?" },
];

function matchScoreBadgeClass(score) {
  if (score >= 80) return "text-white bg-emerald-500";
  if (score >= 60) return "text-navy bg-gold/20";
  return "text-slate bg-gray-200";
}

function MatchEvidenceToggle({ evidence }) {
  const [open, setOpen] = useState(false);
  if (!evidence || evidence.length === 0) return null;
  return (
    <div className="mt-1">
      <button
        type="button"
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen((o) => !o); }}
        className="text-[11px] font-semibold text-cyan hover:underline"
      >
        {open ? "Hide the evidence \u2191" : "Why this match? \u2193"}
      </button>
      {open ? (
        <table className="w-full mt-1.5 text-[11px] border-collapse">
          <tbody>
            {evidence.map((row) => (
              <tr key={row.label} className="border-t border-gray-100">
                <td className="py-1 pr-2 text-slate">{row.label}</td>
                <td className="py-1 pr-2 w-5">
                  <span className={row.met ? "text-emerald-500" : "text-slate/40"}>
                    {row.met ? "\u2713" : "\u2013"}
                  </span>
                </td>
                <td className="py-1 text-slate/70">{row.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </div>
  );
}

function getOrCreateSessionToken() {
  // A fresh token every visit - there's no "resume where I left off" UI
  // built yet, so reusing an old token would just collide with an
  // already-created conversation. Each visit is a clean, new session.
  return crypto.randomUUID();
}

// ── Matching spoken answers to the current step's real options ──
// Never guesses silently - if nothing matches confidently, we say so
// and let the person try again or fall back to tapping.

// Delegates to the shared, multilingual matchAffirmation/matchRejection
// from voiceMatch.js instead of a local English-only word list - this
// question type (options exactly ["Yes","No"], sometimes with "Not sure")
// now gets the same real French/German/Italian support every other
// question type gets through those shared functions.
function matchYesNo(transcript, options, lang = "en") {
  const t = normalizeText(transcript);

  if (options.includes("Not sure") && (t.includes("not sure") || t.includes("dont know") || t === "unsure")) {
    return null;
  }
  if (options.includes("No") && matchRejection(transcript, lang)) {
    return "No";
  }
  if (options.includes("Yes") && matchAffirmation(transcript, lang)) {
    return "Yes";
  }
  return null;
}

// Recognizes an intent to skip the current matches entirely, e.g. "none of
// these", "show me more", "browse the directory instead". Kept separate
// from matchAgencyName so a real agency named something unusual never
// gets swallowed by this broader check - callers should try this FIRST
// and only fall through to matchAgencyName if it returns false.
function matchWantsMoreAgencies(transcript) {
  const t = normalizeText(transcript);
  const phrases = [
    "none of these", "none of them", "neither of these", "not these",
    "show me more", "more options", "more agencies", "other agencies",
    "different agencies", "browse", "see more", "full directory", "all agencies",
  ];
  return phrases.some((p) => containsPhrase(t, p) || t === p);
}

// Business names are often one unbroken compound/CamelCase word (e.g.
// "DeepTechArt") - people naturally say just its first syllable ("Deep").
// matchGeneric's word-boundary-safe matching correctly won't catch this,
// since there's no space inside the word to anchor a boundary on - that
// safety check is specifically what stops "Zurich" from wrongly matching
// "Uri". This is a separate, deliberately more permissive path used only
// for choosing among a small, known list of agency names, where a prefix
// match is safe and exactly what a real person means.
function matchAgencyName(transcript, names, lang = "en") {
  const generic = matchGeneric(transcript, names, lang);
  if (generic) return generic;

  const t = normalizeText(transcript);
  if (t.length < 3) return null; // too short to safely prefix-match
  for (const name of names) {
    const n = normalizeText(name);
    if (n.startsWith(t) || t.startsWith(n)) return name;
  }
  return null;
}


// Returns { rawValue, displayValue } or null if nothing matched confidently.
function matchAnswer(transcript, step, lang = "en") {
  if (step.type === "text") {
    return { rawValue: transcript.trim(), displayValue: transcript.trim() };
  }
  if (step.type === "canton") {
    const m = matchCanton(transcript, lang);
    return m ? { rawValue: m.value, displayValue: m.label } : null;
  }
  if (step.type === "multi") {
    const m = matchMulti(transcript, step.options, lang);
    return m ? { rawValue: m.join(","), displayValue: m.join(", ") } : null;
  }
  if (step.key === "budget_range") {
    const m = matchBudget(transcript, lang);
    return m ? { rawValue: m, displayValue: m } : null;
  }
  const yn = step.options.includes("Yes") && step.options.includes("No") ? matchYesNo(transcript, step.options, lang) : null;
  if (yn) return { rawValue: yn, displayValue: yn };
  const m = matchGeneric(transcript, step.options, lang);
  return m ? { rawValue: m, displayValue: m } : null;
}

// ── Voice input ──
// Real-world quirks that drove this design:
// 1. Short one-word answers ("yes", "Geneva") very often never get marked
//    isFinal by the browser's own speech engine in continuous mode - so we
//    can't just wait for that flag. Instead we track the latest transcript
//    and use a silence timer: once speech pauses, we treat whatever we have
//    as the answer. The pause length is adaptive (getSilenceMs) - short for
//    yes/no, longer for multi-word answers like a budget range.
// 2. The engine's single "best guess" is frequently wrong for short words.
//    maxAlternatives requests several guesses per utterance, and every
//    alternative gets checked against the current question's valid answers.
// 3. Chrome's continuous mode is known to quietly degrade the longer a
//    single session runs - so after every committed answer we force a
//    stop/restart to get a clean session for the next question.
// 4. Calling recognition.start() while it's already running throws and can
//    leave things in a half-broken state - isRunningRef makes start() a
//    safe no-op when a session is already active, so the per-step "or just
//    say it" buttons can't collide with the global hands-free session.
function useVoiceInput(onResult, getSilenceMs, isConfidentMatch) {
  const getSilenceMsRef = useRef(getSilenceMs);
  getSilenceMsRef.current = getSilenceMs;
  const isConfidentMatchRef = useRef(isConfidentMatch);
  isConfidentMatchRef.current = isConfidentMatch;
  const [listening, setListening] = useState(false);
  const [supported, setSupported] = useState(false);
  const [error, setError] = useState("");
  const [started, setStarted] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState("");
  const recognitionRef = useRef(null);
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;
  const shouldRunRef = useRef(false);
  const isRunningRef = useRef(false);
  const silenceTimerRef = useRef(null);
  const latestAlternativesRef = useRef([]);
  const committedIndexRef = useRef(-1);

  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;
    setSupported(true);

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 5;
    recognition.lang = "en-US";

    function clearSilenceTimer() {
      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }
    }

    function commitTranscript() {
      clearSilenceTimer();
      const alternatives = latestAlternativesRef.current;
      latestAlternativesRef.current = [];
      if (alternatives.length) {
        onResultRef.current(alternatives);
      }
    }

    recognition.onstart = () => {
      isRunningRef.current = true;
      committedIndexRef.current = -1;
      setError("");
      setInterimTranscript("");
      setListening(true);
    };
    recognition.onend = () => {
      isRunningRef.current = false;
      setListening(false);
      setInterimTranscript("");
      clearSilenceTimer();
      // Some browsers end a "continuous" session on their own after a
      // stretch of silence - if we still want to be listening, restart
      // automatically so it stays active for the rest of the conversation.
      if (shouldRunRef.current) {
        try {
          recognition.start();
        } catch {
          // ignore - will retry on next natural onend cycle
        }
      }
    };
    recognition.onerror = (event) => {
      isRunningRef.current = false;
      setListening(false);
      setInterimTranscript("");
      clearSilenceTimer();
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setError("Microphone access is blocked - allow it in your browser's site settings.");
        shouldRunRef.current = false;
      } else if (event.error === "no-speech") {
        // Normal during a natural pause in continuous mode - not a real error.
      } else if (event.error !== "aborted") {
        setError("Voice input isn't available right now.");
      }
    };
    recognition.onresult = (event) => {
      const idx = event.results.length - 1;
      const lastResult = event.results[idx];

      // Once we've already committed this exact utterance (by our own
      // silence timer), ignore the browser's own later isFinal event for
      // the same result - otherwise a single spoken answer can fire
      // onResult twice and throw off the confirm/advance timing.
      if (committedIndexRef.current === idx) return;

      const alternatives = [];
      for (let a = 0; a < lastResult.length; a++) {
        const text = lastResult[a].transcript.trim();
        if (text && !alternatives.includes(text)) alternatives.push(text);
      }
      latestAlternativesRef.current = alternatives;
      setInterimTranscript(alternatives[0] || "");

      clearSilenceTimer();
      if (lastResult.isFinal) {
        committedIndexRef.current = idx;
        commitTranscript();
      } else if (isConfidentMatchRef.current && isConfidentMatchRef.current(alternatives)) {
        // Already resolves cleanly to a valid answer for the current
        // question - commit right now instead of waiting out the silence
        // window. Waiting risks the engine revising a correct short answer
        // (like "No") into something else as it keeps processing trailing
        // background noise before the pause is confirmed.
        committedIndexRef.current = idx;
        commitTranscript();
      } else {
        // Short answers (yes/no) should commit fast; answers that need more
        // words (a budget range, several languages) get more breathing room
        // so a mid-sentence pause doesn't cut them off early.
        const waitMs = (getSilenceMsRef.current && getSilenceMsRef.current()) || 1300;
        silenceTimerRef.current = setTimeout(() => {
          committedIndexRef.current = idx;
          commitTranscript();
        }, waitMs);
      }
    };

    recognitionRef.current = recognition;
    return () => {
      shouldRunRef.current = false;
      clearSilenceTimer();
      recognition.abort();
    };
  }, []);

  function start() {
    if (!recognitionRef.current) return;
    shouldRunRef.current = true;
    setStarted(true);
    if (isRunningRef.current) return; // already listening - nothing to do
    try {
      recognitionRef.current.start();
    } catch {
      // Already running - fine, it's already listening.
    }
  }

  function stop() {
    shouldRunRef.current = false;
    setStarted(false);
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (recognitionRef.current) recognitionRef.current.abort();
  }

  function restart() {
    // Chrome's continuous mode is known to quietly degrade the longer a
    // single session runs. Call this at a moment when there's a natural
    // pause coming up (e.g. while the advisor is speaking the next
    // question) so the brief re-initialization delay is hidden instead of
    // eating the first fraction of the person's next answer.
    if (!recognitionRef.current || !shouldRunRef.current) return;
    if (isRunningRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore - onend will restart it regardless
      }
    } else {
      try {
        recognitionRef.current.start();
      } catch {
        // ignore - already handled by the auto-restart in onend
      }
    }
  }

  return { supported, listening, started, start, stop, restart, error, interimTranscript };
}

// ── Voice output: free browser text-to-speech, tuned to be as warm and
// unhurried as the free option allows, using the best available female
// voice on the person's system. This has a real ceiling - it will sound
// noticeably better than the default, not like a real human. ──

function AdvisorBubble({ children }) {
  return (
    <div className="flex gap-3 mb-4">
      <div className="w-8 h-8 rounded-full flex items-center justify-center text-white text-sm shrink-0 shadow-md"
        style={{ background: "linear-gradient(135deg, #8B5CF6, #36BFFA)" }}>
        &#10024;
      </div>
      <div className="bg-white rounded-2xl rounded-tl-sm shadow-md ring-1 ring-black/5 px-4 py-3 max-w-md text-sm text-navy whitespace-pre-line">
        {children}
      </div>
    </div>
  );
}

function UserBubble({ children }) {
  return (
    <div className="flex justify-end mb-4">
      <div className="bg-swiss-red text-white rounded-2xl rounded-tr-sm px-4 py-3 max-w-md text-sm">
        {children}
      </div>
    </div>
  );
}

// Shared recording indicator used across every step type in the quiz -
// one consistent modern look instead of a separate button per step type.
// Recording auto-starts after each question is spoken (see
// speakThenListen), so in normal hands-free use this bar is what's
// visible most of the time, not a button waiting to be tapped.
function VoiceStatusBar({ recorder, onManualStart }) {
  if (!recorder.supported) return null;

  if (recorder.state === "recording") {
    return (
      <button
        type="button"
        onClick={recorder.stop}
        className="w-full flex items-center gap-3 bg-swiss-red/[0.06] hover:bg-swiss-red/[0.1] ring-1 ring-swiss-red/20 rounded-full px-4 py-2.5 mb-3 transition-colors"
      >
        <span className="relative flex h-2.5 w-2.5 shrink-0">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-swiss-red opacity-60"></span>
          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-swiss-red"></span>
        </span>
        <div className="flex-1 h-1.5 bg-swiss-red/15 rounded-full overflow-hidden">
          <div
            className="h-full bg-swiss-red rounded-full transition-all duration-100"
            style={{ width: `${10 + recorder.audioLevel * 90}%` }}
          ></div>
        </div>
        <span className="text-xs font-semibold text-swiss-red shrink-0">Listening - tap to stop</span>
      </button>
    );
  }

  if (recorder.state === "transcribing") {
    return (
      <div className="w-full flex items-center gap-3 bg-gray-50 ring-1 ring-gray-200 rounded-full px-4 py-2.5 mb-3">
        <svg viewBox="0 0 24 24" fill="none" className="w-3.5 h-3.5 animate-spin text-slate shrink-0">
          <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" strokeDasharray="40" strokeLinecap="round" opacity="0.6" />
        </svg>
        <span className="text-xs font-semibold text-slate">Transcribing...</span>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onManualStart}
      className="flex items-center gap-2 text-xs font-semibold mb-3 px-3 py-2 rounded-full bg-gray-50 text-navy ring-1 ring-gray-200 hover:ring-swiss-red transition-all duration-200"
    >
      <svg viewBox="0 0 24 24" fill="none" className="w-3.5 h-3.5">
        <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
        <path d="M5.5 11.5C5.5 15.09 8.41 18 12 18C15.59 18 18.5 15.09 18.5 11.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      Answer by voice
    </button>
  );
}

function AIAdvisor() {
  const [conversationId, setConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [stepIndex, setStepIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [answerDisplays, setAnswerDisplays] = useState({});
  const [textInput, setTextInput] = useState("");
  const [textPendingConfirm, setTextPendingConfirm] = useState(null); // the heard transcript awaiting a yes/no confirmation, or null
  const textPendingConfirmRef = useRef(null);
  textPendingConfirmRef.current = textPendingConfirm;
  const [multiSelected, setMultiSelected] = useState([]);
  const [phase, setPhase] = useState("loading"); // loading | chatting | reviewing | finalizing | results | error
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [listenError, setListenError] = useState("");
  const [attachmentState, setAttachmentState] = useState({ status: "idle", result: null, error: "" }); // idle | analyzing | done
  const [visualContext, setVisualContext] = useState(""); // screenshot findings, kept separate from challenge/textInput on purpose
  const fileInputRef = useRef(null);
  const gbpFileInputRef = useRef(null);
  const [proposalFlowReady, setProposalFlowReady] = useState(false);
  const scrollRef = useRef(null);
  const hasStartedRef = useRef(false);
  const stepIndexRef = useRef(0);
  stepIndexRef.current = stepIndex;
  const voiceRetryCountRef = useRef(0);
  const MAX_AUTO_RETRIES = 6; // after this many consecutive failed attempts on

  // the same question, stop auto-retrying and let the person take over
  // manually (mic button + option buttons stay available either way) -
  // guards against a genuinely broken mic looping forever, without
  // punishing normal mishearings with a manual tap every single time.

  function handleRecordingResult(data) {
    const step = STEPS[stepIndexRef.current];
    const transcript = (data.transcript || "").trim();
    if (!transcript) {
      setListenError("Didn't catch any audio - please try again.");
      retryOrGiveUp();
      return;
    }

    // A free-text answer is waiting on "does this sound right?" - a
    // silent auto-send countdown used to handle this, but a mis-heard
    // answer often looks like perfectly plausible English at a glance
    // (a garbled sentence doesn't always look garbled), so it slipped
    // through unnoticed too easily. This listens for an actual spoken
    // yes/no instead - still fully hands-free, just no longer silent.
    if (textPendingConfirmRef.current !== null) {
      if (matchAffirmation(transcript)) {
        const confirmed = textPendingConfirmRef.current;
        setTextPendingConfirm(null);
        advanceAfterAnswer(step.key, confirmed, confirmed);
        return;
      }
      if (matchRejection(transcript)) {
        setTextPendingConfirm(null);
        setTextInput("");
        setListenError("No problem - please say your answer again.");
        setTimeout(() => startRecordingForStep(), 400);
        return;
      }
      // Didn't hear a clear yes or no. This used to silently treat the
      // unclear response as a brand new answer, replacing whatever was
      // pending - but if the "yes" itself got mis-transcribed into
      // something unrecognizable, that would silently overwrite a
      // perfectly good pending answer with garbage, which could then go
      // on to actually get sent to the advisor. Never replace a pending
      // confirmation on an unclear response - just ask again and keep
      // listening, leaving the original answer exactly as it was.
      setListenError('Please say "yes" or "no" to confirm.');
      setTimeout(() => startRecordingForStep(), 400);
      return;
    }

    // Free-text answers (the open-ended "what's the challenge" question)
    // never bypass the person entirely - a mis-heard word inside a longer
    // sentence is much easier to miss than a wrong single-word answer, and
    // this goes straight into their business profile. It's still fully
    // hands-free: it starts listening again immediately for a spoken
    // yes/no, no tap required either way.
    if (step.type === "text") {
      setTextInput(transcript);
      setListenError("");
      voiceRetryCountRef.current = 0;
      setTextPendingConfirm(transcript);
      setTimeout(() => startRecordingForStep(), 400);
      return;
    }
    // Every other step type: if the transcript resolves to a real option
    // at all, commit it immediately - the matching functions themselves
    // (matchYesNo/matchCanton/matchBudget/matchGeneric) are the accuracy
    // gate here, not a second confidence-based confirm step on top of
    // them. No match found is still surfaced clearly below, so a genuine
    // mishearing is never silently accepted.
    const match = matchAnswer(transcript, step);
    if (!match) {
      setListenError(`Heard "${transcript}" - didn't match a valid answer. Try again, or choose it manually below.`);
      retryOrGiveUp();
      return;
    }
    setListenError("");
    voiceRetryCountRef.current = 0;
    advanceAfterAnswer(step.key, match.rawValue, match.displayValue);
  }

  // A failed attempt (nothing heard, or heard something that didn't match)
  // used to just sit there until the person tapped the mic again - that
  // manual-retry requirement is what actually broke the "hands-free"
  // feeling, since mishearings are common enough that this fired
  // constantly. Now it automatically listens again on its own, the same
  // way a person would naturally just repeat themselves without being
  // asked to press anything.
  function retryOrGiveUp() {
    voiceRetryCountRef.current += 1;
    if (voiceRetryCountRef.current <= MAX_AUTO_RETRIES) {
      setTimeout(() => startRecordingForStep(), 500);
    } else {
      setListenError("Still having trouble catching that - please choose an option below, or tap the mic to try again.");
    }
  }

  const recorder = useAudioRecorder(transcribeAudio);

  function startRecordingForStep() {
    setListenError("");
    const step = STEPS[stepIndexRef.current];
    // Short constrained answers (yes/no, a canton, a budget bracket) don't
    // need much post-speech silence to be sure they're done - the
    // open-ended free-text question benefits from more room, since a
    // natural mid-sentence pause shouldn't cut someone off. A pending
    // yes/no confirmation is short like a normal choice answer. The same
    // reasoning applies to the max-duration safety cap, not just the
    // pause tolerance - describing "your business and the biggest
    // challenge" out loud can genuinely run well past a cap sized for a
    // short answer.
    const isFreeText = step && step.type === "text" && textPendingConfirmRef.current === null;
    const silenceMs = isFreeText ? 3000 : undefined;
    const maxRecordMs = isFreeText ? 120000 : undefined;
    recorder.start(handleRecordingResult, (message) => setListenError(message), silenceMs, maxRecordMs);
  }

  // Hands-free flow: speak the question, then automatically start
  // listening for the answer the instant speech finishes - no tap needed
  // for every question. If voice output is off, there's no speech to wait
  // for, so listening starts immediately instead. Waiting for speech to
  // finish (rather than starting to listen right away) matters here - if
  // the mic started while the question was still being read aloud, it
  // would pick up the AI's own voice as input.
  function speakThenListen(text) {
    if (voiceEnabled) {
      speak(text, () => {
        if (recorder.supported) startRecordingForStep();
      });
    } else if (recorder.supported) {
      startRecordingForStep();
    }
  }

  async function handleAttachmentSelected(file, kind = "website") {
    if (!file) return;
    setAttachmentState({ status: "analyzing", result: null, error: "" });
    try {
      const result = kind === "gbp"
        ? await analyzeAdvisorGBP(file, textInput.trim())
        : await analyzeAdvisorImage(file, textInput.trim());
      setAttachmentState({ status: "idle", result: null, error: "" });

      const observationLines = (result.visible_observations || []).slice(0, 3).join(" ");
      const label = kind === "gbp" ? "Google Business Profile review" : "Screenshot review";
      const addition = [result.summary ? `${label}: ${result.summary}` : "", observationLines]
        .filter(Boolean)
        .join(" ");

      // Deliberately kept OUT of `answers.challenge` - that field alone
      // determines the recommended category (see rank_categories() in
      // routers/advisor.py), and blending a long vision paragraph into a
      // short typed answer risks dragging the recommendation toward
      // whatever the screenshot happened to be about, not what the person
      // actually said their problem was. This still reaches agencies (via
      // visual_context in the finalize payload) and is visible in the
      // chat - it just never influences which category gets recommended.
      setVisualContext((prev) => [prev, addition].filter(Boolean).join(" "));

      setMessages((prev) => [
        ...prev,
        { role: "advisor", content: `Got it - I'll include this as extra context for the agency, alongside your actual answers. It won't change which service category gets recommended - that's based on what you tell me directly, not the screenshot.` },
      ]);
      if (conversationId) {
        logAdvisorMessage(conversationId, "advisor", "image_analysis", addition).catch(() => {});
      }
    } catch (err) {
      setAttachmentState({ status: "idle", result: null, error: err.message || "Could not analyse this image." });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    const interval = setInterval(() => setIsSpeaking(window.speechSynthesis.speaking), 200);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (hasStartedRef.current) return;
    hasStartedRef.current = true;

    const token = getOrCreateSessionToken();
    startAdvisorConversation(token)
      .then(({ conversation_id }) => {
        setConversationId(conversation_id);
        const firstQuestion = STEPS[0].question;
        setMessages([{ role: "advisor", content: firstQuestion }]);
        logAdvisorMessage(conversation_id, "advisor", STEPS[0].key, firstQuestion).catch(() => {});
        setPhase("chatting");
        speakThenListen(firstQuestion);
      })
      .catch(() => {
        setErrorMsg("Could not start the advisor right now. Please try again in a moment.");
        setPhase("error");
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, phase]);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  function advanceAfterAnswer(stepKey, rawValue, displayValue) {
    voiceRetryCountRef.current = 0;
    setTextPendingConfirm(null);
    setMessages((prev) => [...prev, { role: "user", content: displayValue }]);
    if (conversationId) {
      logAdvisorMessage(conversationId, "user", stepKey, String(rawValue)).catch(() => {});
    }
    const nextAnswers = { ...answers, [stepKey]: rawValue };
    setAnswers(nextAnswers);
    setAnswerDisplays((prev) => ({ ...prev, [stepKey]: displayValue }));
    setTextInput("");
    setMultiSelected([]);

    const nextIndex = stepIndexRef.current + 1;
    if (nextIndex < STEPS.length) {
      const nextQuestion = STEPS[nextIndex].question;
      setTimeout(() => {
        setMessages((prev) => [...prev, { role: "advisor", content: nextQuestion }]);
        if (conversationId) {
          logAdvisorMessage(conversationId, "advisor", STEPS[nextIndex].key, nextQuestion).catch(() => {});
        }
        setStepIndex(nextIndex);
        speakThenListen(nextQuestion);
      }, 350);
    } else {
      // Voice answers can be misheard or mismatched in ways that never
      // surface an error - so before building the assessment, give the
      // person a chance to see everything back and fix anything that's
      // wrong, rather than silently building results on a bad answer.
      setPhase("reviewing");
      if (voiceEnabled) {
        speak("Let's do a quick check of your answers before we build your results.");
      }
    }
  }

  function handleConfirmReview(finalAnswers, finalDisplays) {
    setAnswers(finalAnswers);
    setAnswerDisplays(finalDisplays);
    setPhase("finalizing");
    finalizeAdvisorConversation(conversationId, { ...finalAnswers, visual_context: visualContext })
      .then((data) => {
        setResult(data);
        setPhase("results");
        if (voiceEnabled) {
          // Chained via onEnd, not fired alongside ProposalFlow's own
          // greeting - two speak() calls firing at once each cancel the
          // other and can leave Chrome's speech engine hung for a long
          // time. One speech must finish before the next begins.
          speak(
            `Your marketing score is ${data.marketing_score}. We'd recommend focusing on ${data.recommended_category}.`,
            () => setProposalFlowReady(true)
          );
        } else {
          setProposalFlowReady(true);
        }
      })
      .catch(() => {
        setErrorMsg("Could not put your assessment together. Please try again.");
        setPhase("error");
      });
  }

  const currentStep = STEPS[stepIndex];

  return (
    <div>
      <InfoPageHero
        eyebrow="AI Growth Advisor"
        title="Let's figure out what you actually need"
        subtitle="A few quick questions, then a real diagnosis and real matched agencies - grounded in your directory, not invented."
      />

      <section className="bg-gray-50" style={dotBg}>
        <main className="max-w-2xl mx-auto py-16 px-6">
          <div className="bg-white rounded-2xl shadow-[0_25px_60px_-25px_rgba(8,21,37,0.3)] ring-1 ring-black/5 overflow-hidden -mt-24 relative z-10">
            <div className="h-1.5" style={{ background: "linear-gradient(90deg, #E32636, #C8A45D, #36BFFA)" }}></div>

            <div className="flex items-center justify-between px-6 py-3 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <span
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-white text-xs shrink-0"
                  style={{ background: "linear-gradient(135deg, #8B5CF6, #36BFFA)" }}
                >
                  &#10024;
                </span>
                <p className="text-sm font-bold text-navy">AI Growth Advisor</p>
                {isSpeaking ? (
                  <span className="flex items-center gap-0.5 ml-1">
                    <span className="w-1 h-3 bg-cyan rounded-full animate-pulse"></span>
                    <span className="w-1 h-4 bg-cyan rounded-full animate-pulse" style={{ animationDelay: "0.15s" }}></span>
                    <span className="w-1 h-2 bg-cyan rounded-full animate-pulse" style={{ animationDelay: "0.3s" }}></span>
                  </span>
                ) : null}
                {recorder.state === "recording" ? (
                  <span className="flex items-center gap-1.5 ml-1 text-[11px] font-semibold text-swiss-red">
                    <span className="w-2 h-2 rounded-full bg-swiss-red animate-pulse"></span>
                    Recording...
                  </span>
                ) : recorder.state === "transcribing" ? (
                  <span className="flex items-center gap-1.5 ml-1 text-[11px] font-semibold text-slate">
                    Transcribing...
                  </span>
                ) : null}
              </div>
              <button
                onClick={() => {
                  const next = !voiceEnabled;
                  setVoiceEnabled(next);
                  if (!next) {
                    stopSpeaking();
                    recorder.cancel();
                  }
                }}
                title={voiceEnabled ? "Turn off voice" : "Turn on voice"}
                className={
                  "w-8 h-8 rounded-full flex items-center justify-center transition-colors duration-200 " +
                  (voiceEnabled ? "bg-navy text-white" : "bg-gray-100 text-slate")
                }
              >
                {voiceEnabled ? (
                  <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4">
                    <path d="M11 5L6 9H3V15H6L11 19V5Z" fill="currentColor" />
                    <path d="M15.5 8.5C16.5 9.5 17 10.7 17 12C17 13.3 16.5 14.5 15.5 15.5M18.5 5.5C20.2 7.2 21 9.5 21 12C21 14.5 20.2 16.8 18.5 18.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4">
                    <path d="M11 5L6 9H3V15H6L11 19V5Z" fill="currentColor" />
                    <path d="M16 9L21 15M21 9L16 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                  </svg>
                )}
              </button>
            </div>

            {phase !== "results" && phase !== "reviewing" ? (
              <>
                <div ref={scrollRef} className="p-6 max-h-[420px] overflow-y-auto">
                  {messages.map((m, i) =>
                    m.role === "advisor" ? (
                      <AdvisorBubble key={i}>{m.content}</AdvisorBubble>
                    ) : (
                      <UserBubble key={i}>{m.content}</UserBubble>
                    )
                  )}
                  {phase === "finalizing" ? (
                    <AdvisorBubble>Putting your assessment together...</AdvisorBubble>
                  ) : null}
                  {phase === "error" ? (
                    <p className="text-swiss-red text-sm">{errorMsg}</p>
                  ) : null}
                </div>

                {phase === "chatting" && currentStep ? (
                  <div className="border-t border-gray-100 p-4">
                    <>
                        {listenError ? <p className="text-xs text-gold mb-2">{listenError}</p> : null}
                        <VoiceStatusBar recorder={recorder} onManualStart={startRecordingForStep} />
                        {currentStep.type === "text" ? (
                          <div>
                            {textPendingConfirm !== null ? (
                              <div className="bg-cyan/10 ring-1 ring-cyan/30 rounded-xl p-3.5 mb-3">
                                <p className="text-sm text-navy mb-3">
                                  Does this sound right? <span className="text-slate font-normal">(say "yes" or "no", or use the buttons)</span>
                                </p>
                                <div className="flex gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const confirmed = textPendingConfirm;
                                      setTextPendingConfirm(null);
                                      advanceAfterAnswer(currentStep.key, confirmed, confirmed);
                                    }}
                                    className="flex-1 bg-swiss-red hover:bg-swiss-red-hover text-white text-sm font-semibold py-2 rounded-full transition-colors"
                                  >
                                    Yes, that's right
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setTextPendingConfirm(null);
                                      setTextInput("");
                                    }}
                                    className="flex-1 bg-white ring-1 ring-navy/15 hover:bg-navy/[0.04] text-navy text-sm font-semibold py-2 rounded-full transition-colors"
                                  >
                                    No, redo it
                                  </button>
                                </div>
                              </div>
                            ) : null}
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                if (!textInput.trim()) return;
                                setTextPendingConfirm(null);
                                advanceAfterAnswer(currentStep.key, textInput.trim(), textInput.trim());
                              }}
                              className="flex gap-2"
                            >
                              <input
                                value={textInput}
                                onChange={(e) => {
                                  setTextInput(e.target.value);
                                  // Typing means they're taking over manually - drop any
                                  // pending voice confirmation so it doesn't fire on top
                                  // of whatever they're now typing.
                                  if (textPendingConfirm !== null) setTextPendingConfirm(null);
                                }}
                                placeholder="Type or speak your answer..."
                                autoFocus
                                className="flex-1 rounded-full border-2 border-gray-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-gold"
                              />
                              <button
                                type="submit"
                                className="bg-swiss-red text-white text-sm font-semibold px-5 py-2.5 rounded-full transition-all duration-200 hover:brightness-110"
                              >
                                Send
                              </button>
                            </form>
                          </div>
                        ) : currentStep.type === "choice" ? (
                          <div>
                            <div className="flex flex-wrap gap-2">
                              {currentStep.options.map((opt) => (
                                <button
                                  key={opt}
                                  onClick={() => advanceAfterAnswer(currentStep.key, opt, opt)}
                                  className="text-sm font-semibold text-navy bg-gray-50 hover:bg-navy hover:text-white ring-1 ring-gray-200 px-4 py-2.5 rounded-full transition-colors duration-200"
                                >
                                  {opt}
                                </button>
                              ))}
                            </div>
                          </div>
                        ) : currentStep.type === "multi" ? (
                          <div>
                            <div className="flex flex-wrap gap-2 mb-3">
                              {currentStep.options.map((opt) => (
                                <button
                                  key={opt}
                                  onClick={() =>
                                    setMultiSelected((prev) =>
                                      prev.includes(opt) ? prev.filter((o) => o !== opt) : [...prev, opt]
                                    )
                                  }
                                  className={
                                    "text-sm font-semibold px-4 py-2.5 rounded-full ring-1 transition-colors duration-200 " +
                                    (multiSelected.includes(opt)
                                      ? "bg-navy text-white ring-navy"
                                      : "bg-gray-50 text-navy ring-gray-200 hover:ring-navy")
                                  }
                                >
                                  {opt}
                                </button>
                              ))}
                            </div>
                            <button
                              disabled={multiSelected.length === 0}
                              onClick={() =>
                                advanceAfterAnswer(currentStep.key, multiSelected.join(","), multiSelected.join(", "))
                              }
                              className="bg-swiss-red text-white text-sm font-semibold px-5 py-2.5 rounded-full transition-all duration-200 hover:brightness-110 disabled:opacity-40"
                            >
                              Continue
                            </button>
                          </div>
                        ) : currentStep.type === "canton" ? (
                          <div>
                            <div className="flex gap-2">
                            <select
                              onChange={(e) => {
                                if (!e.target.value) return;
                                if (e.target.value === "ALL") {
                                  advanceAfterAnswer(currentStep.key, "", "Any canton - all of Switzerland");
                                  return;
                                }
                                const label = CANTON_NAMES[e.target.value];
                                advanceAfterAnswer(currentStep.key, e.target.value, label);
                              }}
                              defaultValue=""
                              className="flex-1 rounded-full border-2 border-gray-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-gold"
                            >
                              <option value="" disabled>Select your canton</option>
                              <option value="ALL">Any canton - all of Switzerland</option>
                              {CANTON_OPTIONS.map(([code, name]) => (
                                <option key={code} value={code}>{name}</option>
                              ))}
                            </select>
                          </div>
                          </div>
                        ) : null}

                        <div className="mt-4 pt-3 border-t border-gray-100">
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            hidden
                            onChange={(e) => handleAttachmentSelected(e.target.files?.[0], "website")}
                          />
                          <input
                            ref={gbpFileInputRef}
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            hidden
                            onChange={(e) => handleAttachmentSelected(e.target.files?.[0], "gbp")}
                          />
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              disabled={attachmentState.status === "analyzing"}
                              className="flex items-center gap-1.5 text-xs font-semibold text-navy bg-gray-50 hover:bg-gray-100 ring-1 ring-gray-200 px-3 py-2 rounded-full transition-colors duration-200 disabled:opacity-50"
                            >
                              <svg viewBox="0 0 24 24" fill="none" className="w-3.5 h-3.5">
                                <path d="M8 12.5V7.5C8 5 10 3 12.5 3C15 3 17 5 17 7.5V14.5C17 17.5 14.5 20 11.5 20C8.5 20 6 17.5 6 14.5V8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                              </svg>
                              {attachmentState.status === "analyzing" ? "Analysing..." : "Add a homepage screenshot"}
                            </button>
                            <button
                              type="button"
                              onClick={() => gbpFileInputRef.current?.click()}
                              disabled={attachmentState.status === "analyzing"}
                              className="flex items-center gap-1.5 text-xs font-semibold text-navy bg-gray-50 hover:bg-gray-100 ring-1 ring-gray-200 px-3 py-2 rounded-full transition-colors duration-200 disabled:opacity-50"
                            >
                              <svg viewBox="0 0 24 24" fill="none" className="w-3.5 h-3.5">
                                <path d="M12 21C12 21 5 14.5 5 9.5C5 5.9 8.1 3 12 3C15.9 3 19 5.9 19 9.5C19 14.5 12 21 12 21Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                                <circle cx="12" cy="9.5" r="2.3" stroke="currentColor" strokeWidth="1.6" />
                              </svg>
                              {attachmentState.status === "analyzing" ? "Analysing..." : "Add a Google Business Profile screenshot"}
                            </button>
                          </div>
                          <p className="text-[11px] text-slate/60 mt-1.5">
                            Optional, any time - use your homepage for design/trust issues, or your Google listing for local visibility. A screenshot can't diagnose search rankings or site speed directly.
                          </p>

                          {attachmentState.error ? (
                            <p className="text-xs text-swiss-red mt-2">{attachmentState.error}</p>
                          ) : null}
                        </div>
                      </>
                  </div>
                ) : null}
              </>
            ) : phase === "reviewing" ? (
              <ReviewPanel
                initialAnswers={answers}
                initialDisplays={answerDisplays}
                conversationId={conversationId}
                onConfirm={handleConfirmReview}
                visualContext={visualContext}
                attachmentAnalyzing={attachmentState.status === "analyzing"}
              />
            ) : (
              <ResultsPanel result={result} answers={answers} conversationId={conversationId} voiceEnabled={voiceEnabled} proposalFlowReady={proposalFlowReady} />
            )}
          </div>
        </main>
      </section>
    </div>
  );
}

function ReviewPanel({ initialAnswers, initialDisplays, conversationId, onConfirm, visualContext, attachmentAnalyzing }) {
  const [answers, setAnswers] = useState(initialAnswers);
  const [displays, setDisplays] = useState(initialDisplays);
  const [editingKey, setEditingKey] = useState(null);
  const [multiDraft, setMultiDraft] = useState([]);
  const [textDraft, setTextDraft] = useState("");

  function startEdit(step) {
    setEditingKey(step.key);
    if (step.type === "multi") {
      setMultiDraft((answers[step.key] || "").split(",").filter(Boolean));
    } else if (step.type === "text") {
      setTextDraft(answers[step.key] || "");
    }
  }

  function logCorrection(stepKey, value) {
    if (conversationId) {
      logAdvisorMessage(conversationId, "user", stepKey, "[corrected] " + String(value)).catch(() => {});
    }
  }

  function saveChoice(step, value) {
    setAnswers((prev) => ({ ...prev, [step.key]: value }));
    setDisplays((prev) => ({ ...prev, [step.key]: value }));
    logCorrection(step.key, value);
    setEditingKey(null);
  }

  function saveCanton(step, code) {
    if (code === "ALL") {
      setAnswers((prev) => ({ ...prev, [step.key]: "" }));
      setDisplays((prev) => ({ ...prev, [step.key]: "Any canton - all of Switzerland" }));
      logCorrection(step.key, "");
      setEditingKey(null);
      return;
    }
    const label = CANTON_NAMES[code];
    setAnswers((prev) => ({ ...prev, [step.key]: code }));
    setDisplays((prev) => ({ ...prev, [step.key]: label }));
    logCorrection(step.key, code);
    setEditingKey(null);
  }

  function saveMulti(step) {
    const joined = multiDraft.join(",");
    setAnswers((prev) => ({ ...prev, [step.key]: joined }));
    setDisplays((prev) => ({ ...prev, [step.key]: multiDraft.join(", ") }));
    logCorrection(step.key, joined);
    setEditingKey(null);
  }

  function saveText(step) {
    const val = textDraft.trim();
    if (!val) return;
    setAnswers((prev) => ({ ...prev, [step.key]: val }));
    setDisplays((prev) => ({ ...prev, [step.key]: val }));
    logCorrection(step.key, val);
    setEditingKey(null);
  }

  return (
    <div className="p-6">
      <p className="text-xs font-bold text-navy uppercase tracking-widest mb-1">Quick check before we build your results</p>
      <p className="text-sm text-slate mb-5">
        Voice answers aren't always caught perfectly - take a second to confirm everything below, and fix anything that isn't right.
      </p>

      <div className="space-y-3 mb-6">
        {STEPS.map((step) => (
          <div key={step.key} className="bg-gray-50 rounded-xl p-4">
            <p className="text-xs font-semibold text-slate mb-1.5">{step.question}</p>
            {editingKey === step.key ? (
              <div>
                {step.type === "choice" ? (
                  <div className="flex flex-wrap gap-2">
                    {step.options.map((opt) => (
                      <button
                        key={opt}
                        onClick={() => saveChoice(step, opt)}
                        className="text-sm font-semibold text-navy bg-white hover:bg-navy hover:text-white ring-1 ring-gray-200 px-3.5 py-2 rounded-full transition-colors duration-200"
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                ) : step.type === "multi" ? (
                  <div>
                    <div className="flex flex-wrap gap-2 mb-2.5">
                      {step.options.map((opt) => (
                        <button
                          key={opt}
                          onClick={() =>
                            setMultiDraft((prev) => (prev.includes(opt) ? prev.filter((o) => o !== opt) : [...prev, opt]))
                          }
                          className={
                            "text-sm font-semibold px-3.5 py-2 rounded-full ring-1 transition-colors duration-200 " +
                            (multiDraft.includes(opt) ? "bg-navy text-white ring-navy" : "bg-white text-navy ring-gray-200")
                          }
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                    <button
                      disabled={multiDraft.length === 0}
                      onClick={() => saveMulti(step)}
                      className="bg-swiss-red text-white text-xs font-semibold px-4 py-2 rounded-full disabled:opacity-40"
                    >
                      Save
                    </button>
                  </div>
                ) : step.type === "canton" ? (
                  <select
                    defaultValue={answers[step.key] || ""}
                    onChange={(e) => e.target.value && saveCanton(step, e.target.value)}
                    className="rounded-full border-2 border-gray-200 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gold"
                  >
                    <option value="" disabled>Select your canton</option>
                    <option value="ALL">Any canton - all of Switzerland</option>
                    {CANTON_OPTIONS.map(([code, name]) => (
                      <option key={code} value={code}>{name}</option>
                    ))}
                  </select>
                ) : (
                  <div className="flex gap-2">
                    <input
                      value={textDraft}
                      onChange={(e) => setTextDraft(e.target.value)}
                      autoFocus
                      className="flex-1 rounded-full border-2 border-gray-200 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gold"
                    />
                    <button
                      onClick={() => saveText(step)}
                      className="bg-swiss-red text-white text-xs font-semibold px-4 py-2 rounded-full shrink-0"
                    >
                      Save
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-navy">{displays[step.key] || "\u2014"}</p>
                <button
                  onClick={() => startEdit(step)}
                  className="text-xs font-semibold text-swiss-red hover:underline shrink-0"
                >
                  Edit
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {visualContext ? (
        <div className="bg-cyan/5 ring-1 ring-cyan/20 rounded-xl p-4 mb-6">
          <p className="text-xs font-bold text-cyan uppercase tracking-widest mb-1.5">From your uploaded screenshot(s)</p>
          <p className="text-xs text-slate leading-relaxed">{visualContext}</p>
          <p className="text-[11px] text-slate/60 mt-2">
            Shown to agencies as extra context - this does not change your recommended service category above, which is based only on your typed answer.
          </p>
        </div>
      ) : null}

      {attachmentAnalyzing ? (
        <p className="text-xs text-gold font-semibold mb-2 text-center">
          Still analysing your screenshot - wait a moment so it's included, or it won't be.
        </p>
      ) : null}

      <button
        onClick={() => onConfirm(answers, displays)}
        disabled={attachmentAnalyzing}
        className="w-full bg-swiss-red hover:bg-swiss-red-hover text-white font-semibold py-3 rounded-full transition disabled:opacity-50"
      >
        {attachmentAnalyzing ? "Waiting for screenshot analysis..." : "Confirm & see my results"}
      </button>
    </div>
  );
}

// ── AI-driven proposal flow ──
// Picks up right where the assessment results leave off: compare the
// matched agencies (optional), choose one, describe the project, get a
// drafted proposal, review/edit it, then send - creating the lead and a
// PDF on the backend. Reuses the exact same voice infrastructure already
// proven reliable above (useVoiceInput, matchYesNo, matchGeneric) rather
// than inventing a second, less-tested voice system for this stage.
function ProposalFlow({ conversationId, matchedAgencies, voiceEnabled, ready }) {
  const [stage, setStage] = useState(() => (matchedAgencies.length === 1 ? "auto_selecting" : "intro"));
  // auto_selecting is a brief loading state used only when there's a
  // single match and there's nothing to compare or choose between.
  // intro | comparing | choose_agency | agency_chosen | describe_project |
  // drafting | reviewing | contact_info | sending | sent
  const [compareData, setCompareData] = useState(null);
  const [selectedAgency, setSelectedAgency] = useState(null);
  const [projectDescription, setProjectDescription] = useState("");
  const [proposalText, setProposalText] = useState("");
  const [contact, setContact] = useState({ businessName: "", contactName: "", email: "", phone: "" });
  const [errorMsg, setErrorMsg] = useState("");
  const [listenError, setListenError] = useState("");
  const [sentInfo, setSentInfo] = useState(null);
  const [sending, setSending] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const stageRef = useRef("intro");
  stageRef.current = stage;
  const hasGreetedRef = useRef(false);

  function handleVoiceResult(alternatives) {
    const stg = stageRef.current;
    if (stg === "intro") {
      for (const t of alternatives) {
        const yn = matchYesNo(t, ["Yes", "No"]);
        if (yn === "Yes") { setListenError(""); handleCompareYes(); return; }
        if (yn === "No") { setListenError(""); handleCompareNo(); return; }
      }
      setListenError(`Heard "${alternatives[0]}" - say yes or no, or tap a button below.`);
    } else if (stg === "choose_agency") {
      const names = matchedAgencies.map((a) => a.name);
      for (const t of alternatives) {
        if (matchWantsMoreAgencies(t)) {
          setListenError("");
          handleWantsMoreAgencies();
          return;
        }
      }
      for (const t of alternatives) {
        const match = matchAgencyName(t, names);
        if (match) {
          const agency = matchedAgencies.find((a) => a.name === match);
          setListenError("");
          handleChooseAgency(agency);
          return;
        }
      }
      setListenError(`Heard "${alternatives[0]}" - say the agency's name, "show me more", or tap one below.`);
    } else if (stg === "agency_chosen") {
      for (const t of alternatives) {
        const yn = matchYesNo(t, ["Yes", "No"]);
        if (yn === "Yes") { setListenError(""); setStage("describe_project"); return; }
      }
    } else if (stg === "describe_project") {
      const raw = alternatives[0];
      const t2 = normalizeText(raw);
      // Catches both contracted ("I'm done" -> "im done" after normalizing)
      // and expanded ("I am done") forms - speech engines commonly produce
      // the expanded form even when the person said the contraction.
      const doneRegex = /\b(?:im|i m|i am)\s+(?:done|finished)\b|\bthat s (?:it|all)\b|\bthats (?:it|all)\b|\bgo ahead\b|\bsubmit\b|\bdraft it\b/;
      const match = t2.match(doneRegex);
      if (match) {
        // Don't discard whatever useful content came before the done-phrase
        // in the same breath - only strip the trailing phrase itself.
        const cutIdx = raw.toLowerCase().search(/i'?\s*m\s+done|i\s+am\s+done|i'?\s*m\s+finished|i\s+am\s+finished|that'?s\s*(?:it|all)|go\s*ahead\b|\bsubmit\b|draft\s*it/);
        const remainder = cutIdx > 0 ? raw.slice(0, cutIdx).trim() : "";
        const finalDescription = remainder
          ? (projectDescription.trim() ? projectDescription.trim() + " " + remainder : remainder)
          : projectDescription.trim();

        setListenError("");
        setProjectDescription(finalDescription);
        if (finalDescription && contact.businessName.trim()) {
          handleSubmitDescription(finalDescription);
        } else if (!contact.businessName.trim()) {
          setListenError("Please also fill in your business name above, then say done again.");
        } else {
          setListenError("Didn't catch a project description yet - try describing it again.");
        }
        return;
      }
      setProjectDescription((prev) => (prev ? prev + " " + raw : raw));
    }
  }

  function silenceMsForStage() {
    return stageRef.current === "describe_project" ? 1800 : 900;
  }

  function isConfidentMatch(alternatives) {
    const stg = stageRef.current;
    if (stg === "choose_agency") {
      return alternatives.some(
        (t) => matchWantsMoreAgencies(t) || matchAgencyName(t, matchedAgencies.map((a) => a.name)) !== null
      );
    }
    if (stg === "intro" || stg === "agency_chosen") {
      return alternatives.some((t) => matchYesNo(t, ["Yes", "No"]) !== null);
    }
    return false;
  }

  const voice = useVoiceInput(handleVoiceResult, silenceMsForStage, isConfidentMatch);

  useEffect(() => {
    if (!ready) return; // wait for the parent's summary speech to finish first
    if (hasGreetedRef.current) return;
    hasGreetedRef.current = true;

    if (matchedAgencies.length === 1) {
      // Nothing to compare or choose between with a single match - select
      // it automatically and go straight to the next real decision point.
      const only = matchedAgencies[0];
      setSelectedAgency(only);
      selectAgency(conversationId, only.id)
        .then(() => {
          setStage("agency_chosen");
          if (voiceEnabled) {
            speak(`I found one matching agency for you - ${only.name}. Would you like to send them a proposal? Just tell me a bit about your project.`);
          }
          if (voice.supported) voice.start();
        })
        .catch(() => {
          setErrorMsg("Could not select the matched agency. Please try again.");
        });
      return () => {
        stopSpeaking();
        voice.stop();
      };
    }

    const n = matchedAgencies.length;
    if (voiceEnabled) {
      speak(`I found ${n} matching agencies for you. Want me to compare them before you choose?`);
    }
    if (voice.supported) voice.start();
    return () => {
      stopSpeaking();
      voice.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  async function handleCompareYes() {
    setStage("comparing");
    try {
      const data = await compareAgencies(matchedAgencies.map((a) => a.id));
      setCompareData(data.agencies || []);
    } catch {
      setErrorMsg("Could not load the comparison - you can still choose below.");
    }
    if (voiceEnabled) speak("Here's the comparison. Which agency would you like to go with?");
    setStage("choose_agency");
  }

  function handleCompareNo() {
    if (voiceEnabled) speak("No problem. Which agency would you like to go with?");
    setStage("choose_agency");
  }

  async function handleChooseAgency(agency) {
    setErrorMsg("");
    setSelectedAgency(agency);
    try {
      await selectAgency(conversationId, agency.id);
    } catch (err) {
      setErrorMsg(err.message || "Could not select that agency. Please try again.");
      return;
    }
    setStage("agency_chosen");
    if (voiceEnabled) {
      speak(`Great, you've selected ${agency.name}. Would you like to send them a proposal? Just tell me a bit about your project.`);
    }
  }

  function handleWantsMoreAgencies() {
    // An AI-drafted proposal can only go to an agency the advisor actually
    // matched (enforced server-side, not just here) - so "none of these"
    // can't pick an arbitrary agency through this flow. Instead of
    // auto-opening a new tab (voice isn't a real user gesture, so browsers
    // would likely block that popup), stop listening and point them to the
    // always-visible link below, which they tap themselves.
    voice.stop();
    if (voiceEnabled) {
      speak("No problem - tap \"browse the full directory\" below to see every agency and contact one directly.");
    }
  }

  async function handleSubmitDescription(descriptionOverride) {
    const desc = (descriptionOverride !== undefined ? descriptionOverride : projectDescription).trim();
    if (!desc || !contact.businessName.trim()) return;
    voice.stop();
    setErrorMsg("");
    setStage("drafting");
    try {
      const data = await draftProposal(conversationId, {
        project_description: desc,
        business_name: contact.businessName.trim(),
        contact_name: contact.contactName.trim() || null,
      });
      setProposalText(data.proposal_text);
      setStage("reviewing");
      if (voiceEnabled) {
        speak("Here's a draft proposal. Take a moment to read it and edit anything you'd like, then tap ready to send when you're done.");
      }
    } catch (err) {
      setErrorMsg(err.message || "Could not draft the proposal. Please try again.");
      setStage("describe_project");
    }
  }

  function handleReadyToSend() {
    setStage("contact_info");
  }

  async function handleRegenerate() {
    setErrorMsg("");
    setRegenerating(true);
    try {
      const data = await draftProposal(conversationId, {
        project_description: projectDescription.trim(),
        business_name: contact.businessName.trim(),
        contact_name: contact.contactName.trim() || null,
      });
      setProposalText(data.proposal_text);
    } catch (err) {
      setErrorMsg(err.message || "Could not regenerate the proposal. Please try again.");
    } finally {
      setRegenerating(false);
    }
  }

  async function submitProposal() {
    if (!contact.businessName.trim() || !contact.email.trim()) {
      setErrorMsg("Please add a business name and email.");
      return;
    }
    setSending(true);
    setErrorMsg("");
    voice.stop();
    try {
      const data = await finalizeProposal(conversationId, {
        business_name: contact.businessName,
        proposal_text: proposalText,
        contact_name: contact.contactName || null,
        contact_email: contact.email,
        phone: contact.phone || null,
      });
      setSentInfo(data);
      setStage("sent");
      if (voiceEnabled) speak("Your proposal has been sent. The agency will be in touch soon.");
    } catch (err) {
      setErrorMsg(err.message || "Could not send the proposal. Please try again.");
    } finally {
      setSending(false);
    }
  }

  function handleFinalize(e) {
    e.preventDefault();
    submitProposal();
  }

  if (stage === "sent" && sentInfo) {
    return (
      <div className="mt-6 bg-cyan/10 ring-1 ring-cyan/30 rounded-xl p-5">
        <p className="text-sm font-semibold text-navy mb-1.5">Proposal sent to {selectedAgency?.name}.</p>
        <p className="text-sm text-slate mb-3">They'll reach out to you directly. A copy of your proposal is available below.</p>
        <a
          href={"http://127.0.0.1:8001" + sentInfo.proposal_pdf_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-block text-sm font-semibold text-white bg-swiss-red hover:bg-swiss-red-hover px-4 py-2.5 rounded-full transition-colors"
        >
          View proposal PDF &#8594;
        </a>
      </div>
    );
  }

  return (
    <div className="mt-6 bg-gray-50 rounded-2xl p-5">
      <div className="flex items-center gap-2 mb-3">
        <span
          className="w-7 h-7 rounded-lg flex items-center justify-center text-white text-xs shrink-0"
          style={{ background: "linear-gradient(135deg, #8B5CF6, #36BFFA)" }}
        >
          &#10024;
        </span>
        <p className="text-sm font-bold text-navy">Ready to take the next step?</p>
        {voice.listening ? (
          <span className="flex items-center gap-1.5 ml-1 text-[11px] font-semibold text-swiss-red">
            <span className="w-2 h-2 rounded-full bg-swiss-red animate-pulse"></span>
            Listening...
          </span>
        ) : null}
      </div>

      {errorMsg ? <p className="text-swiss-red text-xs mb-3">{errorMsg}</p> : null}
      {listenError ? <p className="text-gold text-xs mb-3">{listenError}</p> : null}

      {stage === "auto_selecting" ? (
        <p className="text-sm text-slate">Finding your match...</p>
      ) : stage === "intro" ? (
        <div>
          <p className="text-sm text-slate mb-3">Want me to compare your matched agencies before you choose?</p>
          {voice.supported ? (
            <button
              type="button"
              onClick={voice.start}
              className={
                "flex items-center gap-2 text-xs font-semibold mb-3 px-3 py-2 rounded-full transition-all duration-200 " +
                (voice.listening
                  ? "bg-swiss-red text-white animate-pulse"
                  : "bg-white text-navy ring-1 ring-gray-200 hover:ring-swiss-red")
              }
            >
              <svg viewBox="0 0 24 24" fill="none" className="w-3.5 h-3.5">
                <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
                <path d="M5.5 11.5C5.5 15.09 8.41 18 12 18C15.59 18 18.5 15.09 18.5 11.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
              {voice.listening ? "Listening..." : "Or just say yes or no"}
            </button>
          ) : null}
          <div className="flex gap-2">
            <button onClick={handleCompareYes} className="text-sm font-semibold text-white bg-swiss-red px-4 py-2.5 rounded-full transition-all hover:brightness-110">
              Yes, compare them
            </button>
            <button onClick={handleCompareNo} className="text-sm font-semibold text-navy bg-white ring-1 ring-gray-200 px-4 py-2.5 rounded-full transition-colors hover:ring-navy">
              No, I'll choose
            </button>
          </div>
        </div>
      ) : stage === "comparing" ? (
        <p className="text-sm text-slate">Loading comparison...</p>
      ) : stage === "choose_agency" ? (
        <div>
          {compareData && compareData.length > 0 ? (
            <div className="grid sm:grid-cols-2 gap-3 mb-4">
              {compareData.map((a) => (
                <div key={a.id} className="bg-white rounded-xl ring-1 ring-gray-200 p-4">
                  <p className="text-sm font-bold text-navy mb-0.5">{a.name}</p>
                  <p className="text-xs text-slate mb-3">{a.city}, {a.canton}</p>

                  <div className="space-y-1.5 mb-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate">Rating</span>
                      <span className="font-semibold text-navy">
                        {a.review_count > 0 ? `${a.average_rating}/5 (${a.review_count})` : "New - no reviews yet"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate">Monthly retainer</span>
                      <span className="font-semibold text-navy">
                        {a.pricing_min && a.pricing_max ? `CHF ${a.pricing_min}-${a.pricing_max}/mo` : "Not listed"}
                      </span>
                    </div>
                    {a.response_time_hours ? (
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate">Typical response</span>
                        <span className="font-semibold text-navy">Within {a.response_time_hours}h</span>
                      </div>
                    ) : null}
                    {a.min_project_size ? (
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate">Minimum project</span>
                        <span className="font-semibold text-navy">CHF {a.min_project_size}+</span>
                      </div>
                    ) : null}
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate">Contract terms</span>
                      <span className="font-semibold text-navy">{a.no_lock_in ? "No lock-in" : "Standard contract"}</span>
                    </div>
                    {a.availability ? (
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate">Availability</span>
                        <span className="font-semibold text-navy capitalize">{a.availability}</span>
                      </div>
                    ) : null}
                  </div>

                  {a.description ? (
                    <p className="text-xs text-slate leading-relaxed mb-3 line-clamp-3">{a.description}</p>
                  ) : null}

                  {a.services && a.services.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                      {a.services.slice(0, 4).map((s) => (
                        <span key={s.id} className="text-[10px] font-semibold text-navy bg-gray-100 px-2 py-1 rounded-full">
                          {s.name}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}
          <p className="text-sm text-slate mb-2.5">Which agency would you like to go with?</p>
          {voice.supported ? (
            <button
              type="button"
              onClick={voice.start}
              className={
                "flex items-center gap-2 text-xs font-semibold mb-3 px-3 py-2 rounded-full transition-all duration-200 " +
                (voice.listening
                  ? "bg-swiss-red text-white animate-pulse"
                  : "bg-white text-navy ring-1 ring-gray-200 hover:ring-swiss-red")
              }
            >
              <svg viewBox="0 0 24 24" fill="none" className="w-3.5 h-3.5">
                <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
                <path d="M5.5 11.5C5.5 15.09 8.41 18 12 18C15.59 18 18.5 15.09 18.5 11.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
              {voice.listening ? "Listening..." : "Or just say the agency's name"}
            </button>
          ) : null}
          <div className="space-y-2">
            {matchedAgencies.map((a) => (
              <button
                key={a.id}
                onClick={() => handleChooseAgency(a)}
                className="w-full text-left bg-white hover:ring-navy ring-1 ring-gray-200 rounded-xl px-4 py-3 transition-colors duration-200"
              >
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-semibold text-navy">{a.name}</span>
                  {a.match_score > 0 ? (
                    <span className={"text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 " + matchScoreBadgeClass(a.match_score)}>
                      {a.match_score}% match
                    </span>
                  ) : null}
                </div>
                {a.match_explanation ? (
                  <p className="text-[11px] text-slate mt-0.5">{a.match_explanation}</p>
                ) : null}
              </button>
            ))}
          </div>
          <p className="text-xs text-slate mt-3">
            None of these quite right? An AI-drafted proposal can only go to a matched agency, but you can{" "}
            <a
              href="/agencies"
              target="_blank"
              rel="noopener noreferrer"
              className="text-swiss-red font-semibold hover:underline"
            >
              browse the full directory
            </a>{" "}
            and contact any agency directly instead - or just say "show me more agencies".
          </p>
        </div>
      ) : stage === "agency_chosen" ? (
        <div>
          <p className="text-sm text-slate mb-3">
            You've selected <span className="font-semibold text-navy">{selectedAgency?.name}</span>.{" "}
            <a
              href={"/agencies/" + selectedAgency?.id}
              target="_blank"
              rel="noopener noreferrer"
              className="text-swiss-red font-semibold hover:underline"
            >
              View profile &#8594;
            </a>
          </p>
          <p className="text-sm text-slate mb-3">Ready to send them a proposal? I can help you write it.</p>
          {voice.supported ? (
            <button
              type="button"
              onClick={voice.start}
              className={
                "flex items-center gap-2 text-xs font-semibold mb-3 px-3 py-2 rounded-full transition-all duration-200 " +
                (voice.listening
                  ? "bg-swiss-red text-white animate-pulse"
                  : "bg-white text-navy ring-1 ring-gray-200 hover:ring-swiss-red")
              }
            >
              <svg viewBox="0 0 24 24" fill="none" className="w-3.5 h-3.5">
                <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
                <path d="M5.5 11.5C5.5 15.09 8.41 18 12 18C15.59 18 18.5 15.09 18.5 11.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
              {voice.listening ? "Listening..." : "Or just say yes"}
            </button>
          ) : null}
          <button
            onClick={() => setStage("describe_project")}
            className="text-sm font-semibold text-white bg-swiss-red px-4 py-2.5 rounded-full transition-all hover:brightness-110"
          >
            Yes, let's write it
          </button>
        </div>
      ) : stage === "describe_project" ? (
        <div>
          <p className="text-sm text-slate mb-2">Tell me a bit about your project in a sentence or two.</p>
          <div className="relative mb-3">
            <textarea
              value={projectDescription}
              onChange={(e) => setProjectDescription(e.target.value)}
              rows={3}
              autoFocus
              placeholder="e.g. We run a dental clinic in Geneva and almost nobody finds us on Google..."
              className="w-full rounded-xl border-2 border-gray-200 pl-3.5 pr-14 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-gold bg-white"
            />
            {voice.supported ? (
              <button
                type="button"
                onClick={voice.start}
                title={voice.listening ? "Listening..." : "Speak your answer"}
                className={
                  "absolute right-2 top-2 w-9 h-9 rounded-full flex items-center justify-center transition-all duration-200 text-white shadow-md " +
                  (voice.listening
                    ? "bg-swiss-red-hover ring-4 ring-swiss-red/30 animate-pulse"
                    : "bg-swiss-red hover:bg-swiss-red-hover hover:scale-105")
                }
              >
                <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4">
                  <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
                  <path d="M5.5 11.5C5.5 15.09 8.41 18 12 18C15.59 18 18.5 15.09 18.5 11.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                  <path d="M12 18V21M9 21H15" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
              </button>
            ) : null}
          </div>
          {voice.supported ? (
            <p className="text-[11px] text-slate mb-2">Keep talking to add more - or say "I'm done" once you've finished.</p>
          ) : null}
          <p className="text-xs text-slate mb-2">So the agency knows who's asking:</p>
          <div className="grid sm:grid-cols-2 gap-2.5 mb-3">
            <input
              placeholder="Your name (optional)"
              value={contact.contactName}
              onChange={(e) => setContact({ ...contact, contactName: e.target.value })}
              className="rounded-lg border-2 border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gold bg-white"
            />
            <input
              placeholder="Business name"
              value={contact.businessName}
              onChange={(e) => setContact({ ...contact, businessName: e.target.value })}
              className="rounded-lg border-2 border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gold bg-white"
            />
          </div>
          <button
            disabled={!projectDescription.trim() || !contact.businessName.trim()}
            onClick={() => handleSubmitDescription()}
            className="text-sm font-semibold text-white bg-swiss-red px-4 py-2.5 rounded-full transition-all hover:brightness-110 disabled:opacity-40"
          >
            Draft my proposal
          </button>
        </div>
      ) : stage === "drafting" ? (
        <p className="text-sm text-slate">Drafting your proposal...</p>
      ) : stage === "reviewing" ? (
        <div>
          <p className="text-sm text-slate mb-2">Here's your draft - edit anything before sending.</p>
          <textarea
            value={proposalText}
            onChange={(e) => setProposalText(e.target.value)}
            rows={9}
            disabled={regenerating}
            className="w-full rounded-xl border-2 border-gray-200 px-3.5 py-2.5 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-gold mb-3 bg-white disabled:opacity-60"
          />
          <div className="flex gap-2">
            <button
              onClick={handleReadyToSend}
              disabled={regenerating}
              className="text-sm font-semibold text-white bg-swiss-red px-4 py-2.5 rounded-full transition-all hover:brightness-110 disabled:opacity-40"
            >
              Ready to send
            </button>
            <button
              onClick={handleRegenerate}
              disabled={regenerating}
              className="text-sm font-semibold text-navy bg-white ring-1 ring-gray-200 px-4 py-2.5 rounded-full transition-colors hover:ring-navy disabled:opacity-40"
            >
              {regenerating ? "Regenerating..." : "Regenerate"}
            </button>
          </div>
        </div>
      ) : stage === "contact_info" ? (
        <form onSubmit={handleFinalize}>
          <p className="text-sm text-slate mb-1">
            Sending as <span className="font-semibold text-navy">{contact.contactName || contact.businessName}</span>
            {contact.contactName ? <span className="text-slate"> ({contact.businessName})</span> : null}.
          </p>
          <p className="text-sm text-slate mb-3">Just need an email so {selectedAgency?.name} can reach you.</p>
          <div className="grid sm:grid-cols-2 gap-3 mb-3">
            <input
              placeholder="you@company.com"
              value={contact.email}
              onChange={(e) => setContact({ ...contact, email: e.target.value })}
              className="rounded-lg border-2 border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gold bg-white"
            />
            <input
              placeholder="Phone (optional)"
              value={contact.phone}
              onChange={(e) => setContact({ ...contact, phone: e.target.value })}
              className="rounded-lg border-2 border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gold bg-white"
            />
          </div>
          <button
            type="submit"
            disabled={sending}
            className="w-full bg-swiss-red hover:bg-swiss-red-hover text-white font-semibold py-3 rounded-full transition disabled:opacity-50"
          >
            {sending ? "Sending..." : "Send proposal"}
          </button>
        </form>
      ) : null}
    </div>
  );
}

function ResultsPanel({ result, answers, conversationId, voiceEnabled, proposalFlowReady }) {
  const [selectedAgencyIds, setSelectedAgencyIds] = useState(
    result.matched_agencies.slice(0, MAX_AGENCIES_PER_REQUEST).map((a) => a.id)
  );
  const [contact, setContact] = useState({ contactName: "", businessName: "", email: "", phone: "", website: "" });
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [sent, setSent] = useState(false);
  const clientAuth = getClientAuthState();

  function toggleAgency(id) {
    setSelectedAgencyIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= MAX_AGENCIES_PER_REQUEST) return prev; // cap reached - ignore further picks
      return [...prev, id];
    });
  }

  async function handleSendRequest(e) {
    e.preventDefault();
    if (!clientAuth.isLoggedIn) {
      setSendError("Please log in so you can manage contact sharing with each agency afterward.");
      return;
    }
    if (!contact.contactName.trim() || !contact.businessName.trim() || !contact.email.trim()) {
      setSendError("Please add your name, company name, and email.");
      return;
    }
    if (selectedAgencyIds.length === 0) {
      setSendError("Select at least one agency to contact.");
      return;
    }
    setSending(true);
    setSendError("");
    try {
      await createMultiAgencyLead(clientAuth.token, {
        contact_name: contact.contactName,
        business_name: contact.businessName,
        contact_email: contact.email,
        phone: contact.phone || null,
        company_website: contact.website || null,
        matched_category: result.recommended_category,
        budget_range: answers.budget_range || null,
        timeline: answers.goal_speed || null,
        quiz_answers_summary: result.project_brief,
        agencies: selectedAgencyIds.map((id) => {
          const match = result.matched_agencies.find((a) => a.id === id);
          return {
            agency_id: id,
            match_score: match?.match_score || null,
            match_explanation: match?.match_explanation || null,
          };
        }),
      });
      setSent(true);
    } catch (err) {
      setSendError(err.message || "Could not send your request. Please try again.");
    } finally {
      setSending(false);
    }
  }

  const categoryColor = getCategoryColor(result.recommended_category);

  return (
    <div className="p-6">
      <div className="flex items-center gap-4 mb-6">
        <div className="w-16 h-16 rounded-full flex items-center justify-center text-white text-xl font-bold shrink-0 shadow-md"
          style={{ background: "linear-gradient(135deg, #8B5CF6, #36BFFA)" }}>
          {result.marketing_score}
        </div>
        <div>
          <p className="text-xs font-bold text-slate uppercase tracking-widest">Marketing score</p>
          <p className="text-sm text-slate">A quick directional estimate, not a precise measurement.</p>
        </div>
      </div>

      <div className="mb-6">
        <p className="text-xs font-bold text-navy uppercase tracking-widest mb-2">Recommended focus</p>
        <span
          className="inline-block text-sm font-semibold px-3 py-1.5 rounded-full"
          style={{ color: categoryColor, backgroundColor: categoryColor + "1A" }}
        >
          {result.recommended_category}
        </span>
      </div>

      <div className="grid sm:grid-cols-2 gap-5 mb-6">
        <div>
          <p className="text-xs font-bold text-cyan uppercase tracking-widest mb-2">Quick wins</p>
          <ul className="space-y-1.5">
            {result.quick_wins.map((w, i) => (
              <li key={i} className="text-sm text-slate leading-relaxed">&#8226; {w}</li>
            ))}
          </ul>
        </div>
        <div>
          <p className="text-xs font-bold text-swiss-red uppercase tracking-widest mb-2">Worth knowing</p>
          <ul className="space-y-1.5">
            {result.risks.map((r, i) => (
              <li key={i} className="text-sm text-slate leading-relaxed">&#8226; {r}</li>
            ))}
          </ul>
        </div>
      </div>

      <div className="bg-gray-50 rounded-xl p-4 mb-6">
        <p className="text-xs font-bold text-navy uppercase tracking-widest mb-1.5">Budget guidance</p>
        <p className="text-sm text-slate leading-relaxed">{result.budget_guidance}</p>
      </div>

      <div className="mb-6">
        <p className="text-xs font-bold text-navy uppercase tracking-widest mb-1">Matched agencies</p>
        {result.matched_agencies.length > 0 ? (
          <p className="text-xs text-slate mb-3">
            Select up to {MAX_AGENCIES_PER_REQUEST} agencies to contact at once ({selectedAgencyIds.length}/{MAX_AGENCIES_PER_REQUEST} selected).
          </p>
        ) : null}
        {result.matched_agencies.length === 0 ? (
          <div className="text-center py-2">
            <p className="text-sm text-slate mb-3">No agencies currently match this category and canton.</p>
            <Link
              to={"/agencies?service=" + encodeURIComponent(result.recommended_category)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block text-sm font-semibold text-white bg-swiss-red px-5 py-2.5 rounded-full transition-all hover:brightness-110"
            >
              Browse all agencies &#8594;
            </Link>
          </div>
        ) : (
          <div className="space-y-2">
            {result.matched_agencies.map((agency) => {
              const isSelected = selectedAgencyIds.includes(agency.id);
              const capReached = !isSelected && selectedAgencyIds.length >= MAX_AGENCIES_PER_REQUEST;
              return (
              <div
                key={agency.id}
                className={"flex items-center gap-3 bg-white ring-1 ring-gray-200 rounded-xl p-3" + (capReached ? " opacity-50" : "")}
              >
                <input
                  type="checkbox"
                  checked={isSelected}
                  disabled={capReached}
                  onChange={() => toggleAgency(agency.id)}
                  className="accent-swiss-red shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-semibold text-navy">{agency.name}</p>
                    {agency.match_score > 0 ? (
                      <span className={"text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 " + matchScoreBadgeClass(agency.match_score)}>
                        {agency.match_score}% match
                      </span>
                    ) : null}
                  </div>
                  <p className="text-xs text-slate">
                    {agency.city}, {agency.canton}
                    {agency.review_count > 0 ? ` - ${agency.average_rating}/5 (${agency.review_count})` : " - New"}
                  </p>
                  {agency.match_explanation ? (
                    <p className="text-[11px] text-slate/70 mt-0.5">{agency.match_explanation}</p>
                  ) : null}
                  <MatchEvidenceToggle evidence={agency.match_evidence} />
                </div>
                <a
                  href={"/agencies/" + agency.id}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-navy hover:text-swiss-red underline shrink-0"
                >
                  View profile
                </a>
              </div>
              );
            })}
          </div>
        )}

        {selectedAgencyIds.length >= 2 ? (
          <a
            href={"/compare?ids=" + selectedAgencyIds.join(",")}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block mt-3 text-sm font-semibold text-navy bg-gray-100 hover:bg-gray-200 px-4 py-2 rounded-full transition-colors"
          >
            Compare {selectedAgencyIds.length} selected agencies &#8594;
          </a>
        ) : null}
      </div>

      {result.matched_agencies.length > 0 ? (
        <ProposalFlow
          conversationId={conversationId}
          matchedAgencies={result.matched_agencies}
          voiceEnabled={voiceEnabled}
          ready={proposalFlowReady}
        />
      ) : null}

      <div className="border-t border-gray-100 pt-5 mt-6">
      <p className="text-xs font-bold text-slate uppercase tracking-widest mb-3">Prefer to contact several agencies yourself instead?</p>

      {sent ? (
        <div className="bg-cyan/10 text-cyan text-sm font-medium rounded-xl px-4 py-3">
          Your request was sent to {selectedAgencyIds.length} agenc{selectedAgencyIds.length === 1 ? "y" : "ies"}. They can see your contact info and will reach out directly.
        </div>
      ) : !clientAuth.isLoggedIn ? (
        <div className="bg-gray-50 ring-1 ring-gray-200 rounded-xl p-5">
          <p className="text-sm text-navy font-semibold mb-1">Log in to contact multiple agencies at once</p>
          <p className="text-sm text-slate mb-4">
            An account lets you track every request you've sent from one place - see{" "}
            <Link to="/my-requests" className="font-semibold underline">My requests</Link> anytime.
          </p>
          <div className="flex gap-2">
            <Link
              to="/client-login"
              className="text-sm font-semibold text-white bg-swiss-red px-4 py-2.5 rounded-full transition-all hover:brightness-110"
            >
              Log in
            </Link>
            <Link
              to="/client-signup"
              className="text-sm font-semibold text-navy bg-white ring-1 ring-gray-200 px-4 py-2.5 rounded-full transition-colors hover:ring-navy"
            >
              Create an account
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSendRequest}>
          <p className="text-xs font-bold text-navy uppercase tracking-widest mb-3">Send this to the selected agencies</p>
          <div className="grid sm:grid-cols-2 gap-3 mb-3">
            <input
              placeholder="Your name"
              value={contact.contactName}
              onChange={(e) => setContact({ ...contact, contactName: e.target.value })}
              className="rounded-lg border-2 border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gold"
            />
            <input
              placeholder="Company name"
              value={contact.businessName}
              onChange={(e) => setContact({ ...contact, businessName: e.target.value })}
              className="rounded-lg border-2 border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gold"
            />
            <input
              placeholder="you@company.com"
              value={contact.email}
              onChange={(e) => setContact({ ...contact, email: e.target.value })}
              className="rounded-lg border-2 border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gold"
            />
            <input
              placeholder="Phone (optional)"
              value={contact.phone}
              onChange={(e) => setContact({ ...contact, phone: e.target.value })}
              className="rounded-lg border-2 border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gold"
            />
          </div>
          {sendError ? <p className="text-swiss-red text-xs mb-3">{sendError}</p> : null}
          <button
            type="submit"
            disabled={sending}
            className="w-full bg-swiss-red hover:bg-swiss-red-hover text-white font-semibold py-3 rounded-full transition disabled:opacity-50"
          >
            {sending ? "Sending..." : "Send my request"}
          </button>
        </form>
      )}
      </div>

      <Link to="/ai-advisor" onClick={() => window.location.reload()} className="block text-center text-sm text-slate mt-5 hover:underline">
        Start over
      </Link>
    </div>
  );
}

export default AIAdvisor;