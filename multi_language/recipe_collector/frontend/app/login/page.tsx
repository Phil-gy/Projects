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
      setError(error instanceof Error ? error.message : "Login failed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="appPage">
      <Navigation />

      <form className="loginPanel" onSubmit={(event) => { event.preventDefault(); void handleLogin(); }}>
        <p className="eyebrow">Login</p>
        <h1>Log in</h1>

        <p className="subtitle">
          Log in to manage recipes and use your shared shopping list. Everyone can browse the recipe collection.
        </p>

        <label htmlFor="admin-password" className="formLabel">Password</label>
        <input
          id="admin-password"
          autoComplete="current-password"
          type="password"
          maxLength={1024}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Enter password"
          className="textInput"
        />

        {error && <p className="importError" role="alert">{error}</p>}
        <label className="rememberChoice"><input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} /> Remember me (30 days)</label>
        <p className="portionHelp">Use this on your own devices only. Your password is not stored.</p>
        <button
          type="submit"
          disabled={loading || !password}
          className="saveButton"
        >
          {loading ? "Logging in…" : "Log in"}
        </button>
      </form>
    </main>
  );
}
