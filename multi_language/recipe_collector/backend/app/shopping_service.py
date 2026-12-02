from datetime import datetime
import unicodedata
import re
import hashlib
import json
from decimal import Decimal
from sqlalchemy import text

from pydantic import BaseModel, Field, field_validator
from contextlib import contextmanager
from sqlmodel import Session, select

from app.models import ShoppingItem, ShoppingOperation
from app.product_service import product_key
from app.ingredient_service import parse_ingredient


class ShoppingItemCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    quantity: str = Field(default="", max_length=80)
    icon_key: str = Field(default="basket", pattern=r"^[a-z0-9-]{1,40}$")
    original: str | None = Field(default=None, max_length=10000)
    preparation: str = Field(default="", max_length=500)
    merge_confirmed: bool = False
    keep_separate: bool = False

    @field_validator("name", "quantity")
    @classmethod
    def normalize_text(cls, value, info):
        value = " ".join(unicodedata.normalize("NFKC", value).split())
        if info.field_name == "name" and not value:
            raise ValueError("Please enter a product name.")
        if len(value) > (120 if info.field_name == "name" else 80):
            raise ValueError("This value is too long.")
        if any(ord(char) < 32 or ord(char) == 127 for char in value):
            raise ValueError("Please use ordinary text without control characters.")
        return value


class ShoppingItemUpdate(BaseModel):
    completed: bool | None = None
    name: str | None = Field(default=None, min_length=1, max_length=120)
    quantity: str | None = Field(default=None, max_length=80)

    @field_validator("name", "quantity")
    @classmethod
    def clean_changes(cls, value, info):
        if value is None:
            return value
        return ShoppingItemCreate.normalize_text(value, info)


class ShoppingBatch(BaseModel):
    operation_id: str = Field(pattern=r"^[a-zA-Z0-9-]{8,80}$")
    replace: bool = False
    items: list[ShoppingItemCreate] = Field(min_length=1, max_length=100)



class ShoppingItemRead(BaseModel):
    id: int
    name: str
    quantity: str
    icon_key: str
    completed: bool
    updated_at: datetime
    source_lines: list[str] = Field(default_factory=list)

    @field_validator("source_lines", mode="before")
    @classmethod
    def decode_sources(cls, value):
        return json.loads(value) if isinstance(value, str) else value


def list_items(session: Session):
    return session.exec(select(ShoppingItem).order_by(ShoppingItem.updated_at.desc(), ShoppingItem.id.desc())).all()


@contextmanager
def shopping_transaction(session):
    """Serialize shopping writes; changes and retry acknowledgements commit together."""
    try:
        connection = session.connection()
        if connection.dialect.name == "postgresql":
            session.exec(text("SELECT pg_advisory_xact_lock(724032)"))
        elif connection.dialect.name == "sqlite" and not connection.connection.driver_connection.in_transaction:
            session.exec(text("BEGIN IMMEDIATE"))
        yield
        session.commit()
    except Exception:
        session.rollback()
        raise


def remember_source(item, original):
    if original:
        lines = json.loads(item.source_lines)
        if original not in lines:
            item.source_lines = json.dumps([*lines, original], ensure_ascii=False)


def add_item(session: Session, data: ShoppingItemCreate, *, commit=True):
    if commit:
        with shopping_transaction(session):
            item = add_item(session, data, commit=False)
        session.refresh(item)
        return item
    key = product_key(data.name)
    item = next((entry for entry in list_items(session) if product_key(entry.name) == key), None)
    if item is None:
        item = ShoppingItem(name=data.name, name_key=key, quantity=data.quantity, icon_key=data.icon_key)
    else:
        item.name = data.name
        was_completed = item.completed
        item.completed = False
        item.updated_at = datetime.utcnow()
        if data.quantity or was_completed:
            item.quantity = data.quantity
        if data.icon_key != "basket":
            item.icon_key = data.icon_key
    remember_source(item, data.original)
    session.add(item)
    session.flush()
    return item


def set_completed(session: Session, item_id: int, completed: bool):
    return edit_item(session, item_id, ShoppingItemUpdate(completed=completed))


UNITS = {"g": ("g", 1), "gramm": ("g", 1), "kg": ("g", 1000), "ml": ("ml", 1), "l": ("ml", 1000), "liter": ("ml", 1000), "tl": ("tl", 1), "tsp": ("tl", 1), "el": ("el", 1), "tbsp": ("el", 1), "stueck": ("", 1), "stk": ("", 1), "": ("", 1)}


def parse_quantity(value):
    match = re.fullmatch(r"(\d+(?:[.,]\d+)?)\s*([a-zA-ZäöüÄÖÜ]*)\.?", value.strip())
    if not match or product_key(match[2]) not in UNITS:
        return None
    unit, factor = UNITS[product_key(match[2])]
    return Decimal(match[1].replace(",", ".")) * factor, unit


def batch_add(session, data, *, commit=True):
    import time
    if commit:
        with shopping_transaction(session):
            batch_add(session, data, commit=False)
        return list_items(session)
    if session.get(ShoppingOperation, data.operation_id):
        return list_items(session)
    result_id = None
    resolved_ids = []
    for draft in data.items:
        if data.replace:
            result_id = add_item(session, draft, commit=False).id
            resolved_ids.append(result_id)
            continue
        key = product_key(draft.name)
        candidates = session.exec(select(ShoppingItem)).all()
        matching = [item for item in candidates if product_key(item.name) == key and not item.completed]
        parsed = parse_ingredient(draft.original) if draft.original else None
        safe_merge = not draft.keep_separate and (parsed is None or draft.merge_confirmed or (parsed["confidence"] == "high" and parsed["canonical_product"] == key))
        if not safe_merge:
            matching = []
        elif not draft.merge_confirmed:
            matching = [item for item in matching if not item.merge_review and all(parse_ingredient(line)["confidence"] == "high" and parse_ingredient(line)["canonical_product"] == key for line in json.loads(item.source_lines) if not line.startswith("Preparation: "))]
        source_note = "Preparation: " + draft.preparation if draft.preparation else None
        incoming = parse_quantity(draft.quantity)
        existing = next((item for item in matching if incoming and parse_quantity(item.quantity) and parse_quantity(item.quantity)[1] == incoming[1]), None)
        if existing:
            total = incoming[0] + parse_quantity(existing.quantity)[0]
            existing.quantity = f"{format(total.normalize(), 'f')} {incoming[1]}".strip()
            existing.updated_at = datetime.utcnow()
            remember_source(existing, draft.original)
            remember_source(existing, source_note)
            session.add(existing)
            resolved_ids.append(existing.id)
        elif not draft.quantity and matching:
            remember_source(matching[0], draft.original)
            remember_source(matching[0], source_note)
            session.add(matching[0])
            resolved_ids.append(matching[0].id)
            continue
        else:
            # Incompatible/unknown units remain separate lines instead of silently losing an amount.
            identity = key if not session.exec(select(ShoppingItem).where(ShoppingItem.name_key == key)).first() else key + ":" + hashlib.sha256((data.operation_id + str(len(candidates))).encode()).hexdigest()[:16]
            new_item = ShoppingItem(name=draft.name, name_key=identity, quantity=draft.quantity, icon_key=draft.icon_key, merge_review=not safe_merge)
            remember_source(new_item, draft.original)
            remember_source(new_item, source_note)
            session.add(new_item)
            session.flush()
            resolved_ids.append(new_item.id)
        session.flush()
    session.add(ShoppingOperation(operation_id=data.operation_id, result_id=result_id, resolved_ids=json.dumps(resolved_ids), created_at=time.time()))
    session.flush()
    return list_items(session)


def edit_item(session, item_id, data, *, commit=True):
    if commit:
        with shopping_transaction(session):
            item = edit_item(session, item_id, data, commit=False)
        if item:
            session.refresh(item)
        return item
    item = session.get(ShoppingItem, item_id)
    if not item:
        return None
    if data.name is not None or data.quantity is not None:
        clean = ShoppingItemCreate(name=data.name if data.name is not None else item.name, quantity=data.quantity if data.quantity is not None else item.quantity, icon_key=item.icon_key)
        item.name, item.quantity = clean.name, clean.quantity
        # An edited line keeps its own identity, even when another line has the same product.
        item.name_key = product_key(clean.name) + ":edit:" + str(item.id)
    if data.completed is not None:
        item.completed = data.completed
    item.updated_at = datetime.utcnow()
    session.add(item); session.flush()
    return item
