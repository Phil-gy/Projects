const KEY = "recipe_session_expiry";

// Only a UI hint is stored here. The credential lives exclusively in an HttpOnly cookie.
export function saveToken(expiry: string, remember = false) {
  localStorage.removeItem("recipe_collector_admin_token");
  localStorage.removeItem(KEY); sessionStorage.removeItem(KEY);
  localStorage.setItem(KEY, expiry); // Non-secret hint shared by tabs; cookie lifetime enforces remember.
}
export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  const value = sessionStorage.getItem(KEY) || localStorage.getItem(KEY);
  if (!value || Number(value) * 1000 <= Date.now()) { removeToken(); return null; }
  return value;
}
export function removeToken() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(KEY); sessionStorage.removeItem(KEY);
  localStorage.removeItem("recipe_collector_admin_token");
}
export function isLoggedIn() { return getToken() !== null; }
export function isTokenExpired(value: string) { return Number(value) * 1000 <= Date.now(); }
export async function logout() {
  const { queuedShopping, syncShopping } = await import("./shopping-store");
  if (queuedShopping().length) { await syncShopping(); if (queuedShopping().length) throw new Error("Bitte zuerst online gehen und deine Änderungen synchronisieren."); }
  const response = await fetch("/api/backend/auth/logout", { method: "POST" });
  if (!response.ok) throw new Error("Abmelden fehlgeschlagen. Bitte erneut versuchen.");
  removeToken();
  localStorage.removeItem("recipe-shopping-cache-v2");
  localStorage.removeItem("recipe-shopping-queue-v2");
  window.location.href = "/login";
}
