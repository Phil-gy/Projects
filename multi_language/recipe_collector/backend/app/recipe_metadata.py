import json
import re
from typing import Any

from bs4 import BeautifulSoup
from app.text_service import clean_text, normalize_entries
from app.step_service import extract_step_details, align_step_details


def scrape_with_json_ld(html: str, url: str) -> dict:
    soup = BeautifulSoup(html, "html.parser")
    script_tags = soup.find_all("script", type="application/ld+json")

    for script_tag in script_tags:
        if not script_tag.string:
            continue

        try:
            data = json.loads(script_tag.string)
        except json.JSONDecodeError:
            continue

        recipe_data = find_recipe_data(data)

        if recipe_data:
            return parse_json_ld_recipe(recipe_data, url)

    raise ValueError("No JSON-LD recipe data found.")


def find_recipe_data(data: Any) -> dict | None:
    if isinstance(data, list):
        for item in data:
            found = find_recipe_data(item)
            if found:
                return found

    if isinstance(data, dict):
        data_type = data.get("@type")

        if is_recipe_type(data_type):
            return data

        graph = data.get("@graph")
        if graph:
            return find_recipe_data(graph)

        for value in data.values():
            found = find_recipe_data(value)
            if found:
                return found

    return None


def is_recipe_type(data_type: Any) -> bool:
    if isinstance(data_type, str):
        return bool(re.search(r"(?:^|[/#])recipe$", data_type, re.I))

    if isinstance(data_type, list):
        return any(is_recipe_type(item) for item in data_type)

    return False


def parse_json_ld_recipe(recipe_data: dict, url: str) -> dict:
    title = recipe_data.get("name") or "Untitled Recipe"

    image_url = extract_image_url(recipe_data.get("image"))

    ingredients = recipe_data.get("recipeIngredient") or []
    ingredients = clean_string_list(ingredients)

    instructions = extract_instructions(recipe_data.get("recipeInstructions"))

    servings = recipe_data.get("recipeYield")
    if isinstance(servings, (int, float)):
        servings = str(servings)
    if isinstance(servings, list):
        servings = ", ".join(str(item) for item in servings)

    total_time = parse_time_to_minutes(
        recipe_data.get("totalTime")
        or recipe_data.get("cookTime")
        or recipe_data.get("prepTime")
    )

    category = recipe_data.get("recipeCategory")
    if isinstance(category, list):
        category = ", ".join(str(item) for item in category)

    if not ingredients and not instructions:
        raise ValueError("JSON-LD recipe has no ingredients or instructions.")

    return {
        "title": clean_text(title),
        "source_url": url,
        "image_url": image_url,
        "servings": clean_text(servings) if servings else None,
        "total_time": total_time,
        "ingredients": ingredients,
        "instructions": instructions,
        "instruction_details": align_step_details(instructions, extract_step_details(recipe_data.get("recipeInstructions"))),
        "category": clean_text(category) if category else "",
        "notes": "",
    }


def extract_image_url(image_data: Any) -> str | None:
    if isinstance(image_data, str):
        return image_data

    if isinstance(image_data, list) and image_data:
        first_image = image_data[0]

        if isinstance(first_image, str):
            return first_image

        if isinstance(first_image, dict):
            return first_image.get("url")

    if isinstance(image_data, dict):
        return image_data.get("url")

    return None


def extract_instructions(instruction_data: Any) -> list[str]:
    if instruction_data is None:
        return []

    instructions = []

    if isinstance(instruction_data, str):
        return split_instructions(instruction_data)

    if isinstance(instruction_data, dict):
        instruction_data = [instruction_data]

    if isinstance(instruction_data, list):
        for item in instruction_data:
            if isinstance(item, (str, list, tuple)):
                instructions.append(clean_text(item))

            elif isinstance(item, dict):
                raw_type = item.get("@type")
                types = raw_type if isinstance(raw_type, list) else [raw_type]
                item_type = next((str(value).rsplit("/", 1)[-1].rsplit("#", 1)[-1] for value in types if str(value).rsplit("/", 1)[-1].rsplit("#", 1)[-1] in {"HowToStep", "HowToSection"}), raw_type)

                if item_type == "HowToStep":
                    text = item.get("text") or item.get("name")
                    if text:
                        instructions.append(clean_text(text))

                elif item_type == "HowToSection":
                    section_items = item.get("itemListElement") or []
                    instructions.extend(extract_instructions(section_items))

                else:
                    text = item.get("text") or item.get("name")
                    if text:
                        instructions.append(clean_text(text))

    return [step for step in instructions if step]


def parse_time_to_minutes(time_value: Any) -> int | None:
    if not time_value:
        return None

    text = str(time_value)

    hour_match = re.search(r"(\d+)H", text)
    minute_match = re.search(r"(\d+)M", text)

    hours = int(hour_match.group(1)) if hour_match else 0
    minutes = int(minute_match.group(1)) if minute_match else 0

    total = hours * 60 + minutes

    if total > 0:
        return total

    number_match = re.search(r"\d+", text)
    if number_match:
        return int(number_match.group(0))

    return None


def safe_call(func, default):
    try:
        value = func()

        if value is None:
            return default

        return value
    except Exception:
        return default


def split_instructions(instructions_text: Any) -> list[str]:
    if not instructions_text:
        return []

    if isinstance(instructions_text, (list, tuple)):
        return normalize_entries(instructions_text)

    text = instructions_text.replace("\r", "\n")
    parts = text.split("\n")

    cleaned = []

    for part in parts:
        part = clean_text(part)

        if part:
            cleaned.append(part)

    if cleaned:
        return cleaned

    return [clean_text(instructions_text)]


def clean_string_list(items: list[Any]) -> list[str]:
    return normalize_entries(items)


