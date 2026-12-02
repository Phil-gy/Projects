import hashlib
import hmac
import os
import secrets
import time

from fastapi import Depends, Header, HTTPException
from sqlmodel import Session, delete
from app.config import validate_auth_config
from app.database import get_session
from app.models import AdminSession


def credential_version():
    return hmac.new(os.environ["JWT_SECRET"].encode(), os.environ["ADMIN_PASSWORD"].encode(), hashlib.sha256).hexdigest()


def create_admin_session(session: Session, remember: bool = False):
    validate_auth_config()
    token = secrets.token_urlsafe(48)
    expires = time.time() + (30 * 86400 if remember else 12 * 3600)
    session.exec(delete(AdminSession).where(AdminSession.expires_at <= time.time()))
    session.add(AdminSession(token_hash=hashlib.sha256(token.encode()).hexdigest(), expires_at=expires, credential_version=credential_version()))
    session.commit()
    return token, expires


def verify_admin_token(authorization: str | None = Header(default=None), session: Session = Depends(get_session)) -> bool:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Missing authorization header")
    token = authorization[7:]
    if len(token) > 256:
        raise HTTPException(401, "Invalid token")
    record = session.get(AdminSession, hashlib.sha256(token.encode()).hexdigest())
    if record is None or record.expires_at <= time.time() or not hmac.compare_digest(record.credential_version, credential_version()):
        raise HTTPException(401, "Token expired")
    return True


def revoke_session(session: Session, authorization: str | None):
    if authorization and authorization.startswith("Bearer "):
        record = session.get(AdminSession, hashlib.sha256(authorization[7:].encode()).hexdigest())
        if record:
            session.delete(record)
            session.commit()


def check_password(password: str) -> bool:
    validate_auth_config()
    return secrets.compare_digest(password.encode(), os.environ["ADMIN_PASSWORD"].encode())
