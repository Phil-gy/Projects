import unittest

from app.text_import_service import recipe_from_text


class TextImportTests(unittest.TestCase):
    def test_mobile_copy_with_german_headings(self):
        result = recipe_from_text("Test pancakes\nZutaten:\nFür 2 Portionen\n200 g | Mehl\n2 Eier\nZubereitung\n1\nAlles mischen.\n2. In der Pfanne backen.\nKommentare\nIgnore me", "https://example.com/recipe")
        self.assertEqual(result["title"], "Test pancakes")
        self.assertEqual(result["ingredients"], ["200 g Mehl", "2 Eier"])
        self.assertEqual(result["instructions"], ["Alles mischen.", "In der Pfanne backen."])

    def test_english_headings_and_bullets(self):
        result = recipe_from_text("Soup\nIngredients\n- 1 onion\nMethod:\n1. Cook.", "https://example.com")
        self.assertEqual(result["ingredients"], ["1 onion"])
        self.assertEqual(result["instructions"], ["Cook."])

    def test_missing_sections_rejected_instead_of_inventing_content(self):
        for text in ["Access denied", "Ingredients\n1 onion", "Instructions\nCook."]:
            with self.subTest(text=text), self.assertRaises(ValueError):
                recipe_from_text(text, "https://example.com")
