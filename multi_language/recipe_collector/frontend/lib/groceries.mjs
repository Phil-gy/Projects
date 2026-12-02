// Illustration filenames refer to the unmodified Twemoji 14.0.2 artwork in public/groceries.
export const GROCERY_CATALOG = [
  { id: "milk", name: "Milk", category: "Fridge", asset: "1f95b", aliases: ["milch", "hafermilch", "oat milk", "sojamilch", "almond milk"] },
  { id: "eggs", name: "Eggs", category: "Fridge", asset: "1f95a", aliases: ["ei", "eier", "egg"] },
  { id: "bread", name: "Bread", category: "Cupboard", asset: "1f35e", aliases: ["brot", "toast", "toastbrot"] },
  { id: "apples", name: "Apples", category: "Produce", asset: "1f34e", aliases: ["apple", "apfel", "äpfel", "aepfel"] },
  { id: "bananas", name: "Bananas", category: "Produce", asset: "1f34c", aliases: ["banana", "banane", "bananen"] },
  { id: "tomatoes", name: "Tomatoes", category: "Produce", asset: "1f345", aliases: ["tomato", "tomate", "tomaten"] },
  { id: "potatoes", name: "Potatoes", category: "Produce", asset: "1f954", aliases: ["potato", "kartoffel", "kartoffeln"] },
  { id: "onions", name: "Onions", category: "Produce", asset: "1f9c5", aliases: ["onion", "zwiebel", "zwiebeln"] },
  { id: "carrots", name: "Carrots", category: "Produce", asset: "1f955", aliases: ["carrot", "karotte", "karotten", "möhre", "möhren"] },
  { id: "cheese", name: "Cheese", category: "Fridge", asset: "1f9c0", aliases: ["käse", "kaese", "gouda", "mozzarella", "parmesan"] },
  { id: "butter", name: "Butter", category: "Fridge", asset: "1f9c8", aliases: ["margarine"] },
  { id: "pasta", name: "Pasta", category: "Cupboard", asset: "1f35d", aliases: ["nudeln", "spaghetti", "penne"] },
  { id: "rice", name: "Rice", category: "Cupboard", asset: "1f35a", aliases: ["reis", "basmati", "sushi reis"] },
  { id: "broccoli", name: "Broccoli", category: "Produce", asset: "1f966", aliases: ["brokkoli"] },
  { id: "cucumber", name: "Cucumber", category: "Produce", asset: "1f952", aliases: ["gurke", "gurken", "salatgurke"] },
  { id: "lettuce", name: "Lettuce", category: "Produce", asset: "1f96c", aliases: ["salat", "lettuce", "spinat", "spinach"] },
  { id: "peppers", name: "Peppers", category: "Produce", asset: "1fad1", aliases: ["paprika", "bell pepper", "pepper"] },
  { id: "mushrooms", name: "Mushrooms", category: "Produce", asset: "1f344", aliases: ["pilze", "pilz", "champignons", "mushroom"] },
  { id: "garlic", name: "Garlic", category: "Produce", asset: "1f9c4", aliases: ["knoblauch"] },
  { id: "lemons", name: "Lemons", category: "Produce", asset: "1f34b", aliases: ["lemon", "zitrone", "zitronen"] },
  { id: "avocado", name: "Avocado", category: "Produce", asset: "1f951", aliases: ["avocados"] },
  { id: "strawberries", name: "Strawberries", category: "Produce", asset: "1f353", aliases: ["erdbeeren", "erdbeere", "strawberry"] },
  { id: "grapes", name: "Grapes", category: "Produce", asset: "1f347", aliases: ["trauben", "weintrauben"] },
  { id: "coffee", name: "Coffee", category: "Cupboard", asset: "2615", aliases: ["kaffee", "kaffeebohnen"] },
  { id: "tea", name: "Tea", category: "Cupboard", asset: "1f375", aliases: ["tee"] },
  { id: "cookies", name: "Cookies", category: "Cupboard", asset: "1f36a", aliases: ["kekse", "keks", "cookie"] },
  { id: "chocolate", name: "Chocolate", category: "Cupboard", asset: "1f36b", aliases: ["schokolade", "schoki"] },
  { id: "salt", name: "Salt", category: "Cupboard", asset: "1f9c2", aliases: ["salz"] },
  { id: "fish", name: "Fish", category: "Fridge", asset: "1f41f", aliases: ["fisch", "lachs", "salmon"] },
  { id: "chicken", name: "Chicken", category: "Fridge", asset: "1f357", aliases: ["hähnchen", "haehnchen", "huhn"] },
  { id: "soap", name: "Soap", category: "Household", asset: "1f9fc", aliases: ["seife", "handseife"] },
  { id: "toilet-paper", name: "Toilet paper", category: "Household", asset: "1f9fb", aliases: ["toilettenpapier", "klopapier"] },
];

/** @param {string} value */
export function normalizeProductName(value) {
  return value.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase();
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

/** @param {string} key */
export function productImage(key) {
  return `/groceries/${GROCERY_CATALOG.some((item) => item.id === key) ? key : "basket"}.svg`;
}

/** @param {string} name @param {string} quantity */
export function shoppingDraft(name, quantity) {
  const cleanName = name.normalize("NFKC").trim().replace(/\s+/g, " ");
  const product = findProduct(cleanName);
  // Keep the user's exact product (e.g. oat milk); aliases select artwork, not a substitute.
  return { name: cleanName, quantity: quantity.trim(), icon_key: product?.id ?? "basket" };
}
