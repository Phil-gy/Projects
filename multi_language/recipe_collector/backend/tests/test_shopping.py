import os
import unittest

os.environ.setdefault("DATABASE_URL", "sqlite://")

from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlmodel import SQLModel, Session, create_engine
from sqlalchemy.pool import StaticPool

from app.auth import verify_admin_token
from app.database import get_session
from app.shopping_routes import router
from app.shopping_service import ShoppingItemCreate, add_item, list_items, set_completed


class ShoppingTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        SQLModel.metadata.create_all(self.engine)
        self.app = FastAPI()
        self.app.include_router(router)
        def session():
            with Session(self.engine) as value:
                yield value
        self.app.dependency_overrides[get_session] = session
        self.client = TestClient(self.app)

    def tearDown(self):
        self.client.close()
        self.engine.dispose()

    def authorize(self):
        self.app.dependency_overrides[verify_admin_token] = lambda: True

    def test_list_and_changes_require_login(self):
        self.assertEqual(self.client.get("/shopping-items").status_code, 401)
        self.assertEqual(self.client.post("/shopping-items", json={"name": "Milk"}).status_code, 401)
        self.assertEqual(self.client.patch("/shopping-items/1", json={"completed": True}).status_code, 401)

    def test_add_complete_restore_and_read_from_another_session(self):
        self.authorize()
        response = self.client.post("/shopping-items", json={"name": "Milk", "quantity": "2 litres", "icon_key": "milk"})
        self.assertEqual(response.status_code, 200)
        item = response.json()
        self.assertFalse(item["completed"])
        self.assertTrue(self.client.patch(f"/shopping-items/{item['id']}", json={"completed": True}).json()["completed"])
        with Session(self.engine) as session:
            self.assertTrue(list_items(session)[0].completed)
        self.assertFalse(self.client.patch(f"/shopping-items/{item['id']}", json={"completed": False}).json()["completed"])
        self.assertEqual(self.client.get("/shopping-items").json()[0]["quantity"], "2 litres")

    def test_readding_bought_product_reuses_record_and_clears_old_amount(self):
        with Session(self.engine) as session:
            first = add_item(session, ShoppingItemCreate(name="  Milk  ", quantity="1 litre", icon_key="milk"))
            original_id = first.id
            set_completed(session, original_id, True)
            second = add_item(session, ShoppingItemCreate(name="MILK"))
            self.assertEqual(second.id, original_id)
            self.assertEqual(second.quantity, "")
            self.assertEqual(second.icon_key, "milk")
            self.assertFalse(second.completed)
            self.assertEqual(len(list_items(session)), 1)

    def test_explicit_completion_is_idempotent_and_missing_item_is_404(self):
        self.authorize()
        item = self.client.post("/shopping-items", json={"name": "Apples"}).json()
        for _ in range(2):
            self.assertTrue(self.client.patch(f"/shopping-items/{item['id']}", json={"completed": True}).json()["completed"])
        self.assertEqual(self.client.patch("/shopping-items/999", json={"completed": True}).status_code, 404)

    def test_catalogue_readd_keeps_needed_amount_and_deduplicates_exact_synonyms(self):
        with Session(self.engine) as session:
            first = add_item(session, ShoppingItemCreate(name="Milk", quantity="1 l"))
            second = add_item(session, ShoppingItemCreate(name="Milch"))
            self.assertEqual(first.id, second.id)
            self.assertEqual(second.quantity, "1 l")
            self.assertEqual(second.name, "Milch")
            other = add_item(session, ShoppingItemCreate(name="Hafermilch", quantity="1 l"))
            self.assertNotEqual(other.id, second.id)

    def test_invalid_names_and_asset_paths_rejected(self):
        for values in [dict(name=" "), dict(name="x" * 121), dict(name="x", icon_key="../../x"), dict(name="x", quantity="x" * 81), dict(name="\ufb03" * 120), dict(name="bad\x00name")]:
            with self.subTest(values=values), self.assertRaises(ValidationError):
                ShoppingItemCreate(**values)


if __name__ == "__main__":
    unittest.main()
