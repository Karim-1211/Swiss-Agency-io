from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile

from rate_limit import limiter
from voice_service import MAX_AUDIO_BYTES, VoiceServiceError, transcribe_audio

router = APIRouter(prefix="/voice", tags=["voice"])


@router.post("/transcribe")
@limiter.limit("150/hour")
def transcribe(request: Request, file: UploadFile = File(...), language: str = Form("en")):
    """Public, no login required - used by both the anonymous AI Advisor
    conversation and the anonymous Ask-Agency box. Rate-limited since
    transcription is real CPU work, unlike a simple text endpoint.

    150/hour, not the original 30/hour - this endpoint is now called far
    more than once per "turn" of conversation: every auto-retry on a
    mishearing, every confirm-step yes/no listen, and every follow-up
    question all hit this same endpoint. A single real hands-free
    conversation with a few retries can easily use 20-30 calls on its own,
    so 30/hour meant a genuine user could get rate-limited mid-conversation
    with no actual transcription problem at all - every subsequent attempt
    would just silently fail with a generic error that looked like a mic
    or model issue but wasn't.

    `language` is a new, optional form field (defaults to "en" so every
    existing caller that doesn't send it keeps working unchanged) - the
    frontend sends the person's currently selected UI language
    (frontend/src/i18n.js getLanguage()) so Whisper transcribes in the
    language actually being spoken, instead of always assuming English.
    Validated/defaulted again inside transcribe_audio itself - this
    endpoint doesn't need to duplicate that check, just pass the value
    through."""
    content = file.file.read()
    if len(content) > MAX_AUDIO_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"This recording is too large (max {MAX_AUDIO_BYTES // (1024 * 1024)} MB).",
        )
    try:
        return transcribe_audio(content, filename=file.filename or "recording.webm", language=language)
    except VoiceServiceError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception:
        raise HTTPException(status_code=500, detail="Could not transcribe this recording right now.")