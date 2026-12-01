import os
import time
import jwt
import secrets

from fastapi import Header, HTTPException
from app.config import validate_auth_config


JWT_ALGORITHM = "HS256"
TOKEN_EXPIRATION_SECONDS = 60 * 60 * 24 * 7


def create_admin_token() -> str:
    validate_auth_config()
    payload = {
        "role": "admin",
        "exp": int(time.time()) + TOKEN_EXPIRATION_SECONDS,
    }

    return jwt.encode(payload, os.environ["JWT_SECRET"], algorithm=JWT_ALGORITHM)


def verify_admin_token(authorization: str | None = Header(default=None)) -> bool:
    if authorization is None:
        raise HTTPException(status_code=401, detail="Missing authorization header")

    if not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Invalid authorization header")

    token = authorization.replace("Bearer ", "")

    try:
        payload = jwt.decode(token, os.environ["JWT_SECRET"], algorithms=[JWT_ALGORITHM], options={"require": ["exp", "role"]})
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

    if payload.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")

    return True


def check_password(password: str) -> bool:
    validate_auth_config()
    return secrets.compare_digest(password.encode(), os.environ["ADMIN_PASSWORD"].encode())
