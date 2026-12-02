import unicodedata
import hashlib

# Exact synonyms only; artwork aliases are deliberately not used for product identity.
SYNONYMS = [
    ("milch", "milk"), ("hafermilch", "oat milk", "haferdrink"),
    ("eier", "ei", "egg", "eggs"), ("mehl", "flour"), ("weizenmehl", "wheat flour"),
    ("zucker", "sugar"), ("salz", "salt"), ("butter",), ("brot", "bread"),
    ("apfel", "aepfel", "apple", "apples"), ("banane", "bananen", "banana", "bananas"),
    ("tomate", "tomaten", "tomato", "tomatoes"), ("kartoffel", "kartoffeln", "potato", "potatoes"),
    ("zwiebel", "zwiebeln", "onion", "onions"), ("karotte", "karotten", "moehre", "moehren", "carrot", "carrots"),
    ("knoblauch", "garlic"), ("reis", "rice"), ("nudeln", "pasta"),
    ("zitrone", "zitronen", "lemon", "lemons"), ("kaese", "cheese"),
    ("sahne", "cream"), ("joghurt", "jogurt", "yogurt", "yoghurt"),
    ("olivenoel", "olive oil"), ("wasser", "water"), ("haferflocken", "oats"),
    ("brokkoli", "broccoli"), ("gurke", "gurken", "cucumber", "cucumbers"),
    ("salat", "lettuce"), ("paprika", "bell pepper", "bell peppers", "peppers"),
    ("pilze", "pilz", "mushroom", "mushrooms"), ("avocado", "avocados"),
    ("erdbeere", "erdbeeren", "strawberry", "strawberries"), ("trauben", "weintrauben", "grape", "grapes"),
    ("kaffee", "coffee"), ("tee", "tea"), ("kekse", "cookies"), ("schokolade", "chocolate"),
    ("fisch", "fish"), ("haehnchen", "huehnchen", "chicken"), ("seife", "soap"),
    ("toilettenpapier", "klopapier", "toilet paper"), ("birne", "birnen", "pear", "pears"),
    ("pfirsich", "pfirsiche", "peach", "peaches"), ("kirsche", "kirschen", "cherry", "cherries"),
    ("orange", "orangen", "oranges", "apfelsine", "apfelsinen"), ("ananas", "pineapple"),
    ("kiwi", "kiwis"), ("blaubeere", "blaubeeren", "heidelbeere", "heidelbeeren", "blueberry", "blueberries"),
    ("wassermelone", "wassermelonen", "watermelon"), ("mais", "corn", "sweetcorn"),
    ("aubergine", "auberginen", "eggplant", "eggplants"), ("chili", "chilli", "chilischoten"),
    ("zucchini", "zucchinis", "courgette", "courgettes"), ("suesskartoffel", "suesskartoffeln", "sweet potato", "sweet potatoes"),
    ("honig", "honey"), ("erdnuss", "erdnuesse", "peanut", "peanuts"), ("eiscreme", "ice cream"),
    ("rindfleisch", "beef"), ("speck", "bacon"), ("saft", "juice"), ("limonade", "limo", "soda"),
    ("bier", "beer"), ("spuelmittel", "dish soap", "washing-up liquid"), ("shampoo", "haarshampoo"),
    ("waschmittel", "laundry detergent"), ("schwamm", "schwaemme", "sponge", "sponges"), ("zahnbuerste", "zahnbuersten", "toothbrush"),

]


def product_key(name):
    key = unicodedata.normalize("NFKC", name).casefold().strip()
    for a, b in (("\u00e4", "ae"), ("\u00f6", "oe"), ("\u00fc", "ue"), ("\u00df", "ss")):
        key = key.replace(a, b)
    canonical = next((group[0] for group in SYNONYMS if key in group), key)
    return canonical if len(canonical) <= 200 else canonical[:160] + ":" + hashlib.sha256(canonical.encode()).hexdigest()[:32]

