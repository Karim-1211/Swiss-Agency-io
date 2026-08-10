from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile

from rate_limit import limiter
from vision_service import (
    ALLOWED_MIME_TYPES,
    MAX_IMAGE_BYTES,
    VisionServiceError,
    analyze_website_screenshot,
    analyze_proposal_screenshot,
    analyze_google_business_profile,
)

router = APIRouter(prefix="/advisor/vision", tags=["advisor-vision"])


def _validate_upload(file: UploadFile, content: bytes) -> None:
    if file.content_type not in ALLOWED_MIME_TYPES:
        raise HTTPException(
            status_code=400,
            detail="Please upload a PNG, JPEG, or WebP image.",
        )
    if len(content) > MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=413,
            detail="This image is too large (max 8 MB).",
        )


@router.post("/analyze")
@limiter.limit("10/hour")
async def analyze_uploaded_image(
    request: Request,
    file: UploadFile = File(...),
    question: str = Form(""),
):
    content = await file.read()
    _validate_upload(file, content)

    try:
        return analyze_website_screenshot(content, question or None)
    except VisionServiceError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Could not analyse this image right now. Please try again.",
        )


@router.post("/analyze-proposal")
@limiter.limit("10/hour")
async def analyze_uploaded_proposal(
    request: Request,
    file: UploadFile = File(...),
    question: str = Form(""),
):
    content = await file.read()
    _validate_upload(file, content)

    try:
        return analyze_proposal_screenshot(content, question or None)
    except VisionServiceError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Could not analyse this proposal right now. Please try again.",
        )


@router.post("/analyze-gbp")
@limiter.limit("10/hour")
async def analyze_uploaded_gbp(
    request: Request,
    file: UploadFile = File(...),
    question: str = Form(""),
):
    content = await file.read()
    _validate_upload(file, content)

    try:
        return analyze_google_business_profile(content, question or None)
    except VisionServiceError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Could not analyse this listing right now. Please try again.",
        )