import unittest

from unittest.mock import patch
import json
from app.import_sources import chefkoch_print_url, reject_recipe_collection_url
from app.scraper_service import scrape_recipe_from_url, scrape_recipe_from_html


class ImportSourceTests(unittest.TestCase):
    @patch("app.scraper_service.fetch_html")
    @patch("app.scraper_service.fetch_rendered_html")
    def test_rewe_collection_is_rejected_before_network_or_browser(self, browser, download):
        for url in ["https://www.rewe.de/rezeptsammlung/vegetarisch-nudel-pasta/", "https://rewe.de/rezeptsammlung/vegetarisch-nudel-pasta/?page=2", "https://www.rewe.de/rezepte/"]:
            with self.subTest(url=url), self.assertRaisesRegex(ValueError, "recipe collection, not an individual recipe"):
                scrape_recipe_from_url(url)
        download.assert_not_called()
        browser.assert_not_called()

    def test_saved_collection_cannot_import_a_random_embedded_recipe(self):
        sample = {"@type": "Recipe", "name": "Recommended dish", "recipeIngredient": ["1 onion"], "recipeInstructions": ["Cook."]}
        with self.assertRaisesRegex(ValueError, "recipe collection"):
            scrape_recipe_from_html('<script type="application/ld+json">' + json.dumps(sample) + '</script>', "https://www.rewe.de/rezeptsammlung/vegetarisch-nudel-pasta/")

    @patch("app.scraper_service.fetch_rendered_html")
    @patch("app.scraper_service.fetch_html")
    def test_individual_rewe_recipe_still_imports_without_browser(self, download, browser):
        url = "https://www.rewe.de/rezepte/spaghetti-knoblauch/"
        sample = {"@type": "Recipe", "name": "Test pasta", "recipeIngredient": ["500 g spaghetti", "6 cloves garlic"], "recipeInstructions": [{"@type": "HowToStep", "text": "Cook pasta."}], "totalTime": "PT15M", "recipeYield": "4"}
        download.return_value = '<script type="application/ld+json">' + json.dumps(sample) + '</script>'
        recipe = scrape_recipe_from_url(url)
        self.assertEqual(recipe["source_url"], url)
        self.assertEqual(recipe["ingredients"], sample["recipeIngredient"])
        self.assertEqual(recipe["instructions"], ["Cook pasta."])
        browser.assert_not_called()

    def test_exact_chefkoch_example_uses_public_print_view(self):
        url = "https://www.chefkoch.de/rezepte/1716741280411212/Apfel-Pfannkuchen.html"
        self.assertEqual(chefkoch_print_url(url), "https://www.chefkoch.de/rezepte/drucken/1716741280411212/Apfel-Pfannkuchen.html")
        self.assertEqual(chefkoch_print_url(url + "?tracking=yes#ingredients"), chefkoch_print_url(url))

    def test_no_fallback_for_unrelated_hosts_or_sensitive_paths(self):
        for url in ["https://chefkoch.de.evil.example/rezepte/123/Test.html",
                    "https://user:password@chefkoch.de/rezepte/123/Test.html",
                    "https://chefkoch.de:8443/rezepte/123/Test.html",
                    "http://chefkoch.de/rezepte/123/Test.html",
                    "https://www.chefkoch.de/login", "https://www.chefkoch.de/rezepte/drucken/123/Test.html"]:
            with self.subTest(url=url):
                self.assertIsNone(chefkoch_print_url(url))


if __name__ == "__main__":
    unittest.main()
