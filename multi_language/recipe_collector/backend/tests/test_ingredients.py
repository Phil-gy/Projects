import unittest
from unittest.mock import patch
from types import SimpleNamespace
from sqlalchemy.pool import StaticPool
from sqlmodel import SQLModel, Session, create_engine, select
from app.ingredient_service import parse_ingredient, match_recipes
from app.models import ShoppingItem, ShoppingOperation
from app.shopping_routes import sync_operation, SyncOperation


class IngredientTests(unittest.TestCase):
    def test_structure_preserves_original_and_distinguishes_food_variants(self):
        original = "125 g weiche Butter"
        parsed = parse_ingredient(original)
        self.assertEqual((parsed["original"], parsed["amount"], parsed["unit"], parsed["product"], parsed["preparation"], parsed["confidence"]), (original, "125", "g", "Butter", "weiche", "high"))
        self.assertNotEqual(parse_ingredient("1 l Milch")["canonical_product"], parse_ingredient("1 l Hafermilch")["canonical_product"])
        for original in ("2–3 Eier", "etwas Salz", "200 g Mehl, optional", "Für den Teig:"):
            self.assertEqual(parse_ingredient(original)["confidence"], "review")
        self.assertTrue(parse_ingredient("Für den Teig:")["is_heading"])
        self.assertEqual(parse_ingredient("½ TL Salz")["amount"], "1/2")

    def test_pantry_uses_products_and_bilingual_synonyms_only(self):
        recipes = [SimpleNamespace(id=1, ingredients=["Für den Teig:", "100 g Mehl", "2 Eier", "200 ml Milch"]), SimpleNamespace(id=2, ingredients=["200 ml Hafermilch"])]
        result = match_recipes(recipes, ["flour", "eggs", "milk"])
        self.assertEqual(len(result), 1)
        self.assertEqual(result[0]["missing"], [])
        self.assertEqual(result[0]["score"], 1)
        self.assertEqual(match_recipes(recipes, ["onions"]), [])


class AtomicShoppingTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://", poolclass=StaticPool)
        SQLModel.metadata.create_all(self.engine)
        self.session = Session(self.engine)

    def tearDown(self):
        self.session.close(); self.engine.dispose()

    def sync(self, operation_id, **kwargs):
        return sync_operation(SyncOperation(operation_id=operation_id, **kwargs), self.session)

    def test_failed_ack_rolls_back_add_edit_delete_and_batch(self):
        first = self.sync("atomic-seed-0001", kind="add", items=[{"name": "Milch", "quantity": "1 l"}])
        item_id = first["resolved_id"]
        operations = [dict(kind="update", target_id=item_id, changes={"quantity": "9 l"}), dict(kind="delete", target_id=item_id), dict(kind="add", items=[{"name": "Eier"}]), dict(kind="batch", items=[{"name": "Butter", "quantity": "100 g"}, {"name": "Mehl", "quantity": "500 g"}])]
        real_add = self.session.add
        for index, operation in enumerate(operations):
            operation_id = f"atomic-failure-{index}"
            def fail_ack(value, *args, **kwargs):
                if isinstance(value, ShoppingOperation):
                    raise RuntimeError("Simulated acknowledgement storage failure")
                return real_add(value, *args, **kwargs)
            with patch.object(self.session, "add", side_effect=fail_ack):
                with self.assertRaises(RuntimeError): self.sync(operation_id, **operation)
            items = self.session.exec(select(ShoppingItem)).all()
            self.assertEqual([(item.name, item.quantity) for item in items], [("Milch", "1 l")])
            self.assertIsNone(self.session.get(ShoppingOperation, operation_id))
        self.assertEqual(len(self.sync("atomic-seed-0001", kind="add", items=[{"name": "Milch", "quantity": "1 l"}])["items"]), 1)

    def test_review_blocks_merging_until_confirmed_and_keeps_originals(self):
        original = "100 g Butter, optional"
        result = self.sync("review-separate-0001", kind="batch", items=[{"name": "Butter", "quantity": "100 g", "original": "100 g Butter"}, {"name": "Butter", "quantity": "100 g", "original": original}])
        self.assertEqual(len(result["items"]), 2)
        self.assertTrue(any(original in item.source_lines for item in result["items"]))
        result = self.sync("review-confirmed-0001", kind="batch", items=[{"name": "Butter", "quantity": "50 g", "original": "50 g Butter, optional", "merge_confirmed": True}])
        self.assertEqual(len(result["items"]), 2)
        self.assertIn("150 g", [item.quantity for item in result["items"]])
        again = self.sync("review-confirmed-0001", kind="batch", items=[{"name": "Butter", "quantity": "50 g", "original": "50 g Butter, optional", "merge_confirmed": True}])
        self.assertEqual([item.quantity for item in result["items"]], [item.quantity for item in again["items"]])
        result = self.sync("review-units-0001", kind="batch", items=[{"name": "Butter", "quantity": "2 EL", "original": "2 EL Butter", "merge_confirmed": True}])
        self.assertEqual(len(result["items"]), 3)
