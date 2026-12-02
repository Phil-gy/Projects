from datetime import datetime
import unicodedata
import re
import hashlib
import json
from decimal import Decimal
from sqlalchemy import text

from pydantic import BaseModel, Field, field_validator
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select

from app.models import ShoppingItem, ShoppingOperation


class ShoppingItemCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    quantity: str = Field(default="", max_length=80)
    icon_key: str = Field(default="basket", pattern=r"^[a-z0-9-]{1,40}$")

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


def list_items(session: Session):
    return session.exec(select(ShoppingItem).order_by(ShoppingItem.updated_at.desc(), ShoppingItem.id.desc())).all()


def add_item(session: Session, data: ShoppingItemCreate):
    key = product_key(data.name)
    item = next((entry for entry in list_items(session) if product_key(entry.name) == key), None)
    if item is None:
        item = ShoppingItem(name=data.name, name_key=key, quantity=data.quantity, icon_key=data.icon_key)
        session.add(item)
        try:
            session.commit()
            session.refresh(item)
            return item
        except IntegrityError:
            # A second device may have added the same item concurrently.
            session.rollback()
            item = session.exec(select(ShoppingItem).where(ShoppingItem.name_key == key)).one()
    # Keep the latest explicitly entered wording; matching an alias never translates the label.
    item.name = data.name
    was_completed = item.completed
    item.completed = False
    item.updated_at = datetime.utcnow()
    if data.quantity or was_completed:
        item.quantity = data.quantity
    if data.icon_key != "basket":
        item.icon_key = data.icon_key
    session.add(item)
    session.commit()
    session.refresh(item)
    return item


def set_completed(session: Session, item_id: int, completed: bool):
    item = session.get(ShoppingItem, item_id)
    if item is None:
        return None
    item.completed = completed
    item.updated_at = datetime.utcnow()
    session.add(item)
    session.commit()
    session.refresh(item)
    return item


# Exact synonyms only; artwork aliases are deliberately not used for product identity.
SYNONYMS = [
    ("milch", "milk"), ("hafermilch", "oat milk", "haferdrink"),
    ("eier", "ei", "egg", "eggs"), ("mehl", "flour"), ("weizenmehl", "wheat flour"),
    ("zucker", "sugar"), ("salz", "salt"), ("butter",), ("brot", "bread"),
    ("apfel", "aepfel", "apple", "apples"), ("banane", "bananen", "banana", "bananas"),
    ("tomate", "tomaten", "tomato", "tomatoes"), ("kartoffel", "kartoffeln", "potato", "potatoes"),
    ("zwiebel", "zwiebeln", "onion", "onions"), ("karotte", "karotten", "moehre", "moehren", "carrot", "carrots"),
    ("knoblauch", "garlic"), ("reis", "rice"), ("nudeln", "pasta"),
    ("zitrone", "zitronen", "lemon", "lemons"), ("kaese", "cheese"),
    ("sahne", "cream"), ("joghurt", "jogurt", "yogurt", "yoghurt"),
    ("olivenoel", "olive oil"), ("wasser", "water"), ("haferflocken", "oats"),
    ("brokkoli", "broccoli"), ("gurke", "gurken", "cucumber", "cucumbers"),
    ("salat", "lettuce"), ("paprika", "bell pepper", "bell peppers", "peppers"),
    ("pilze", "pilz", "mushroom", "mushrooms"), ("avocado", "avocados"),
    ("erdbeere", "erdbeeren", "strawberry", "strawberries"), ("trauben", "weintrauben", "grape", "grapes"),
    ("kaffee", "coffee"), ("tee", "tea"), ("kekse", "cookies"), ("schokolade", "chocolate"),
    ("fisch", "fish"), ("haehnchen", "huehnchen", "chicken"), ("seife", "soap"),
    ("toilettenpapier", "klopapier", "toilet paper"), ("birne", "birnen", "pear", "pears"),
    ("pfirsich", "pfirsiche", "peach", "peaches"), ("kirsche", "kirschen", "cherry", "cherries"),
    ("orange", "orangen", "oranges", "apfelsine", "apfelsinen"), ("ananas", "pineapple"),
    ("kiwi", "kiwis"), ("blaubeere", "blaubeeren", "heidelbeere", "heidelbeeren", "blueberry", "blueberries"),
    ("wassermelone", "wassermelonen", "watermelon"), ("mais", "corn", "sweetcorn"),
    ("aubergine", "auberginen", "eggplant", "eggplants"), ("chili", "chilli", "chilischoten"),
    ("zucchini", "zucchinis", "courgette", "courgettes"), ("suesskartoffel", "suesskartoffeln", "sweet potato", "sweet potatoes"),
    ("honig", "honey"), ("erdnuss", "erdnuesse", "peanut", "peanuts"), ("eiscreme", "ice cream"),
    ("rindfleisch", "beef"), ("speck", "bacon"), ("saft", "juice"), ("limonade", "limo", "soda"),
    ("bier", "beer"), ("spuelmittel", "dish soap", "washing-up liquid"), ("shampoo", "haarshampoo"),
    ("waschmittel", "laundry detergent"), ("schwamm", "schwaemme", "sponge", "sponges"), ("zahnbuerste", "zahnbuersten", "toothbrush"),

]


def product_key(name):
    key = unicodedata.normalize("NFKC", name).casefold().strip()
    for a, b in (("\u00e4", "ae"), ("\u00f6", "oe"), ("\u00fc", "ue"), ("\u00df", "ss")):
        key = key.replace(a, b)
    canonical = next((group[0] for group in SYNONYMS if key in group), key)
    return canonical if len(canonical) <= 200 else canonical[:160] + ":" + hashlib.sha256(canonical.encode()).hexdigest()[:32]


UNITS = {"g": ("g", 1), "gramm": ("g", 1), "kg": ("g", 1000), "ml": ("ml", 1), "l": ("ml", 1000), "liter": ("ml", 1000), "tl": ("tl", 1), "el": ("el", 1), "stueck": ("", 1), "stk": ("", 1), "": ("", 1)}


def parse_quantity(value):
    match = re.fullmatch(r"(\d+(?:[.,]\d+)?)\s*([a-zA-Z]*)\.?", value.strip())
    if not match or match[2].lower() not in UNITS:
        return None
    unit, factor = UNITS[match[2].lower()]
    return Decimal(match[1].replace(",", ".")) * factor, unit


def batch_add(session, data):
    import time
    if session.bind.dialect.name == "postgresql":
        session.exec(text("SELECT pg_advisory_xact_lock(724032)"))
    if session.get(ShoppingOperation, data.operation_id):
        return list_items(session)
    result_id = None
    resolved_ids = []
    for draft in data.items:
        if data.replace:
            result_id = add_item(session, draft).id
            resolved_ids.append(result_id)
            continue
        key = product_key(draft.name)
        candidates = session.exec(select(ShoppingItem)).all()
        matching = [item for item in candidates if product_key(item.name) == key and not item.completed]
        incoming = parse_quantity(draft.quantity)
        existing = next((item for item in matching if incoming and parse_quantity(item.quantity) and parse_quantity(item.quantity)[1] == incoming[1]), None)
        if existing:
            total = incoming[0] + parse_quantity(existing.quantity)[0]
            existing.quantity = f"{format(total.normalize(), 'f')} {incoming[1]}".strip()
            existing.updated_at = datetime.utcnow()
            session.add(existing)
            resolved_ids.append(existing.id)
        elif not draft.quantity and matching:
            resolved_ids.append(matching[0].id)
            continue
        else:
            # Incompatible/unknown units remain separate lines instead of silently losing an amount.
            identity = key if not session.exec(select(ShoppingItem).where(ShoppingItem.name_key == key)).first() else key + ":" + hashlib.sha256((data.operation_id + str(len(candidates))).encode()).hexdigest()[:16]
            new_item = ShoppingItem(name=draft.name, name_key=identity, quantity=draft.quantity, icon_key=draft.icon_key)
            session.add(new_item)
            session.flush()
            resolved_ids.append(new_item.id)
        session.flush()
    session.add(ShoppingOperation(operation_id=data.operation_id, result_id=result_id, resolved_ids=json.dumps(resolved_ids), created_at=time.time()))
    session.commit()
    return list_items(session)


def edit_item(session, item_id, data):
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
    session.add(item); session.commit(); session.refresh(item)
    return item
