import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { GROCERY_CATALOG, GROCERY_CATEGORIES, findProduct, productImage, searchProducts, shoppingDraft } from "../lib/groceries.mjs";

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

test("every product has a working German name, including umlaut alternatives", () => {
  const germanNames = {
    milk: "Milch", eggs: "Eier", bread: "Brot", apples: "Äpfel", bananas: "Bananen",
    tomatoes: "Tomaten", potatoes: "Kartoffeln", onions: "Zwiebeln", carrots: "Möhren",
    cheese: "Käse", butter: "Butter", pasta: "Nudeln", rice: "Reis", broccoli: "Brokkoli",
    cucumber: "Gurke", lettuce: "Salat", peppers: "Paprika", mushrooms: "Pilze", garlic: "Knoblauch",
    lemons: "Zitronen", avocado: "Avocado", strawberries: "Erdbeeren", grapes: "Trauben",
    coffee: "Kaffee", tea: "Tee", cookies: "Kekse", chocolate: "Schokolade", salt: "Salz",
    fish: "Fisch", chicken: "Hähnchen", soap: "Seife", "toilet-paper": "Toilettenpapier",
    pears: "Birnen", peaches: "Pfirsiche", cherries: "Kirschen", oranges: "Orangen",
    pineapple: "Ananas", kiwi: "Kiwi", blueberries: "Heidelbeeren", watermelon: "Wassermelone",
    corn: "Mais", aubergine: "Aubergine", chili: "Chilischoten", zucchini: "Zucchini", "sweet-potatoes": "Süßkartoffeln",
    flour: "Mehl", oats: "Haferflocken", honey: "Honig", peanuts: "Erdnüsse", "olive-oil": "Olivenöl",
    yogurt: "Joghurt", cream: "Sahne", "ice-cream": "Eis", beef: "Rindfleisch", bacon: "Speck",
    water: "Wasser", juice: "Saft", soda: "Limonade", beer: "Bier",
    "dish-soap": "Spülmittel", shampoo: "Shampoo", detergent: "Waschmittel", sponge: "Schwämme", toothbrush: "Zahnbürste",
  };
  assert.ok(Object.keys(germanNames).length <= GROCERY_CATALOG.length);
  for (const [id, name] of Object.entries(germanNames)) assert.equal(findProduct(name)?.id, id, name);
  for (const [name, id] of [["MOEHREN", "carrots"], ["Gruene Paprika", "peppers"], ["HUEHNCHEN", "chicken"], ["Mandelmilch", "milk"]]) {
    assert.equal(findProduct(name)?.id, id, name);
    assert.ok(searchProducts(name).some((item) => item.id === id));
  }
});

test("new products stay distinct and every category is shown by the shopping page", () => {
  for (const [name, id] of [["SUESSKARTOFFELN", "sweet-potatoes"], ["Spuelmittel", "dish-soap"], ["Zahnbuerste", "toothbrush"], ["Rapsoel", "olive-oil"], ["Naturjoghurt", "yogurt"]]) {
    assert.equal(findProduct(name)?.id, id, name);
    assert.equal(shoppingDraft(name, "1").name, name);
  }
  const ids = GROCERY_CATALOG.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const product of GROCERY_CATALOG) {
    assert.ok(GROCERY_CATEGORIES.includes(product.category), product.id);
    assert.equal(findProduct(product.name)?.id, product.id);
    for (const alias of product.aliases) assert.equal(findProduct(alias)?.id, product.id, alias);
  }
  assert.ok(searchProducts("Wasser", "Drinks").length > 0);
  assert.equal(productImage("basket", "Mehl"), "/groceries/flour.svg");
  assert.equal(productImage("basket", "Spülmaschinensalz"), "/groceries/basket.svg");
  assert.equal(productImage("milk", "Hafermilch"), "/groceries/milk.svg");
});

test("every illustration is shipped locally with its attribution and license", () => {
  for (const product of [...GROCERY_CATALOG, { id: "basket" }]) {
    assert.ok(existsSync(new URL(`../public${productImage(product.id)}`, import.meta.url)), product.id);
  }
  assert.ok(existsSync(new URL("../public/groceries/LICENSE-GRAPHICS.txt", import.meta.url)));
  assert.ok(existsSync(new URL("../public/groceries/ATTRIBUTION.md", import.meta.url)));
});
