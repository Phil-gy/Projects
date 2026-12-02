// Illustration filenames refer to the unmodified Twemoji 14.0.2 artwork in public/groceries.
export const GROCERY_CATEGORIES = ["Produce", "Fridge", "Cupboard", "Drinks", "Household"];
export const GROCERY_CATALOG = [
  { id: "milk", name: "Milk", category: "Fridge", asset: "1f95b", aliases: ["milch", "hafermilch", "oat milk", "sojamilch", "mandelmilch", "reismilch", "vollmilch", "pflanzenmilch", "almond milk"] },
  { id: "eggs", name: "Eggs", category: "Fridge", asset: "1f95a", aliases: ["ei", "eier", "bio eier", "bio-eier", "egg"] },
  { id: "bread", name: "Bread", category: "Cupboard", asset: "1f35e", aliases: ["brot", "toast", "toastbrot"] },
  { id: "apples", name: "Apples", category: "Produce", asset: "1f34e", aliases: ["apple", "apfel", "äpfel", "aepfel"] },
  { id: "bananas", name: "Bananas", category: "Produce", asset: "1f34c", aliases: ["banana", "banane", "bananen"] },
  { id: "tomatoes", name: "Tomatoes", category: "Produce", asset: "1f345", aliases: ["tomato", "tomate", "tomaten"] },
  { id: "potatoes", name: "Potatoes", category: "Produce", asset: "1f954", aliases: ["potato", "kartoffel", "kartoffeln"] },
  { id: "onions", name: "Onions", category: "Produce", asset: "1f9c5", aliases: ["onion", "zwiebel", "zwiebeln", "rote zwiebel", "rote zwiebeln"] },
  { id: "carrots", name: "Carrots", category: "Produce", asset: "1f955", aliases: ["carrot", "karotte", "karotten", "möhre", "möhren"] },
  { id: "cheese", name: "Cheese", category: "Fridge", asset: "1f9c0", aliases: ["käse", "kaese", "gouda", "mozzarella", "parmesan"] },
  { id: "butter", name: "Butter", category: "Fridge", asset: "1f9c8", aliases: ["margarine"] },
  { id: "pasta", name: "Pasta", category: "Cupboard", asset: "1f35d", aliases: ["nudeln", "spaghetti", "penne"] },
  { id: "rice", name: "Rice", category: "Cupboard", asset: "1f35a", aliases: ["reis", "basmati", "sushi reis"] },
  { id: "broccoli", name: "Broccoli", category: "Produce", asset: "1f966", aliases: ["brokkoli"] },
  { id: "cucumber", name: "Cucumber", category: "Produce", asset: "1f952", aliases: ["gurke", "gurken", "salatgurke"] },
  { id: "lettuce", name: "Lettuce", category: "Produce", asset: "1f96c", aliases: ["salat", "kopfsalat", "eisbergsalat", "feldsalat", "lettuce", "spinat", "blattspinat", "spinach"] },
  { id: "peppers", name: "Peppers", category: "Produce", asset: "1fad1", aliases: ["paprika", "paprikaschote", "paprikaschoten", "rote paprika", "gelbe paprika", "grüne paprika", "bell pepper", "pepper"] },
  { id: "mushrooms", name: "Mushrooms", category: "Produce", asset: "1f344", aliases: ["pilze", "pilz", "champignon", "champignons", "mushroom"] },
  { id: "garlic", name: "Garlic", category: "Produce", asset: "1f9c4", aliases: ["knoblauch"] },
  { id: "lemons", name: "Lemons", category: "Produce", asset: "1f34b", aliases: ["lemon", "zitrone", "zitronen"] },
  { id: "avocado", name: "Avocado", category: "Produce", asset: "1f951", aliases: ["avocados"] },
  { id: "strawberries", name: "Strawberries", category: "Produce", asset: "1f353", aliases: ["erdbeeren", "erdbeere", "strawberry"] },
  { id: "grapes", name: "Grapes", category: "Produce", asset: "1f347", aliases: ["trauben", "weintrauben"] },
  { id: "coffee", name: "Coffee", category: "Drinks", asset: "2615", aliases: ["kaffee", "kaffeebohnen"] },
  { id: "tea", name: "Tea", category: "Drinks", asset: "1f375", aliases: ["tee"] },
  { id: "cookies", name: "Cookies", category: "Cupboard", asset: "1f36a", aliases: ["kekse", "keks", "cookie"] },
  { id: "chocolate", name: "Chocolate", category: "Cupboard", asset: "1f36b", aliases: ["schokolade", "schoki"] },
  { id: "salt", name: "Salt", category: "Cupboard", asset: "1f9c2", aliases: ["salz"] },
  { id: "fish", name: "Fish", category: "Fridge", asset: "1f41f", aliases: ["fisch", "lachs", "salmon"] },
  { id: "chicken", name: "Chicken", category: "Fridge", asset: "1f357", aliases: ["hähnchen", "haehnchen", "huhn", "hühnchen", "hähnchenbrust", "hähnchenfilet"] },
  { id: "soap", name: "Soap", category: "Household", asset: "1f9fc", aliases: ["seife", "handseife"] },
  { id: "toilet-paper", name: "Toilet paper", category: "Household", asset: "1f9fb", aliases: ["toilettenpapier", "klopapier"] },
  { id: "pears", name: "Pears", category: "Produce", asset: "1f350", aliases: ["pear", "birne", "birnen"] },
  { id: "peaches", name: "Peaches", category: "Produce", asset: "1f351", aliases: ["peach", "pfirsich", "pfirsiche", "nektarine", "nektarinen"] },
  { id: "cherries", name: "Cherries", category: "Produce", asset: "1f352", aliases: ["cherry", "kirsche", "kirschen"] },
  { id: "oranges", name: "Oranges", category: "Produce", asset: "1f34a", aliases: ["orange", "orangen", "apfelsine", "apfelsinen", "mandarine", "mandarinen", "clementinen"] },
  { id: "pineapple", name: "Pineapple", category: "Produce", asset: "1f34d", aliases: ["ananas"] },
  { id: "kiwi", name: "Kiwi", category: "Produce", asset: "1f95d", aliases: ["kiwis", "kiwifrucht"] },
  { id: "blueberries", name: "Blueberries", category: "Produce", asset: "1fad0", aliases: ["blueberry", "blaubeeren", "blaubeere", "heidelbeeren", "heidelbeere"] },
  { id: "watermelon", name: "Watermelon", category: "Produce", asset: "1f349", aliases: ["wassermelone", "wassermelonen", "melone", "melonen"] },
  { id: "corn", name: "Corn", category: "Produce", asset: "1f33d", aliases: ["mais", "maiskolben", "sweetcorn"] },
  { id: "aubergine", name: "Aubergine", category: "Produce", asset: "1f346", aliases: ["auberginen", "eggplant", "eggplants"] },
  { id: "chili", name: "Chili", category: "Produce", asset: "1f336", aliases: ["chilli", "chilis", "chillies", "chilischote", "chilischoten", "peperoni"] },
  { id: "zucchini", name: "Zucchini", category: "Produce", asset: "1f952", aliases: ["zucchinis", "courgette", "courgettes"] },
  { id: "sweet-potatoes", name: "Sweet potatoes", category: "Produce", asset: "1f360", aliases: ["sweet potato", "süßkartoffel", "süßkartoffeln"] },
  { id: "flour", name: "Flour", category: "Cupboard", asset: "1f33e", aliases: ["mehl", "weizenmehl", "dinkelmehl", "vollkornmehl"] },
  { id: "oats", name: "Oats", category: "Cupboard", asset: "1f963", aliases: ["haferflocken", "hafer", "porridge", "oatmeal"] },
  { id: "honey", name: "Honey", category: "Cupboard", asset: "1f36f", aliases: ["honig", "blütenhonig", "waldhonig"] },
  { id: "peanuts", name: "Peanuts", category: "Cupboard", asset: "1f95c", aliases: ["peanut", "erdnuss", "erdnüsse"] },
  { id: "olive-oil", name: "Olive oil", category: "Cupboard", asset: "1fad2", aliases: ["öl", "olivenöl", "speiseöl", "rapsöl", "sonnenblumenöl", "cooking oil"] },
  { id: "yogurt", name: "Yogurt", category: "Fridge", asset: "1f963", aliases: ["yoghurt", "joghurt", "jogurt", "naturjoghurt", "sojajoghurt", "skyr", "quark"] },
  { id: "cream", name: "Cream", category: "Fridge", asset: "1f95b", aliases: ["sahne", "schlagsahne", "kochsahne", "schmand", "saure sahne", "sour cream"] },
  { id: "ice-cream", name: "Ice cream", category: "Fridge", asset: "1f368", aliases: ["eis", "eiscreme", "speiseeis", "vanilleeis"] },
  { id: "beef", name: "Beef", category: "Fridge", asset: "1f969", aliases: ["rindfleisch", "rind", "steak", "rindersteak", "hackfleisch", "rinderhack", "minced beef"] },
  { id: "bacon", name: "Bacon", category: "Fridge", asset: "1f953", aliases: ["speck", "frühstücksspeck", "speckwürfel"] },
  { id: "water", name: "Water", category: "Drinks", asset: "1f4a7", aliases: ["wasser", "mineralwasser", "sprudel", "sprudelwasser", "stilles wasser"] },
  { id: "juice", name: "Juice", category: "Drinks", asset: "1f9c3", aliases: ["saft", "apfelsaft", "orangensaft", "fruchtsaft", "multivitaminsaft"] },
  { id: "soda", name: "Soda", category: "Drinks", asset: "1f964", aliases: ["limo", "limonade", "cola", "eistee", "soft drink"] },
  { id: "beer", name: "Beer", category: "Drinks", asset: "1f37a", aliases: ["bier", "pils", "weizenbier", "alkoholfreies bier"] },
  { id: "dish-soap", name: "Dish soap", category: "Household", asset: "1f9f4", aliases: ["spülmittel", "geschirrspülmittel", "spüli", "washing-up liquid"] },
  { id: "shampoo", name: "Shampoo", category: "Household", asset: "1f9f4", aliases: ["haarshampoo", "duschgel", "body wash", "shower gel"] },
  { id: "detergent", name: "Laundry detergent", category: "Household", asset: "1f9f4", aliases: ["waschmittel", "waschpulver", "vollwaschmittel", "colorwaschmittel", "weichspüler", "fabric softener"] },
  { id: "sponge", name: "Sponge", category: "Household", asset: "1f9fd", aliases: ["schwamm", "schwämme", "spülschwamm", "spülschwämme"] },
  { id: "toothbrush", name: "Toothbrush", category: "Household", asset: "1faa5", aliases: ["zahnbürste", "zahnbürsten"] },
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
  if (isBeni(name)) return "/groceries/beni.webp";
  return `/groceries/${productForItem(key, name)?.id ?? "basket"}.svg`;
}

/** Hidden photo: match only the entered name, never a stale artwork key.
 * @param {string} name
 */
export function isBeni(name) {
  return normalizeProductName(name) === "beni";
}

/** @param {string} name @param {string} quantity */
export function shoppingDraft(name, quantity) {
  const cleanName = name.normalize("NFKC").trim().replace(/\s+/g, " ");
  const product = findProduct(cleanName);
  // Keep the user's exact product (e.g. oat milk); aliases select artwork, not a substitute.
  return { name: cleanName, quantity: quantity.trim(), icon_key: product?.id ?? "basket" };
}

/** Supermarket order; artwork classification never determines ingredient equivalence.
 * @template {{name: string, icon_key?: string, category?: string}} T
 * @param {T[]} items
 */
export function groupByDepartment(items) {
  const departments = [["Produce", "Fruit & vegetables"], ["Fridge", "Chilled & fresh"], ["Cupboard", "Pantry"], ["Drinks", "Drinks"], ["Household", "Household"], ["Other", "Other"]];
  return departments.map(([key, label]) => ({ key, label, items: items.filter((item) => (item.category || findProduct(item.name)?.category || productForItem(item.icon_key || "", item.name)?.category || "Other") === key) })).filter((group) => group.items.length);
}
