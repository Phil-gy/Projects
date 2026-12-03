import json
import time
import sys
from types import ModuleType, SimpleNamespace
import unittest
from html import escape
from unittest.mock import patch, MagicMock

from app.http_service import WebsiteHTTPError, public_target
from app.instagram_service import scrape_instagram_recipe, scrape_instagram_recipe_from_url, instagram_post_url
from app.scraper_service import scrape_recipe_from_html
from app.import_http_service import fetch_import_html, fetch_browser_http

URL = "https://www.instagram.com/reel/DgUvJ0GRwol/?avpt=share-token"
CAPTION = "Veganer Nashville Crispy Chicken Burger\nZutaten\nFürs Fake Chicken:\n- 50g Soja Medaillons\n- 2 EL Gemüsebouillon\nZubereitung\n- Soja Medaillons in heißem Wasser ziehen lassen.\n- Danach gut ausdrücken."
HTML = '<meta property="og:description" content="' + escape('3,714 likes, 113 comments - leggaingruen am November 29, 2026: "' + CAPTION + '"', quote=True) + '">'


class InstagramReliabilityTests(unittest.TestCase):
    def setUp(self):
        embed = patch("app.instagram_service.fetch_instagram_oembed", side_effect=ValueError("No embed caption in this test"))
        embed.start()
        self.addCleanup(embed.stop)

    def test_user_reel_shape_and_localized_caption_prefix(self):
        self.assertEqual(instagram_post_url(URL), "https://www.instagram.com/reel/DgUvJ0GRwol/")
        self.assertEqual(instagram_post_url("https://instagram.com/leggaingruen/reel/DgUvJ0GRwol/"), instagram_post_url(URL))
        recipe = scrape_instagram_recipe(HTML, URL)
        self.assertEqual(recipe["title"], "Veganer Nashville Crispy Chicken Burger")
        self.assertIn("50g Soja Medaillons", recipe["ingredients"])
        self.assertEqual(len(recipe["instructions"]), 2)
        self.assertEqual(scrape_recipe_from_html(HTML, URL)["category"], "Instagram")

    @patch("app.instagram_service.browser_import_enabled", return_value=True)
    @patch("app.instagram_service.fetch_rendered_html", return_value=HTML)
    @patch("app.instagram_service.fetch_html", side_effect=WebsiteHTTPError(403))
    def test_reel_reaches_browser_after_normal_and_embed_fail(self, download, browser, enabled):
        recipe = scrape_instagram_recipe_from_url(URL)
        self.assertTrue(recipe["ingredients"] and recipe["instructions"])
        self.assertEqual(download.call_count, 2)
        browser.assert_called_once_with("https://www.instagram.com/reel/DgUvJ0GRwol/")
        self.assertIn("embed/captioned/", download.call_args.args[0])

    @patch("app.instagram_service.browser_import_enabled", return_value=False)
    @patch("app.instagram_service.fetch_html", side_effect=['<meta property="og:description" content="Soup\nIngredients\n1 onion">', HTML])
    def test_partial_caption_does_not_skip_complete_embed(self, download, enabled):
        self.assertTrue(scrape_instagram_recipe_from_url(URL)["instructions"])
        self.assertEqual(download.call_count, 2)

    @patch("app.instagram_service.fetch_rendered_html")
    @patch("app.instagram_service.fetch_html", side_effect=WebsiteHTTPError(429))
    def test_rate_limit_stops_without_another_transport(self, download, browser):
        with self.assertRaises(WebsiteHTTPError): scrape_instagram_recipe_from_url(URL)
        download.assert_called_once(); browser.assert_not_called()

    def test_full_matching_caption_beats_truncated_meta_and_other_posts(self):
        truncated = '<meta property="og:description" content="Burger\nIngredients\n1 onion">'
        data = {"items": [{"code": "DIFFERENT", "caption": {"text": CAPTION.replace("Burger", "Wrong recipe") + "\nMore ingredients\n10 onions"}}, {"code": "DgUvJ0GRwol", "caption": {"text": CAPTION}}]}
        recipe = scrape_instagram_recipe(truncated + '<script type="application/json">' + json.dumps(data) + '</script>', URL)
        self.assertEqual(recipe["title"], "Veganer Nashville Crispy Chicken Burger")
        self.assertTrue(recipe["instructions"])

    def test_login_html_is_not_mistaken_for_recipe(self):
        with self.assertRaises(ValueError):
            scrape_instagram_recipe('<meta name="description" content="Log in to Instagram to see recipes">', URL)


class TransportReliabilityTests(unittest.TestCase):
    @patch("app.import_http_service.fetch_browser_http", return_value="<html>recipe</html>")
    @patch("app.import_http_service.fetch_html", side_effect=WebsiteHTTPError(403))
    def test_tls_fallback_is_bounded_and_preserves_url(self, ordinary, compatible):
        deadline = time.monotonic() + 18
        self.assertEqual(fetch_import_html("https://example.com", deadline=deadline), "<html>recipe</html>")
        compatible.assert_called_once_with("https://example.com", deadline=deadline)
        self.assertLessEqual(ordinary.call_args.kwargs["deadline"], deadline)

    @patch("app.import_http_service.fetch_browser_http")
    @patch("app.import_http_service.fetch_html", side_effect=WebsiteHTTPError(401))
    def test_auth_failure_does_not_try_compatible_transport(self, ordinary, compatible):
        with self.assertRaises(WebsiteHTTPError): fetch_import_html("https://example.com")
        compatible.assert_not_called()

    def test_ipv4_preferred_only_after_all_dns_answers_are_validated(self):
        records = [(10, 1, 6, "", ("2606:4700:4700::1111", 443)), (2, 1, 6, "", ("1.1.1.1", 443))]
        with patch("app.http_service.socket.getaddrinfo", return_value=records):
            self.assertEqual(public_target("https://example.com")[-1], "1.1.1.1")
        records.append((2, 1, 6, "", ("127.0.0.1", 443)))
        with patch("app.http_service.socket.getaddrinfo", return_value=records):
            with self.assertRaises(ValueError): public_target("https://example.com")

    def test_modern_nested_recipe_schema_is_supported(self):
        data = {"@graph": [{"@type": "https://schema.org/Recipe", "name": "Test pancakes", "recipeYield": 2, "recipeIngredient": ["200 g flour"], "recipeInstructions": [{"@type": ["https://schema.org/HowToSection"], "itemListElement": [{"@type": "https://schema.org/HowToStep", "text": "Mix ingredients."}]}]}]}
        recipe = scrape_recipe_from_html('<script type="application/ld+json">' + json.dumps(data) + '</script>', "https://example.com/recipe")
        self.assertEqual(recipe["instructions"], ["Mix ingredients."])
        self.assertEqual(recipe["servings"], "2")


class CompatibleHttpBoundaryTests(unittest.TestCase):
    def setUp(self):
        self.session = MagicMock()
        self.session.return_value.__enter__.return_value = self.session.return_value
        self.curl = ModuleType("curl_cffi")
        self.curl.CurlOpt = SimpleNamespace(RESOLVE="resolve", PROXY="proxy", NOPROXY="noproxy", HTTP_VERSION="version")
        self.curl.CurlHttpVersion = SimpleNamespace(V2TLS="v2tls")
        self.requests = ModuleType("curl_cffi.requests")
        self.requests.Session = self.session
        self.requests.RequestsError = RuntimeError
        self.modules = patch.dict(sys.modules, {"curl_cffi": self.curl, "curl_cffi.requests": self.requests})
        self.modules.start()

    def tearDown(self):
        self.modules.stop()

    @patch("app.import_http_service.public_target", return_value=("https", "example.com", 443, "1.1.1.1"))
    def test_pins_dns_verifies_tls_and_disables_automatic_redirects(self, target):
        def download(url, **kwargs):
            kwargs["content_callback"](b"<html>recipe</html>")
            return SimpleNamespace(status_code=200, headers={"Content-Type": "text/html"})
        self.session.return_value.get.side_effect = download
        self.assertIn("recipe", fetch_browser_http("https://example.com", deadline=time.monotonic() + 10))
        self.assertEqual(self.session.call_args.kwargs["curl_options"]["resolve"], ["example.com:443:1.1.1.1"])
        self.assertFalse(self.session.call_args.kwargs["trust_env"])
        self.assertTrue(self.session.return_value.get.call_args.kwargs["verify"])
        self.assertFalse(self.session.return_value.get.call_args.kwargs["allow_redirects"])

    @patch("app.import_http_service.public_target", side_effect=[("https", "example.com", 443, "1.1.1.1"), ValueError("Private network")])
    def test_redirect_is_revalidated_before_a_second_connection(self, target):
        self.session.return_value.get.return_value = SimpleNamespace(status_code=302, headers={"Location": "http://127.0.0.1/secret"})
        with self.assertRaises(ValueError):
            fetch_browser_http("https://example.com", deadline=time.monotonic() + 10)
        self.session.assert_called_once()

    @patch("app.import_http_service.MAX_BYTES", 8)
    @patch("app.import_http_service.public_target", return_value=("https", "example.com", 443, "1.1.1.1"))
    def test_decompressed_response_limit_aborts_during_download(self, target):
        def download(url, **kwargs):
            callback = kwargs["content_callback"]
            self.assertEqual(callback(b"12345"), 5)
            self.assertEqual(callback(b"67890"), 0)
            raise RuntimeError("write callback aborted")
        self.session.return_value.get.side_effect = download
        with self.assertRaisesRegex(ValueError, "5 MB"):
            fetch_browser_http("https://example.com", deadline=time.monotonic() + 10)

    @patch("app.browser_service.subprocess.Popen")
    def test_missing_browser_and_sandbox_errors_are_actionable(self, process):
        from app.browser_service import fetch_rendered_html
        process.return_value.communicate.return_value = (b"", b"")
        for code, expected in [(2, "Chromium is missing"), (6, "sandbox")]:
            process.return_value.returncode = code
            with self.subTest(code=code), self.assertRaisesRegex(ValueError, expected):
                fetch_rendered_html("https://example.com/recipe")
