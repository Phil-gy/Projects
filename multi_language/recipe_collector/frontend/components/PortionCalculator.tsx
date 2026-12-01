"use client";

import { useMemo, useState } from "react";
import { scaleIngredient } from "@/lib/amounts.mjs";

type PortionCalculatorProps = {
  ingredients: string[];
  servings?: string | null;
};

function extractServingsNumber(servings?: string | null): number {
  if (!servings) return 2;

  const match = servings.match(/\d+(?:[.,]\d+)?/);

  if (!match) return 2;

  const value = Number(match[0].replace(",", "."));
  return value > 0 && Number.isFinite(value) ? value : 2;
}

function parsePositiveNumber(value: string): number | null {
  if (value.trim() === "") return null;

  const parsed = Number(value.replace(",", "."));

  if (!Number.isFinite(parsed)) return null;
  if (parsed <= 0) return null;

  return parsed;
}

export default function PortionCalculator({
  ingredients,
  servings,
}: PortionCalculatorProps) {
  const detectedServings = extractServingsNumber(servings);

  const [originalServingsInput, setOriginalServingsInput] = useState(
    String(detectedServings)
  );

  const [targetServingsInput, setTargetServingsInput] = useState(
    String(detectedServings)
  );

  const originalServings = parsePositiveNumber(originalServingsInput);
  const targetServings = parsePositiveNumber(targetServingsInput);

  const factor =
    originalServings && targetServings ? targetServings / originalServings : 1;

  const scaledIngredients = useMemo(() => {
    return ingredients.map((ingredient) => scaleIngredient(ingredient, factor));
  }, [ingredients, factor]);

  return (
    <section className="recipeDetailSection portionCalculator">
      <h2>Portion calculator</h2>

      <p className="portionCalculatorText">
        Adjust the number of portions and the ingredient amounts will be scaled
        automatically.
      </p>

      <div className="portionControls">
        <div>
          <label htmlFor="original-portions" className="formLabel">Original portions</label>
          <input
            type="text"
            inputMode="decimal"
            id="original-portions"
            value={originalServingsInput}
            onChange={(event) => setOriginalServingsInput(event.target.value)}
            className="textInput"
          />
        </div>

        <div>
          <label htmlFor="wanted-portions" className="formLabel">Wanted portions</label>
          <input
            type="text"
            inputMode="decimal"
            id="wanted-portions"
            value={targetServingsInput}
            onChange={(event) => setTargetServingsInput(event.target.value)}
            className="textInput"
          />
        </div>
      </div>

      {originalServings && targetServings ? (
        <div className="scaledIngredientBox">
          <p>Scaled ingredients</p>

          <ul>
            {scaledIngredients.map((ingredient, index) => (
              <li key={index}>{ingredient}</li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="scaledIngredientBox">
          <p>Please enter valid portion numbers.</p>
        </div>
      )}
    </section>
  );
}