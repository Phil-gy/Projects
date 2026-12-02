"""Known public alternative views. Never construct arbitrary fallback hosts."""
import re
from urllib.parse import urlsplit, urlunsplit


def chefkoch_print_url(url: str) -> str | None:
    parsed = urlsplit(url)
    if parsed.scheme != "https" or parsed.hostname not in {"chefkoch.de", "www.chefkoch.de"}:
        return None
    if parsed.username or parsed.password or parsed.port not in {None, 443}:
        return None
    match = re.fullmatch(r"/rezepte/(\d+)/([^/]+\.html)", parsed.path)
    if not match:
        return None
    return urlunsplit(("https", "www.chefkoch.de", f"/rezepte/drucken/{match[1]}/{match[2]}", "", ""))
