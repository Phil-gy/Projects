const categories = new Map([
  ["hauptgericht", "Main course"], ["hauptspeise", "Main course"],
  ["dinner", "Main course"], ["main course", "Main course"],
  ["side", "Side dish"], ["side dish", "Side dish"], ["beilage", "Side dish"],
  ["breakfast", "Breakfast"], ["frühstück", "Breakfast"],
  ["salad", "Salad"], ["salat", "Salad"], ["dessert", "Dessert"],
  ["cookies", "Cookies"], ["instagram", ""],
]);

/** @param {string | null | undefined} category */
export function recipeCategory(category) {
  const value = category?.trim() || "";
  return categories.get(value.toLowerCase()) ?? value;
}

/** @param {string} url */
export function isInstagramSource(url) {
  try {
    const host = new URL(url).hostname;
    return host === "instagram.com" || host.endsWith(".instagram.com");
  } catch { return false; }
}

/** @param {string} search */
export function readRecipeFilters(search) {
  const params = new URLSearchParams(search);
  const sort = params.get("sort");
  return {
    query: params.get("q") || "",
    category: recipeCategory(params.get("category")) || "All",
    sort: sort === "best-rated" || sort === "lowest-rated" ? sort : "default",
  };
}

/** @param {string} search @param {{ query: string, category: string, sort: string }} filters */
export function writeRecipeFilters(search, filters) {
  const params = new URLSearchParams(search);
  for (const [key, value] of [["q", filters.query], ["category", filters.category === "All" ? "" : filters.category], ["sort", filters.sort === "default" ? "" : filters.sort]]) {
    if (value) params.set(key, value); else params.delete(key);
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}

/** @param {string | null | undefined} servings @returns {number | null} */
export function detectServings(servings) {
  if (!servings) return null;
  if (/(?:\d\s*(?:cm|mm|kg|ml|g)\b|\b(?:gram|grams|springform)\b)/i.test(servings) || /\d\s*[-–]\s*\d/.test(servings)) return null;
  const match = servings.match(/\d+(?:[.,]\d+)?/);
  const value = match ? Number(match[0].replace(",", ".")) : 0;
  return value > 0 && Number.isFinite(value) ? value : null;
}


/** @param {string} value */
export function categoryLabel(value) {
  return ({ "Main course": "Hauptgericht", "Side dish": "Beilage", "Breakfast": "Frühstück", "Salad": "Salat", "Cookies": "Kekse", "Recipe": "Rezept" })[value] || value;
}
