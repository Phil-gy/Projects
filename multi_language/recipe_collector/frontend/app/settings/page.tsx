"use client";
import { useState } from "react";
import { exportDeviceData } from "@/lib/device-backup.mjs";
import Navigation from "@/components/Navigation";
import { isLoggedIn } from "@/lib/auth";
import { queuedShopping, syncShopping } from "@/lib/shopping-store";

export default function SettingsPage() {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function download() {
    setBusy(true); setMessage("");
    try {
      if (!isLoggedIn()) throw new Error("Please log in first.");
      await syncShopping();
      if (queuedShopping().length) throw new Error("Please connect and sync your shopping list first.");
      const response = await fetch("/api/backend/backup", { cache: "no-store" });
      if (!response.ok) throw new Error("Backup failed. Check your login and connection.");
      const device = exportDeviceData(localStorage);
      const data = { version: 1, server: await response.json(), device };
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
      const link = document.createElement("a"); link.href = url; link.download = `rabeas-recipes-${new Date().toISOString().slice(0, 10)}.json`; link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 10000);
      setMessage("Your backup is ready to download. It contains no passwords or login sessions.");
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Backup failed."); }
    finally { setBusy(false); }
  }
  return <main className="appPage"><Navigation /><section className="loginPanel"><p className="eyebrow">Your data</p><h1>Keep your recipes safe.</h1><p>Export your recipes, image references and shopping list together with favourites, cooking notes and progress from this device.</p><button className="primaryButton" disabled={busy} onClick={() => { void download(); }}>{busy ? "Creating backup…" : "Download backup"}</button><p className="portionHelp">Images remain with their image provider and need a separate backup. Restore server data through the backend into an empty database.</p><p role="status">{message}</p></section></main>;
}
