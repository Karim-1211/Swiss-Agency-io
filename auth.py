from passlib.context import CryptContext
from jose import jwt
from datetime import datetime, timedelta

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

import os
from dotenv import load_dotenv

load_dotenv()

SECRET_KEY = os.getenv("SECRET_KEY")
ALGORITHM = "HS256"

def hash_password(plain_password: str) -> str:
    return pwd_context.hash(plain_password)

def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)

def create_access_token(agency_id: int) -> str:
    expire = datetime.utcnow() + timedelta(hours=24)
    payload = {"agency_id": agency_id, "exp": expire}
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)

def decode_access_token(token: str) -> int:
    payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    return payload["agency_id"]


# ─────────────────────────────────────────
# CLIENT (service seeker) TOKENS
# Kept separate from agency tokens on purpose - a client token has no
# "agency_id" claim, so it simply can't be used against agency-only
# endpoints, and an agency token can't be used against client-only ones.
# ─────────────────────────────────────────

def create_client_access_token(client_id: int) -> str:
    expire = datetime.utcnow() + timedelta(hours=24)
    payload = {"client_id": client_id, "exp": expire}
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)

def decode_client_access_token(token: str) -> int:
    payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    return payload["client_id"]