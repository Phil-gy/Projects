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
      if (!isLoggedIn()) throw new Error("Bitte zuerst anmelden.");
      await syncShopping();
      if (queuedShopping().length) throw new Error("Bitte zuerst die Einkaufsliste online synchronisieren.");
      const response = await fetch("/api/backend/backup", { cache: "no-store" });
      if (!response.ok) throw new Error("Backup fehlgeschlagen. Bitte Anmeldung und Verbindung prüfen.");
      const device = exportDeviceData(localStorage);
      const data = { version: 1, server: await response.json(), device };
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
      const link = document.createElement("a"); link.href = url; link.download = `rabeas-rezepte-${new Date().toISOString().slice(0, 10)}.json`; link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 10000);
      setMessage("Backup zum Herunterladen bereit. Es enthält keine Passwörter oder Anmeldesitzungen.");
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Backup fehlgeschlagen."); }
    finally { setBusy(false); }
  }
  return <main className="appPage"><Navigation /><section className="loginPanel"><p className="eyebrow">Eure Daten</p><h1>Sicher aufbewahren.</h1><p>Exportiert eure Rezepte, Bildverweise und Einkaufsliste zusammen mit Favoriten, Kochnotizen und Kochfortschritt dieses Geräts.</p><button className="primaryButton" disabled={busy} onClick={() => { void download(); }}>{busy ? "Backup erstellen …" : "Backup herunterladen"}</button><p className="portionHelp">Bilddateien liegen weiterhin bei ihrem Bildanbieter. Für eine vollständige Sicherung müssen sie dort ebenfalls gesichert werden. Die Wiederherstellung der Serverdaten erfolgt bewusst über das Backend in eine leere Datenbank.</p><p role="status">{message}</p></section></main>;
}
