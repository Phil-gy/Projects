import { normalizeFractions, parseAmount, formatAmount } from "./amounts.mjs";
import { shoppingDraft } from "./groceries.mjs";

/** Parse conservatively: unknown/range quantities stay attached to the original line. @param {string} line */
export function ingredientShoppingDraft(line) {
  const match = normalizeFractions(line.trim()).match(/^(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?)\s*(?:(kg|g|ml|l|TL|EL|Stück|Stk\.?|Packungen?|Pck\.?|Dosen?)\s+)?(.+)$/i);
  if (!match || /^[–\-\d/]/.test(match[3])) return shoppingDraft(line.trim(), "");
  const number = parseAmount(match[1]);
  if (number === null) return shoppingDraft(line.trim(), "");
  return shoppingDraft(match[3].trim(), `${formatAmount(number)}${match[2] ? " " + match[2] : ""}`);
}
