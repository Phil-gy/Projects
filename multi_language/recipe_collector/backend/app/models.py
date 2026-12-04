from typing import Optional
from datetime import datetime
from sqlmodel import SQLModel, Field


class Recipe(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    title: str
    source_url: str
    image_url: Optional[str] = None
    servings: Optional[str] = None
    total_time: Optional[int] = None
    ingredients: str
    instructions: str
    instruction_details: str = "[]"
    category: Optional[str] = None
    notes: Optional[str] = None
    rating: Optional[float] = None


class RecipeImage(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    recipe_id: int = Field(foreign_key="recipe.id")
    image_url: str
    public_id: Optional[str] = None
    is_cover: bool = False
    created_at: datetime = Field(default_factory=datetime.utcnow)


class ImageDeletion(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    public_id: str
    last_attempt: float = Field(default=0, index=True)


class LoginAttempt(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    client: str = Field(index=True)
    created_at: float = Field(index=True)


class AdminSession(SQLModel, table=True):
    token_hash: str = Field(primary_key=True)
    expires_at: float = Field(index=True)
    credential_version: str


class ShoppingOperation(SQLModel, table=True):
    operation_id: str = Field(primary_key=True, max_length=80)
    result_id: Optional[int] = None
    resolved_ids: str = "[]"
    created_at: float = Field(index=True)


class ShoppingItem(SQLModel, table=True):
    source_lines: str = "[]"
    merge_review: bool = False
    id: Optional[int] = Field(default=None, primary_key=True)
    name: str = Field(max_length=120)
    name_key: str = Field(max_length=240, unique=True, index=True)
    quantity: str = Field(default="", max_length=80)
    icon_key: str = Field(default="basket", max_length=40)
    completed: bool = Field(default=False, index=True)
    updated_at: datetime = Field(default_factory=datetime.utcnow)
