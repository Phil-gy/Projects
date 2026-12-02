"use client";

import Navigation from "@/components/Navigation";
import { useState } from "react";
import { loginAdmin } from "@/lib/api";
import { saveToken } from "@/lib/auth";
import { safeNextPath } from "@/lib/redirects.mjs";

export default function LoginPage() {
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleLogin() {
    try {
      setLoading(true);
      const token = await loginAdmin(password);
      saveToken(token);

      const searchParams = new URLSearchParams(window.location.search);
      const nextPath = searchParams.get("next");

      window.location.href = safeNextPath(nextPath, window.location.origin);
    } catch (error) {
      alert(error instanceof Error ? error.message : "Login failed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="appPage">
      <Navigation />

      <form className="loginPanel" onSubmit={(event) => { event.preventDefault(); void handleLogin(); }}>
        <p className="eyebrow">Admin Login</p>
        <h1>Login</h1>

        <p className="subtitle">
          Log in to add, edit or delete recipes and use your shared shopping
          list. Everyone can still browse the recipe collection.
        </p>

        <label htmlFor="admin-password" className="formLabel">Admin password</label>
        <input
          id="admin-password"
          autoComplete="current-password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Enter admin password"
          className="textInput"
        />

        <button
          type="submit"
          disabled={loading || !password}
          className="saveButton"
        >
          {loading ? "Logging in..." : "Login"}
        </button>
      </form>
    </main>
  );
}
