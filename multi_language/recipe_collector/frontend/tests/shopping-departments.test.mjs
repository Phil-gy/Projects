import test from "node:test";
import assert from "node:assert/strict";
import { groupByDepartment } from "../lib/groceries.mjs";

test("supermarket departments understand German labels, prefer names over stale artwork, and keep unknown products", () => {
  const items = [{ name: "Milch", icon_key: "apples" }, { name: "Tomaten" }, { name: "Mehl" }, { name: "Spülmittel" }, { name: "Special product" }];
  const groups = groupByDepartment(items);
  assert.deepEqual(groups.map((group) => group.label), ["Fruit & vegetables", "Chilled & fresh", "Pantry", "Household", "Other"]);
  assert.equal(groups[1].items[0], items[0]);
  assert.equal(groups[4].items[0].name, "Special product");
  assert.equal(groups.flatMap((group) => group.items).length, items.length);
  assert.deepEqual(items.map((item) => item.name), ["Milch", "Tomaten", "Mehl", "Spülmittel", "Special product"]);
});
