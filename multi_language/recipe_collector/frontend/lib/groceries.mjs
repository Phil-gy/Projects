// Illustration filenames refer to the unmodified Twemoji 14.0.2 artwork in public/groceries.
export const GROCERY_CATEGORIES = ["Produce", "Fridge", "Cupboard", "Drinks", "Household"];
export const GROCERY_CATALOG = [
  { id: "milk", label: "Milch", name: "Milk", category: "Fridge", asset: "1f95b", aliases: ["milch", "hafermilch", "oat milk", "sojamilch", "mandelmilch", "reismilch", "vollmilch", "pflanzenmilch", "almond milk"] },
  { id: "eggs", label: "Eier", name: "Eggs", category: "Fridge", asset: "1f95a", aliases: ["ei", "eier", "bio eier", "bio-eier", "egg"] },
  { id: "bread", label: "Brot", name: "Bread", category: "Cupboard", asset: "1f35e", aliases: ["brot", "toast", "toastbrot"] },
  { id: "apples", label: "Äpfel", name: "Apples", category: "Produce", asset: "1f34e", aliases: ["apple", "apfel", "äpfel", "aepfel"] },
  { id: "bananas", label: "Bananen", name: "Bananas", category: "Produce", asset: "1f34c", aliases: ["banana", "banane", "bananen"] },
  { id: "tomatoes", label: "Tomaten", name: "Tomatoes", category: "Produce", asset: "1f345", aliases: ["tomato", "tomate", "tomaten"] },
  { id: "potatoes", label: "Kartoffeln", name: "Potatoes", category: "Produce", asset: "1f954", aliases: ["potato", "kartoffel", "kartoffeln"] },
  { id: "onions", label: "Zwiebeln", name: "Onions", category: "Produce", asset: "1f9c5", aliases: ["onion", "zwiebel", "zwiebeln", "rote zwiebel", "rote zwiebeln"] },
  { id: "carrots", label: "Karotten", name: "Carrots", category: "Produce", asset: "1f955", aliases: ["carrot", "karotte", "karotten", "möhre", "möhren"] },
  { id: "cheese", label: "Käse", name: "Cheese", category: "Fridge", asset: "1f9c0", aliases: ["käse", "kaese", "gouda", "mozzarella", "parmesan"] },
  { id: "butter", label: "Butter", name: "Butter", category: "Fridge", asset: "1f9c8", aliases: ["margarine"] },
  { id: "pasta", label: "Nudeln", name: "Pasta", category: "Cupboard", asset: "1f35d", aliases: ["nudeln", "spaghetti", "penne"] },
  { id: "rice", label: "Reis", name: "Rice", category: "Cupboard", asset: "1f35a", aliases: ["reis", "basmati", "sushi reis"] },
  { id: "broccoli", label: "Brokkoli", name: "Broccoli", category: "Produce", asset: "1f966", aliases: ["brokkoli"] },
  { id: "cucumber", label: "Gurke", name: "Cucumber", category: "Produce", asset: "1f952", aliases: ["gurke", "gurken", "salatgurke"] },
  { id: "lettuce", label: "Salat", name: "Lettuce", category: "Produce", asset: "1f96c", aliases: ["salat", "kopfsalat", "eisbergsalat", "feldsalat", "lettuce", "spinat", "blattspinat", "spinach"] },
  { id: "peppers", label: "Paprika", name: "Peppers", category: "Produce", asset: "1fad1", aliases: ["paprika", "paprikaschote", "paprikaschoten", "rote paprika", "gelbe paprika", "grüne paprika", "bell pepper", "pepper"] },
  { id: "mushrooms", label: "Pilze", name: "Mushrooms", category: "Produce", asset: "1f344", aliases: ["pilze", "pilz", "champignon", "champignons", "mushroom"] },
  { id: "garlic", label: "Knoblauch", name: "Garlic", category: "Produce", asset: "1f9c4", aliases: ["knoblauch"] },
  { id: "lemons", label: "Zitronen", name: "Lemons", category: "Produce", asset: "1f34b", aliases: ["lemon", "zitrone", "zitronen"] },
  { id: "avocado", label: "Avocado", name: "Avocado", category: "Produce", asset: "1f951", aliases: ["avocados"] },
  { id: "strawberries", label: "Erdbeeren", name: "Strawberries", category: "Produce", asset: "1f353", aliases: ["erdbeeren", "erdbeere", "strawberry"] },
  { id: "grapes", label: "Trauben", name: "Grapes", category: "Produce", asset: "1f347", aliases: ["trauben", "weintrauben"] },
  { id: "coffee", label: "Kaffee", name: "Coffee", category: "Drinks", asset: "2615", aliases: ["kaffee", "kaffeebohnen"] },
  { id: "tea", label: "Tee", name: "Tea", category: "Drinks", asset: "1f375", aliases: ["tee"] },
  { id: "cookies", label: "Kekse", name: "Cookies", category: "Cupboard", asset: "1f36a", aliases: ["kekse", "keks", "cookie"] },
  { id: "chocolate", label: "Schokolade", name: "Chocolate", category: "Cupboard", asset: "1f36b", aliases: ["schokolade", "schoki"] },
  { id: "salt", label: "Salz", name: "Salt", category: "Cupboard", asset: "1f9c2", aliases: ["salz"] },
  { id: "fish", label: "Fisch", name: "Fish", category: "Fridge", asset: "1f41f", aliases: ["fisch", "lachs", "salmon"] },
  { id: "chicken", label: "Hähnchen", name: "Chicken", category: "Fridge", asset: "1f357", aliases: ["hähnchen", "haehnchen", "huhn", "hühnchen", "hähnchenbrust", "hähnchenfilet"] },
  { id: "soap", label: "Seife", name: "Soap", category: "Household", asset: "1f9fc", aliases: ["seife", "handseife"] },
  { id: "toilet-paper", label: "Toilettenpapier", name: "Toilet paper", category: "Household", asset: "1f9fb", aliases: ["toilettenpapier", "klopapier"] },
  { id: "pears", label: "Birnen", name: "Pears", category: "Produce", asset: "1f350", aliases: ["pear", "birne", "birnen"] },
  { id: "peaches", label: "Pfirsiche", name: "Peaches", category: "Produce", asset: "1f351", aliases: ["peach", "pfirsich", "pfirsiche", "nektarine", "nektarinen"] },
  { id: "cherries", label: "Kirschen", name: "Cherries", category: "Produce", asset: "1f352", aliases: ["cherry", "kirsche", "kirschen"] },
  { id: "oranges", label: "Orangen", name: "Oranges", category: "Produce", asset: "1f34a", aliases: ["orange", "orangen", "apfelsine", "apfelsinen", "mandarine", "mandarinen", "clementinen"] },
  { id: "pineapple", label: "Ananas", name: "Pineapple", category: "Produce", asset: "1f34d", aliases: ["ananas"] },
  { id: "kiwi", label: "Kiwi", name: "Kiwi", category: "Produce", asset: "1f95d", aliases: ["kiwis", "kiwifrucht"] },
  { id: "blueberries", label: "Blaubeeren", name: "Blueberries", category: "Produce", asset: "1fad0", aliases: ["blueberry", "blaubeeren", "blaubeere", "heidelbeeren", "heidelbeere"] },
  { id: "watermelon", label: "Wassermelone", name: "Watermelon", category: "Produce", asset: "1f349", aliases: ["wassermelone", "wassermelonen", "melone", "melonen"] },
  { id: "corn", label: "Mais", name: "Corn", category: "Produce", asset: "1f33d", aliases: ["mais", "maiskolben", "sweetcorn"] },
  { id: "aubergine", label: "Aubergine", name: "Aubergine", category: "Produce", asset: "1f346", aliases: ["auberginen", "eggplant", "eggplants"] },
  { id: "chili", label: "Chili", name: "Chili", category: "Produce", asset: "1f336", aliases: ["chilli", "chilis", "chillies", "chilischote", "chilischoten", "peperoni"] },
  { id: "zucchini", label: "Zucchini", name: "Zucchini", category: "Produce", asset: "1f952", aliases: ["zucchinis", "courgette", "courgettes"] },
  { id: "sweet-potatoes", label: "Süßkartoffeln", name: "Sweet potatoes", category: "Produce", asset: "1f360", aliases: ["sweet potato", "süßkartoffel", "süßkartoffeln"] },
  { id: "flour", label: "Mehl", name: "Flour", category: "Cupboard", asset: "1f33e", aliases: ["mehl", "weizenmehl", "dinkelmehl", "vollkornmehl"] },
  { id: "oats", label: "Haferflocken", name: "Oats", category: "Cupboard", asset: "1f963", aliases: ["haferflocken", "hafer", "porridge", "oatmeal"] },
  { id: "honey", label: "Honig", name: "Honey", category: "Cupboard", asset: "1f36f", aliases: ["honig", "blütenhonig", "waldhonig"] },
  { id: "peanuts", label: "Erdnüsse", name: "Peanuts", category: "Cupboard", asset: "1f95c", aliases: ["peanut", "erdnuss", "erdnüsse"] },
  { id: "olive-oil", label: "Olivenöl", name: "Olive oil", category: "Cupboard", asset: "1fad2", aliases: ["öl", "olivenöl", "speiseöl", "rapsöl", "sonnenblumenöl", "cooking oil"] },
  { id: "yogurt", label: "Joghurt", name: "Yogurt", category: "Fridge", asset: "1f963", aliases: ["yoghurt", "joghurt", "jogurt", "naturjoghurt", "sojajoghurt", "skyr", "quark"] },
  { id: "cream", label: "Sahne", name: "Cream", category: "Fridge", asset: "1f95b", aliases: ["sahne", "schlagsahne", "kochsahne", "schmand", "saure sahne", "sour cream"] },
  { id: "ice-cream", label: "Eis", name: "Ice cream", category: "Fridge", asset: "1f368", aliases: ["eis", "eiscreme", "speiseeis", "vanilleeis"] },
  { id: "beef", label: "Rindfleisch", name: "Beef", category: "Fridge", asset: "1f969", aliases: ["rindfleisch", "rind", "steak", "rindersteak", "hackfleisch", "rinderhack", "minced beef"] },
  { id: "bacon", label: "Speck", name: "Bacon", category: "Fridge", asset: "1f953", aliases: ["speck", "frühstücksspeck", "speckwürfel"] },
  { id: "water", label: "Wasser", name: "Water", category: "Drinks", asset: "1f4a7", aliases: ["wasser", "mineralwasser", "sprudel", "sprudelwasser", "stilles wasser"] },
  { id: "juice", label: "Saft", name: "Juice", category: "Drinks", asset: "1f9c3", aliases: ["saft", "apfelsaft", "orangensaft", "fruchtsaft", "multivitaminsaft"] },
  { id: "soda", label: "Limonade", name: "Soda", category: "Drinks", asset: "1f964", aliases: ["limo", "limonade", "cola", "eistee", "soft drink"] },
  { id: "beer", label: "Bier", name: "Beer", category: "Drinks", asset: "1f37a", aliases: ["bier", "pils", "weizenbier", "alkoholfreies bier"] },
  { id: "dish-soap", label: "Spülmittel", name: "Dish soap", category: "Household", asset: "1f9f4", aliases: ["spülmittel", "geschirrspülmittel", "spüli", "washing-up liquid"] },
  { id: "shampoo", label: "Shampoo", name: "Shampoo", category: "Household", asset: "1f9f4", aliases: ["haarshampoo", "duschgel", "body wash", "shower gel"] },
  { id: "detergent", label: "Waschmittel", name: "Laundry detergent", category: "Household", asset: "1f9f4", aliases: ["waschmittel", "waschpulver", "vollwaschmittel", "colorwaschmittel", "weichspüler", "fabric softener"] },
  { id: "sponge", label: "Schwamm", name: "Sponge", category: "Household", asset: "1f9fd", aliases: ["schwamm", "schwämme", "spülschwamm", "spülschwämme"] },
  { id: "toothbrush", label: "Zahnbürste", name: "Toothbrush", category: "Household", asset: "1faa5", aliases: ["zahnbürste", "zahnbürsten"] },
];

/** @param {string} value */
export function normalizeProductName(value) {
  return value.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase()
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss");
}

/** @param {string} value */
export function findProduct(value) {
  const query = normalizeProductName(value);
  return GROCERY_CATALOG.find((item) => [item.name, ...item.aliases].some((name) => normalizeProductName(name) === query));
}

/** @param {string} query @param {string} category */
export function searchProducts(query, category = "All") {
  const text = normalizeProductName(query);
  return GROCERY_CATALOG.filter((item) => (category === "All" || item.category === category) && (!text || [item.name, ...item.aliases].some((name) => normalizeProductName(name).includes(text))));
}

/** @param {string} key @param {string} name */
export function productForItem(key, name = "") {
  return GROCERY_CATALOG.find((item) => item.id === key) ?? findProduct(name);
}

/** @param {string} key @param {string} name */
export function productImage(key, name = "") {
  return `/groceries/${productForItem(key, name)?.id ?? "basket"}.svg`;
}

/** @param {string} name @param {string} quantity */
export function shoppingDraft(name, quantity) {
  const cleanName = name.normalize("NFKC").trim().replace(/\s+/g, " ");
  const product = findProduct(cleanName);
  // Keep the user's exact product (e.g. oat milk); aliases select artwork, not a substitute.
  return { name: cleanName, quantity: quantity.trim(), icon_key: product?.id ?? "basket" };
}
