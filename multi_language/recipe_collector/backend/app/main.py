import os
import asyncio
import logging
import uuid
from contextlib import asynccontextmanager, suppress

import cloudinary
import cloudinary.uploader

from fastapi import FastAPI, Depends, HTTPException, UploadFile, File, Form, Request, Header, Response
from fastapi.middleware.cors import CORSMiddleware
from sqlmodel import Session

from app.database import create_db_and_tables, get_session, migrate_database
from app.schemas import (
    AvailableIngredients,
    RecipeCreate,
    RecipeDraft,
    RecipeRead,
    ScrapeRequest,
    LoginRequest,
    LoginResponse,
    RecipeImageRead,
    RecipeTextImport,
)
from app.scraper_service import scrape_recipe_from_url, scrape_recipe_from_html
from app.text_service import decode_html
from app.http_service import MAX_BYTES
from app.text_import_service import recipe_from_text
from app.unit_service import add_unit_conversion_suggestions
from app.auth import create_admin_session, check_password, verify_admin_token, revoke_session
from app.shopping_routes import router as shopping_router
from app.duplicate_service import reject_duplicate
from app.backup_service import export_backup
from app.config import validate_auth_config
from app.image_service import process_image_deletions
from app.login_service import record_login_attempt
from app.request_limits import RequestSizeLimit
from app.database import engine
from app.models import ImageDeletion
from pydantic import ValidationError, HttpUrl
from app.crud import (
    create_recipe,
    get_all_recipes,
    get_recipe_by_id,
    update_recipe,
    delete_recipe,
    recipe_to_read,
    add_recipe_image,
    get_recipe_images,
    set_cover_image,
    delete_recipe_image,
)

logger = logging.getLogger(__name__)


def cleanup_images():
    with Session(engine) as session:
        process_image_deletions(session)


async def cleanup_loop():
    while True:
        try:
            await asyncio.to_thread(cleanup_images)
        except Exception:
            logger.exception("Image cleanup will be retried")
        await asyncio.sleep(60)


@asynccontextmanager
async def lifespan(app: FastAPI):
    validate_auth_config()
    create_db_and_tables()
    migrate_database()
    task = asyncio.create_task(cleanup_loop())
    try:
        yield
    finally:
        task.cancel()
        with suppress(asyncio.CancelledError):
            await task


app = FastAPI(title="Recipe Collector API", lifespan=lifespan)
app.add_middleware(RequestSizeLimit)
app.include_router(shopping_router)

cloudinary.config(
    cloud_name=os.getenv("CLOUDINARY_CLOUD_NAME"),
    api_key=os.getenv("CLOUDINARY_API_KEY"),
    api_secret=os.getenv("CLOUDINARY_API_SECRET"),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "https://www.rabeasrezepte.de",
        "https://rabeasrezepte.de",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.post("/recipes/match-ingredients")
def recipes_for_ingredients(request: AvailableIngredients, session: Session = Depends(get_session)):
    from app.ingredient_service import match_recipes
    return match_recipes([recipe_to_read(recipe) for recipe in get_all_recipes(session)], request.ingredients)


@app.get("/")
def root():
    return {"message": "Recipe Collector API is running"}


@app.post("/auth/login", response_model=LoginResponse)
def login(request: LoginRequest, http_request: Request, session: Session = Depends(get_session)):
    # Do not trust client-supplied forwarding headers here.
    client = http_request.client.host if http_request.client else "unknown"
    record_login_attempt(session, client)
    if not check_password(request.password):
        raise HTTPException(status_code=401, detail="Wrong password")

    revoke_session(session, http_request.headers.get("authorization"))
    token, expires = create_admin_session(session, request.remember)
    return LoginResponse(token=token, expires_at=expires)


@app.post("/auth/logout")
def logout(authorization: str | None = Header(default=None), session: Session = Depends(get_session)):
    revoke_session(session, authorization)
    return {"ok": True}


@app.get("/auth/me")
def me(_: bool = Depends(verify_admin_token)):
    return {"role": "admin"}


@app.post("/recipes/scrape", response_model=RecipeDraft)
def scrape_recipe(
    request: ScrapeRequest,
    session: Session = Depends(get_session),
    _: bool = Depends(verify_admin_token),
):
    reject_duplicate(session, str(request.url))
    reference = uuid.uuid4().hex[:12]
    try:
        return RecipeDraft.model_validate(scrape_recipe_from_url(str(request.url)))
    except ValidationError as error:
        fields = sorted({".".join(str(part) for part in item["loc"]) for item in error.errors()})
        logger.warning("RECIPE_IMPORT_FAILED reference=%s kind=validation fields=%s", reference, ",".join(fields))
        raise HTTPException(400, f"The imported recipe contains unsupported values in: {', '.join(fields)}. Reference: {reference}")
    except ValueError as error:
        # Single-line reasons only; never log page bodies, request URLs or tokens.
        reason = " ".join(str(error).split())[:1200]
        logger.warning("RECIPE_IMPORT_FAILED reference=%s kind=import reason=%s", reference, reason)
        raise HTTPException(400, f"{reason} Reference: {reference}")
    except Exception:
        logger.exception("RECIPE_IMPORT_FAILED reference=%s kind=unexpected", reference)
        raise HTTPException(500, f"The recipe importer encountered a server error. Reference: {reference}")



@app.post("/recipes/import-text", response_model=RecipeDraft)
def import_recipe_text(request: RecipeTextImport, _: bool = Depends(verify_admin_token)):
    try:
        return RecipeDraft.model_validate(add_unit_conversion_suggestions(recipe_from_text(request.text, str(request.url))))
    except ValueError as error:
        raise HTTPException(400, str(error))


@app.post("/recipes/import-html", response_model=RecipeDraft)
def import_recipe_html(
    source_url: HttpUrl = Form(...),
    file: UploadFile = File(...),
    _: bool = Depends(verify_admin_token),
):
    if not file.filename or not file.filename.lower().endswith((".html", ".htm")):
        raise HTTPException(400, "Please select a saved HTML page (.html or .htm).")
    content = file.file.read(MAX_BYTES + 1)
    if not content or len(content) > MAX_BYTES:
        raise HTTPException(400, "Saved pages must be nonempty and no larger than 5 MB.")
    try:
        # Parsing only: scripts, images, links and other uploaded content are never executed or fetched.
        return RecipeDraft.model_validate(scrape_recipe_from_html(decode_html(content), str(source_url)))
    except ValueError as error:
        raise HTTPException(400, str(error))
    except Exception:
        logger.exception("Saved-page import failed")
        raise HTTPException(400, "This page could not be imported. Please try the website's print view or add the recipe manually.")


@app.post("/recipes", response_model=RecipeRead)
def add_recipe(
    recipe_data: RecipeCreate,
    session: Session = Depends(get_session),
    _: bool = Depends(verify_admin_token),
):
    reject_duplicate(session, recipe_data.source_url)
    recipe = create_recipe(session, recipe_data)
    return recipe_to_read(recipe)


@app.get("/recipes", response_model=list[RecipeRead])
def list_recipes(session: Session = Depends(get_session)):
    recipes = get_all_recipes(session)
    return [recipe_to_read(recipe) for recipe in recipes]


@app.get("/backup")
def backup(session: Session = Depends(get_session), _: bool = Depends(verify_admin_token)):
    from fastapi.responses import JSONResponse
    return JSONResponse(export_backup(session), headers={"Cache-Control": "no-store", "Content-Disposition": 'attachment; filename="rabeas-rezepte-backup.json"'})


@app.get("/recipes/{recipe_id}", response_model=RecipeRead)
def read_recipe(
    recipe_id: int,
    session: Session = Depends(get_session),
):
    recipe = get_recipe_by_id(session, recipe_id)

    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")

    return recipe_to_read(recipe)


@app.put("/recipes/{recipe_id}", response_model=RecipeRead)
def edit_recipe(
    recipe_id: int,
    recipe_data: RecipeCreate,
    session: Session = Depends(get_session),
    _: bool = Depends(verify_admin_token),
):
    reject_duplicate(session, recipe_data.source_url, recipe_id)
    recipe = update_recipe(session, recipe_id, recipe_data)

    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")

    return recipe_to_read(recipe)


@app.post("/recipes/{recipe_id}/refresh-step-ingredients", response_model=RecipeRead)
def refresh_step_ingredients(recipe_id: int, session: Session = Depends(get_session), _: bool = Depends(verify_admin_token)):
    import json
    from app.step_service import align_step_details
    recipe = get_recipe_by_id(session, recipe_id)
    if recipe is None:
        raise HTTPException(404, "Recipe not found")
    original = (recipe.source_url, recipe.instructions)
    if not recipe.source_url.startswith(("https://", "http://")):
        raise HTTPException(400, "This recipe has no website source. Add step ingredients in the recipe editor.")
    try:
        imported = scrape_recipe_from_url(recipe.source_url)
    except ValueError:
        raise HTTPException(400, "The source could not be imported. Try again later or add step ingredients in the recipe editor.") from None
    session.refresh(recipe)
    if original != (recipe.source_url, recipe.instructions):
        raise HTTPException(409, "The recipe changed during import. Reload and try again.")
    lines = recipe_to_read(recipe).instructions
    incoming = align_step_details(lines, imported.get("instruction_details"))
    if not any(item["ingredients"] for item in incoming):
        raise HTTPException(400, "No explicit ingredients were found for the saved steps. The source may have different instructions. You can add them in the recipe editor.")
    previous = align_step_details(lines, json.loads(recipe.instruction_details))
    merged = [item if item["ingredients"] else (previous[index] if previous else item) for index, item in enumerate(incoming)]
    recipe.instruction_details = json.dumps(merged, ensure_ascii=False)
    session.add(recipe); session.commit(); session.refresh(recipe)
    return recipe_to_read(recipe)


@app.delete("/recipes/{recipe_id}")
def remove_recipe(
    recipe_id: int,
    session: Session = Depends(get_session),
    _: bool = Depends(verify_admin_token),
):
    was_deleted = delete_recipe(session, recipe_id)

    if not was_deleted:
        raise HTTPException(status_code=404, detail="Recipe not found")

    return {"message": "Recipe deleted"}


@app.post("/recipes/{recipe_id}/images", response_model=RecipeImageRead)
def upload_recipe_image(
    recipe_id: int,
    file: UploadFile = File(...),
    session: Session = Depends(get_session),
    _: bool = Depends(verify_admin_token),
):
    recipe = get_recipe_by_id(session, recipe_id)

    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")

    if file.content_type not in {"image/jpeg", "image/png", "image/webp", "image/gif"}:
        raise HTTPException(400, "Please upload a JPEG, PNG, WebP or GIF image.")
    file.file.seek(0, 2)
    size = file.file.tell()
    file.file.seek(0)
    if size == 0 or size > 10 * 1024 * 1024:
        raise HTTPException(400, "Images must be nonempty and no larger than 10 MB.")
    public_id = None
    try:
        upload_result = cloudinary.uploader.upload(
            file.file,
            folder=f"rabeas-recipes/{recipe_id}",
            resource_type="image",
            allowed_formats=["jpg", "png", "webp", "gif"],
            timeout=30,
        )

        image_url = upload_result["secure_url"]
        public_id = upload_result.get("public_id")

        image = add_recipe_image(
            session=session,
            recipe_id=recipe_id,
            image_url=image_url,
            public_id=public_id,
        )

        if image is None:
            raise HTTPException(status_code=404, detail="Recipe not found")

        return image

    except Exception as error:
        session.rollback()
        if public_id:
            session.add(ImageDeletion(public_id=public_id))
            session.commit()
        logger.exception("Image upload failed")
        raise HTTPException(
            status_code=400,
            detail="Could not upload the image. Please try again.",
        )


@app.get("/recipes/{recipe_id}/images", response_model=list[RecipeImageRead])
def list_recipe_images(
    recipe_id: int,
    session: Session = Depends(get_session),
):
    recipe = get_recipe_by_id(session, recipe_id)

    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")

    return get_recipe_images(session, recipe_id)


@app.put("/recipes/{recipe_id}/images/{image_id}/cover", response_model=RecipeImageRead)
def choose_cover_image(
    recipe_id: int,
    image_id: int,
    session: Session = Depends(get_session),
    _: bool = Depends(verify_admin_token),
):
    image = set_cover_image(session, recipe_id, image_id)

    if image is None:
        raise HTTPException(status_code=404, detail="Image not found")

    return image


@app.delete("/recipes/{recipe_id}/images/{image_id}")
def remove_recipe_image(
    recipe_id: int,
    image_id: int,
    session: Session = Depends(get_session),
    _: bool = Depends(verify_admin_token),
):
    image = delete_recipe_image(session, recipe_id, image_id)

    if image is None:
        raise HTTPException(status_code=404, detail="Image not found")

    return {"message": "Image deleted"}
