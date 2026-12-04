import test from "node:test";
import assert from "node:assert/strict";
import { stepDetails } from "../lib/step-details.mjs";
import { scaleIngredient } from "../lib/amounts.mjs";

test("step cards follow unchanged text across reordered/edited steps and ignore ambiguous duplicates", () => {
  const details = [{ text: "Crush cookies.", title: "Cookie base", ingredients: ["300 g Oreo-Kekse"] }, { text: "Melt butter.", title: "", ingredients: ["50 g Butter"] }];
  assert.deepEqual(stepDetails(["Melt butter.", "Cool down."], details).map((step) => step.ingredients), [["50 g Butter"], []]);
  assert.deepEqual(stepDetails(["Crush cookies.", "Crush cookies."], details).map((step) => step.ingredients), [[], []]);
  assert.deepEqual(stepDetails(["Mix."], undefined), [{ text: "Mix.", title: "", ingredients: [] }]);
});

test("step ingredient quantities scale independently instead of using the full recipe quantity", () => {
  const [step] = stepDetails(["Crush cookies."], [{ text: "Crush cookies.", title: "", ingredients: ["300 g Oreo-Kekse", "1/2 TL Salz", "Butter for the tin"] }]);
  assert.deepEqual(step.ingredients.map((line) => scaleIngredient(line, 2)), ["600 g Oreo-Kekse", "1 TL Salz", "Butter for the tin"]);
});
