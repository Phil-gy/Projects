import json
import unittest
from unittest.mock import patch

from sqlalchemy import inspect, text
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel, create_engine

from app.crud import create_recipe, update_recipe, recipe_to_read
from app.schemas import RecipeCreate
from app.scraper_service import scrape_recipe_from_html
from app.step_service import align_step_details
from app.backup_service import export_backup, restore_backup


def page():
    # Minimal source-shaped fixture: visible step lists are absent from JSON-LD.
    # Quantities split across nodes and links must remain separate from prose.
    data = {"@type": "Recipe", "name": "Step ingredients example", "recipeIngredient": ["370 g Oreo-Kekse", "50 g Butter"],
            "recipeInstructions": [{"@type": "HowToSection", "name": "Base", "itemListElement": [
                {"@type": "HowToStep", "text": "Die Kekse fein zerbröseln."},
                {"@type": "HowToStep", "text": "Die Butter schmelzen und vermengen."},
                {"@type": "HowToStep", "text": "Den Boden kalt stellen."}]}]}
    return '<script type="application/ld+json">' + json.dumps(data) + '</script>' + '''
      <section><ul><li>370 g Oreo-Kekse</li><li>50 g Butter</li></ul></section>
      <ol class="recipe-steps">
        <li><h3>Schritt 1 Kekse zerbröseln</h3><ul><li><span>300</span> <span>g</span> <a>Oreo-Kekse</a></li></ul><p>Die Kekse fein zerbröseln.</p></li>
        <li><h3>Schritt 2 Butter schmelzen</h3><ul><li>50 g Butter</li><li>20 g unknown product</li></ul><p>Die Butter schmelzen und vermengen.</p></li>
        <li><h3>Schritt 3 Kühlen</h3><p>Den Boden kalt stellen.</p></li>
      </ol>
      <div id="comments"><ul><li>900 g Butter</li></ul><p>Die Butter schmelzen und vermengen.</p></div>'''


class StepExtractionTests(unittest.TestCase):
    def test_dom_step_lists_keep_their_own_quantities_without_global_or_comment_lists(self):
        recipe = scrape_recipe_from_html(page(), "https://eat.de/rezept/oreo-cheesecake/")
        details = recipe["instruction_details"]
        self.assertEqual(len(details), 3)
        self.assertEqual(details[0]["ingredients"], ["300 g Oreo-Kekse"])
        self.assertEqual(details[1]["ingredients"], ["50 g Butter"])
        self.assertEqual(details[0]["title"], "Kekse zerbröseln")
        self.assertEqual(details[2]["ingredients"], [])
        self.assertEqual(recipe["ingredients"], ["370 g Oreo-Kekse", "50 g Butter"])

    def test_explicit_json_ld_supplies_and_nested_sections_are_supported(self):
        data = {"@type": "Recipe", "name": "Example", "recipeIngredient": ["100 g butter"], "recipeInstructions": [
            {"@type": "HowToSection", "itemListElement": [{"@type": "HowToStep", "name": "Melt butter", "text": "Warm gently.", "supply": [{"@type": "HowToSupply", "name": "butter", "requiredQuantity": {"value": 50, "unitText": "g"}}]}]},
            {"@type": "HowToStep", "text": "Cool down."}]}
        recipe = scrape_recipe_from_html('<script type="application/ld+json">' + json.dumps(data) + '</script>', "https://example.com/recipe")
        self.assertEqual(recipe["instructions"], ["Warm gently.", "Cool down."])
        self.assertEqual(recipe["instruction_details"][0], {"text": "Warm gently.", "title": "Melt butter", "ingredients": ["50 g butter"]})
        self.assertEqual(recipe["instruction_details"][1]["ingredients"], [])

    def test_no_inference_from_text_or_from_global_ingredient_list(self):
        data = {"@type": "Recipe", "name": "Example", "recipeIngredient": ["100 g butter"], "recipeInstructions": ["Melt butter."]}
        recipe = scrape_recipe_from_html('<script type="application/ld+json">' + json.dumps(data) + '</script><body><ul><li>100 g butter</li></ul><p>Melt butter.</p></body>', "https://example.com/recipe")
        self.assertEqual(recipe["instruction_details"], [])
        wrapped = '<script type="application/ld+json">' + json.dumps(data) + '</script><div class="recipe"><section><ul><li>100 g butter</li></ul></section><section><p>Melt butter.</p></section></div>'
        self.assertEqual(scrape_recipe_from_html(wrapped, "https://example.com/recipe")["instruction_details"], [])

    def test_edited_or_ambiguous_steps_never_receive_another_steps_ingredients(self):
        details = [{"text": "Mix.", "title": "", "ingredients": ["100 g flour"]}, {"text": "Bake.", "title": "", "ingredients": ["50 g butter"]}]
        aligned = align_step_details(["Bake.", "Mix differently."], details)
        self.assertEqual(aligned[0]["ingredients"], ["50 g butter"])
        self.assertEqual(aligned[1]["ingredients"], [])
        self.assertEqual(align_step_details(["Mix.", "Mix."], details), [])


class StepStorageTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})
        SQLModel.metadata.create_all(self.engine)
        self.session = Session(self.engine)

    def tearDown(self):
        self.session.close(); self.engine.dispose()

    def test_import_save_read_edit_and_backup_restore_preserve_bound_step_data(self):
        draft = scrape_recipe_from_html(page(), "https://eat.de/rezept/oreo-cheesecake/")
        recipe = create_recipe(self.session, RecipeCreate.model_validate(draft))
        self.assertEqual(recipe_to_read(recipe).instruction_details[0].ingredients, ["300 g Oreo-Kekse"])
        # Older clients omit the optional field: unchanged steps keep their metadata.
        draft.pop("instruction_details")
        draft["title"] = "Updated title"
        recipe = update_recipe(self.session, recipe.id, RecipeCreate.model_validate(draft))
        self.assertEqual(recipe_to_read(recipe).instruction_details[1].ingredients, ["50 g Butter"])
        backup = export_backup(self.session)
        other = create_engine("sqlite://", poolclass=StaticPool)
        try:
            SQLModel.metadata.create_all(other)
            with Session(other) as target:
                restore_backup(target, backup)
                from app.models import Recipe
                self.assertEqual(recipe_to_read(target.get(Recipe, recipe.id)).instruction_details[0].ingredients, ["300 g Oreo-Kekse"])
        finally:
            other.dispose()
        draft["instructions"][0] = "Changed method."
        recipe = update_recipe(self.session, recipe.id, RecipeCreate.model_validate(draft))
        self.assertEqual(recipe_to_read(recipe).instruction_details[0].ingredients, [])
        self.assertEqual(recipe_to_read(recipe).instruction_details[1].ingredients, ["50 g Butter"])

    def test_migration_adds_column_to_existing_database_without_rewriting_recipes(self):
        from app.database import migrate_database
        old = create_engine("sqlite://", poolclass=StaticPool)
        try:
            with old.begin() as connection:
                connection.execute(text("CREATE TABLE recipe (id INTEGER PRIMARY KEY, title VARCHAR, rating FLOAT)"))
                connection.execute(text("INSERT INTO recipe(id, title, rating) VALUES (1, 'Keep me', 8)"))
            with patch("app.database.engine", old):
                migrate_database(); migrate_database()
            self.assertIn("instruction_details", {column["name"] for column in inspect(old).get_columns("recipe")})
            with old.connect() as connection:
                self.assertEqual(connection.execute(text("SELECT title, instruction_details FROM recipe")).one(), ("Keep me", "[]"))
        finally:
            old.dispose()

    def test_existing_recipe_refresh_requires_login_and_only_updates_matching_metadata(self):
        from fastapi.testclient import TestClient
        from app.main import app
        from app.database import get_session
        from app.auth import verify_admin_token
        imported = scrape_recipe_from_html(page(), "https://eat.de/rezept/oreo-cheesecake/")
        draft = {**imported, "instruction_details": []}
        recipe = create_recipe(self.session, RecipeCreate.model_validate(draft))
        before = (recipe.title, recipe.ingredients, recipe.instructions)
        app.dependency_overrides[get_session] = lambda: self.session
        try:
            client = TestClient(app)
            with patch("app.main.scrape_recipe_from_url", return_value=imported) as download:
                path = f"/recipes/{recipe.id}/refresh-step-ingredients"
                self.assertEqual(client.post(path).status_code, 401)
                download.assert_not_called()
                app.dependency_overrides[verify_admin_token] = lambda: True
                response = client.post(path)
                self.assertEqual(response.status_code, 200, response.text)
                self.assertEqual(response.json()["instruction_details"][0]["ingredients"], ["300 g Oreo-Kekse"])
                self.session.refresh(recipe)
                self.assertEqual((recipe.title, recipe.ingredients, recipe.instructions), before)
            with patch("app.main.scrape_recipe_from_url", return_value={"instruction_details": []}):
                self.assertEqual(client.post(path).status_code, 400)
                self.session.refresh(recipe)
                self.assertEqual(recipe_to_read(recipe).instruction_details[0].ingredients, ["300 g Oreo-Kekse"])
        finally:
            app.dependency_overrides.clear()
