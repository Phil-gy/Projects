import unittest

from app.import_sources import chefkoch_print_url


class ImportSourceTests(unittest.TestCase):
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
