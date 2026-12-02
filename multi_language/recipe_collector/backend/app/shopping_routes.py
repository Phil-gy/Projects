from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session

from app.auth import verify_admin_token
from app.database import get_session
from app.shopping_service import (
    ShoppingItemCreate, ShoppingItemUpdate, ShoppingItemRead,
    list_items, add_item, set_completed, ShoppingBatch, batch_add, edit_item,
)

router = APIRouter(prefix="/shopping-items", tags=["Shopping list"], dependencies=[Depends(verify_admin_token)])


@router.get("", response_model=list[ShoppingItemRead])
def get_shopping_items(session: Session = Depends(get_session)):
    return list_items(session)


@router.post("", response_model=ShoppingItemRead)
def add_shopping_item(data: ShoppingItemCreate, session: Session = Depends(get_session)):
    return add_item(session, data)


@router.patch("/{item_id}", response_model=ShoppingItemRead)
def update_shopping_item(item_id: int, data: ShoppingItemUpdate, session: Session = Depends(get_session)):
    item = edit_item(session, item_id, data)
    if item is None:
        raise HTTPException(404, "Shopping item not found")
    return item


@router.post("/batch", response_model=list[ShoppingItemRead])
def add_shopping_batch(data: ShoppingBatch, session: Session = Depends(get_session)):
    return batch_add(session, data)


@router.delete("/{item_id}")
def delete_shopping_item(item_id: int, session: Session = Depends(get_session)):
    from app.models import ShoppingItem
    item = session.get(ShoppingItem, item_id)
    if item:
        session.delete(item)
        session.commit()
    return {"ok": True}


from pydantic import BaseModel, Field, model_validator
from typing import Literal
from app.models import ShoppingOperation, ShoppingItem
import time
import json

class SyncOperation(BaseModel):
    operation_id: str = Field(pattern=r"^[a-zA-Z0-9-]{8,80}$")
    kind: Literal["add", "batch", "update", "delete"]
    items: list[ShoppingItemCreate] = Field(default_factory=list, max_length=100)
    target_id: int | None = None
    target_ref: str | None = Field(default=None, max_length=80)
    target_index: int = Field(default=0, ge=0, lt=100)
    changes: ShoppingItemUpdate | None = None

    @model_validator(mode="after")
    def valid_operation(self):
        if self.kind == "add" and len(self.items) != 1:
            raise ValueError("Genau ein Produkt ist erforderlich.")
        if self.kind == "batch" and not self.items:
            raise ValueError("Bitte mindestens eine Zutat auswählen.")
        if self.kind in ("update", "delete") and self.target_id is None and not self.target_ref:
            raise ValueError("Produkt fehlt.")
        if self.kind == "update" and self.changes is None:
            raise ValueError("Änderung fehlt.")
        return self


@router.post("/sync")
def sync_operation(data: SyncOperation, session: Session = Depends(get_session)):
    from sqlalchemy import text
    if session.bind.dialect.name == "postgresql":
        session.exec(text("SELECT pg_advisory_xact_lock(724032)"))
    done = session.get(ShoppingOperation, data.operation_id)
    if done:
        return {"items": [ShoppingItemRead.model_validate(item, from_attributes=True) for item in list_items(session)], "resolved_id": done.result_id, "resolved_ids": json.loads(done.resolved_ids)}
    target = data.target_id
    if data.target_ref:
        dependency = session.get(ShoppingOperation, data.target_ref)
        references = json.loads(dependency.resolved_ids) if dependency else []
        if data.target_index >= len(references):
            raise HTTPException(409, "Die vorherige Änderung wurde noch nicht synchronisiert.")
        target = references[data.target_index]
    if data.kind in ("add", "batch"):
        batch_add(session, ShoppingBatch(operation_id=data.operation_id, items=data.items, replace=data.kind == "add"))
    else:
        if target is None:
            raise HTTPException(422, "Eintrag fehlt.")
        if data.kind == "update":
            if data.changes is None:
                raise HTTPException(422, "Änderung fehlt.")
            edit_item(session, target, data.changes)
        else:
            item = session.get(ShoppingItem, target)
            if item:
                session.delete(item)
                session.commit()
        session.add(ShoppingOperation(operation_id=data.operation_id, result_id=target, created_at=time.time()))
        session.commit()
    done = session.get(ShoppingOperation, data.operation_id)
    return {"items": [ShoppingItemRead.model_validate(item, from_attributes=True) for item in list_items(session)], "resolved_id": done.result_id, "resolved_ids": json.loads(done.resolved_ids)}
