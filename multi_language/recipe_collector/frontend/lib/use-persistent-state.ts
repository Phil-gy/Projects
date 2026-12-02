"use client";
import { useEffect, useState } from "react";

export function usePersistentState<T>(key: string, initial: T) {
  const [value, setValue] = useState(initial);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [storageError, setStorageError] = useState("");
  useEffect(() => {
    try { const saved = localStorage.getItem(key); setValue(saved ? JSON.parse(saved) : initial); }
    catch { setStorageError("Device storage is unavailable. Changes will only last until you close this page."); }
    setLoadedKey(key);
  }, [key]);
  useEffect(() => {
    if (loadedKey !== key) return;
    try { localStorage.setItem(key, JSON.stringify(value)); }
    catch { setStorageError("Could not save changes on this device."); }
  }, [key, value, loadedKey]);
  return [value, setValue, loadedKey === key, storageError] as const;
}
