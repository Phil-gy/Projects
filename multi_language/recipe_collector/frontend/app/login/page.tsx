"use client";

import Navigation from "@/components/Navigation";
import { useState } from "react";
import { loginAdmin } from "@/lib/api";
import { saveToken } from "@/lib/auth";
import { safeNextPath } from "@/lib/redirects.mjs";

export default function LoginPage() {
  const [error, setError] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleLogin() {
    try {
      setError("");
      setLoading(true);
      const token = await loginAdmin(password, remember);
      saveToken(token, remember);

      const searchParams = new URLSearchParams(window.location.search);
      const nextPath = searchParams.get("next");

      window.location.href = safeNextPath(nextPath, window.location.origin);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Anmeldung fehlgeschlagen. Bitte erneut versuchen.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="appPage">
      <Navigation />

      <form className="loginPanel" onSubmit={(event) => { event.preventDefault(); void handleLogin(); }}>
        <p className="eyebrow">Anmeldung</p>
        <h1>Anmelden</h1>

        <p className="subtitle">
          Melde dich an, um Rezepte zu verwalten und eure gemeinsame Einkaufsliste zu nutzen. Die Rezeptsammlung ist auch ohne Anmeldung sichtbar.
        </p>

        <label htmlFor="admin-password" className="formLabel">Passwort</label>
        <input
          id="admin-password"
          autoComplete="current-password"
          type="password"
          maxLength={1024}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Passwort eingeben"
          className="textInput"
        />

        {error && <p className="importError" role="alert">{error}</p>}
        <label className="rememberChoice"><input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} /> Angemeldet bleiben (30 Tage)</label>
        <p className="portionHelp">Nur auf eigenen Geräten aktivieren. Dein Passwort wird nicht gespeichert.</p>
        <button
          type="submit"
          disabled={loading || !password}
          className="saveButton"
        >
          {loading ? "Anmelden …" : "Anmelden"}
        </button>
      </form>
    </main>
  );
}
