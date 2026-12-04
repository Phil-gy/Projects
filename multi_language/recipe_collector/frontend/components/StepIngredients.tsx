import { scaleIngredient } from "@/lib/amounts.mjs";
import { productImage } from "@/lib/groceries.mjs";

export default function StepIngredients({ ingredients, factor = 1 }: { ingredients: string[]; factor?: number }) {
  if (!ingredients.length) return null;
  return <div className="stepIngredients"><p className="stepIngredientsLabel">For this step</p><ul aria-label="Ingredients for this step">{ingredients.map((line, index) => <li key={index}><img src={productImage("basket", line)} width={28} height={28} alt="" /><span>{factor === 1 ? line : scaleIngredient(line, factor)}</span></li>)}</ul></div>;
}
