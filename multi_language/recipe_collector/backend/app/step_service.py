"""Explicit, source-provided step ingredients; never infer amounts from prose."""
from collections import Counter
import re
import unicodedata

from bs4 import BeautifulSoup
from app.ingredient_service import parse_ingredient
from app.text_service import clean_text


def step_key(text):
    return " ".join(unicodedata.normalize("NFKC", clean_text(text)).split()).casefold()


def align_step_details(instructions, details):
    """Bind metadata to unchanged, unique text, even after reordering or deleting steps."""
    counts = Counter(step_key(line) for line in instructions)
    candidates = {}
    for detail in details or []:
        value = detail.model_dump() if hasattr(detail, "model_dump") else detail
        key = step_key(value.get("text", ""))
        candidates.setdefault(key, []).append(value)
    result = []
    for line in instructions:
        key = step_key(line)
        matches = candidates.get(key, [])
        value = matches[0] if counts[key] == 1 and len(matches) == 1 else {}
        result.append({"text": line, "title": clean_text(value.get("title", "")),
                       "ingredients": [clean_text(item) for item in value.get("ingredients", []) if clean_text(item)]})
    return result if any(item["title"] or item["ingredients"] for item in result) else []


def extract_step_details(data):
    """Keep nested HowToSection order, titles and explicitly supplied HowToSupply data."""
    result = []
    for item in data if isinstance(data, list) else [data]:
        if not isinstance(item, dict):
            continue
        if item.get("itemListElement") and not item.get("text"):
            result.extend(extract_step_details(item["itemListElement"]))
            continue
        text = clean_text(item.get("text") or item.get("name"))
        if not text:
            continue
        supplies = item.get("supply") or item.get("recipeIngredient") or []
        supplies = supplies if isinstance(supplies, list) else [supplies]
        ingredients = []
        for supply in supplies:
            if isinstance(supply, str):
                ingredients.append(clean_text(supply))
            elif isinstance(supply, dict) and isinstance(supply.get("name"), str):
                amount = supply.get("requiredQuantity")
                if isinstance(amount, dict):
                    amount = " ".join(str(amount.get(key, "")) for key in ("value", "unitText")).strip()
                elif not isinstance(amount, (str, int, float)):
                    amount = ""
                ingredients.append(clean_text(f"{amount or ''} {supply['name']}"))
        title = clean_text(item.get("name", ""))
        result.append({"text": text, "title": title if step_key(title) != step_key(text) else "", "ingredients": ingredients})
    return result


def enrich_step_details(html, recipe):
    """Read ingredient lists inside individual DOM steps, including eat.de-style lists.

    A container must contain exactly one known instruction, and list items must
    name ingredients from the recipe. Global lists, comments and other steps are
    never copied into a step. Ambiguous text/container matches are left empty.
    """
    instructions = recipe.get("instructions", [])
    details = align_step_details(instructions, recipe.get("instruction_details"))
    if not instructions or len(instructions) > 500 or len(recipe.get("ingredients", [])) > 500:
        return recipe
    keys = [step_key(line) for line in instructions]
    wanted = set(keys)
    full_lines = {step_key(line) for line in recipe.get("ingredients", [])}
    products = {parse_ingredient(line)["canonical_product"] for line in recipe.get("ingredients", [])}
    soup = BeautifulSoup(html, "html.parser")
    for node in soup.select("script, style, noscript, nav, aside, footer, [id*='comment'], [class*='comment']"):
        node.decompose()
    anchors = {key: [] for key in wanted}
    for node in soup.find_all(["p", "div", "li"]):
        # Only leaf instruction containers; avoid mapping the whole recipe body.
        if node.find(["p", "div", "li"]):
            continue
        key = step_key(node.get_text(" ", strip=True))
        if key in anchors:
            anchors[key].append(node)
    enriched = details or [{"text": line, "title": "", "ingredients": []} for line in instructions]
    for index, key in enumerate(keys):
        if len(anchors[key]) != 1 or keys.count(key) != 1:
            continue
        node = anchors[key][0]
        for _ in range(6):
            if node is None or node.name in {"body", "html", "[document]"}:
                break
            text = step_key(node.get_text(" ", strip=True))
            if any(other != key and other in text for other in wanted):
                break
            lists = node.find_all("ul")
            heading = node.find(["h2", "h3", "h4"])
            marker = " ".join([node.get("id", ""), " ".join(node.get("class", [])), node.get("itemtype", "")])
            individual_step = (
                (node.name == "li" and node.parent and node.parent.name == "ol")
                or bool(re.search(r"step|instruction|preparation|direction", marker, re.I))
                or (heading is not None and bool(re.match(r"(?:Schritt|Step)\s*\d+", heading.get_text(" ", strip=True), re.I)))
            )
            lines = []
            for listing in lists if individual_step else []:
                for li in listing.find_all("li", recursive=False):
                    value = clean_text(li.get_text(" ", strip=True))
                    if value and (step_key(value) in full_lines or parse_ingredient(value)["canonical_product"] in products):
                        if value not in lines:
                            lines.append(value)
            if lines:
                enriched[index]["ingredients"] = lines
                title = heading
                if title:
                    enriched[index]["title"] = re.sub(r"^(?:Schritt|Step)\s*\d+\s*[:.\-]?\s*", "", clean_text(title.get_text(" ", strip=True)), flags=re.I)
                break
            node = node.parent
    recipe["instruction_details"] = align_step_details(instructions, enriched)
    return recipe
