import os
import unittest
from unittest.mock import patch

os.environ.setdefault("DATABASE_URL", "sqlite://")

from sqlalchemy import event
from sqlmodel import SQLModel, Session, create_engine, select
from fastapi import HTTPException

from app.crud import create_recipe, add_recipe_image, delete_recipe, delete_recipe_image, get_recipe_images
from app.models import Recipe, ImageDeletion
from app.schemas import RecipeCreate
from app.image_service import process_image_deletions
from app.login_service import record_login_attempt
from app import database


class DatabaseTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")

        @event.listens_for(self.engine, "connect")
        def foreign_keys(connection, _):
            connection.execute("PRAGMA foreign_keys=ON")

        SQLModel.metadata.create_all(self.engine)
        self.session = Session(self.engine)
        self.recipe = create_recipe(self.session, RecipeCreate(title="Soup", source_url="Manual recipe",
                                     ingredients=["1 onion"], instructions=["Cook"]))

    def tearDown(self):
        self.session.close()
        self.engine.dispose()

    def test_delete_cover_selects_replacement(self):
        first = add_recipe_image(self.session, self.recipe.id, "https://example.com/one.jpg", "one")
        second = add_recipe_image(self.session, self.recipe.id, "https://example.com/two.jpg", "two")
        delete_recipe_image(self.session, self.recipe.id, first.id)
        self.session.refresh(self.recipe)
        self.assertEqual(self.recipe.image_url, second.image_url)
        self.assertTrue(get_recipe_images(self.session, self.recipe.id)[0].is_cover)
        delete_recipe_image(self.session, self.recipe.id, second.id)
        self.session.refresh(self.recipe)
        self.assertIsNone(self.recipe.image_url)

    def test_delete_recipe_cleans_children_and_queues_cloud_cleanup(self):
        recipe_id = self.recipe.id
        add_recipe_image(self.session, recipe_id, "https://example.com/image.jpg", "cloud-id")
        self.assertTrue(delete_recipe(self.session, recipe_id))
        self.assertIsNone(self.session.get(Recipe, recipe_id))
        self.assertEqual(get_recipe_images(self.session, recipe_id), [])
        self.assertEqual(self.session.exec(select(ImageDeletion)).one().public_id, "cloud-id")

    def test_cloud_cleanup_retries_after_failure(self):
        self.session.add(ImageDeletion(public_id="retry-me"))
        self.session.commit()
        with patch("app.image_service.cloudinary.uploader.destroy", side_effect=RuntimeError("offline")):
            process_image_deletions(self.session)
        self.assertEqual(len(self.session.exec(select(ImageDeletion)).all()), 1)
        with patch("app.image_service.cloudinary.uploader.destroy", return_value={"result": "ok"}):
            process_image_deletions(self.session)
        self.assertEqual(self.session.exec(select(ImageDeletion)).all(), [])

    def test_login_budget(self):
        for _ in range(10):
            record_login_attempt(self.session, "client")
        with self.assertRaises(HTTPException) as error:
            record_login_attempt(self.session, "client")
        self.assertEqual(error.exception.status_code, 429)

    def test_migration_is_repeatable(self):
        with patch.object(database, "engine", self.engine):
            database.migrate_database()
            database.migrate_database()


if __name__ == "__main__":
    unittest.main()
