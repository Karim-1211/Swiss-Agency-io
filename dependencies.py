from typing import Optional

from fastapi import Header, HTTPException

from database import SessionLocal
import auth


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_current_agency_id(authorization: str = Header(...)) -> int:
    try:
        token = authorization.replace("Bearer ", "")
        return auth.decode_access_token(token)
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired token")


def get_current_client_id(authorization: str = Header(...)) -> int:
    try:
        token = authorization.replace("Bearer ", "")
        return auth.decode_client_access_token(token)
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired token")


def get_optional_client_id(authorization: Optional[str] = Header(None)) -> Optional[int]:
    """For endpoints that work for both logged-in clients and anonymous
    visitors (like quiz-driven lead creation) - never raises, just
    returns None if there's no valid client token."""
    if not authorization:
        return None
    try:
        token = authorization.replace("Bearer ", "")
        return auth.decode_client_access_token(token)
    except Exception:
        return None


def verify_admin_key(x_admin_key: str = Header(...)):
    import os
    if x_admin_key != os.getenv("ADMIN_API_KEY"):
        raise HTTPException(status_code=403, detail="Invalid admin key")