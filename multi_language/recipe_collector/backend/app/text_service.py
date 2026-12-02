import re
import ast
from typing import Any


def repair_encoding(text: str) -> str:
    """Repair reversible UTF-8/Western-encoding mixups without replacing characters."""
    def score(value: str) -> int:
        return sum(value.count(marker) for marker in ("\u00c3", "\u00c2", "\u00e2", "\ufffd")) + sum("\u0080" <= char <= "\u009f" for char in value)

    def repair(match):
        value = match.group(0)
        if score(value) == 0:
            return value
        for _ in range(2):
            candidates = [value]
            for encoding in ("latin-1", "cp1252"):
                try:
                    candidates.append(value.encode(encoding).decode("utf-8"))
                except (UnicodeEncodeError, UnicodeDecodeError):
                    pass
            best = min(candidates, key=score)
            if score(best) >= score(value):
                break
            value = best
        return value

    return re.sub(r"\S+", repair, text)


def normalize_entries(values: Any) -> list[str]:
    """Read old stringified/nested step lists as editable text, without evaluating code."""
    if not isinstance(values, (list, tuple)):
        values = [values]
    result = []
    for value in values:
        text = clean_text(value)
        if text:
            result.append(text)
    return result


def decode_html(content: bytes, content_type: str = "") -> str:
    if content.startswith((b"\xff\xfe", b"\xfe\xff")):
        return repair_encoding(content.decode("utf-16", errors="replace"))
    # Prefer valid UTF-8 over a frequently mislabelled ISO-8859-1 header.
    try:
        return repair_encoding(content.decode("utf-8-sig"))
    except UnicodeDecodeError:
        pass
    declaration = re.search(r"charset\s*=\s*[\"']?([\w-]+)", content_type, re.I)
    if declaration is None:
        declaration = re.search(r"charset\s*=\s*[\"']?([\w-]+)", content[:4096].decode("ascii", errors="ignore"), re.I)
    encoding = declaration.group(1) if declaration else "cp1252"
    try:
        return repair_encoding(content.decode(encoding))
    except (LookupError, UnicodeDecodeError):
        return repair_encoding(content.decode("cp1252", errors="replace"))


def clean_text(value: Any) -> str:
    if value is None:
        return ""

    if isinstance(value, (list, tuple)):
        return ", ".join(normalize_entries(value))
    text = str(value)
    if len(text) <= 100000 and text.strip().startswith("[") and text.strip().endswith("]"):
        try:
            parsed = ast.literal_eval(text.strip())
            if isinstance(parsed, list) and all(isinstance(item, (str, list, tuple)) for item in parsed):
                return ", ".join(normalize_entries(parsed))
        except (ValueError, SyntaxError, RecursionError):
            pass
    text = repair_encoding(text)
    text = re.sub(r"\s+", " ", text)
    return text.strip()
