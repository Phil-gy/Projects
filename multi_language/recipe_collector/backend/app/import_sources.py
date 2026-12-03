"""Known public alternative views. Never construct arbitrary fallback hosts."""
import re
from urllib.parse import urlsplit, urlunsplit, unquote


def reject_recipe_collection_url(url: str) -> None:
    """Reject known collection URLs before any download or browser launch."""
    parsed = urlsplit(url)
    if parsed.hostname not in {"rewe.de", "www.rewe.de"}:
        return
    path = unquote(parsed.path).strip("/").casefold()
    if path == "rezepte" or path.split("/", 1)[0] == "rezeptsammlung":
        raise ValueError(
            "This REWE link opens a recipe collection, not an individual recipe. "
            "Open the dish you want in that collection, then paste its individual "
            "recipe link (https://www.rewe.de/rezepte/...)."
        )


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
