import unittest

from pydantic import ValidationError

from app.schemas import RecipeCreate, RecipeDraft
from app.unit_service import convert_ingredient_units


class UnitTests(unittest.TestCase):
    def test_conversions(self):
        for original, expected in [
            ("1 cup brown sugar", "220 g brown sugar"),
            ("½ cup flour", "60 g flour"),
            ("1½ cup flour", "180 g flour"),
            ("1 1/2 cup flour", "180 g flour"),
            ("1 cup almond milk", "240 ml almond milk"),
        ]:
            with self.subTest(original=original):
                result, warnings = convert_ingredient_units(original)
                self.assertEqual(result, expected)
                self.assertEqual(warnings, [])

    def test_unknown_ingredient_is_not_matched_as_a_substring(self):
        result, warnings = convert_ingredient_units("1 cup cornstarch")
        self.assertNotIn("165 g", result)
        self.assertTrue(warnings)

    def test_invalid_fraction_produces_warning(self):
        result, warnings = convert_ingredient_units("1/0 cup flour")
        self.assertEqual(result, "1/0 cup flour")
        self.assertTrue(warnings)


class SchemaTests(unittest.TestCase):
    def setUp(self):
        self.valid = dict(title="Soup", source_url="Manual recipe", ingredients=["1 onion"], instructions=["Cook."])

    def test_invalid_values_rejected(self):
        for changes in [dict(title=" "), dict(ingredients=[]), dict(instructions=[" "]),
                        dict(rating=99), dict(rating=float("nan")), dict(total_time=-5),
                        dict(source_url="javascript:alert(1)"), dict(image_url="javascript:alert(1)")]:
            with self.subTest(changes=changes), self.assertRaises(ValidationError):
                RecipeCreate(**(self.valid | changes))

    def test_valid_recipe(self):
        self.assertEqual(RecipeCreate(**self.valid, rating=9.5).rating, 9.5)

    def test_incomplete_import_can_be_reviewed_but_not_saved(self):
        draft = RecipeDraft(**(self.valid | dict(instructions=[])))
        self.assertEqual(draft.ingredients, ["1 onion"])
        with self.assertRaises(ValidationError):
            RecipeCreate.model_validate(draft.model_dump())


if __name__ == "__main__":
    unittest.main()
