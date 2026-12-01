import test from "node:test";
import assert from "node:assert/strict";
import { scaleIngredient, parseAmount, parseRating } from "../lib/amounts.mjs";

test("scales fractions, mixed amounts, decimals and ranges", () => {
  for (const [input, expected] of [
    ["1/2 TL Salz", "1 TL Salz"], ["1 1/2 cups flour", "3 cups flour"],
    ["½ TL Salz", "1 TL Salz"], ["1½ cups flour", "3 cups flour"],
    ["1,5 kg flour", "3 kg flour"], ["2–3 Eier", "4–6 Eier"],
    ["Salz nach Geschmack", "Salz nach Geschmack"],
    ["1/0 cup flour", "1/0 cup flour"],
  ]) assert.equal(scaleIngredient(input, 2), expected);
  assert.equal(parseAmount("1/0"), null);
  assert.equal(scaleIngredient("2 eggs", Infinity), "2 eggs");
});

test("rating accepts decimal commas and rejects invalid values", () => {
  assert.equal(parseRating("9,5"), 9.5);
  for (const value of ["99", "NaN", "Infinity", "0", "abc", ""]) assert.equal(parseRating(value), null);
});
