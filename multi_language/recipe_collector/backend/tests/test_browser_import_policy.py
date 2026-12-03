import time
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from app.browser_request_policy import browser_request_allowed, MAX_POST_BYTES
from app.import_http_service import fetch_import_html
from app.http_service import WebsiteHTTPError

SOURCE = "https://www.instagram.com/reel/DgUvJ0GRwol/"


def request(**changes):
    return SimpleNamespace(**({"url": "https://www.instagram.com/graphql/query/", "method": "POST", "resource_type": "fetch", "headers": {"content-type": "application/x-www-form-urlencoded; charset=UTF-8"}, "post_data_buffer": b"query=public-caption"} | changes))


class BrowserDataRequestTests(unittest.TestCase):
    def test_public_page_data_post_is_allowed(self):
        self.assertTrue(browser_request_allowed(request(), SOURCE, 1))
        self.assertTrue(browser_request_allowed(request(headers={"content-type": "application/json"}), SOURCE, 2))

    def test_cross_origin_and_unbounded_requests_are_blocked(self):
        cases = [request(url="https://evil.example.com/"), request(url="http://www.instagram.com/"), request(url="https://www.instagram.com:8443/"), request(url="https://user:pass@www.instagram.com/"), request(method="DELETE"), request(resource_type="document"), request(headers={"content-type": "multipart/form-data"}), request(post_data_buffer=b"x" * (MAX_POST_BYTES + 1))]
        for item in cases:
            with self.subTest(item=item): self.assertFalse(browser_request_allowed(item, SOURCE, 1))
        self.assertFalse(browser_request_allowed(request(), SOURCE, 181))

    def test_navigation_is_preserved_and_media_still_blocked(self):
        self.assertTrue(browser_request_allowed(request(method="GET", resource_type="document"), SOURCE, 1))
        self.assertFalse(browser_request_allowed(request(method="GET", resource_type="media"), SOURCE, 1))
        self.assertFalse(browser_request_allowed(request(url="file:///private.txt", method="GET"), SOURCE, 1))

    @patch("app.import_http_service.fetch_html", return_value="<html>Login wall</html>")
    @patch("app.import_http_service.fetch_browser_http", return_value="<html>Public recipe caption</html>")
    def test_compatible_transport_runs_before_a_misleading_200(self, compatible, ordinary):
        deadline = time.monotonic() + 9
        self.assertIn("Public recipe", fetch_import_html(SOURCE, deadline=deadline, prefer_browser=True))
        compatible.assert_called_once_with(SOURCE, deadline=deadline)
        ordinary.assert_not_called()

    @patch("app.import_http_service.fetch_html", return_value="<html>recipe</html>")
    @patch("app.import_http_service.fetch_browser_http", side_effect=ImportError("not installed"))
    def test_missing_optional_transport_keeps_standard_imports_available(self, compatible, ordinary):
        self.assertIn("recipe", fetch_import_html(SOURCE, prefer_browser=True))
        ordinary.assert_called_once()

    @patch("app.import_http_service.fetch_html")
    @patch("app.import_http_service.fetch_browser_http", side_effect=WebsiteHTTPError(429))
    def test_compatible_transport_rate_limit_does_not_trigger_more_requests(self, compatible, ordinary):
        with self.assertRaises(WebsiteHTTPError): fetch_import_html(SOURCE, prefer_browser=True)
        ordinary.assert_not_called()
