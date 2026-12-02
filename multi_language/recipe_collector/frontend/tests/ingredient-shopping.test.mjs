import test from "node:test";
import assert from "node:assert/strict";
import { ingredientShoppingDraft } from "../lib/ingredient-shopping.mjs";

test("ingredient transfer preserves food identity and fractional amounts", () => {
  assert.deepEqual(ingredientShoppingDraft("1½ l Hafermilch"), { name: "Hafermilch", quantity: "1,5 l", icon_key: "milk" });
  assert.equal(ingredientShoppingDraft("250 g Mehl").quantity, "250 g");
  assert.equal(ingredientShoppingDraft("2 Eier").name, "Eier");
  assert.equal(ingredientShoppingDraft("½ TL Salz").quantity, "0,5 TL");
});
test("ranges and unrecognized amount syntax are kept intact", () => {
  for (const line of ["2–3 Tomaten", "Salz nach Geschmack", "ca. 250 g Mehl"]) {
    assert.equal(ingredientShoppingDraft(line).name, line);
    assert.equal(ingredientShoppingDraft(line).quantity, "");
  }
});
