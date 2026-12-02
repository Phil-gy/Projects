import unittest

from app.text_service import clean_text, normalize_entries, repair_encoding, decode_html


class ImportTextTests(unittest.TestCase):
    def test_repairs_old_sushi_text_without_breaking_valid_unicode(self):
        original = "Sushi Reis – Grundrezept für weißen Reis"
        broken = original.encode("utf-8").decode("latin-1")
        self.assertEqual(repair_encoding(broken), original)
        self.assertEqual(repair_encoding("🥟 " + broken), "🥟 " + original)
        for value in ["Crème brûlée", "½ TL Öl", "Franzbrötchen", "生姜", "🥟"]:
            self.assertEqual(repair_encoding(value), value)

    def test_normalizes_stringified_and_nested_instruction_fragments(self):
        steps = ["['Milch erwärmen', 'bis die Butter schmilzt.']", ["Mehl", "Hefe zugeben."], " "]
        self.assertEqual(normalize_entries(steps), ["Milch erwärmen, bis die Butter schmilzt.", "Mehl, Hefe zugeben."])
        self.assertEqual(clean_text("[not a list]"), "[not a list]")
        self.assertEqual(clean_text("[__import__('os').system('never-run')]"), "[__import__('os').system('never-run')]")

    def test_utf8_survives_mislabelled_http_header(self):
        html = "<p>für weißen Reis 🥟</p>"
        self.assertEqual(decode_html(html.encode(), "text/html; charset=ISO-8859-1"), html)

    def test_legacy_html_charset_and_utf8_bom(self):
        html = '<meta charset="windows-1252"><p>Öl für Crème</p>'
        self.assertEqual(decode_html(html.encode("cp1252")), html)
        self.assertEqual(decode_html("für".encode("utf-8-sig")), "für")


if __name__ == "__main__":
    unittest.main()
