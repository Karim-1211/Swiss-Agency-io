import { useEffect, useRef, useState } from "react";
import { extractProjectFromText, extractProjectFromFile, transcribeAudio } from "./api";
import { useAudioRecorder } from "./useAudioRecorder";
import { speak, stopSpeaking } from "./speech";
import { matchAffirmation, matchRejection, matchCanton, matchBudget, matchMulti, CANTON_OPTIONS, BUDGET_RANGES } from "./voiceMatch";

// Deliberately different from the AI Advisor's questions - the Advisor
// diagnoses a marketing problem for someone who isn't sure what they
// need; this asks specifically what's needed to write a professional
// project brief for someone who already knows they want to post one.
const STEPS = [
  { key: "challenge", type: "text", question: "Tell me about your business and what you need help with." },
  { key: "goals", type: "text", question: "What's your main goal for this project? What would success look like?" },
  { key: "business_type", type: "text", question: "What kind of business is this - for example a restaurant, an online shop, a law firm?" },
  { key: "deliverables_text", type: "text", question: "What specific things should the agency deliver? For example a chatbot, a new website, weekly ad campaigns." },
  { key: "budget_range", type: "budget", question: "What's your monthly budget for this project?" },
  { key: "timeline", type: "text", question: "What's your timeline - when would you like to start, and how soon do you need results?" },
  { key: "canton", type: "canton", question: "Which Swiss canton are you in, or does it not matter?" },
  { key: "languages", type: "multi", question: "Which languages should the agency be able to work in?", options: ["German", "French", "Italian", "English"] },
];

// Deliverables comes right after challenge/goals, where the person has
// often already mentioned the actual thing they want (e.g. "a chatbot")
// while describing the problem - asking the exact same thing again reads
// as not having listened. This doesn't try to silently skip the question
// (too easy to get wrong and lose a real answer) - it reframes it as
// building on what's already been said, with an easy way to say "that's
// already covered" rather than repeating themselves.
function getQuestionText(step, currentAnswers) {
  if (step.key === "deliverables_text" && currentAnswers.challenge) {
    return "Beyond what you've already told me, is there anything specific you'd like the agency to deliver - a particular tool, feature, or format? If what you said already covers it, just say \"that covers it.\"";
  }
  return step.question;
}

function matchAnswer(transcript, step) {
  if (step.type === "text") return { rawValue: transcript.trim(), displayValue: transcript.trim() };
  if (step.type === "canton") {
    const m = matchCanton(transcript);
    return m ? { rawValue: m.value, displayValue: m.label } : null;
  }
  if (step.type === "multi") {
    const m = matchMulti(transcript, step.options);
    return m ? { rawValue: m.join(","), displayValue: m.join(", ") } : null;
  }
  if (step.type === "budget") {
    const m = matchBudget(transcript);
    return BUDGET_RANGES.includes(m) ? { rawValue: m, displayValue: m } : null;
  }
  return null;
}

function Bubble({ role, children }) {
  if (role === "advisor") {
    return (
      <div className="flex gap-2.5 mb-3.5">
        <div className="w-7 h-7 rounded-full flex items-center justify-center text-white text-xs shrink-0 shadow-sm" style={{ background: "linear-gradient(135deg, #8B5CF6, #36BFFA)" }}>
          &#10024;
        </div>
        <div className="bg-white rounded-2xl rounded-tl-sm shadow-sm ring-1 ring-black/5 px-4 py-2.5 max-w-[85%] text-sm text-navy">{children}</div>
      </div>
    );
  }
  return (
    <div className="flex justify-end mb-3.5">
      <div className="bg-swiss-red text-white rounded-2xl rounded-tr-sm px-4 py-2.5 max-w-[85%] text-sm">{children}</div>
    </div>
  );
}

export default function GuidedProjectBuilder({ onComplete, onError }) {
  const [messages, setMessages] = useState([]);
  const [stepIndex, setStepIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [pendingConfirm, setPendingConfirm] = useState(null); // free-text answer awaiting yes/no
  const [manualInput, setManualInput] = useState("");
  const [listenError, setListenError] = useState("");
  const [finishing, setFinishing] = useState(false);
  // The last "step" isn't a normal question - it asks whether there's a
  // file to attach, and only shows the upload zone if the answer is yes.
  const [askingFile, setAskingFile] = useState(false);
  const [showFileUpload, setShowFileUpload] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  // For a "multi" step (languages), clicking one option must NOT
  // immediately commit and jump to the next question - that was the bug
  // where picking a second or third language silently did nothing,
  // because the first click had already advanced the conversation past
  // it. Buttons now toggle a selection, committed only once via Continue.
  const [selectedMulti, setSelectedMulti] = useState([]);
  const scrollRef = useRef(null);
  const hasStartedRef = useRef(false);
  const stepIndexRef = useRef(0);
  stepIndexRef.current = stepIndex;
  const pendingConfirmRef = useRef(null);
  pendingConfirmRef.current = pendingConfirm;
  const askingFileRef = useRef(false);
  askingFileRef.current = askingFile;
  const retryCountRef = useRef(0);
  const answersRef = useRef({});
  answersRef.current = answers;
  // Lowered from 4 - after a couple of misheard attempts, pointing at
  // the text box sooner is more helpful than continuing to retry a
  // recognition that's already shown itself to be struggling.
  const MAX_AUTO_RETRIES = 2;

  const recorder = useAudioRecorder(transcribeAudio);
  const currentStep = STEPS[stepIndex];

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (hasStartedRef.current) return;
    hasStartedRef.current = true;
    setMessages([{ role: "advisor", content: STEPS[0].question }]);
    speakThenListen(STEPS[0].question, STEPS[0]);
    return () => {
      stopSpeaking();
      recorder.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function speakThenListen(text, step) {
    speak(text, () => startRecordingForStep(step));
  }

  function startRecordingForStep(step) {
    setListenError("");
    const isFreeText = step.type === "text" && pendingConfirmRef.current === null;
    const silenceMs = isFreeText ? 3000 : undefined;
    const maxRecordMs = isFreeText ? 120000 : undefined;
    recorder.start(handleRecordingResult, (msg) => setListenError(msg), silenceMs, maxRecordMs);
  }

  function retryOrGiveUp(step) {
    retryCountRef.current += 1;
    if (retryCountRef.current <= MAX_AUTO_RETRIES) {
      setTimeout(() => startRecordingForStep(step), 500);
    } else {
      setListenError("Still having trouble catching that - please type your answer below.");
    }
  }

  function handleRecordingResult(data) {
    if (askingFileRef.current) {
      handleFileQuestionVoice(data);
      return;
    }
    const step = STEPS[stepIndexRef.current];
    const transcript = (data.transcript || "").trim();
    if (!transcript) {
      setListenError("Didn't catch any audio - please try again.");
      retryOrGiveUp(step);
      return;
    }

    if (pendingConfirmRef.current !== null) {
      if (matchAffirmation(transcript)) {
        commitAnswer(step, pendingConfirmRef.current, pendingConfirmRef.current);
        setPendingConfirm(null);
        return;
      }
      if (matchRejection(transcript)) {
        setPendingConfirm(null);
        setListenError("No problem - please say your answer again.");
        setTimeout(() => startRecordingForStep(step), 400);
        return;
      }
      // Unclear response - never silently overwrite what's pending with a
      // possible mishearing of "yes". Ask again, keep the original intact.
      setListenError('Please say "yes" or "no" to confirm.');
      setTimeout(() => startRecordingForStep(step), 400);
      return;
    }

    if (step.type === "text") {
      setPendingConfirm(transcript);
      setListenError("");
      setTimeout(() => startRecordingForStep(step), 400);
      return;
    }

    const match = matchAnswer(transcript, step);
    if (!match) {
      setListenError(`Heard "${transcript}" - didn't quite catch a valid answer. Try again, or type it below.`);
      retryOrGiveUp(step);
      return;
    }
    setListenError("");
    commitAnswer(step, match.rawValue, match.displayValue);
  }

  // The file question is answered with a plain yes/no, not the
  // free-text-confirm or constrained-option matching every real step
  // uses - kept separate so a mis-heard "yes" can't accidentally get
  // treated as a project answer.
  function handleFileQuestionVoice(data) {
    const transcript = (data.transcript || "").trim();
    if (!transcript) {
      setListenError("Didn't catch that - please try again or use the buttons below.");
      return;
    }
    if (matchAffirmation(transcript)) {
      setMessages((prev) => [...prev, { role: "user", content: "Yes" }]);
      setShowFileUpload(true);
      setListenError("");
      return;
    }
    if (matchRejection(transcript)) {
      setMessages((prev) => [...prev, { role: "user", content: "No" }]);
      finishAndBuild(answersRef.current, null);
      return;
    }
    setListenError('Please say "yes" or "no", or use the buttons below.');
    setTimeout(() => recorder.start(handleRecordingResult, (msg) => setListenError(msg)), 400);
  }

  function commitAnswer(step, rawValue, displayValue) {
    retryCountRef.current = 0;
    setSelectedMulti([]);
    const updatedAnswers = { ...answersRef.current, [step.key]: rawValue };
    setAnswers(updatedAnswers);
    setMessages((prev) => [...prev, { role: "user", content: displayValue }]);
    setManualInput("");
    const nextIndex = stepIndexRef.current + 1;
    if (nextIndex >= STEPS.length) {
      askAboutFile(updatedAnswers);
      return;
    }
    setStepIndex(nextIndex);
    setTimeout(() => {
      const nextStep = STEPS[nextIndex];
      const questionText = getQuestionText(nextStep, updatedAnswers);
      setMessages((prev) => [...prev, { role: "advisor", content: questionText }]);
      speakThenListen(questionText, nextStep);
    }, 350);
  }

  // Toggles one option in/out of the current multi-select (languages) -
  // does NOT commit anything yet, unlike a budget/canton button. Picking
  // a second or third option after the first no longer does nothing,
  // which is exactly the bug this replaces.
  function handleMultiToggle(opt) {
    setSelectedMulti((prev) => (prev.includes(opt) ? prev.filter((o) => o !== opt) : [...prev, opt]));
  }

  function handleMultiContinue() {
    if (selectedMulti.length === 0) return;
    if (recorder.state !== "idle") recorder.cancel();
    commitAnswer(currentStep, selectedMulti.join(","), selectedMulti.join(", "));
  }

  function askAboutFile(finalAnswers) {
    answersRef.current = finalAnswers;
    setAnswers(finalAnswers);
    setAskingFile(true);
    const question = "Last thing - do you have a document, image, or PDF that could help describe your project? You can say yes or no, or use the buttons below.";
    setTimeout(() => {
      setMessages((prev) => [...prev, { role: "advisor", content: question }]);
      speak(question, () => recorder.start(handleRecordingResult, (msg) => setListenError(msg)));
    }, 350);
  }

  function handleFileButtonYes() {
    if (recorder.state !== "idle") recorder.cancel();
    stopSpeaking();
    setMessages((prev) => [...prev, { role: "user", content: "Yes" }]);
    setShowFileUpload(true);
  }

  function handleFileButtonNo() {
    if (recorder.state !== "idle") recorder.cancel();
    stopSpeaking();
    setMessages((prev) => [...prev, { role: "user", content: "No" }]);
    finishAndBuild(answersRef.current, null);
  }

  function handleFileSelected(file) {
    if (!file) return;
    setMessages((prev) => [...prev, { role: "user", content: `Attached: ${file.name}` }]);
    finishAndBuild(answersRef.current, file);
  }

  function handleManualSubmit(e) {
    e.preventDefault();
    if (!manualInput.trim()) return;
    if (recorder.state !== "idle") recorder.cancel();
    if (askingFile) {
      // Typing anything here is treated the same as a spoken yes/no would
      // be - matched against the same affirmation/rejection signals.
      const val = manualInput.trim();
      if (matchAffirmation(val)) handleFileButtonYes();
      else if (matchRejection(val)) handleFileButtonNo();
      else setListenError('Please type "yes" or "no", or use the buttons below.');
      setManualInput("");
      return;
    }
    if (pendingConfirmRef.current !== null) {
      commitAnswer(currentStep, manualInput.trim(), manualInput.trim());
      setPendingConfirm(null);
      return;
    }
    const match = matchAnswer(manualInput.trim(), currentStep);
    if (currentStep.type === "text") {
      commitAnswer(currentStep, manualInput.trim(), manualInput.trim());
    } else if (match) {
      commitAnswer(currentStep, match.rawValue, match.displayValue);
    } else {
      setListenError("Didn't recognize that - please try again or use one of the options below.");
    }
  }

  function handleManualOption(opt) {
    if (recorder.state !== "idle") recorder.cancel();
    commitAnswer(currentStep, opt, opt);
  }

  async function finishAndBuild(finalAnswers, file) {
    setFinishing(true);
    stopSpeaking();
    recorder.cancel();
    try {
      const combinedText = [
        `Business type: ${finalAnswers.business_type || ""}`,
        `Challenge: ${finalAnswers.challenge || ""}`,
        `Goal: ${finalAnswers.goals || ""}`,
        `Deliverables needed: ${finalAnswers.deliverables_text || ""}`,
        `Timeline: ${finalAnswers.timeline || ""}`,
      ].join("\n\n");
      // If a file was attached, the SAME combined answers are sent as
      // context alongside it, so the model reasons over the conversation
      // and the document together in one pass - not two separate,
      // competing extractions. This reuses the exact combine-with-file
      // logic already proven for the upload-only path, just fed from a
      // conversation instead of a typed description.
      const aiResult = file
        ? await extractProjectFromFile(file, combinedText)
        : await extractProjectFromText(combinedText);
      // The AI pass is only trusted for title/category/deliverable-
      // parsing and any extra detail a file adds - genuinely synthesis
      // work it's good at. Everything the person answered directly and
      // precisely (budget bucket, canton, languages, their own exact
      // wording for the challenge/goals) is kept exactly as captured,
      // not silently re-interpreted by a second AI pass.
      onComplete({
        title: aiResult.title || "",
        category: aiResult.category || "",
        business_type: finalAnswers.business_type || "",
        // Unlike budget/canton/languages, challenge genuinely benefits
        // from the AI's polish pass - it was a mistake to discard
        // aiResult.challenge here last round and keep only the raw one-
        // sentence answer, which is exactly why the brief read thin
        // despite the prompt already asking for a real paragraph.
        challenge: aiResult.challenge || finalAnswers.challenge || "",
        // Same reasoning as challenge - goals is a narrative field, not a
        // precise fact like budget/canton, so the AI's polished version
        // (still grounded in what was actually said, never inventing) is
        // the better default.
        goals: aiResult.goals || finalAnswers.goals || "",
        deliverables: aiResult.deliverables && aiResult.deliverables.length > 0 ? aiResult.deliverables : (finalAnswers.deliverables_text ? [finalAnswers.deliverables_text] : []),
        budget_range: finalAnswers.budget_range || "",
        timeline: finalAnswers.timeline || "",
        canton: finalAnswers.canton || "",
        languages: finalAnswers.languages || "",
        additional_notes: aiResult.additional_notes || "",
      }, file ? aiResult.attached_file : null);
    } catch (err) {
      onError(err.message || "Could not finish building your brief. Please try again.");
    }
  }

  if (finishing) {
    return (
      <div className="text-center py-20">
        <div className="w-10 h-10 border-4 border-cyan/20 border-t-cyan rounded-full animate-spin mx-auto mb-4"></div>
        <p className="text-slate font-semibold">Putting your brief together...</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl shadow-[0_20px_45px_-25px_rgba(8,21,37,0.3)] ring-1 ring-black/5 overflow-hidden">
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-100">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-full flex items-center justify-center text-white text-xs shadow-sm" style={{ background: "linear-gradient(135deg, #8B5CF6, #36BFFA)" }}>
            &#10024;
          </div>
          <p className="font-semibold text-navy text-sm">Project Brief Builder</p>
        </div>
        <p className="text-xs font-semibold text-slate">{askingFile ? "Almost done" : `Step ${Math.min(stepIndex + 1, STEPS.length)} of ${STEPS.length}`}</p>
      </div>

      <div ref={scrollRef} className="max-h-96 overflow-y-auto p-5">
        {messages.map((m, i) => <Bubble key={i} role={m.role}>{m.content}</Bubble>)}
      </div>

      <div className="border-t border-gray-100 p-4">
        {askingFile ? (
          showFileUpload ? (
            <label
              onDragOver={(e) => { e.preventDefault(); setIsDraggingFile(true); }}
              onDragLeave={() => setIsDraggingFile(false)}
              onDrop={(e) => { e.preventDefault(); setIsDraggingFile(false); handleFileSelected(e.dataTransfer.files?.[0]); }}
              className={
                "flex flex-col items-center justify-center gap-2 border-2 border-dashed rounded-xl px-6 py-8 cursor-pointer transition-colors " +
                (isDraggingFile ? "border-swiss-red bg-swiss-red/5" : "border-gray-200 hover:border-cyan")
              }
            >
              <input type="file" accept="image/png,image/jpeg,image/webp,application/pdf,.docx" hidden onChange={(e) => handleFileSelected(e.target.files?.[0])} />
              <svg viewBox="0 0 24 24" fill="none" className="w-7 h-7 text-cyan">
                <path d="M12 16V4M12 4L7 9M12 4l5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span className="text-sm font-semibold text-navy">Drop an image, PDF, or Word document</span>
              <span className="text-xs text-slate">Or click to browse</span>
            </label>
          ) : (
            <>
              {recorder.supported ? (
                recorder.state === "recording" ? (
                  <button type="button" onClick={recorder.stop} className="w-full flex items-center gap-3 bg-swiss-red/[0.06] hover:bg-swiss-red/[0.1] ring-1 ring-swiss-red/20 rounded-full px-4 py-2.5 mb-3 transition-colors">
                    <span className="relative flex h-2.5 w-2.5 shrink-0">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-swiss-red opacity-60"></span>
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-swiss-red"></span>
                    </span>
                    <div className="flex-1 h-1.5 bg-swiss-red/15 rounded-full overflow-hidden">
                      <div className="h-full bg-swiss-red rounded-full transition-all duration-100" style={{ width: `${10 + recorder.audioLevel * 90}%` }}></div>
                    </div>
                    <span className="text-xs font-semibold text-swiss-red shrink-0">Listening - say yes or no</span>
                  </button>
                ) : recorder.state === "transcribing" ? (
                  <div className="w-full flex items-center gap-3 bg-gray-50 ring-1 ring-gray-200 rounded-full px-4 py-2.5 mb-3">
                    <svg viewBox="0 0 24 24" fill="none" className="w-3.5 h-3.5 animate-spin text-slate shrink-0"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" strokeDasharray="40" strokeLinecap="round" opacity="0.6" /></svg>
                    <span className="text-xs font-semibold text-slate">Transcribing...</span>
                  </div>
                ) : null
              ) : null}
              {listenError ? <p className="text-xs text-gold mb-2">{listenError}</p> : null}
              <div className="flex gap-2">
                <button type="button" onClick={handleFileButtonYes} className="flex-1 bg-swiss-red hover:bg-swiss-red-hover text-white text-sm font-semibold py-2.5 rounded-full transition-colors">
                  Yes, I have a file
                </button>
                <button type="button" onClick={handleFileButtonNo} className="flex-1 bg-white ring-1 ring-navy/15 hover:bg-navy/[0.04] text-navy text-sm font-semibold py-2.5 rounded-full transition-colors">
                  No, that's everything
                </button>
              </div>
            </>
          )
        ) : pendingConfirm !== null ? (
          <div className="bg-cyan/10 ring-1 ring-cyan/30 rounded-xl p-3.5 mb-3">
            <p className="text-sm text-navy mb-1">Heard: <span className="italic">"{pendingConfirm}"</span></p>
            <p className="text-sm text-navy mb-3">Does that sound right? <span className="text-slate font-normal">(say "yes" or "no")</span></p>
            <div className="flex gap-2">
              <button type="button" onClick={() => { commitAnswer(currentStep, pendingConfirm, pendingConfirm); setPendingConfirm(null); }} className="flex-1 bg-swiss-red hover:bg-swiss-red-hover text-white text-sm font-semibold py-2 rounded-full transition-colors">
                Yes, that's right
              </button>
              <button type="button" onClick={() => setPendingConfirm(null)} className="flex-1 bg-white ring-1 ring-navy/15 hover:bg-navy/[0.04] text-navy text-sm font-semibold py-2 rounded-full transition-colors">
                No, redo it
              </button>
            </div>
          </div>
        ) : (
          <>
            {recorder.supported ? (
              recorder.state === "recording" ? (
                <button type="button" onClick={recorder.stop} className="w-full flex items-center gap-3 bg-swiss-red/[0.06] hover:bg-swiss-red/[0.1] ring-1 ring-swiss-red/20 rounded-full px-4 py-2.5 mb-3 transition-colors">
                  <span className="relative flex h-2.5 w-2.5 shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-swiss-red opacity-60"></span>
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-swiss-red"></span>
                  </span>
                  <div className="flex-1 h-1.5 bg-swiss-red/15 rounded-full overflow-hidden">
                    <div className="h-full bg-swiss-red rounded-full transition-all duration-100" style={{ width: `${10 + recorder.audioLevel * 90}%` }}></div>
                  </div>
                  <span className="text-xs font-semibold text-swiss-red shrink-0">Listening - tap to stop</span>
                </button>
              ) : recorder.state === "transcribing" ? (
                <div className="w-full flex items-center gap-3 bg-gray-50 ring-1 ring-gray-200 rounded-full px-4 py-2.5 mb-3">
                  <svg viewBox="0 0 24 24" fill="none" className="w-3.5 h-3.5 animate-spin text-slate shrink-0"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" strokeDasharray="40" strokeLinecap="round" opacity="0.6" /></svg>
                  <span className="text-xs font-semibold text-slate">Transcribing...</span>
                </div>
              ) : (
                <button type="button" onClick={() => startRecordingForStep(currentStep)} className="flex items-center gap-2 text-xs font-semibold mb-3 px-3 py-2 rounded-full bg-gray-50 text-navy ring-1 ring-gray-200 hover:ring-swiss-red transition-all duration-200">
                  <svg viewBox="0 0 24 24" fill="none" className="w-3.5 h-3.5"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" /><path d="M5.5 11.5C5.5 15.09 8.41 18 12 18C15.59 18 18.5 15.09 18.5 11.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
                  Answer by voice
                </button>
              )
            ) : null}
            {listenError ? <p className="text-xs text-gold mb-2">{listenError}</p> : null}

            <form onSubmit={handleManualSubmit} className="flex gap-2 mb-2">
              <input
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="Or type your answer..."
                className="flex-1 rounded-full border-2 border-gray-200 px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gold"
              />
              <button type="submit" className="bg-navy text-white text-sm font-semibold px-4 rounded-full transition-colors hover:bg-navy/90">Send</button>
            </form>

            {currentStep.type === "budget" ? (
              <div className="flex flex-wrap gap-2">
                {BUDGET_RANGES.map((b) => <button key={b} type="button" onClick={() => handleManualOption(b)} className="text-xs font-semibold text-navy bg-gray-50 hover:bg-navy hover:text-white ring-1 ring-gray-200 px-3 py-1.5 rounded-full transition-colors">{b}</button>)}
              </div>
            ) : null}
            {currentStep.type === "canton" ? (
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => handleManualOption("")} className="text-xs font-semibold text-navy bg-gray-50 hover:bg-navy hover:text-white ring-1 ring-gray-200 px-3 py-1.5 rounded-full transition-colors">Doesn't matter</button>
                <select onChange={(e) => e.target.value && handleManualOption(e.target.value)} defaultValue="" className="text-xs font-semibold text-navy bg-gray-50 ring-1 ring-gray-200 px-3 py-1.5 rounded-full">
                  <option value="" disabled>Pick a canton...</option>
                  {CANTON_OPTIONS.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
                </select>
              </div>
            ) : null}
            {currentStep.type === "multi" ? (
              <div>
                <div className="flex flex-wrap gap-2 mb-2">
                  {currentStep.options.map((opt) => {
                    const isSelected = selectedMulti.includes(opt);
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => handleMultiToggle(opt)}
                        className={
                          "text-xs font-semibold px-3 py-1.5 rounded-full ring-1 transition-colors " +
                          (isSelected ? "bg-navy text-white ring-navy" : "bg-gray-50 text-navy ring-gray-200 hover:ring-navy/40")
                        }
                      >
                        {isSelected ? "\u2713 " : ""}{opt}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setSelectedMulti(currentStep.options)}
                    className="text-xs font-semibold px-3 py-1.5 rounded-full ring-1 ring-gold/40 text-[#7A5E15] bg-gold/10 hover:bg-gold/20 transition-colors"
                  >
                    All languages
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleMultiContinue}
                  disabled={selectedMulti.length === 0}
                  className="w-full bg-swiss-red hover:bg-swiss-red-hover text-white text-sm font-semibold py-2 rounded-full transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {selectedMulti.length === 0 ? "Pick at least one, or say it out loud" : `Continue with ${selectedMulti.join(", ")}`}
                </button>
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}