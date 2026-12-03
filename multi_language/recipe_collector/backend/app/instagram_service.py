import json
import re
import time
import logging
from html import unescape
from urllib.parse import urlparse, urlencode

from bs4 import BeautifulSoup
from app.http_service import WebsiteHTTPError, fetch_json
from app.import_http_service import fetch_import_html as fetch_html
from app.browser_service import browser_import_enabled, fetch_rendered_html
from app.text_service import clean_text


logger = logging.getLogger(__name__)


def is_instagram_url(url: str) -> bool:
    hostname = (urlparse(url).hostname or "").lower()
    return hostname == "instagram.com" or hostname.endswith(".instagram.com")


def instagram_post_url(url: str) -> str:
    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"} or not is_instagram_url(url) or parsed.username or parsed.password or parsed.port not in {None, 80, 443}:
        raise ValueError("Please enter a public Instagram post or reel URL.")
    match = re.fullmatch(r"/(?:[\w.]+/)?(p|reel|reels|tv)/([A-Za-z0-9_-]+)/?", parsed.path)
    if not match:
        raise ValueError("Please enter an Instagram post or reel link, not a profile link.")
    kind = "reel" if match[1] == "reels" else match[1]
    return f"https://www.instagram.com/{kind}/{match[2]}/"


def recipe_quality(recipe):
    return (bool(recipe["ingredients"]) + bool(recipe["instructions"]), len(recipe["ingredients"]) + len(recipe["instructions"]))


def fetch_instagram_oembed(url, *, deadline):
    """Official public embed response; no Instagram login or Chromium required."""
    canonical = instagram_post_url(url)
    api_url = "https://graph.facebook.com/v27.0/instagram_oembed?" + urlencode({"url": canonical, "omitscript": "true", "hidecaption": "false"})
    data = fetch_json(api_url, deadline=deadline)
    if not isinstance(data, dict):
        raise ValueError("Meta returned an invalid embed response.")
    if data.get("error"):
        code = data["error"].get("code") if isinstance(data["error"], dict) else None
        if code in {4, 17, 32, 613}:
            raise WebsiteHTTPError(429)
        raise ValueError("Meta did not make this public post available for embedding.")
    html = data.get("html")
    if not isinstance(html, str) or not html.strip():
        raise ValueError("Meta returned no public embed HTML.")
    return scrape_instagram_recipe(html, url)


def scrape_instagram_recipe_from_url(url: str) -> dict:
    canonical = instagram_post_url(url)
    deadline = time.monotonic() + 24
    partial = None
    last_error = None
    failures = []
    try:
        recipe = fetch_instagram_oembed(canonical, deadline=min(deadline, time.monotonic() + 6))
        if recipe["ingredients"] and recipe["instructions"]:
            logger.info("Instagram import stage=oembed complete ingredients=%d steps=%d", len(recipe["ingredients"]), len(recipe["instructions"]))
            return recipe
        partial = recipe
        failures.append("oembed: partial recipe only")
    except WebsiteHTTPError as error:
        if error.status_code == 429:
            raise
        failures.append(f"oembed: HTTP {error.status_code}")
    except ValueError:
        failures.append("oembed: no usable public caption")
    for stage, candidate in [("page", canonical), ("embed", build_instagram_embed_url(canonical))]:
        try:
            html = fetch_html(candidate, deadline=min(deadline, time.monotonic() + 9), prefer_browser=True)
            recipe = scrape_instagram_recipe(html, url)
            if recipe["ingredients"] and recipe["instructions"]:
                logger.info("Instagram import stage=%s complete ingredients=%d steps=%d", stage, len(recipe["ingredients"]), len(recipe["instructions"]))
                return recipe
            if partial is None or recipe_quality(recipe) > recipe_quality(partial):
                partial = recipe
        except WebsiteHTTPError as error:
            if error.status_code in {401, 429}:
                raise
            last_error = error
            failures.append(f"{stage}: HTTP {error.status_code}")
        except ValueError as error:
            last_error = error
            failures.append(f"{stage}: no usable recipe response")
    if browser_import_enabled():
        try:
            recipe = scrape_instagram_recipe(fetch_rendered_html(canonical), url)
            if recipe["ingredients"] and recipe["instructions"]:
                return recipe
            if partial is None or recipe_quality(recipe) > recipe_quality(partial):
                partial = recipe
        except WebsiteHTTPError as error:
            if error.status_code in {401, 429}:
                raise
            last_error = error
            failures.append(f"browser: HTTP {error.status_code}")
        except ValueError as error:
            last_error = error
            failures.append("browser: " + ("Chromium missing" if "missing" in str(error) else "sandbox unavailable" if "sandbox" in str(error) else "no usable recipe response"))
    else:
        failures.append("browser: disabled on server")
    if partial is not None:
        return partial
    if last_error is not None:
        logger.warning("Instagram import failed (%s)", "; ".join(failures))
        raise ValueError(f"Instagram import failed ({'; '.join(failures)}). {last_error}") from None
    raise ValueError("Instagram did not expose a public recipe caption. Paste the caption text to import it.")


def build_instagram_embed_url(url: str) -> str | None:
    try:
        return instagram_post_url(url) + "embed/captioned/"
    except ValueError:
        return None


def scrape_instagram_recipe(html: str, url: str) -> dict:
    soup = BeautifulSoup(html, "html.parser")

    caption = extract_instagram_caption(soup, html, url)

    if not caption:
        raise ValueError(
            "Instagram did not expose a public caption for this post. "
            "Please make sure the post is public, or add the recipe manually."
        )

    title = extract_instagram_title(soup, caption)
    image_options = extract_instagram_image_options(soup, html)
    image_url = image_options[0] if image_options else None
    ingredients, instructions, notes = parse_instagram_recipe_caption(caption, title)

    if not ingredients and not instructions:
        raise ValueError(
            "The Instagram caption was found, but it did not look like a recipe. "
            "Please add the ingredients and instructions manually."
        )

    return {
        "title": title,
        "source_url": url,
        "image_url": image_url,
        "servings": None,
        "total_time": None,
        "ingredients": ingredients,
        "instructions": instructions,
        "category": "Instagram",
        "notes": notes,
        "image_options": image_options,
    }


def extract_instagram_caption(soup: BeautifulSoup, html: str, url: str = "") -> str:
    caption_candidates = []

    for caption_node in soup.select(".Caption, [data-testid=post-caption]"):
        caption_candidates.append(caption_node.get_text("\n", strip=True))

    for blockquote in soup.find_all("blockquote"):
        text = blockquote.get_text("\n", strip=True)

        if text:
            caption_candidates.append(text)

    for selector in [
        {"property": "og:description"},
        {"name": "description"},
        {"property": "twitter:description"},
        {"name": "twitter:description"},
    ]:
        tag = soup.find("meta", attrs=selector)
        content = tag.get("content") if tag else None

        if content:
            caption_candidates.append(content)

    caption_candidates.extend(extract_instagram_caption_from_scripts(html, url))

    if not any(looks_like_recipe_caption(candidate) for candidate in caption_candidates):
        caption_candidates.extend(article.get_text("\n", strip=True) for article in soup.find_all("article"))
    candidates = [clean_instagram_caption(candidate) for candidate in caption_candidates]
    candidates = [caption for caption in candidates if caption and looks_like_recipe_caption(caption)]
    if not candidates:
        return ""
    # Full recipe captions outrank truncated social meta descriptions.
    def quality(caption):
        ingredients, instructions, _ = parse_instagram_recipe_caption(caption, "")
        return (bool(ingredients) + bool(instructions), len(ingredients) + len(instructions), len(caption))
    return max(candidates, key=quality)


def extract_instagram_caption_from_scripts(html: str, url: str = "") -> list[str]:
    captions = []
    known_post = False
    shortcode = None
    if url:
        try:
            shortcode = instagram_post_url(url).strip("/").split("/")[-1]
        except ValueError:
            pass

    def collect(value):
        nonlocal known_post
        if isinstance(value, dict):
            code = value.get("shortcode") or value.get("code")
            if isinstance(code, str) and ("caption" in value or "edge_media_to_caption" in value):
                known_post = True
                if shortcode and code != shortcode:
                    return
            caption = value.get("caption")
            if isinstance(caption, dict):
                caption = caption.get("text")
            if isinstance(caption, str) and looks_like_recipe_caption(caption):
                captions.append(caption)
            edges = value.get("edge_media_to_caption", {}).get("edges", []) if isinstance(value.get("edge_media_to_caption"), dict) else []
            for edge in edges:
                node = edge.get("node") if isinstance(edge, dict) else None
                text = node.get("text", "") if isinstance(node, dict) else ""
                if isinstance(text, str) and looks_like_recipe_caption(text):
                    captions.append(text)
            for child in value.values():
                if isinstance(child, (dict, list)):
                    collect(child)
        elif isinstance(value, list):
            for child in value:
                collect(child)

    for script in BeautifulSoup(html, "html.parser").find_all("script"):
        text = script.string or ""
        if text.lstrip().startswith(("{", "[")):
            try:
                collect(json.loads(text))
            except (ValueError, RecursionError):
                continue
    if captions or known_post:
        return captions

    patterns = [
        r'"edge_media_to_caption"\s*:\s*\{\s*"edges"\s*:\s*\[\s*\{\s*"node"\s*:\s*\{\s*"text"\s*:\s*"((?:\\.|[^"\\])*)"',
        r'"caption"\s*:\s*\{\s*"text"\s*:\s*"((?:\\.|[^"\\])*)"',
        r'"caption"\s*:\s*"((?:\\.|[^"\\])*)"',
    ]

    for pattern in patterns:
        for match in re.finditer(pattern, html):
            text = decode_json_string(match.group(1))

            if text and looks_like_recipe_caption(text):
                captions.append(text)

    return captions


def extract_instagram_title(soup: BeautifulSoup, caption: str) -> str:
    first_caption_line = first_meaningful_caption_line(caption)

    if first_caption_line:
        return clean_instagram_title(first_caption_line)

    og_title = get_meta_content(soup, "property", "og:title")
    title_tag = soup.find("title")
    browser_title = title_tag.get_text(" ", strip=True) if title_tag else ""

    for candidate in [og_title, browser_title]:
        title = clean_instagram_title(candidate)

        if title:
            return title

    return "Instagram Recipe"


def extract_instagram_image_url(soup: BeautifulSoup, html: str) -> str | None:
    image_options = extract_instagram_image_options(soup, html)

    if image_options:
        return image_options[0]

    return None


def extract_instagram_image_options(soup: BeautifulSoup, html: str) -> list[str]:
    image_urls = []

    image_urls.extend(extract_instagram_image_urls_from_scripts(html))
    image_urls.extend(extract_instagram_image_urls_from_page(soup))

    for selector in [
        ("property", "og:image"),
        ("name", "twitter:image"),
        ("property", "og:image:secure_url"),
    ]:
        image_url = get_meta_content(soup, selector[0], selector[1])

        if image_url:
            image_urls.append(clean_instagram_image_url(image_url))

    usable_image_urls = [
        image_url
        for image_url in deduplicate_strings(image_urls)
        if is_usable_instagram_recipe_image_url(image_url)
    ]

    return usable_image_urls[:8]


def extract_instagram_image_urls_from_scripts(html: str) -> list[str]:
    image_urls = []
    patterns = [
        r'"display_url"\s*:\s*"((?:\\.|[^"\\])*)"',
        r'"thumbnail_src"\s*:\s*"((?:\\.|[^"\\])*)"',
        r'"thumbnail_url"\s*:\s*"((?:\\.|[^"\\])*)"',
        r'"url"\s*:\s*"((?:\\.|[^"\\])*)"',
    ]

    for pattern in patterns:
        for match in re.finditer(pattern, html):
            image_url = clean_instagram_image_url(match.group(1))

            if image_url:
                image_urls.append(image_url)

    return deduplicate_strings(image_urls)


def extract_instagram_image_urls_from_page(soup: BeautifulSoup) -> list[str]:
    image_urls = []

    for image in soup.find_all("img"):
        src = image.get("src")

        if src:
            image_urls.append(clean_instagram_image_url(src))

        srcset = image.get("srcset")

        if not srcset:
            continue

        for srcset_part in srcset.split(","):
            srcset_url = srcset_part.strip().split(" ")[0]

            if srcset_url:
                image_urls.append(clean_instagram_image_url(srcset_url))

    return deduplicate_strings(image_urls)


def clean_instagram_image_url(image_url: str) -> str:
    image_url = decode_json_string(image_url)
    image_url = unescape(image_url)
    image_url = image_url.replace("\\/", "/")
    image_url = clean_text(image_url)

    return image_url


def is_usable_instagram_recipe_image_url(image_url: str) -> bool:
    if not image_url.startswith("http"):
        return False

    lowered = image_url.lower()

    if not any(extension in lowered for extension in [".jpg", ".jpeg", ".png", ".webp"]):
        return False

    blocked_fragments = [
        "profile_pic",
        "profilepic",
        "s150x150",
        "s320x320",
        "emoji",
        "static",
        "sprite",
    ]

    return not any(fragment in lowered for fragment in blocked_fragments)


def deduplicate_strings(items: list[str]) -> list[str]:
    seen = set()
    deduplicated = []

    for item in items:
        if not item or item in seen:
            continue

        seen.add(item)
        deduplicated.append(item)

    return deduplicated


def get_meta_content(soup: BeautifulSoup, key: str, value: str) -> str:
    tag = soup.find("meta", attrs={key: value})

    if not tag:
        return ""

    return clean_text(tag.get("content"))


def clean_instagram_caption(text: str) -> str:
    text = decode_json_string(text)
    text = unescape(text)
    text = text.replace("\\n", "\n")
    text = text.replace("\\u003Cbr\\u003E", "\n")
    text = text.replace("<br>", "\n")
    text = text.replace("<br/>", "\n")
    text = re.sub(r"^\s*[\d.,]+\s*[KMB]?\s+likes,\s*[\d.,]+\s*[KMB]?\s+comments\s*-\s*", "", text, flags=re.IGNORECASE)
    text = re.sub(r"^.+?\s+(?:on|auf) Instagram:\s*", "", text, flags=re.IGNORECASE)
    text = re.sub(r"^[\w.]+(?:\s+(?:on|am)\s+[^:\n]+)?:\s*", "", text)
    text = text.strip()

    if len(text) >= 2 and text[0] in {"'", '"'} and text[-1] == text[0]:
        text = text[1:-1]

    return normalize_multiline_text(text)


def clean_instagram_title(text: str) -> str:
    text = clean_text(text)
    text = re.sub(r"^.+?\s+(?:on|auf) Instagram:\s*", "", text, flags=re.IGNORECASE)
    text = text.strip(" \"'")
    text = re.sub(r"\s*[-|]\s*Instagram\s*$", "", text, flags=re.IGNORECASE)
    text = remove_trailing_social_text(text)

    return text or "Instagram Recipe"


def first_meaningful_caption_line(caption: str) -> str:
    for line in split_caption_lines(caption):
        normalized = line.strip(" \"'")

        if not normalized:
            continue

        if is_caption_noise(normalized):
            continue

        return normalized

    return ""


def parse_instagram_recipe_caption(
    caption: str,
    title: str,
) -> tuple[list[str], list[str], str]:
    lines = split_caption_lines(caption)

    if lines and clean_instagram_title(lines[0]).lower() == title.lower():
        lines = lines[1:]

    sections = collect_caption_sections(lines)
    ingredients = sections.get("ingredients", [])
    instructions = sections.get("instructions", [])
    notes = sections.get("notes", [])

    if not ingredients:
        ingredients = infer_ingredients_from_lines(lines)

    if not instructions:
        instructions = infer_instructions_from_lines(lines, ingredients)

    notes = [
        line
        for line in notes
        if line not in ingredients and line not in instructions and not is_caption_noise(line)
    ]

    return ingredients, instructions, "\n".join(notes)


def collect_caption_sections(lines: list[str]) -> dict[str, list[str]]:
    sections = {
        "ingredients": [],
        "instructions": [],
        "notes": [],
    }
    current_section = "notes"

    for line in lines:
        normalized = normalize_caption_heading(line)

        if is_caption_noise(line):
            continue

        if normalized in {
            "ingredient",
            "ingredients",
            "zutaten",
            "zutat",
            "you need",
            "you will need",
            "what you need",
        }:
            current_section = "ingredients"
            continue

        if normalized in {
            "instruction",
            "instructions",
            "method",
            "directions",
            "preparation",
            "prep",
            "steps",
            "zubereitung",
            "anleitung",
            "rezept",
        }:
            current_section = "instructions"
            continue

        if normalized in {
            "notes",
            "note",
            "tips",
            "tipp",
            "tip",
        }:
            current_section = "notes"
            continue

        cleaned_line = remove_list_marker(line)

        if not cleaned_line:
            continue

        if current_section == "ingredients" and looks_like_subheading(cleaned_line):
            sections["ingredients"].append(cleaned_line)
            continue

        sections[current_section].append(cleaned_line)

    return sections


def infer_ingredients_from_lines(lines: list[str]) -> list[str]:
    ingredients = []

    for line in lines:
        cleaned_line = remove_list_marker(line)

        if is_caption_noise(cleaned_line):
            continue

        if looks_like_instruction(cleaned_line):
            continue

        if looks_like_ingredient(cleaned_line):
            ingredients.append(cleaned_line)

    return ingredients


def infer_instructions_from_lines(
    lines: list[str],
    ingredients: list[str],
) -> list[str]:
    ingredient_set = set(ingredients)
    instructions = []

    for line in lines:
        cleaned_line = remove_list_marker(line)

        if not cleaned_line or cleaned_line in ingredient_set:
            continue

        if is_caption_noise(cleaned_line) or looks_like_ingredient(cleaned_line):
            continue

        if looks_like_instruction(cleaned_line):
            instructions.append(cleaned_line)

    return instructions


def split_caption_lines(text: str) -> list[str]:
    text = normalize_multiline_text(text)
    lines = []

    for line in text.split("\n"):
        cleaned_line = clean_text(line)

        if cleaned_line:
            lines.append(cleaned_line)

    return lines


def normalize_multiline_text(text: str) -> str:
    text = text.replace("\r", "\n")
    text = re.sub(r"\n\s*\n+", "\n", text)
    text = re.sub(r"[ \t]+", " ", text)
    return text.strip()


def normalize_caption_heading(line: str) -> str:
    line = clean_text(line)
    line = line.strip(":-\u2013\u2014\u2022* ")
    line = re.sub(r"^[^\w]+|[^\w]+$", "", line)
    return line.lower()


def remove_list_marker(line: str) -> str:
    line = clean_text(line)
    line = re.sub(r"^\s*(?:[-*\u2022]|\d+[.)])\s*", "", line)
    return line.strip()


def remove_trailing_social_text(text: str) -> str:
    text = re.sub(r"\s+#\S+.*$", "", text)
    text = re.sub(r"\s+Follow\s+.+$", "", text, flags=re.IGNORECASE)
    return text.strip()


def looks_like_recipe_caption(text: str) -> bool:
    lowered = text.lower()
    recipe_words = [
        "ingredient",
        "ingredients",
        "zutaten",
        "instructions",
        "method",
        "directions",
        "zubereitung",
        "recipe",
        "rezept",
    ]

    return any(word in lowered for word in recipe_words)


def looks_like_subheading(line: str) -> bool:
    if len(line) > 40:
        return False

    return line.endswith(":") or line.lower() in {
        "sauce",
        "layers",
        "filling",
        "dumpling filling",
        "topping",
        "dressing",
        "marinade",
        "for serving",
    }


def looks_like_ingredient(line: str) -> bool:
    lowered = line.lower()
    quantity_pattern = (
        r"(^|\s)(\d+|[\u00bc\u00bd\u00be\u2153\u2154\u215b\u215c\u215d\u215e]|\d+[\/.,]\d+|\d+\s*[\/]\s*\d+)"
    )
    unit_words = [
        "cup",
        "cups",
        "tbsp",
        "tablespoon",
        "tablespoons",
        "tsp",
        "teaspoon",
        "teaspoons",
        "g",
        "gram",
        "grams",
        "kg",
        "ml",
        "l",
        "lb",
        "lbs",
        "oz",
        "ounce",
        "ounces",
        "clove",
        "cloves",
        "can",
        "cans",
        "pack",
        "packs",
        "slice",
        "slices",
        "pinch",
        "handful",
        "bund",
        "el",
        "tl",
    ]

    if re.search(quantity_pattern, lowered):
        return True

    return any(re.search(rf"\b{re.escape(unit)}\b", lowered) for unit in unit_words)


def looks_like_instruction(line: str) -> bool:
    lowered = line.lower()

    if re.match(r"^\d+[.)]\s+", line):
        return True

    instruction_words = [
        "add",
        "bake",
        "boil",
        "chop",
        "combine",
        "cook",
        "cut",
        "drain",
        "fry",
        "heat",
        "mix",
        "pour",
        "preheat",
        "remove",
        "serve",
        "simmer",
        "stir",
        "top",
        "transfer",
        "whisk",
        "wrap",
        "backen",
        "braten",
        "erhitzen",
        "geben",
        "kochen",
        "mischen",
        "schneiden",
        "servieren",
        "verr\u00fchren",
    ]

    return any(re.search(rf"\b{word}\b", lowered) for word in instruction_words)


def is_caption_noise(line: str) -> bool:
    lowered = line.lower()

    if not lowered:
        return True

    if lowered.startswith("#"):
        return True

    if lowered.startswith("@"):
        return True

    noise_phrases = [
        "link in bio",
        "follow for more",
        "save this",
        "share this",
        "comment",
        "like and follow",
    ]

    return any(phrase in lowered for phrase in noise_phrases)


def decode_json_string(value: str) -> str:
    try:
        return json.loads(f'"{value}"')
    except json.JSONDecodeError:
        return value


