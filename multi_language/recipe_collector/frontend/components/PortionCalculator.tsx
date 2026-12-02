"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePersistentState } from "@/lib/use-persistent-state";
import { ingredientShoppingDraft } from "@/lib/ingredient-shopping.mjs";
import { queueProducts } from "@/lib/shopping-store";
import { isLoggedIn } from "@/lib/auth";
import { scaleIngredient } from "@/lib/amounts.mjs";
import { detectServings } from "@/lib/recipe-browse.mjs";

type PortionCalculatorProps = { ingredients: string[]; servings?: string | null; recipeId: number };

function positiveNumber(value: string): number | null {
  if (!/^\d+(?:[.,]\d+)?$/.test(value.trim())) return null;
  const number = Number(value.replace(",", "."));
  return Number.isFinite(number) && number > 0 ? number : null;
}

export default function PortionCalculator({ ingredients, servings, recipeId }: PortionCalculatorProps) {
  const detected = detectServings(servings);
  const fingerprint = JSON.stringify([servings, ingredients]);
  const [progress, setProgress, ready, storageError] = usePersistentState(`recipe-portions-${recipeId}`, { fingerprint, original: detected == null ? "" : String(detected), wanted: detected == null ? "" : String(detected), checked: [] as number[], selected: [] as number[], selecting: false });
  const current = progress.fingerprint === fingerprint ? progress : { fingerprint, original: String(detected || ""), wanted: String(detected || ""), checked: [] as number[], selected: [] as number[], selecting: false };
  const { original, wanted } = current;
  const checked = new Set(current.checked);
  const setOriginal = (value: string) => setProgress({ ...current, original: value });
  const setWanted = (value: string) => setProgress({ ...current, wanted: value });
  const selecting = current.selecting || false;
  const selected = (current.selected || []).filter((index) => index >= 0 && index < ingredients.length);
  function setSelecting(value: boolean) { setProgress((previous) => ({ ...(previous.fingerprint === fingerprint ? previous : current), selecting: value })); }
  function setSelected(value: number[] | ((previous: number[]) => number[])) { setProgress((previous) => { const valid = previous.fingerprint === fingerprint ? previous : current; return { ...valid, selected: typeof value === "function" ? value(valid.selected || []) : value }; }); }
  const [message, setMessage] = useState("");
  const base = positiveNumber(original);
  const target = positiveNumber(wanted);
  const ratio = base && target ? target / base : 1;
  const factor = Number.isFinite(ratio) && ratio > 0 ? ratio : 1;
  const scaled = useMemo(() => ingredients.map((item) => factor === 1 ? item : scaleIngredient(item, factor)), [ingredients, factor]);

  function toggleIngredient(index: number) {
    const next = new Set(checked);
    if (next.has(index)) next.delete(index); else next.add(index);
    setProgress({ ...current, checked: [...next] });
  }

  return (
    <section id="ingredients" className="recipeDetailSection portionCalculator ingredientSection">
      <div className="ingredientHeading"><h2>Zutaten</h2><span>Antippen zum Abhaken</span></div>
      <div className="servingControl">
        <label htmlFor="wanted-portions">Portionen</label>
        <div className="servingStepper">
          <button type="button" aria-label="Weniger Portionen" disabled={!target || target <= 1} onClick={() => setWanted(String(Math.max(1, (target || 1) - 1)))}>−</button>
          <input id="wanted-portions" type="text" inputMode="decimal" value={wanted} placeholder="—" onChange={(event) => setWanted(event.target.value)} aria-invalid={Boolean(wanted && !target)} aria-describedby="portion-help" />
          <button type="button" aria-label="Mehr Portionen" onClick={() => setWanted(String((target || 0) + 1))}>+</button>
        </div>
      </div>
      <details className="originalPortions" open={detected == null ? true : undefined}>
        <summary>{detected == null ? "Originalportionen zum Umrechnen eintragen" : "Originalportionen anpassen"}</summary>
        {servings && <p>Originalrezept: {servings}</p>}
        <label htmlFor="original-portions" className="formLabel">Originalportionen</label>
        <input id="original-portions" type="text" inputMode="decimal" className="textInput" value={original} onChange={(event) => setOriginal(event.target.value)} placeholder="e.g. 4" aria-invalid={Boolean(original && !base)} />
      </details>
      <p id="portion-help" className="portionHelp">{base && target && Number.isFinite(ratio) ? (factor === 1 ? "Originalmengen." : `Mengen von ${base} auf ${target} Portionen angepasst. Die Zubereitung enthält weiter die Originalmengen.`) : "Originalmengen. Trage gültige Original- und Wunschportionen zum Umrechnen ein."}</p>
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
      {storageError && <p role="alert">{storageError}</p>}
      <button type="button" className="secondaryButton" disabled={!ready} onClick={() => { setSelected(ingredients.map((_, index) => index)); setSelecting(!selecting); setMessage(""); }}>Zutaten auf die Einkaufsliste</button>
      {selecting && <div className="ingredientTransfer"><h3>Was fehlt euch noch?</h3><p>Entferne alles, was schon im Vorrat ist. Es werden die oben eingestellten Mengen übernommen.</p>
        {scaled.map((line, index) => <label key={index}><input type="checkbox" checked={selected.includes(index)} onChange={() => setSelected((values) => values.includes(index) ? values.filter((value) => value !== index) : [...values, index])} />{line}</label>)}
        <button className="primaryButton" type="button" disabled={!selected.length} onClick={() => {
          if (!isLoggedIn()) { setMessage("Bitte zuerst anmelden; deine Auswahl bleibt geöffnet."); return; }
          try { queueProducts(selected.map((index) => ingredientShoppingDraft(scaled[index])), true); setMessage(`${selected.length} Zutaten auf diesem Gerät gespeichert. Sie werden bei Verbindung synchronisiert.`); setSelecting(false); }
          catch { setMessage("Speichern fehlgeschlagen. Bitte freien Gerätespeicher prüfen und erneut versuchen."); }
        }}>{selected.length} Zutaten übernehmen</button>
        {ready && !isLoggedIn() && <Link href={`/login?next=%2Frecipes%2F${recipeId}`}>Anmelden</Link>}
      </div>}
      {message && <p role="status">{message} <Link href="/shopping-list">Zur Einkaufsliste</Link></p>}
    </section>
  );
}

