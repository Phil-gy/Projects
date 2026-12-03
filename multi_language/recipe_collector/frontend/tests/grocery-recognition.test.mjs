import test from "node:test";
import assert from "node:assert/strict";
import { findProduct, productImage, shoppingDraft, groupByDepartment, searchProducts } from "../lib/groceries.mjs";

const examples = [
  ["Vanillezucker", "vanilla-sugar"], ["Zucker", "sugar"], ["Backpulver", "baking-powder"], ["Mehl Typ 405", "flour"], ["Eiweiß (Gr. M)", "eggs"], ["Puderzucker", "icing-sugar"], ["etwas Weizenmehl", "flour"], ["Packung Vanillezucker", "vanilla-sugar"], ["Amaretto", "amaretto"], ["gemahlener Zimt", "cinnamon"], ["gemahlene Mandeln", "almonds"], ["mittelgroßes Ei", "eggs"], ["Butter (kalt)", "butter"], ["Vanillezucker (zum Wenden + Mark einer Vanilleschote)", "vanilla-sugar"], ["Puderzucker (zum Wenden)", "icing-sugar"], ["Aufschnitt", "cold-cuts"], ["1 Pck. Backpulver", "baking-powder"], ["250g weiche Butter", "butter"], ["3 Ei(er)", "eggs"], ["2 Zehen Knoblauch", "garlic"], ["200 g Crème fraîche", "sour-cream"], ["Paprika edelsüß", "paprika-powder"], ["rote Paprika", "peppers"], ["gemahlener schwarzer Pfeffer", "black-pepper"], ["Kokosmilch", "coconut-milk"], ["frisch gehackte Petersilie", "herbs"], ["getrocknete Kräuter", "dried-herbs"], ["grüne Bohnen", "green-beans"], ["Kidneybohnen", "beans"], ["500 g passierte Tomaten", "canned-tomatoes"], ["Milchschokolade", "chocolate"], ["milk chocolate", "chocolate"], ["cream cheese", "cream-cheese"], ["Vollmilch", "milk"], ["Hafermilch", "milk"], ["Backpapier", "baking-paper"], ["Müllbeutel", "bin-bags"],
];

test("recipe wording and packaging resolve to product artwork without changing names or quantities", () => {
  for (const [name, id] of examples) {
    assert.equal(findProduct(name)?.id, id, name);
    assert.deepEqual(shoppingDraft(name, "250 Gramm"), { name, quantity: "250 Gramm", icon_key: id });
    assert.equal(productImage("basket", name), `/groceries/${id}.svg`, name);
  }
});

test("old basket/wrong icon keys are reclassified and all supermarket groups retain their products", () => {
  const items = examples.map(([name], index) => ({ id: index, name, icon_key: "basket" }));
  const groups = groupByDepartment(items);
  assert.deepEqual(groups.map((group) => group.label), ["Fruit & vegetables", "Chilled & fresh", "Pantry", "Drinks", "Household"]);
  assert.equal(groups.flatMap((group) => group.items).length, items.length);
  assert.equal(productImage("milk", "Aufschnitt"), "/groceries/cold-cuts.svg");
  assert.ok(groups.find((group) => group.key === "Cupboard").items.some((item) => item.name === "Mehl Typ 405"));
});

test("recognition handles common spellings and only unambiguous single typos", () => {
  for (const [name, id] of [["Vanille Zucker", "vanilla-sugar"], ["Vannillezucker", "vanilla-sugar"], ["Aufschnit", "cold-cuts"], ["Backpulfer", "baking-powder"], ["Pudrezucker", "icing-sugar"], ["gemahlene Mandlen", "almonds"], ["EIWEISS (GR. M)", "eggs"], ["Kuechenrolle", "paper-towels"]]) {
    assert.equal(findProduct(name)?.id, id, name);
    assert.ok(searchProducts(name).some((item) => item.id === id), name);
  }
  for (const name of ["Spülmaschinensalz", "Tomatenmesser", "Butter oder Margarine", "Milch und Eier", "Zucker oder Honig", "Zucker & Milch", "Mystery product"]) assert.equal(findProduct(name), undefined, name);
});

test("Beni stays hidden and names that merely contain it do not select the dog photo", () => {
  assert.equal(productImage("basket", "Beni"), "/groceries/beni.webp");
  assert.equal(searchProducts("Beni").length, 0);
  assert.notEqual(productImage("basket", "Beni Milch"), "/groceries/beni.webp");
});
