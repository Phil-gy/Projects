"""Fallback for public Chefkoch print pages without Recipe JSON-LD."""
import re
from urllib.parse import urljoin

from bs4 import BeautifulSoup

from app.import_sources import chefkoch_print_url
from app.text_service import clean_text


def scrape_chefkoch_print(html: str, source_url: str) -> dict:
    if not chefkoch_print_url(source_url):
        raise ValueError("Not a supported Chefkoch recipe URL.")
    soup = BeautifulSoup(html, "html.parser")
    title = soup.find("h1")
    ingredients_heading = soup.find(re.compile(r"^h[1-6]$"), string=re.compile(r"^\s*Zutaten\s*$", re.I))
    method_heading = soup.find(re.compile(r"^h[1-6]$"), string=re.compile(r"^\s*Zubereitung\s*$", re.I))
    if not title or not ingredients_heading or not method_heading:
        raise ValueError("No recipe found on the Chefkoch print page.")

    # Restrict extraction to the recipe's sections, excluding comments and recommendations.
    def section(heading):
        nodes = []
        for node in heading.next_elements:
            if getattr(node, "name", None) and re.fullmatch(r"h[1-6]", node.name):
                break
            nodes.append(node)
        return nodes

    ingredient_nodes = section(ingredients_heading)
    method_nodes = section(method_heading)
    ingredients = []
    for node in ingredient_nodes:
        if getattr(node, "name", None) == "tr":
            cells = node.find_all(["td", "th"], recursive=False)
            if cells:
                value = clean_text(" ".join(cell.get_text(" ", strip=True) for cell in cells))
                if value:
                    ingredients.append(value)
    if not ingredients:
        ingredients = [clean_text(node.get_text(" ", strip=True)) for node in ingredient_nodes if getattr(node, "attrs", {}).get("itemprop") == "recipeIngredient"]

    instructions = []
    for node in method_nodes:
        if getattr(node, "name", None) in {"p", "li"} and not node.find_parent(["p", "li"]):
            value = clean_text(node.get_text(" ", strip=True))
            if value and not value.isdigit() and not re.fullmatch(r"\d+\s*Min\.?", value):
                instructions.append(value)
    if not ingredients or not instructions:
        raise ValueError("The Chefkoch print page did not expose ingredients and instructions.")

    section_text = " ".join(str(node) for node in ingredient_nodes if isinstance(node, str))
    portions = re.search(r"F\u00fcr\s+(\d+)\s+Portion", section_text, re.I)
    method_text = " ".join(clean_text(str(node)) for node in method_nodes if isinstance(node, str))
    total_time = re.search(r"(\d+)\s*Min\.?\s*Gesamtzeit", method_text, re.I)
    image = soup.find("meta", property="og:image")
    image_url = image.get("content") if image else None
    if not image_url:
        image = soup.find("img", alt=re.compile(re.escape(title.get_text(strip=True)), re.I))
        image_url = image.get("src") if image else None
    return {
        "title": clean_text(title.get_text(" ", strip=True)), "source_url": source_url,
        "image_url": urljoin(source_url, image_url) if image_url else None,
        "servings": f"{portions[1]} Portionen" if portions else None,
        "total_time": int(total_time[1]) if total_time else None,
        "ingredients": ingredients, "instructions": instructions,
        "category": "", "notes": "",
    }
