"use client";
import { useEffect, useRef, useState } from "react";
import { usePersistentState } from "@/lib/use-persistent-state";
import type { RecipeStep } from "@/lib/api";
import StepIngredients from "@/components/StepIngredients";
import { stepDetails } from "@/lib/step-details.mjs";

export default function CookingMode({ id, instructions, instructionDetails, factor = 1 }: { id: number; instructions: string[]; instructionDetails?: RecipeStep[]; factor?: number }) {
  const steps = stepDetails(instructions, instructionDetails);
  const [active, setActive] = useState(false);
  const [progress, setProgress, ready, storageError] = usePersistentState(`recipe-cooking-${id}`, { step: 0, signature: JSON.stringify(instructions) });
  const step = progress.signature === JSON.stringify(instructions) ? Math.min(progress.step, Math.max(0, instructions.length - 1)) : 0;
  const [wake, setWake] = useState("");
  const lock = useRef<WakeLockSentinel | null>(null);
  useEffect(() => {
    let disposed = false;
    async function acquire() {
      if (!active || disposed || document.visibilityState !== "visible") return;
      try {
        if (!navigator.wakeLock) { setWake("Keep your screen awake manually if needed."); return; }
        const handle = await navigator.wakeLock.request("screen");
        if (disposed) { await handle.release(); return; }
        lock.current = handle; setWake("Your screen will stay awake while cooking.");
      } catch { setWake("Keep your screen awake manually if needed."); }
    }
    void acquire(); document.addEventListener("visibilitychange", acquire);
    return () => { disposed = true; document.removeEventListener("visibilitychange", acquire); void lock.current?.release(); lock.current = null; };
  }, [active]);
  function move(value: number) { setProgress({ step: value, signature: JSON.stringify(instructions) }); }
  function finish() {
    localStorage.setItem(`recipe-last-cooked-${id}`, new Date().toISOString());
    window.dispatchEvent(new Event("recipe-preferences"));
    move(0); setActive(false);
  }
  return <section id="instructions" className={`recipeDetailSection instructionSection${active ? " cookingActive" : ""}`}><div className="ingredientHeading"><h2>Instructions</h2><button className="secondaryButton" disabled={!ready || !instructions.length} onClick={() => setActive(!active)}>{active ? "Close cooking mode" : "Start cooking mode"}</button></div>
    {active ? <><p className="portionHelp">{wake} Ingredient cards follow your selected portions. Amounts written in the instructions remain original.</p><div key={step} aria-live="polite" aria-atomic="true"><p className="eyebrow">Step {step + 1} of {instructions.length}</p>{steps[step]?.title && <h3 className="instructionStepTitle">{steps[step].title}</h3>}<StepIngredients ingredients={steps[step]?.ingredients || []} factor={factor} /><p className="cookingStep">{instructions[step]}</p></div><div className="buttonGroup"><button className="secondaryButton" disabled={step === 0} onClick={() => move(step - 1)}>Back</button>{step < instructions.length - 1 ? <button className="primaryButton" onClick={() => move(step + 1)}>Next</button> : <button className="primaryButton" onClick={finish}>Finished cooking</button>}<a className="secondaryButton" href="#ingredients">View ingredients</a></div></> : <><ol className="instructionSteps">{steps.map((item, index) => <li key={index}>{item.title && <h3 className="instructionStepTitle">{item.title}</h3>}<StepIngredients ingredients={item.ingredients} factor={factor} /><p className="instructionStepText">{item.text}</p></li>)}</ol><button className="secondaryButton" onClick={finish}>Cooked today</button></>}
    {storageError && <p role="alert">{storageError}</p>}
  </section>;
}
