import time

from fastapi import HTTPException
from sqlalchemy import delete, func, text
from sqlmodel import Session, select

from app.models import LoginAttempt

WINDOW_SECONDS = 15 * 60


def record_login_attempt(session: Session, client: str):
    """Database-backed budget also applies across workers and restarts."""
    now = time.time()
    if session.get_bind().dialect.name == "postgresql":
        session.exec(text("SELECT pg_advisory_xact_lock(724032)"))
    session.exec(delete(LoginAttempt).where(LoginAttempt.created_at < now - WINDOW_SECONDS))
    total = session.exec(select(func.count()).select_from(LoginAttempt)).one()
    local = session.exec(select(func.count()).select_from(LoginAttempt).where(LoginAttempt.client == client)).one()
    if total >= 100 or local >= 10:
        session.commit()
        raise HTTPException(429, "Too many login attempts. Please try again later.", headers={"Retry-After": str(WINDOW_SECONDS)})
    session.add(LoginAttempt(client=client, created_at=now))
    session.commit()
