const fractions = {
  "¼": "1/4", "½": "1/2", "¾": "3/4", "⅓": "1/3", "⅔": "2/3",
  "⅛": "1/8", "⅜": "3/8", "⅝": "5/8", "⅞": "7/8",
};

/** @param {string} value */
export function normalizeFractions(value) {
  return value.replace(/(\d)?([¼½¾⅓⅔⅛⅜⅝⅞])/g,
    (_, whole, fraction) => `${whole ? whole + " " : ""}${fractions[fraction]}`);
}

/** @param {string} value @returns {number | null} */
export function parseAmount(value) {
  const text = normalizeFractions(value).trim().replace(",", ".");
  const mixed = text.match(/^(?:(\d+)\s+)?(\d+)\/(\d+)$/);
  if (mixed) {
    const denominator = Number(mixed[3]);
    return denominator ? Number(mixed[1] || 0) + Number(mixed[2]) / denominator : null;
  }
  if (!/^\d+(?:\.\d+)?$/.test(text)) return null;
  const amount = Number(text);
  return Number.isFinite(amount) ? amount : null;
}

/** @param {number} value */
export function formatAmount(value) {
  const rounded = Math.round(value * 100) / 100;
  return String(rounded).replace(".", ",");
}

/** @param {string} ingredient @param {number} factor */
export function scaleIngredient(ingredient, factor) {
  if (!Number.isFinite(factor) || factor <= 0) return ingredient;
  const normalized = normalizeFractions(ingredient);
  const quantity = "(?:\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d+(?:[.,]\\d+)?)";
  const pattern = new RegExp(`^(\\s*(?:(?:ca\\.?|about|approx\\.?)\\s+)?)(${quantity})(?:\\s*([-–])\\s*(${quantity}))?` , "i");
  return normalized.replace(pattern, (match, prefix, first, separator, last) => {
    const start = parseAmount(first);
    const end = last ? parseAmount(last) : null;
    if (start === null || (last && end === null)) return match;
    return prefix + formatAmount(start * factor) +
      (last ? separator + formatAmount(end * factor) : "");
  });
}

/** @param {string} value @returns {number | null} */
export function parseRating(value) {
  if (!value.trim()) return null;
  const rating = Number(value.replace(",", "."));
  return Number.isFinite(rating) && rating >= 1 && rating <= 10 ? rating : null;
}
