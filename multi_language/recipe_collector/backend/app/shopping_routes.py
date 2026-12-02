from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session

from app.auth import verify_admin_token
from app.database import get_session
from app.shopping_service import (
    ShoppingItemCreate, ShoppingItemUpdate, ShoppingItemRead,
    list_items, add_item, set_completed,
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
    item = set_completed(session, item_id, data.completed)
    if item is None:
        raise HTTPException(404, "Shopping item not found")
    return item
