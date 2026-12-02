"use client";

import { useMemo, useState } from "react";
import { scaleIngredient } from "@/lib/amounts.mjs";
import { detectServings } from "@/lib/recipe-browse.mjs";

type PortionCalculatorProps = { ingredients: string[]; servings?: string | null };

function positiveNumber(value: string): number | null {
  if (!/^\d+(?:[.,]\d+)?$/.test(value.trim())) return null;
  const number = Number(value.replace(",", "."));
  return Number.isFinite(number) && number > 0 ? number : null;
}

export default function PortionCalculator({ ingredients, servings }: PortionCalculatorProps) {
  const detected = detectServings(servings);
  const [original, setOriginal] = useState(detected == null ? "" : String(detected));
  const [wanted, setWanted] = useState(detected == null ? "" : String(detected));
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const base = positiveNumber(original);
  const target = positiveNumber(wanted);
  const ratio = base && target ? target / base : 1;
  const factor = Number.isFinite(ratio) && ratio > 0 ? ratio : 1;
  const scaled = useMemo(() => ingredients.map((item) => factor === 1 ? item : scaleIngredient(item, factor)), [ingredients, factor]);

  function toggleIngredient(index: number) {
    setChecked((previous) => {
      const next = new Set(previous);
      if (next.has(index)) next.delete(index); else next.add(index);
      return next;
    });
  }

  return (
    <section id="ingredients" className="recipeDetailSection portionCalculator ingredientSection">
      <div className="ingredientHeading"><h2>Ingredients</h2><span>Tap to tick off</span></div>
      <div className="servingControl">
        <label htmlFor="wanted-portions">Portions</label>
        <div className="servingStepper">
          <button type="button" aria-label="Fewer portions" disabled={!target || target <= 1} onClick={() => setWanted(String(Math.max(1, (target || 1) - 1)))}>−</button>
          <input id="wanted-portions" type="text" inputMode="decimal" value={wanted} placeholder="—" onChange={(event) => setWanted(event.target.value)} aria-invalid={Boolean(wanted && !target)} aria-describedby="portion-help" />
          <button type="button" aria-label="More portions" onClick={() => setWanted(String((target || 0) + 1))}>+</button>
        </div>
      </div>
      <details className="originalPortions" open={detected == null ? true : undefined}>
        <summary>{detected == null ? "Set the original portions to scale amounts" : "Adjust original portions"}</summary>
        {servings && <p>Original recipe: {servings}</p>}
        <label htmlFor="original-portions" className="formLabel">Original portions</label>
        <input id="original-portions" type="text" inputMode="decimal" className="textInput" value={original} onChange={(event) => setOriginal(event.target.value)} placeholder="e.g. 4" aria-invalid={Boolean(original && !base)} />
      </details>
      <p id="portion-help" className="portionHelp">{base && target && Number.isFinite(ratio) ? (factor === 1 ? "Original amounts." : `Amounts adjusted from ${base} to ${target} portions. Instructions keep their original quantities.`) : "Original amounts shown. Enter valid original and wanted portions to scale."}</p>
      <ul className="ingredientChecklist">
        {scaled.map((ingredient, index) => (
          <li key={index}>
            <label className={checked.has(index) ? "ingredientChecked" : ""}>
              <input type="checkbox" checked={checked.has(index)} onChange={() => toggleIngredient(index)} />
              <span>{ingredient}</span>
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}

