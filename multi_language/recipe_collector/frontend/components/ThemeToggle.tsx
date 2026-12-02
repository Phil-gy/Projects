"use client";

import { useEffect, useState } from "react";

const KEY = "recipe-color-theme";

export default function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    function sync() { setDark(document.documentElement.dataset.theme === "dark"); }
    function storage(event: StorageEvent) {
      if (event.key !== KEY && event.key !== null) return;
      document.documentElement.dataset.theme = event.newValue === "dark" ? "dark" : "light";
      sync();
    }
    sync();
    window.addEventListener("storage", storage);
    return () => window.removeEventListener("storage", storage);
  }, []);

  return <button type="button" className="themeToggle" aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} title={dark ? "Switch to light mode" : "Switch to dark mode"} aria-pressed={dark} onClick={() => {
    const next = document.documentElement.dataset.theme !== "dark";
    document.documentElement.dataset.theme = next ? "dark" : "light";
    setDark(next);
    try { localStorage.setItem(KEY, next ? "dark" : "light"); } catch { /* Still works for this page when device storage is blocked. */ }
  }}><svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{dark ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" /></> : <path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z" />}</svg></button>;
}
