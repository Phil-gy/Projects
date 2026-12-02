from urllib.parse import urlsplit, urlunsplit, parse_qsl, urlencode
from sqlmodel import select
from fastapi import HTTPException
from app.models import Recipe


def canonical_source(value):
    parts = urlsplit(str(value).strip())
    if parts.scheme not in ("http", "https") or not parts.hostname:
        return None
    query = [(key, val) for key, val in parse_qsl(parts.query, keep_blank_values=True) if not key.lower().startswith("utm_") and key.lower() not in ("fbclid", "gclid")]
    host = parts.netloc.lower().removeprefix("www.")
    return urlunsplit(("https", host, parts.path.rstrip("/") or "/", urlencode(sorted(query)), ""))


def reject_duplicate(session, source_url, exclude_id=None):
    if session.bind.dialect.name == "postgresql":
        from sqlalchemy import text
        session.exec(text("SELECT pg_advisory_xact_lock(724033)"))
    canonical = canonical_source(source_url)
    if not canonical:
        return
    for recipe in session.exec(select(Recipe)).all():
        if recipe.id != exclude_id and canonical_source(recipe.source_url) == canonical:
            raise HTTPException(409, f"Dieses Rezept ist bereits gespeichert (Rezept {recipe.id}). Öffne /recipes/{recipe.id}.")
