"use client";
import { useEffect, useRef, useState } from "react";
import { usePersistentState } from "@/lib/use-persistent-state";

export default function CookingMode({ id, instructions }: { id: number; instructions: string[] }) {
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
    {active ? <><p className="portionHelp">{wake} Amounts in the steps refer to the original recipe.</p><p className="eyebrow">Step {step + 1} of {instructions.length}</p><p className="cookingStep" aria-live="polite">{instructions[step]}</p><div className="buttonGroup"><button className="secondaryButton" disabled={step === 0} onClick={() => move(step - 1)}>Back</button>{step < instructions.length - 1 ? <button className="primaryButton" onClick={() => move(step + 1)}>Next</button> : <button className="primaryButton" onClick={finish}>Finished cooking</button>}<a className="secondaryButton" href="#ingredients">View ingredients</a></div></> : <><ol>{instructions.map((line, index) => <li key={index}>{line}</li>)}</ol><button className="secondaryButton" onClick={finish}>Cooked today</button></>}
    {storageError && <p role="alert">{storageError}</p>}
  </section>;
}
