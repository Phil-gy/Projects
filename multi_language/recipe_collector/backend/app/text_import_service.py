"""Deterministic fallback for recipe text copied on a phone."""
import re

from app.text_service import clean_text


def recipe_from_text(text: str, source_url: str) -> dict:
    lines = [clean_text(line) for line in text.splitlines() if clean_text(line)]
    ingredients, instructions = [], []
    section = None
    title = "Imported recipe"
    for line in lines:
        heading = line.lower().strip(": ")
        if heading in {"zutaten", "ingredients"}:
            section = "ingredients"
            continue
        if heading in {"zubereitung", "anleitung", "instructions", "method", "directions", "preparation"}:
            section = "instructions"
            continue
        if section == "instructions" and heading in {"kommentare", "comments", "nährwerte", "nutrition", "ähnliche rezepte", "similar recipes", "bewertungen", "reviews"}:
            break
        if section is None:
            if title == "Imported recipe":
                title = line[:300]
            continue
        if line.isdigit() or re.fullmatch(r"(?:F\u00fcr\s+)?\d+\s+(?:Portionen|Personen|servings)", line, re.I):
            continue
        value = re.sub(r"^(?:[-*\u2022]\s+|\d+[.)]\s+)", "", line)
        if section == "ingredients":
            ingredients.append(clean_text(value.replace("|", " ")))
        else:
            instructions.append(value)
    if not ingredients or not instructions:
        raise ValueError("Please include separate Ingredients/Zutaten and Instructions/Zubereitung headings, with one ingredient or step per line.")
    return dict(title=title, source_url=source_url, ingredients=ingredients, instructions=instructions)
