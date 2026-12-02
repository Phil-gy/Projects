
import logging

from app.unit_service import add_unit_conversion_suggestions
from app.http_service import fetch_html, WebsiteHTTPError
from app.import_sources import chefkoch_print_url
from app.chefkoch_service import scrape_chefkoch_print
from app.instagram_service import is_instagram_url, scrape_instagram_recipe_from_url
from app.recipe_metadata import scrape_with_json_ld, safe_call, split_instructions
from app.schemas import RecipeDraft

logger = logging.getLogger(__name__)


def scrape_recipe_from_url(url: str) -> dict:
    if not url.startswith("http://") and not url.startswith("https://"):
        raise ValueError("URL must start with http:// or https://")

    if is_instagram_url(url):
        return add_unit_conversion_suggestions(scrape_instagram_recipe_from_url(url))

    alternative = chefkoch_print_url(url)
    try:
        html = fetch_html(url)
    except WebsiteHTTPError as error:
        # Do not retry rate limits or authentication challenges.
        if error.status_code != 403 or alternative is None:
            raise
        return scrape_recipe_from_html(fetch_html(alternative), url)

    try:
        return scrape_recipe_from_html(html, url)
    except ValueError:
        if alternative is None:
            raise
        return scrape_recipe_from_html(fetch_html(alternative), url)


def scrape_recipe_from_html(html: str, url: str) -> dict:
    """Use the same extraction for downloads and user-supplied saved pages; never execute HTML."""
    parsers = [scrape_with_recipe_scrapers, scrape_with_json_ld]
    if chefkoch_print_url(url):
        parsers.append(scrape_chefkoch_print)
    partial = None
    for parser in parsers:
        try:
            recipe = parser(html, url)
            if not recipe.get("ingredients") and not recipe.get("instructions"):
                continue
            result = RecipeDraft.model_validate(add_unit_conversion_suggestions(recipe)).model_dump()
            if result["ingredients"] and result["instructions"]:
                return result
            # Keep editable partial imports, while trying other parsers for a complete one.
            if partial is None:
                partial = result
        except Exception:
            logger.debug("Recipe parser %s did not match", parser.__name__, exc_info=True)

    if partial is not None:
        return partial
    raise ValueError(
        "No complete recipe was found in this page. Save the fully loaded recipe page "
        "as HTML in your browser, or add the missing details manually."
    )


def scrape_with_recipe_scrapers(html: str, url: str) -> dict:
    from recipe_scrapers import scrape_html

    scraper = scrape_html(html, org_url=url, supported_only=False)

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


