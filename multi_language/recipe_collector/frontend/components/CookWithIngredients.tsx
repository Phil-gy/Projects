"use client";
import { useEffect, useRef, useState } from "react";
import type { IngredientMatch } from "@/lib/api";

export default function CookWithIngredients({ onResults }: { onResults: (results: IngredientMatch[] | null) => void }) {
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = useRef(0);
  useEffect(() => () => { request.current++; }, []);
  return <details className="pantryFinder"><summary>Cook with what you have</summary><form onSubmit={async (event) => {
    event.preventDefault();
    const ingredients = [...new Set(input.split(/[,;\n]+/).map((value) => value.trim()).filter(Boolean))];
    if (!ingredients.length || ingredients.length > 100 || ingredients.some((value) => value.length > 120)) { setError("Enter up to 100 ingredients, each no longer than 120 characters."); return; }
    const id = ++request.current;
    setBusy(true); setError(""); onResults(null);
    try {
      const response = await fetch("/api/backend/recipes/match-ingredients", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ingredients }) });
      if (!response.ok) throw new Error("Could not match recipes. Please try again.");
      const results: IngredientMatch[] = await response.json();
      if (id === request.current) onResults(results);
    } catch (reason) { if (id === request.current) setError(reason instanceof Error ? reason.message : "Could not match recipes."); }
    finally { if (id === request.current) setBusy(false); }
  }}><label className="formLabel" htmlFor="pantry-ingredients">What ingredients do you have?</label><textarea id="pantry-ingredients" className="textInput" rows={3} maxLength={12100} value={input} onChange={(event) => { setInput(event.target.value); request.current++; setBusy(false); onResults(null); }} placeholder="e.g. Milch, Eier, Mehl — separate with commas or new lines" /><p>German and English names work. Results rank by product coverage. Matches compare products only: check quantities and ingredients marked for review.</p><div className="buttonGroup"><button type="submit" className="primaryButton" disabled={busy || !input.trim()}>{busy ? "Finding recipes…" : "Find recipes"}</button><button type="button" className="secondaryButton" onClick={() => { request.current++; setInput(""); setBusy(false); setError(""); onResults(null); }}>Clear ingredients</button></div>{error && <p role="alert">{error}</p>}</form></details>;
}
