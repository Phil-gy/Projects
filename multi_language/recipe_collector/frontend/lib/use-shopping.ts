"use client";
import { useEffect, useState } from "react";
import { isLoggedIn } from "./auth";
import { AuthSessionExpiredError, ShoppingItem } from "./api";
import { queuedShopping, shoppingEvent, shoppingView, syncShopping } from "./shopping-store";

export function useShopping() {
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(0);
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    let active = true;
    function update() { if (active) { setItems(shoppingView()); setPending(queuedShopping().length); setOffline(!navigator.onLine); } }
    async function refresh() {
      if (!isLoggedIn()) { setNeedsLogin(true); setLoading(false); return; }
      update();
      try { await syncShopping(); if (active) setError(""); }
      catch (reason) { if (active) { if (reason instanceof AuthSessionExpiredError) setNeedsLogin(true); else setError(reason instanceof TypeError ? "Keine Verbindung. Deine Änderungen bleiben auf diesem Gerät gespeichert." : reason instanceof Error ? reason.message : "Keine Verbindung. Änderungen bleiben gespeichert."); } }
      finally { if (active) { update(); setLoading(false); } }
    }
    void refresh();
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void refresh(); }, 15000);
    window.addEventListener(shoppingEvent, update); window.addEventListener("storage", update);
    window.addEventListener("online", refresh); window.addEventListener("offline", update); window.addEventListener("focus", refresh);
    return () => { active = false; clearInterval(timer); window.removeEventListener(shoppingEvent, update); window.removeEventListener("storage", update); window.removeEventListener("online", refresh); window.removeEventListener("offline", update); window.removeEventListener("focus", refresh); };
  }, []);
  return { items, loading, needsLogin, error, setError, pending, offline };
}
