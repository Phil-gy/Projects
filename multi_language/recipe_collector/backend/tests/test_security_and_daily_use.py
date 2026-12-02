import os
import time
import unittest
from unittest.mock import patch

os.environ.setdefault("DATABASE_URL", "sqlite://")
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from sqlalchemy.pool import StaticPool
from sqlmodel import SQLModel, Session, create_engine, select
from app.models import AdminSession, Recipe, RecipeImage
from app.auth import create_admin_session, verify_admin_token, revoke_session
from app.database import get_session
from app.shopping_routes import router
from app.backup_service import export_backup, restore_backup
from app.duplicate_service import canonical_source, reject_duplicate


class DailyUseTests(unittest.TestCase):
    def setUp(self):
        self.environment = patch.dict(os.environ, {"ADMIN_PASSWORD": "test-password-only-1234", "JWT_SECRET": "test-secret-with-more-than-32-characters"})
        self.environment.start()
        self.engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        SQLModel.metadata.create_all(self.engine)
        self.session = Session(self.engine)

    def tearDown(self):
        self.session.close(); self.engine.dispose(); self.environment.stop()

    def test_session_hash_expiry_revoke_and_password_rotation(self):
        short, short_expiry = create_admin_session(self.session)
        token, expiry = create_admin_session(self.session, True)
        self.assertAlmostEqual(short_expiry - time.time(), 12 * 3600, delta=5)
        self.assertAlmostEqual(expiry - time.time(), 30 * 86400, delta=5)
        records = self.session.exec(select(AdminSession)).all()
        self.assertTrue(all(item.token_hash not in (token, short) for item in records))
        self.assertTrue(verify_admin_token("Bearer " + token, self.session))
        with patch.dict(os.environ, {"ADMIN_PASSWORD": "different-test-password"}):
            with self.assertRaises(HTTPException): verify_admin_token("Bearer " + token, self.session)
        revoke_session(self.session, "Bearer " + token)
        with self.assertRaises(HTTPException): verify_admin_token("Bearer " + token, self.session)
        with patch("app.auth.time.time", return_value=expiry + 1):
            with self.assertRaises(HTTPException): verify_admin_token("Bearer " + short, self.session)

    def client(self):
        app = FastAPI(); app.include_router(router)
        app.dependency_overrides[verify_admin_token] = lambda: True
        app.dependency_overrides[get_session] = lambda: self.session
        return TestClient(app)

    def test_offline_retry_merges_compatible_units_once_and_preserves_variants(self):
        with self.client() as client:
            first = {"operation_id": "recipe-batch-0001", "kind": "batch", "items": [{"name": "Milch", "quantity": "500 ml"}, {"name": "Milk", "quantity": "1 l"}, {"name": "Hafermilch", "quantity": "1 l"}, {"name": "Milch", "quantity": "2 EL"}]}
            result = client.post("/shopping-items/sync", json=first)
            self.assertEqual(result.status_code, 200, result.text)
            items = result.json()["items"]
            self.assertEqual(len(items), 3)
            self.assertIn("1500 ml", [item["quantity"] for item in items])
            again = client.post("/shopping-items/sync", json=first).json()["items"]
            self.assertEqual(items, again)
            self.assertEqual(client.get("/shopping-items").status_code, 200)

    def test_offline_add_then_edit_complete_delete_by_reference(self):
        with self.client() as client:
            response = client.post("/shopping-items/sync", json={"operation_id": "offline-create-0001", "kind": "add", "items": [{"name": "Tomaten", "quantity": "3"}]})
            self.assertEqual(response.status_code, 200, response.text)
            item_id = response.json()["resolved_id"]
            edit = {"operation_id": "offline-update-0001", "kind": "update", "target_ref": "offline-create-0001", "changes": {"quantity": "", "completed": True}}
            result = client.post("/shopping-items/sync", json=edit)
            self.assertEqual(result.status_code, 200, result.text)
            self.assertEqual(result.json()["items"][0]["quantity"], "")
            self.assertTrue(result.json()["items"][0]["completed"])
            for _ in range(2):
                result = client.post("/shopping-items/sync", json={"operation_id": "offline-delete-0001", "kind": "delete", "target_id": item_id})
                self.assertEqual(result.json()["items"], [])

    def test_batch_ingredient_can_be_checked_off_before_its_first_sync(self):
        with self.client() as client:
            batch = {"operation_id": "offline-recipe-0001", "kind": "batch", "items": [{"name": "Milch", "quantity": "500 ml"}, {"name": "Eier", "quantity": "2"}]}
            response = client.post("/shopping-items/sync", json=batch)
            self.assertEqual(response.status_code, 200, response.text)
            operation = {"operation_id": "offline-check-0001", "kind": "update", "target_ref": batch["operation_id"], "target_index": 1, "changes": {"completed": True}}
            response = client.post("/shopping-items/sync", json=operation)
            self.assertEqual(response.status_code, 200, response.text)
            by_name = {item["name"]: item for item in response.json()["items"]}
            self.assertTrue(by_name["Eier"]["completed"])
            self.assertFalse(by_name["Milch"]["completed"])

    def test_invalid_sync_payloads_are_validation_errors(self):
        with self.client() as client:
            for operation in [
                {"operation_id": "invalid-add-0001", "kind": "add", "items": []},
                {"operation_id": "invalid-batch-0001", "kind": "batch"},
                {"operation_id": "invalid-update-0001", "kind": "update", "target_id": 1, "changes": {"name": "   "}},
            ]:
                self.assertEqual(client.post("/shopping-items/sync", json=operation).status_code, 422)

    def test_backup_roundtrip_refuses_overwrite_and_omits_authentication(self):
        self.session.add(Recipe(id=12, title="Test", source_url="Manual recipe", ingredients='["1 Ei"]', instructions='["Kochen"]'))
        self.session.flush()
        self.session.add(RecipeImage(id=4, recipe_id=12, image_url="https://example.com/image.jpg"))
        self.session.commit()
        create_admin_session(self.session)
        backup = export_backup(self.session)
        self.assertNotIn("adminsession", str(backup).lower())
        with self.assertRaises(ValueError): restore_backup(self.session, backup)
        other = create_engine("sqlite://")
        SQLModel.metadata.create_all(other)
        with Session(other) as target:
            restore_backup(target, backup)
            self.assertEqual(export_backup(target)["recipes"], backup["recipes"])
            self.assertEqual(export_backup(target)["images"], backup["images"])
            target.add(Recipe(title="Next", source_url="Manual recipe", ingredients="[]", instructions="[]")); target.commit()
        other.dispose()

    def test_duplicate_urls_ignore_tracking_but_preserve_meaningful_parameters(self):
        source = "https://www.example.com/recipe?utm_source=x&version=2#ingredients"
        self.assertEqual(canonical_source(source), "https://example.com/recipe?version=2")
        self.assertNotEqual(canonical_source(source), canonical_source("https://example.com/recipe?version=3"))
        self.session.add(Recipe(title="Test", source_url=source, ingredients="[]", instructions="[]")); self.session.commit()
        with self.assertRaises(HTTPException) as error: reject_duplicate(self.session, "http://example.com/recipe?version=2")
        self.assertEqual(error.exception.status_code, 409)


if __name__ == "__main__": unittest.main()
