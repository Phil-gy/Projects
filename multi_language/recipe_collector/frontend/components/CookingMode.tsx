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
        if (!navigator.wakeLock) { setWake("Bildschirm bitte bei Bedarf selbst aktiv halten."); return; }
        const handle = await navigator.wakeLock.request("screen");
        if (disposed) { await handle.release(); return; }
        lock.current = handle; setWake("Bildschirm bleibt beim Kochen an.");
      } catch { setWake("Bildschirm bitte bei Bedarf selbst aktiv halten."); }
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
  return <section id="instructions" className={`recipeDetailSection instructionSection${active ? " cookingActive" : ""}`}><div className="ingredientHeading"><h2>Zubereitung</h2><button className="secondaryButton" disabled={!ready || !instructions.length} onClick={() => setActive(!active)}>{active ? "Kochmodus schließen" : "Kochmodus starten"}</button></div>
    {active ? <><p className="portionHelp">{wake} Mengen in den Schritten entsprechen dem Originalrezept.</p><p className="eyebrow">Schritt {step + 1} von {instructions.length}</p><p className="cookingStep" aria-live="polite">{instructions[step]}</p><div className="buttonGroup"><button className="secondaryButton" disabled={step === 0} onClick={() => move(step - 1)}>Zurück</button>{step < instructions.length - 1 ? <button className="primaryButton" onClick={() => move(step + 1)}>Weiter</button> : <button className="primaryButton" onClick={finish}>Fertig gekocht</button>}<a className="secondaryButton" href="#ingredients">Zu den Zutaten</a></div></> : <><ol>{instructions.map((line, index) => <li key={index}>{line}</li>)}</ol><button className="secondaryButton" onClick={finish}>Heute gekocht</button></>}
    {storageError && <p role="alert">{storageError}</p>}
  </section>;
}
