"""Conservative, derived ingredient data. Stored recipe text is never rewritten."""
import re
import unicodedata
from app.product_service import product_key

NUMBER = r"(?:\d+\s+\d+/\d+|\d+/\d+|\d+(?:[.,]\d+)?)"
UNITS = r"kg|g|gramm|grams?|ml|cl|dl|l|liters?|litres?|TL|EL|tsp|tbsp|Stück|Stueck|Stk\.?|pieces?|pcs|Packung(?:en)?|packs?|packets?|packages?|Pck\.?|pkg\.?|Dosen?|cans?|cups?|Zehen?|cloves?|Prisen?|pinch(?:es)?"
PREP = r"(?:weich(?:e[ nrms]?)?|soft|melted|geschmolzen(?:e[ nrms]?)?|gehackt(?:e[nrms]?)?|chopped|gewürfelt(?:e[nrms]?)?|diced|geschnitten(?:e[nrms]?)?|sliced|gerieben(?:e[nrms]?)?|grated|kalt(?:e[nrms]?)?|cold|zimmerwarm(?:e[nrms]?)?|room temperature)"
FRACTIONS = {"½":"1/2", "¼":"1/4", "¾":"3/4", "⅓":"1/3", "⅔":"2/3", "⅛":"1/8", "⅜":"3/8", "⅝":"5/8", "⅞":"7/8"}


def parse_ingredient(original):
    line = original.strip()
    heading = line.endswith(":") or bool(re.fullmatch(r"(?:für (?:den|die|das) .+|for (?:the )?(?:dough|filling|topping|sauce))", line, re.I))
    normalized = line
    for symbol, fraction in FRACTIONS.items():
        normalized = re.sub(r"(\d)" + symbol, r"\1 " + fraction, normalized)
        normalized = normalized.replace(symbol, fraction)
    normalized = unicodedata.normalize("NFKC", normalized)
    match = re.match(r"^(" + NUMBER + r")\s*(?:(" + UNITS + r")(?!\w)\s*)?(.+)$", normalized, re.I)
    amount, unit, product = (match[1], match[2] or "", match[3].strip()) if match else ("", "", line)
    confident = bool(match) and not re.match(r"[-–—/\d]", product)
    preparation = []
    # Only remove qualifiers that describe preparation, never food substitutions.
    parenthetical = re.fullmatch(r"(.+?)\s*\((" + PREP + r"|(?:zum|zur)\s+[^()]+)\)", product, re.I)
    if parenthetical:
        product = parenthetical[1].strip(); preparation.append(parenthetical[2])
    prefix = re.match(r"^(" + PREP + r")\s+(.+)$", product, re.I)
    while prefix:
        preparation.append(prefix[1]); product = prefix[2]
        prefix = re.match(r"^(" + PREP + r")\s+(.+)$", product, re.I)
    suffix = re.match(r"^(.+?)[,;]\s*(" + PREP + r")$", product, re.I)
    if suffix:
        product = suffix[1]; preparation.append(suffix[2])
    purpose = re.match(r"^(.+?)\s+((?:zum|zur)\s+.+)$", product, re.I)
    if purpose:
        product = purpose[1]; preparation.append(purpose[2])
    if not product or any(char in product for char in ",;():/–—") or re.search(r"\b(?:oder|or|ca\.?|etwas|some|optional|nach Bedarf|to taste)\b", normalized, re.I):
        confident = False
    return {"original": original, "amount": amount, "unit": unit, "product": product,
            "preparation": "; ".join(preparation), "canonical_product": product_key(product),
            "confidence": "high" if confident and not heading else "review", "is_heading": heading}


def match_recipes(recipes, available):
    pantry = {parse_ingredient(line)["canonical_product"] for line in available}
    matches = []
    for recipe in recipes:
        products = {}
        uncertain = []
        for original in recipe.ingredients:
            item = parse_ingredient(original)
            if item["is_heading"]:
                continue
            products.setdefault(item["canonical_product"], item["product"])
            if item["confidence"] != "high":
                uncertain.append(original)
        have = [name for key, name in products.items() if key in pantry]
        if not have:
            continue
        missing = [name for key, name in products.items() if key not in pantry]
        matches.append({"recipe_id": recipe.id, "matched": have, "missing": missing, "uncertain": uncertain,
                        "score": len(have) / len(products)})
    return sorted(matches, key=lambda match: (-match["score"], len(match["missing"]), -len(match["matched"]), match["recipe_id"]))
