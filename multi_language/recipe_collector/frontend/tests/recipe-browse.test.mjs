import test from "node:test";
import assert from "node:assert/strict";
import { recipeCategory, isInstagramSource, readRecipeFilters, writeRecipeFilters, detectServings } from "../lib/recipe-browse.mjs";

test("shared filter URLs survive navigation and preserve unrelated parameters", () => {
  const filters = { query: "Öl & Reis", category: "Main course", sort: "best-rated" };
  const search = writeRecipeFilters("?ref=shared", filters);
  assert.deepEqual(readRecipeFilters(search), filters);
  assert.equal(new URLSearchParams(search).get("ref"), "shared");
  assert.equal(writeRecipeFilters(search, { query: "", category: "All", sort: "default" }), "?ref=shared");
  assert.equal(readRecipeFilters("?sort=bad&category=Hauptspeise").category, "Main course");
  assert.equal(readRecipeFilters("?sort=bad").sort, "default");
});

test("categories group synonyms and source is identified by its hostname", () => {
  for (const value of ["Hauptgericht", "Hauptspeise", " Dinner "]) assert.equal(recipeCategory(value), "Main course");
  assert.equal(recipeCategory("Side"), recipeCategory("Side Dish"));
  assert.equal(recipeCategory("Instagram"), "");
  assert.equal(recipeCategory("Sushi"), "Sushi");
  assert.equal(isInstagramSource("https://www.instagram.com/p/abc/"), true);
  assert.equal(isInstagramSource("https://example.com/instagram.com"), false);
});

test("portion detection does not guess from pan sizes, weights or ranges", () => {
  for (const value of [null, "", "22 cm Springform", "2, 600g", "4–6 servings"]) assert.equal(detectServings(value), null);
  assert.equal(detectServings("Für 4 Personen"), 4);
  assert.equal(detectServings("12 Stück"), 12);
  assert.equal(detectServings("2,5 portions"), 2.5);
});
