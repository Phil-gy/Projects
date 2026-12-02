import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { GROCERY_CATALOG, findProduct, productImage, searchProducts, shoppingDraft } from "../lib/groceries.mjs";

test("German product names find illustrations without changing the product", () => {
  assert.equal(findProduct("  Hafermilch ")?.id, "milk");
  assert.equal(findProduct("Äpfel")?.id, "apples");
  assert.deepEqual(shoppingDraft("  Hafermilch  ", " 2 Liter "), { name: "Hafermilch", quantity: "2 Liter", icon_key: "milk" });
  assert.deepEqual(shoppingDraft("Spülmaschinensalz", "1 Packung"), { name: "Spülmaschinensalz", quantity: "1 Packung", icon_key: "basket" });
});

test("catalogue search matches aliases and respects categories", () => {
  assert.equal(searchProducts("milch")[0].id, "milk");
  assert.equal(searchProducts("milk", "Produce").length, 0);
  assert.ok(searchProducts("", "Produce").length > 5);
  assert.equal(productImage("../../secret"), "/groceries/basket.svg");
});

test("every illustration is shipped locally with its attribution and license", () => {
  for (const product of [...GROCERY_CATALOG, { id: "basket" }]) {
    assert.ok(existsSync(new URL(`../public${productImage(product.id)}`, import.meta.url)), product.id);
  }
  assert.ok(existsSync(new URL("../public/groceries/LICENSE-GRAPHICS.txt", import.meta.url)));
  assert.ok(existsSync(new URL("../public/groceries/ATTRIBUTION.md", import.meta.url)));
});
