"use client";
import type { RecipeStep } from "@/lib/api";
import { stepDetails } from "@/lib/step-details.mjs";

export default function InstructionDetailsEditor({ instructions, details, onChange }: { instructions: string[]; details?: RecipeStep[] | null; onChange: (steps: RecipeStep[]) => void }) {
  const steps = stepDetails(instructions.filter((text) => text.trim()), details);
  function update(index: number, patch: Partial<RecipeStep>) { onChange(steps.map((item, position) => position === index ? { ...item, ...patch } : item)); }
  return <details className="stepDetailsEditor"><summary>Ingredients per step · {steps.filter((item) => item.ingredients.length).length} steps with ingredients</summary><p className="portionHelp">Optional. Use the original recipe amounts, one ingredient per line. Cards stay attached to unchanged step text; check them again after editing the recipe.</p>{steps.map((item, index) => <fieldset className="ingredientReview" key={index}><legend>Step {index + 1}</legend><p className="ingredientOriginal">{item.text}</p><label className="formLabel">Step title<input className="textInput" maxLength={300} value={item.title} onChange={(event) => update(index, { title: event.target.value })} /></label><label className="formLabel">Ingredients<textarea className="textArea" rows={3} value={item.ingredients.join("\n")} placeholder={"e.g. 50 g butter\n100 g sugar"} onChange={(event) => update(index, { ingredients: event.target.value.split("\n") })} onBlur={() => update(index, { ingredients: item.ingredients.map((line) => line.trim()).filter(Boolean) })} /></label></fieldset>)}</details>;
}
