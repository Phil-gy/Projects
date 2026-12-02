"use client";
import { useState } from "react";
import Link from "next/link";
import type { StructuredIngredient } from "@/lib/api";
import { ingredientShoppingDraft } from "@/lib/ingredient-shopping.mjs";
import { shoppingDraft } from "@/lib/groceries.mjs";
import { scaleIngredient } from "@/lib/amounts.mjs";
import { queueProducts } from "@/lib/shopping-store";
import { usePersistentState } from "@/lib/use-persistent-state";
import { isLoggedIn } from "@/lib/auth";

type Row = { original: string; product: string; amount: string; unit: string; preparation: string; review: boolean; confirmed: boolean; selected: boolean };
export default function IngredientTransfer({ ingredients, structured, factor, recipeId, onSaved, onCancel }: { ingredients: string[]; structured?: StructuredIngredient[]; factor: number; recipeId: number; onSaved: (message: string) => void; onCancel: () => void }) {
  const fingerprint = JSON.stringify([ingredients, factor]);
  const initialRows: Row[] = ingredients.map((original, index) => {
    const parsed = structured?.[index];
    const fallback = ingredientShoppingDraft(scaleIngredient(original, factor));
    return { original, product: parsed?.product ?? fallback.name, amount: parsed ? scaleIngredient(parsed.amount, factor) : fallback.quantity, unit: parsed?.unit ?? "", preparation: parsed?.preparation ?? "", review: parsed?.confidence !== "high", confirmed: false, selected: !parsed?.is_heading };
  });
  const [draft, setDraft, ready, storageError] = usePersistentState(`recipe-ingredient-transfer-${recipeId}`, { fingerprint, rows: initialRows });
  const rows = draft.fingerprint === fingerprint ? draft.rows : initialRows;
  const [error, setError] = useState("");
  function update(index: number, patch: Partial<Row>) { setDraft({ fingerprint, rows: rows.map((row, position) => position === index ? { ...row, ...patch } : row) }); }
  const selected = rows.filter((row) => row.selected);
  return <form className="ingredientTransfer" onSubmit={(event) => {
    event.preventDefault();
    if (selected.length > 100 || selected.some((row) => !row.product.trim() || row.product.trim().length > 120)) { setError("Select up to 100 ingredients and check that each product name contains 1–120 characters."); return; }
    if (!isLoggedIn()) { setError("Please log in first. Your selection stays open."); return; }
    try {
      queueProducts(selected.map((row) => ({ ...shoppingDraft(row.product, [row.amount.trim(), row.unit.trim()].filter(Boolean).join(" ")), original: row.original, preparation: row.preparation, merge_confirmed: row.confirmed, keep_separate: row.review && !row.confirmed })), true);
      setDraft({ fingerprint, rows: initialRows });
      onSaved(`${selected.length} ingredients saved on this device. They will sync when connected.`);
    } catch { setError("Could not save. Check your device storage and try again."); }
  }}><h3>What do you still need?</h3><p>Untick products you already have. Check the fields before adding. Uncertain ingredients stay separate unless you allow merging; incompatible units always stay separate.</p>
  {rows.map((row, index) => <fieldset className="ingredientReview" key={index}><legend><label className="rememberChoice"><input type="checkbox" checked={row.selected} onChange={(event) => update(index, { selected: event.target.checked })} />Ingredient {index + 1}</label></legend><p className="ingredientOriginal">Original: {row.original}</p>{row.selected && <><div className="ingredientFields"><label>Amount<input className="textInput" maxLength={40} value={row.amount} onChange={(event) => update(index, { amount: event.target.value })} /></label><label>Unit<input className="textInput" maxLength={30} value={row.unit} onChange={(event) => update(index, { unit: event.target.value })} /></label><label className="ingredientProductField">Product<input className="textInput" required maxLength={120} value={row.product} onChange={(event) => update(index, { product: event.target.value, review: true, confirmed: false })} /></label><label className="ingredientProductField">Preparation / note<input className="textInput" maxLength={500} value={row.preparation} onChange={(event) => update(index, { preparation: event.target.value })} /></label></div>{row.review && <label className="rememberChoice mergeChoice"><input type="checkbox" checked={row.confirmed} onChange={(event) => update(index, { confirmed: event.target.checked })} />I checked this product: allow merging with matching items</label>}</>}</fieldset>)}
  <div className="buttonGroup"><button className="primaryButton" type="submit" disabled={!ready || !selected.length}>Add {selected.length} ingredients</button><button className="secondaryButton" type="button" onClick={onCancel}>Cancel</button>{!isLoggedIn() && <Link href={`/login?next=%2Frecipes%2F${recipeId}`}>Log in</Link>}</div>{error && <p role="alert">{error}</p>}{storageError && <p role="alert">{storageError}</p>}</form>;
}
