import { useCallback, useRef, useState } from "react";

// Records ONE complete answer, then uploads it once - rather than trying
// to guess in real time (via partial speech-recognition results and
// silence timers) whether someone has finished talking, which was the
// root cause of the earlier browser-SpeechRecognition bugs. The
// auto-stop here is based on actual microphone volume (Web Audio API),
// not on any speech-recognition guess, so it works the same way in every
// browser that supports getUserMedia - not just Chrome/Edge.

const SILENCE_RMS_THRESHOLD = 15; // 0-127 scale (see monitorLevel) - below this counts as quiet
const SPEECH_SUSTAIN_MS = 150; // how long the level must STAY above threshold before it counts as "the person actually started talking" - a single loud frame (mic click/pop when recording starts, a cough, a chair creak) used to instantly count as speech, which meant a brief silence right after could trigger an auto-stop before anyone had said a word
const MIN_RECORDING_MS = 600; // recording can never auto-stop before this, no matter what the levels look like - covers the natural gap between tapping the button and actually starting to speak. Kept short since SPEECH_SUSTAIN_MS already guards against false starts.
const DEFAULT_SILENCE_STOP_MS = 700; // how long a quiet stretch must persist, AFTER real speech was heard, before auto-stopping - short answers (yes/no/a canton name) shouldn't need to wait long. Callers with longer expected answers (e.g. free-text) can pass a bigger value to start().
const DEFAULT_MAX_RECORD_MS = 45000; // hard safety cap so a stuck mic can't record forever - was a fixed 20s with no way to override, which cut off genuinely long answers (a full spoken project description can easily run 30-90+ seconds) mid-sentence with no warning. Callers describing something longer can pass a bigger value to start().
const RMS_SMOOTHING_FRAMES = 6; // ~100ms rolling window at 60fps - see monitorLevel for why this matters

export function useAudioRecorder(uploadFn) {
  const [state, setState] = useState("idle"); // idle | recording | transcribing
  const [audioLevel, setAudioLevel] = useState(0); // 0-1, drives the waveform animation
  const [supported] = useState(
    typeof navigator !== "undefined" && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && typeof MediaRecorder !== "undefined"
  );

  const mediaStreamRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const chunksRef = useRef([]);
  const rafRef = useRef(null);
  const hasSpokenRef = useRef(false);
  const speechStartRef = useRef(null);
  const silenceStartRef = useRef(null);
  const recordingStartRef = useRef(null);
  const silenceStopMsRef = useRef(DEFAULT_SILENCE_STOP_MS);
  const rmsHistoryRef = useRef([]);
  const maxTimerRef = useRef(null);
  const resultCallbackRef = useRef(null);
  const errorCallbackRef = useRef(null);

  const cleanupStream = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (maxTimerRef.current) clearTimeout(maxTimerRef.current);
    maxTimerRef.current = null;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    analyserRef.current = null;
    recordingStartRef.current = null;
    rmsHistoryRef.current = [];
    setAudioLevel(0);
  }, []);

  const stop = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
  }, []);

  const monitorLevel = useCallback(() => {
    const analyser = analyserRef.current;
    if (!analyser) return;
    const data = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteTimeDomainData(data);
    // RMS distance from the silent midpoint (128) - a simple, reliable
    // volume estimate that doesn't need any speech-specific processing.
    let sumSquares = 0;
    for (let i = 0; i < data.length; i++) {
      const v = data[i] - 128;
      sumSquares += v * v;
    }
    const rawRms = Math.sqrt(sumSquares / data.length);

    // A single analysis frame only covers a few milliseconds of audio -
    // on its own, that's noisy enough to misread a normal consonant gap
    // or a moment of natural pitch variation WITHIN continuous speech as
    // silence, which is exactly what was cutting people off mid-sentence
    // even with a generous stop-delay configured. Smoothing over the last
    // several frames (using the MAX, not the average) fixes this
    // correctly: if the person was clearly speaking anywhere in the last
    // ~100ms, treat this instant as still-speaking too. This is
    // deliberately biased toward "assume still talking" - that costs
    // nothing but a fraction of a second of extra silence at the end of a
    // recording, while the opposite mistake costs someone's actual words.
    rmsHistoryRef.current.push(rawRms);
    if (rmsHistoryRef.current.length > RMS_SMOOTHING_FRAMES) rmsHistoryRef.current.shift();
    const rms = Math.max(...rmsHistoryRef.current);
    setAudioLevel(Math.min(1, rms / 40));

    const now = performance.now();
    const recordingElapsed = recordingStartRef.current ? now - recordingStartRef.current : 0;

    if (rms > SILENCE_RMS_THRESHOLD) {
      // Require the level to STAY up for SPEECH_SUSTAIN_MS before counting
      // it as real speech - a single loud frame (the mic's own startup
      // pop, a click, a cough) no longer instantly arms the silence timer.
      if (speechStartRef.current === null) speechStartRef.current = now;
      else if (!hasSpokenRef.current && now - speechStartRef.current >= SPEECH_SUSTAIN_MS) {
        hasSpokenRef.current = true;
      }
      silenceStartRef.current = null;
    } else {
      speechStartRef.current = null;
      if (hasSpokenRef.current && recordingElapsed >= MIN_RECORDING_MS) {
        if (silenceStartRef.current === null) {
          silenceStartRef.current = now;
        } else if (now - silenceStartRef.current > silenceStopMsRef.current) {
          stop();
          return;
        }
      }
    }
    rafRef.current = requestAnimationFrame(monitorLevel);
  }, [stop]);

  const start = useCallback(
    async (onResult, onError, silenceStopMs, maxRecordMs) => {
      if (state !== "idle") return;
      resultCallbackRef.current = onResult;
      errorCallbackRef.current = onError;
      silenceStopMsRef.current = silenceStopMs || DEFAULT_SILENCE_STOP_MS;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;

        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        const audioContext = new AudioContextClass();
        audioContextRef.current = audioContext;
        const source = audioContext.createMediaStreamSource(stream);
        const analyser = audioContext.createAnalyser();
        analyser.fftSize = 2048; // was 512 - a bigger analysis window per
        // frame means each reading reflects ~40ms of real audio instead
        // of ~5ms, which is far less prone to landing on a brief natural
        // dip within continuous speech and misreading it as silence.
        source.connect(analyser);
        analyserRef.current = analyser;

        hasSpokenRef.current = false;
        speechStartRef.current = null;
        silenceStartRef.current = null;
        recordingStartRef.current = performance.now();
        rmsHistoryRef.current = [];

        const mimeType = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "";
        const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
        chunksRef.current = [];
        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) chunksRef.current.push(e.data);
        };
        recorder.onstop = async () => {
          cleanupStream();
          const chunks = chunksRef.current;
          chunksRef.current = [];
          if (!chunks.length) {
            setState("idle");
            if (errorCallbackRef.current) errorCallbackRef.current("Didn't catch any audio - please try again.");
            return;
          }
          setState("transcribing");
          const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
          try {
            const data = await uploadFn(blob);
            setState("idle");
            if (resultCallbackRef.current) resultCallbackRef.current(data);
          } catch (err) {
            setState("idle");
            if (errorCallbackRef.current) errorCallbackRef.current(err.message || "Could not transcribe audio");
          }
        };
        mediaRecorderRef.current = recorder;
        recorder.start();
        setState("recording");
        rafRef.current = requestAnimationFrame(monitorLevel);
        maxTimerRef.current = setTimeout(stop, maxRecordMs || DEFAULT_MAX_RECORD_MS);
      } catch (err) {
        setState("idle");
        if (onError) onError("Microphone access is blocked - allow it in your browser's site settings.");
      }
    },
    [state, uploadFn, cleanupStream, monitorLevel, stop]
  );

  const cancel = useCallback(() => {
    resultCallbackRef.current = null;
    errorCallbackRef.current = null;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.onstop = null;
      mediaRecorderRef.current.stop();
    }
    cleanupStream();
    setState("idle");
  }, [cleanupStream]);

  return { state, audioLevel, supported, start, stop, cancel };
}