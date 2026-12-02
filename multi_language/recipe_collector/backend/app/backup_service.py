"""Portable data backups. Never export credentials or live authentication sessions."""
from datetime import datetime, timezone
from pydantic import BaseModel, Field
from sqlmodel import Session, select
from app.models import Recipe, RecipeImage, ShoppingItem


class Backup(BaseModel):
    version: int = 1
    recipes: list[dict] = Field(max_length=100000)
    images: list[dict] = Field(default_factory=list, max_length=500000)
    shopping: list[dict] = Field(default_factory=list, max_length=100000)


def export_backup(session: Session):
    return {
        "version": 1,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "recipes": [item.model_dump(mode="json") for item in session.exec(select(Recipe)).all()],
        "images": [item.model_dump(mode="json") for item in session.exec(select(RecipeImage)).all()],
        "shopping": [item.model_dump(mode="json") for item in session.exec(select(ShoppingItem)).all()],
    }


def restore_backup(session: Session, payload: dict):
    """Restore only into an empty database; validate everything before inserting anything."""
    data = Backup.model_validate(payload)
    if data.version != 1:
        raise ValueError("Unsupported backup version")
    for model in (Recipe, RecipeImage, ShoppingItem):
        if session.exec(select(model).limit(1)).first():
            raise ValueError("Restore requires an empty database; existing data is never overwritten")
    recipes = [Recipe.model_validate(item) for item in data.recipes]
    images = [RecipeImage.model_validate(item) for item in data.images]
    shopping = [ShoppingItem.model_validate(item) for item in data.shopping]
    recipe_ids = {item.id for item in recipes}
    if None in recipe_ids or len(recipe_ids) != len(recipes) or any(image.recipe_id not in recipe_ids for image in images):
        raise ValueError("Invalid recipe IDs or image references")
    try:
        session.add_all(recipes); session.flush()
        session.add_all(images + shopping); session.flush()
        if session.bind.dialect.name == "postgresql":
            # Explicitly restored IDs must not cause the next insertion to collide.
            from sqlalchemy import text
            for table in ("recipe", "recipeimage", "shoppingitem"):
                session.exec(text(f"SELECT setval(pg_get_serial_sequence('{table}', 'id'), COALESCE((SELECT MAX(id) FROM {table}), 1), EXISTS(SELECT 1 FROM {table}))"))
        session.commit()
    except Exception:
        session.rollback()
        raise
