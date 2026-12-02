import unittest
from unittest.mock import patch, MagicMock

from app.http_service import fetch_html, public_target, MAX_BYTES, WebsiteHTTPError


def addresses(ip):
    return [(2, 1, 6, "", (ip, 443))]


class FetchTests(unittest.TestCase):
    def test_private_targets_and_non_web_urls_rejected(self):
        for ip in ["127.0.0.1", "10.0.0.1", "169.254.169.254", "::1", "::ffff:127.0.0.1"]:
            with self.subTest(ip=ip), patch("app.http_service.socket.getaddrinfo", return_value=addresses(ip)):
                with self.assertRaises(ValueError):
                    public_target("https://example.com/")
        for url in ["file:///etc/passwd", "https://user:pass@example.com", "https://example.com:8080"]:
            with self.subTest(url=url), self.assertRaises(ValueError):
                public_target(url)

    @patch("app.http_service.socket.getaddrinfo", return_value=addresses("93.184.216.34"))
    @patch("app.http_service.urllib3.HTTPSConnectionPool")
    def test_dns_is_pinned_and_tls_keeps_original_hostname(self, pool_type, _):
        response = MagicMock(status=200, headers={"Content-Type": "text/html; charset=utf-8"})
        response.read.return_value = b"<html>recipe</html>"
        pool_type.return_value.urlopen.return_value = response
        self.assertIn("recipe", fetch_html("https://example.com/recipe"))
        options = pool_type.call_args.kwargs
        self.assertEqual(options["host"], "93.184.216.34")
        self.assertEqual(options["server_hostname"], "example.com")
        self.assertEqual(options["assert_hostname"], "example.com")
        self.assertFalse(pool_type.return_value.urlopen.call_args.kwargs["redirect"])

    @patch("app.http_service.socket.getaddrinfo", side_effect=[addresses("93.184.216.34"), addresses("127.0.0.1")])
    @patch("app.http_service.urllib3.HTTPSConnectionPool")
    def test_redirect_to_private_network_is_rejected(self, pool_type, _):
        pool_type.return_value.urlopen.return_value = MagicMock(status=302, headers={"Location": "http://localhost/secret"})
        with self.assertRaises(ValueError):
            fetch_html("https://example.com/recipe")
        self.assertEqual(pool_type.call_count, 1)

    @patch("app.http_service.socket.getaddrinfo", return_value=addresses("93.184.216.34"))
    @patch("app.http_service.urllib3.HTTPSConnectionPool")
    def test_large_pages_rejected(self, pool_type, _):
        response = MagicMock(status=200, headers={"Content-Type": "text/html"})
        response.read.return_value = b"x" * (MAX_BYTES + 1)
        pool_type.return_value.urlopen.return_value = response
        with self.assertRaises(ValueError):
            fetch_html("https://example.com/")

    @patch("app.http_service.socket.getaddrinfo", return_value=addresses("93.184.216.34"))
    @patch("app.http_service.urllib3.HTTPSConnectionPool")
    def test_403_is_typed_for_bounded_site_fallback(self, pool_type, _):
        response = MagicMock(status=403, headers={})
        pool_type.return_value.urlopen.return_value = response
        with self.assertRaises(WebsiteHTTPError) as error:
            fetch_html("https://example.com/")
        self.assertEqual(error.exception.status_code, 403)
        response.read.assert_not_called()
        response.close.assert_called_once()
        pool_type.return_value.close.assert_called_once()


if __name__ == "__main__":
    unittest.main()
