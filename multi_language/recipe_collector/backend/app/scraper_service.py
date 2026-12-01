
from recipe_scrapers import scrape_html

from app.unit_service import add_unit_conversion_suggestions
from app.http_service import fetch_html
from app.instagram_service import is_instagram_url, scrape_instagram_recipe_from_url
from app.recipe_metadata import scrape_with_json_ld, safe_call, split_instructions


def scrape_recipe_from_url(url: str) -> dict:
    if not url.startswith("http://") and not url.startswith("https://"):
        raise ValueError("URL must start with http:// or https://")

    if is_instagram_url(url):
        return add_unit_conversion_suggestions(scrape_instagram_recipe_from_url(url))

    html = fetch_html(url)

    try:
        return add_unit_conversion_suggestions(scrape_with_recipe_scrapers(html, url))
    except Exception as first_error:
        print("recipe-scrapers failed:", first_error)

    try:
        return add_unit_conversion_suggestions(scrape_with_json_ld(html, url))
    except Exception as second_error:
        print("JSON-LD fallback failed:", second_error)

    raise ValueError(
        "This recipe could not be imported automatically. "
        "The website is either not supported, blocks scraping, or does not provide structured recipe data. "
        "Please add this recipe manually."
    )


def scrape_with_recipe_scrapers(html: str, url: str) -> dict:
    scraper = scrape_html(html, org_url=url)

    title = safe_call(scraper.title, "Untitled Recipe")
    ingredients = safe_call(scraper.ingredients, [])
    instructions_text = safe_call(scraper.instructions, "")
    image_url = safe_call(scraper.image, None)
    total_time = safe_call(scraper.total_time, None)
    servings = safe_call(scraper.yields, None)

    instructions = split_instructions(instructions_text)

    if not ingredients and not instructions:
        raise ValueError("No ingredients or instructions found.")

    return {
        "title": title,
        "source_url": url,
        "image_url": image_url,
        "servings": servings,
        "total_time": total_time,
        "ingredients": ingredients,
        "instructions": instructions,
        "category": "",
        "notes": "",
    }


