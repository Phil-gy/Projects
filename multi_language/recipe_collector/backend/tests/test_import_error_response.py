import re
import unittest
from unittest.mock import patch
from fastapi import FastAPI
from fastapi.testclient import TestClient
from app.main import scrape_recipe
from app.auth import verify_admin_token
from app.database import get_session


class ImportErrorResponseTests(unittest.TestCase):
    def client(self):
        app = FastAPI()
        app.post("/recipes/scrape")(scrape_recipe)
        app.dependency_overrides[verify_admin_token] = lambda: True
        app.dependency_overrides[get_session] = lambda: None
        return TestClient(app)

    @patch("app.main.reject_duplicate")
    @patch("app.main.scrape_recipe_from_url", side_effect=ValueError("Instagram page: HTTP 403; browser: sandbox unavailable"))
    def test_bad_request_includes_reason_and_matching_log_reference(self, importer, duplicate):
        with self.client() as client, self.assertLogs("app.main", level="WARNING") as logs:
            response = client.post("/recipes/scrape", json={"url": "https://www.instagram.com/reel/DgUvJ0GRwol/"})
        self.assertEqual(response.status_code, 400)
        detail = response.json()["detail"]
        self.assertIn("sandbox unavailable", detail)
        reference = re.search(r"Reference: ([a-f0-9]{12})", detail)[1]
        self.assertIn("reference=" + reference, " ".join(logs.output))

    @patch("app.main.reject_duplicate")
    @patch("app.main.scrape_recipe_from_url", return_value={"title": "x" * 400, "source_url": "https://example.com/", "ingredients": ["1 onion"], "instructions": ["Cook."]})
    def test_validation_logs_field_names_without_recipe_body(self, importer, duplicate):
        with self.client() as client, self.assertLogs("app.main", level="WARNING") as logs:
            response = client.post("/recipes/scrape", json={"url": "https://example.com/"})
        self.assertEqual(response.status_code, 400)
        self.assertIn("title", response.json()["detail"])
        self.assertNotIn("x" * 400, " ".join(logs.output))
