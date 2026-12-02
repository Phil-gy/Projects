import unittest
from unittest.mock import patch

from app.chefkoch_service import scrape_chefkoch_print
from app.http_service import WebsiteHTTPError
from app.scraper_service import scrape_recipe_from_url, scrape_recipe_from_html

URL = "https://www.chefkoch.de/rezepte/1716741280411212/Apfel-Pfannkuchen.html"
PRINT_HTML = """<h1>Test pancakes</h1><h2>Zutaten</h2><p>Für 2 Portionen</p>
<table><tr><td>200 g</td><td>Mehl</td></tr><tr><td>2</td><td>Eier</td></tr></table>
<h2>Zubereitung</h2><p>Mix the ingredients.</p><p>Bake until done.</p>
<h2>Kommentare</h2><p>Do not import this comment.</p>"""


class ScraperFallbackTests(unittest.TestCase):
    def test_chefkoch_print_parser_excludes_comments(self):
        result = scrape_chefkoch_print(PRINT_HTML, URL)
        self.assertEqual(result["ingredients"], ["200 g Mehl", "2 Eier"])
        self.assertEqual(result["instructions"], ["Mix the ingredients.", "Bake until done."])
        self.assertEqual(result["servings"], "2 Portionen")

    def test_print_total_time_is_not_confused_with_prep_time(self):
        html = PRINT_HTML.replace("<h2>Zubereitung</h2>", "<h2>Zubereitung</h2><div>25 Min. Gesamtzeit</div><div>10 Min. Arbeitszeit</div>")
        self.assertEqual(scrape_chefkoch_print(html, URL)["total_time"], 25)

    @patch("app.scraper_service.fetch_html", side_effect=[WebsiteHTTPError(403), PRINT_HTML])
    def test_403_tries_print_once_and_preserves_original_source(self, fetch):
        result = scrape_recipe_from_url(URL)
        self.assertEqual(result["source_url"], URL)
        self.assertTrue(result["ingredients"])
        self.assertEqual(fetch.call_count, 2)
        self.assertIn("/rezepte/drucken/", fetch.call_args.args[0])

    @patch("app.scraper_service.fetch_html", side_effect=WebsiteHTTPError(429))
    def test_rate_limit_is_not_retried(self, fetch):
        with self.assertRaises(WebsiteHTTPError):
            scrape_recipe_from_url(URL)
        self.assertEqual(fetch.call_count, 1)

    @patch("app.scraper_service.fetch_html", side_effect=WebsiteHTTPError(403))
    def test_blocked_unrelated_site_does_not_get_chefkoch_fallback(self, fetch):
        with self.assertRaises(WebsiteHTTPError):
            scrape_recipe_from_url("https://example.com/recipe")
        self.assertEqual(fetch.call_count, 1)

    @patch("app.scraper_service.fetch_html", side_effect=AssertionError("Saved HTML must not be fetched"))
    def test_saved_html_uses_same_parsers_without_network(self, _):
        result = scrape_recipe_from_html(PRINT_HTML, URL)
        self.assertTrue(result["ingredients"])

    @patch("app.scraper_service.scrape_with_json_ld")
    @patch("app.scraper_service.scrape_with_recipe_scrapers")
    def test_partial_first_parser_does_not_hide_complete_fallback(self, primary, fallback):
        primary.return_value = dict(title="Soup", source_url="https://example.com", ingredients=["1 onion"], instructions=[])
        fallback.return_value = primary.return_value | dict(instructions=["Cook."])
        result = scrape_recipe_from_html("<html></html>", "https://example.com")
        self.assertEqual(result["instructions"], ["Cook."])

    def test_nonrecipe_html_is_rejected(self):
        with self.assertRaises(ValueError):
            scrape_recipe_from_html("<html><h1>Access denied</h1></html>", URL)


if __name__ == "__main__":
    unittest.main()
