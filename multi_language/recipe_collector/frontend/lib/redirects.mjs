/** @param {string | null} path @param {string} origin */
export function safeNextPath(path, origin) {
  if (!path || !path.startsWith("/") || /[\\\u0000-\u0020\u007f]/.test(path)) return "/recipes";
  try {
    const target = new URL(path, origin);
    return target.origin === origin ? target.pathname + target.search + target.hash : "/recipes";
  } catch {
    return "/recipes";
  }
}
