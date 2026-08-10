"""Server-side speech-to-text using faster-whisper, replacing the browser's
built-in SpeechRecognition. That approach only worked reliably in
Chrome/Edge, gave us zero visibility into confidence or what was actually
heard, and was the root cause of the repeated voice-matching bugs earlier
in this project (short words like "no" and canton names sometimes
producing no usable result at all, with no way to tell why).

This runs locally on the same machine as everything else in this project's
AI stack (Ollama, local vision models) - free, no per-request cost, no
external API. The frontend now records a complete answer and uploads it
once, instead of trying to guess in real time whether someone has finished
speaking - that guessing was most of the previous fragility.

Multi-language support (SwissAgency.io language feature, voice layer):
language is now a real parameter instead of a hardcoded "en" constant.
Whisper's own language codes ("en"/"fr"/"de"/"it") map directly onto this
app's four supported UI languages - no translation layer needed here,
just passing the right code through. An unrecognized/missing code falls
back to "en" rather than raising, since a wrong-but-valid language code
degrades gracefully to a lower-quality transcript, while raising here
would hard-fail an entire voice interaction over what's typically a
frontend wiring bug, not a real user-facing problem.
"""
from __future__ import annotations

import os
import tempfile
import traceback
from typing import Any

WHISPER_MODEL_SIZE = os.getenv("WHISPER_MODEL_SIZE", "small")  # Revisited
# trade-off: this was "base" for speed, on the reasoning that failed
# attempts were cheap since matching-layer fixes covered most gaps. Real
# usage showed that reasoning didn't hold - answers were still needing
# 2-3 attempts often enough to hurt the experience. Since every voice flow
# in this app now auto-retries and auto-continues listening on its own
# (no tap needed either way), the honest cost of "small" being slower per
# request is now genuinely lower than the cost of "base" needing more
# retries to land a correct transcription. Accuracy matters more than
# shaving fractions of a second off each individual attempt.
MAX_AUDIO_BYTES = 15 * 1024 * 1024  # 15 MB - generous for a single spoken answer
MAX_AUDIO_SECONDS = 135  # was 30 - fine when the only caller was a short quiz
# answer, but this function now also serves long-form voice input (a full
# spoken project description, the AI Advisor's free-text business
# question, a detailed Ask-Agency question), where the frontend's own
# recording cap already allows up to 120 seconds. A mismatched, forgotten
# server-side limit meant someone could speak for two full minutes and
# still get rejected at the very last step - wasted effort with no
# warning until it was already too late. Kept a little above the client
# cap (not unlimited) so this stays a real safety net, not a rubber stamp.

# The only four languages this app's UI actually supports (see
# frontend/src/i18n.js SUPPORTED_LANGUAGES) - deliberately not "whatever
# Whisper happens to support," since accepting an arbitrary code here
# would let a frontend bug silently request transcription in a language
# nothing else in the app is prepared to handle downstream (matching,
# TTS, etc.).
SUPPORTED_LANGUAGES = {"en", "fr", "de", "it"}

_model = None


class VoiceServiceError(RuntimeError):
    """Raised when a recording can't be validated or transcribed."""


def _get_model():
    # Loaded lazily and cached at module level (not per-request) since
    # loading the model is the slow part - transcribing a single short
    # clip afterward is fast. int8 compute keeps CPU inference practical.
    global _model
    if _model is None:
        from faster_whisper import WhisperModel
        _model = WhisperModel(WHISPER_MODEL_SIZE, device="cpu", compute_type="int8")
    return _model


def transcribe_audio(content: bytes, filename: str = "recording.webm", language: str = "en") -> dict[str, Any]:
    if not content:
        raise VoiceServiceError("No audio was received.")
    if len(content) > MAX_AUDIO_BYTES:
        raise VoiceServiceError(f"This recording is too large (max {MAX_AUDIO_BYTES // (1024 * 1024)} MB).")

    # Never trust the caller's language code blindly - fall back to "en"
    # rather than passing an arbitrary string straight into Whisper, same
    # reasoning as every other "don't trust client input" check elsewhere
    # in this app.
    if language not in SUPPORTED_LANGUAGES:
        language = "en"

    suffix = os.path.splitext(filename)[1] or ".webm"
    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
            tmp.write(content)
            tmp_path = tmp.name

        model = _get_model()
        # vad_filter=True uses Whisper's own voice-activity detection to
        # skip silent stretches rather than trying to transcribe them.
        # Tuned to be more permissive than the library defaults
        # (threshold=0.5, no_speech_threshold=0.6) - those defaults are
        # tuned for long-form audio, not short, sometimes-quiet phone/
        # laptop-mic clips like this app records. At default sensitivity,
        # a quietly-spoken answer risked being trimmed as "silence" or
        # discarded as "no speech" entirely, producing exactly the
        # "didn't catch that" / needs-multiple-tries pattern reported in
        # real use - lowering these thresholds errs toward treating quiet
        # audio as real speech rather than discarding it.
        #
        # language is now passed straight through from the caller (the
        # person's selected UI language) rather than hardcoded - this is
        # exactly the "if multilingual voice input is ever built" case
        # flagged in the previous version of this function. Explicitly
        # setting it (instead of leaving it to Whisper's own auto-detect)
        # is still deliberate, not just convenient: on short or slightly
        # unclear audio, auto-detect can guess wrong and produce a
        # transcript in an entirely different script, and now that a
        # correct language IS known (the person picked it in the nav),
        # there's no reason to let the model re-guess something we
        # already have a reliable answer for.
        segments_gen, info = model.transcribe(
            tmp_path,
            beam_size=5,
            language=language,
            vad_filter=True,
            vad_parameters=dict(threshold=0.35, min_silence_duration_ms=500, speech_pad_ms=300),
            no_speech_threshold=0.4,
        )

        if info.duration and info.duration > MAX_AUDIO_SECONDS:
            raise VoiceServiceError(f"Please keep answers under {MAX_AUDIO_SECONDS} seconds.")

        segments = list(segments_gen)
        transcript = " ".join(s.text.strip() for s in segments).strip()

        confidence = None
        if segments:
            # faster-whisper doesn't expose a single 0-1 "confidence" value
            # directly - avg_logprob is a per-segment log-probability.
            # This converts it to a rough 0-1 scale that's useful for a
            # simple UI threshold ("didn't quite catch that"), not a
            # scientific probability - don't treat it as more precise than
            # that.
            avg_logprob = sum(s.avg_logprob for s in segments) / len(segments)
            confidence = max(0.0, min(1.0, 1.0 + avg_logprob / 5))

        return {
            "transcript": transcript,
            "language": info.language,
            "confidence": round(confidence, 2) if confidence is not None else None,
            "duration": round(info.duration, 1) if info.duration else None,
        }
    except VoiceServiceError:
        raise
    except Exception as exc:
        # Print the REAL underlying error to the console (not just the
        # generic message sent to the browser) - this is the difference
        # between guessing at a fix and actually knowing what broke. Check
        # your uvicorn terminal window for the full traceback this prints.
        print("=" * 70)
        print("VOICE TRANSCRIPTION FAILED - full error below:")
        traceback.print_exc()
        print("=" * 70)
        raise VoiceServiceError("Could not transcribe this recording. Please try again.") from exc
    finally:
        if tmp_path:
            try:
                os.unlink(tmp_path)
            except OSError:
                pass