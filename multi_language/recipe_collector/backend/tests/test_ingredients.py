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


class ShoppingMergeRegressionTests(AtomicShoppingTests):
    def test_fraction_package_and_equivalent_units_merge_and_retry_once(self):
        cases = [
            ("Salz", "1/2 TL", "½ tsp", "1 tl"),
            ("Salz", "1/3 TL", "1/3 TL", "2/3 tl"),
            ("Salz", "1½ TL", "0,5 TL", "2 tl"),
            ("Vanillezucker", "1 Pck.", "2 Packung", "3 Pck."),
            ("Vanillezucker", "1 packet", "2 Packungen", "3 Pck."),
            ("Tomaten", "1 Dose", "2 cans", "3 Dose"),
            ("Butter", "250 Gramm", "0,5 kg", "750 g"),
            ("Milch", "0,5 l", "250 ml", "750 ml"),
            ("Eier", "2 Stück", "1 pcs", "3"),
        ]
        for index, (name, first, second, expected) in enumerate(cases):
            with self.subTest(name=name, first=first):
                # Separate database state for each example; exercise the real sync endpoint.
                for item in self.session.exec(select(ShoppingItem)).all(): self.session.delete(item)
                self.session.commit()
                self.sync(f"merge-seed-{index:04}", kind="add", items=[{"name": name, "quantity": first}])
                operation = dict(kind="batch", items=[{"name": name, "quantity": second}])
                result = self.sync(f"merge-recipe-{index:04}", **operation)
                self.assertEqual([(i.name, i.quantity) for i in result["items"]], [(name, expected)])
                repeated = self.sync(f"merge-recipe-{index:04}", **operation)
                self.assertEqual([i.quantity for i in repeated["items"]], [expected])

    def test_packaging_and_simple_preparation_are_parsed_and_merge(self):
        for line, product, unit in [("1 Packung Vanillezucker", "Vanillezucker", "Packung"), ("100 g kalte Butter", "Butter", "g"), ("100 g Butter (kalt)", "Butter", "g"), ("100 g geriebener Parmesan", "Parmesan", "g")]:
            parsed = parse_ingredient(line)
            self.assertEqual((parsed["product"], parsed["unit"], parsed["confidence"]), (product, unit, "high"))
        self.sync("merge-legacy-0001", kind="add", items=[{"name": "Butter (kalt)", "quantity": "100 g"}])
        result = self.sync("merge-legacy-0002", kind="batch", items=[{"name": "Butter", "quantity": "150 g", "original": "150 g weiche Butter"}])
        self.assertEqual([(i.name, i.quantity) for i in result["items"]], [("Butter (kalt)", "250 g")])
        self.assertIn("150 g weiche Butter", result["items"][0].source_lines)

    def test_unsafe_units_food_variants_and_explicit_review_stay_separate(self):
        drafts = [
            {"name": "Milch", "quantity": "1 l", "original": "1 l Milch"},
            {"name": "Hafermilch", "quantity": "1 l", "original": "1 l Hafermilch"},
            {"name": "Milch", "quantity": "100 g", "original": "100 g Milch"},
            {"name": "Milch", "quantity": "1 l", "original": "1 l Milch", "keep_separate": True},
            {"name": "Milch", "quantity": "1–2 l", "original": "1–2 l Milch"},
            {"name": "Milch", "quantity": "1 l", "original": "1 l Milch, optional"},
        ]
        result = self.sync("merge-safety-0001", kind="batch", items=drafts)
        self.assertEqual(len(result["items"]), len(drafts))
        result = self.sync("merge-safety-0002", kind="batch", items=[{"name": "Milch", "quantity": "0,5 l", "original": "0,5 l Milch"}])
        self.assertEqual(len(result["items"]), len(drafts))
        self.assertEqual(sum(i.quantity == "1500 ml" for i in result["items"]), 1)

    def test_unknown_units_and_invalid_fractions_are_not_added_together(self):
        from app.shopping_service import parse_quantity
        for quantity in ("1/0 TL", "1–2 g", "etwas", "1 Becher", "100 g extra"):
            self.assertIsNone(parse_quantity(quantity))

    def test_flour_spelling_merges_without_mixing_types_or_grains(self):
        first = self.sync("merge-flour-0001", kind="batch", items=[
            {"name": "Mehl Typ 405", "quantity": "375 g", "original": "375 g Mehl Typ 405"},
            {"name": "Mehl Type405", "quantity": "125 Gramm", "original": "125 Gramm Mehl Type405"},
            {"name": "Mehl Typ 550", "quantity": "200 g", "original": "200 g Mehl Typ 550"},
            {"name": "Weizenmehl", "quantity": "100 g", "original": "100 g Weizenmehl"},
            {"name": "Mehl", "quantity": "250 g", "original": "250 g Mehl"},
            {"name": "flour", "quantity": "250 grams", "original": "250 grams flour"},
            {"name": "Dinkelmehl", "quantity": "200 g", "original": "200 g Dinkelmehl"},
        ])
        self.assertEqual(len(first["items"]), 5)
        self.assertEqual(sum(i.quantity == "500 g" for i in first["items"]), 2)
        from app.product_service import product_key
        self.assertNotEqual(product_key("Mehl Typ 405"), product_key("Mehl Typ 550"))
        self.assertNotEqual(product_key("Mehl"), product_key("Weizenmehl"))
        self.assertNotEqual(product_key("Mehl"), product_key("Dinkelmehl"))

    def test_new_exact_translation_synonyms_do_not_use_broad_artwork_aliases(self):
        self.sync("merge-synonyms-0001", kind="batch", items=[
            {"name": "Puderzucker", "quantity": "100 g", "original": "100 g Puderzucker"},
            {"name": "icing sugar", "quantity": "50 g", "original": "50 g icing sugar"},
            {"name": "Zucker", "quantity": "100 g", "original": "100 g Zucker"},
            {"name": "Mandeln", "quantity": "100 g", "original": "100 g Mandeln"},
            {"name": "gemahlene Mandeln", "quantity": "100 g", "original": "100 g gemahlene Mandeln"},
        ])
        items = self.session.exec(select(ShoppingItem)).all()
        self.assertEqual(len(items), 4)
        self.assertIn("150 g", [i.quantity for i in items])
