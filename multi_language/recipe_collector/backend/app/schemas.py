from typing import Optional
from datetime import datetime
from pydantic import BaseModel, Field, field_validator, HttpUrl


class RecipeStep(BaseModel):
    text: str = Field(min_length=1, max_length=10000)
    title: str = Field(default="", max_length=300)
    ingredients: list[str] = Field(default_factory=list, max_length=100)

    @field_validator("ingredients")
    @classmethod
    def valid_step_ingredients(cls, values):
        if any(len(item) > 10000 for item in values):
            raise ValueError("Step ingredients cannot exceed 10000 characters")
        return [item.strip() for item in values if item.strip()]


class RecipeCreate(BaseModel):
    title: str
    source_url: str
    image_url: Optional[str] = None
    servings: Optional[str] = None
    total_time: Optional[int] = Field(default=None, ge=0)
    ingredients: list[str] = Field(min_length=1, max_length=500)
    instructions: list[str] = Field(min_length=1, max_length=500)
    instruction_details: list[RecipeStep] | None = Field(default=None, max_length=500)
    category: Optional[str] = None
    notes: Optional[str] = None
    rating: Optional[float] = Field(default=None, ge=1, le=10, allow_inf_nan=False)
    image_options: Optional[list[str]] = None
    converted_ingredients: Optional[list[str]] = None
    unit_warnings: Optional[list[str]] = None

    @field_validator("title")
    @classmethod
    def valid_title(cls, value: str) -> str:
        value = value.strip()
        if not value or len(value) > 300:
            raise ValueError("Title must contain 1 to 300 characters")
        return value

    @field_validator("ingredients", "instructions")
    @classmethod
    def nonempty_items(cls, values: list[str]) -> list[str]:
        values = [value.strip() for value in values]
        if any(not value or len(value) > 10000 for value in values):
            raise ValueError("Each entry must contain 1 to 10000 characters")
        return values

    @field_validator("source_url")
    @classmethod
    def valid_source(cls, value: str) -> str:
        value = value.strip()
        if value == "Manual recipe":
            return value
        return str(HttpUrl(value))

    @field_validator("image_url")
    @classmethod
    def valid_image(cls, value: str | None) -> str | None:
        return str(HttpUrl(value)) if value else None


class RecipeDraft(RecipeCreate):
    # Imports are editable drafts; saving still requires both lists to be filled.
    ingredients: list[str] = Field(default_factory=list, max_length=500)
    instructions: list[str] = Field(default_factory=list, max_length=500)


class StructuredIngredient(BaseModel):
    original: str
    amount: str
    unit: str
    product: str
    preparation: str
    canonical_product: str
    confidence: str
    is_heading: bool


class AvailableIngredients(BaseModel):
    ingredients: list[str] = Field(min_length=1, max_length=100)

    @field_validator("ingredients")
    @classmethod
    def clean_ingredients(cls, values):
        values = [value.strip() for value in values]
        if any(not value or len(value) > 120 for value in values):
            raise ValueError("Enter between 1 and 120 characters per ingredient.")
        return values


class RecipeRead(BaseModel):
    instruction_details: list[RecipeStep] = Field(default_factory=list)
    structured_ingredients: list[StructuredIngredient] = Field(default_factory=list)
    id: int
    title: str
    source_url: str
    image_url: Optional[str] = None
    servings: Optional[str] = None
    total_time: Optional[int] = None
    ingredients: list[str]
    instructions: list[str]
    category: Optional[str] = None
    notes: Optional[str] = None
    rating: Optional[float] = None


class ScrapeRequest(BaseModel):
    url: HttpUrl


class LoginRequest(BaseModel):
    password: str = Field(min_length=1, max_length=1024)
    remember: bool = False


class RecipeTextImport(BaseModel):
    url: HttpUrl
    text: str = Field(min_length=1, max_length=200000)


class LoginResponse(BaseModel):
    token: str
    expires_at: float


class RecipeImageRead(BaseModel):
    id: int
    recipe_id: int
    image_url: str
    public_id: Optional[str] = None
    is_cover: bool
    created_at: datetime
