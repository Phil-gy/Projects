import unittest
from html import escape
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit
from app.instagram_service import fetch_instagram_oembed, scrape_instagram_recipe_from_url
from app.http_service import WebsiteHTTPError

URL = "https://www.instagram.com/reel/DgUvJ0GRwol/?avpt=share-token"
HTML = "<blockquote><p>Vegetable soup</p><p>Ingredients</p><p>1 onion</p><p>Instructions</p><p>Cook the onion.</p></blockquote>"


class OfficialEmbedTests(unittest.TestCase):
    @patch("app.instagram_service.fetch_json", return_value={"html": HTML})
    def test_fixed_meta_endpoint_receives_canonical_url_without_share_token(self, download):
        recipe = fetch_instagram_oembed(URL, deadline=100)
        target = urlsplit(download.call_args.args[0])
        self.assertEqual((target.scheme, target.netloc, target.path), ("https", "graph.facebook.com", "/v27.0/instagram_oembed"))
        query = parse_qs(target.query)
        self.assertEqual(query["url"], ["https://www.instagram.com/reel/DgUvJ0GRwol/"])
        self.assertEqual(query["omitscript"], ["true"])
        self.assertNotIn("access_token", query)
        self.assertEqual(recipe["ingredients"], ["1 onion"])
        self.assertEqual(recipe["instructions"], ["Cook the onion."])

    @patch("app.instagram_service.fetch_rendered_html")
    @patch("app.instagram_service.fetch_html")
    @patch("app.instagram_service.fetch_json", return_value={"html": HTML})
    def test_caption_import_succeeds_without_starting_chromium(self, download, ordinary, browser):
        self.assertTrue(scrape_instagram_recipe_from_url(URL)["instructions"])
        ordinary.assert_not_called(); browser.assert_not_called()

    @patch("app.instagram_service.fetch_json", return_value={"html": '<blockquote><a href="https://instagram.com/">View this post on Instagram</a></blockquote>'})
    def test_video_embed_shell_is_not_accepted_as_recipe(self, download):
        with self.assertRaises(ValueError): fetch_instagram_oembed(URL, deadline=100)

    @patch("app.instagram_service.fetch_json", return_value={"error": {"code": 4}})
    @patch("app.instagram_service.fetch_html")
    def test_embed_rate_limit_does_not_trigger_more_requests(self, ordinary, download):
        with self.assertRaises(WebsiteHTTPError): scrape_instagram_recipe_from_url(URL)
        ordinary.assert_not_called()

    @patch("app.instagram_service.fetch_json", return_value={"html": HTML})
    def test_arbitrary_hosts_cannot_be_submitted_to_provider(self, download):
        with self.assertRaises(ValueError): fetch_instagram_oembed("https://evil.example/reel/123/", deadline=100)
        download.assert_not_called()
