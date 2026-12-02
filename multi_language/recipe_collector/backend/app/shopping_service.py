from datetime import datetime
import unicodedata

from pydantic import BaseModel, Field, field_validator
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select

from app.models import ShoppingItem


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
    completed: bool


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
    key = data.name.casefold()
    item = session.exec(select(ShoppingItem).where(ShoppingItem.name_key == key)).first()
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
    item.completed = False
    item.updated_at = datetime.utcnow()
    if data.quantity:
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
