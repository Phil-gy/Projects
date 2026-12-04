import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const cookieName = "recipe_session";
const methods = new Set(["GET", "POST", "PUT", "PATCH", "DELETE"]);

async function proxy(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  if (!methods.has(request.method)) return new NextResponse(null, { status: 405 });
  const writing = request.method !== "GET";
  // Browsers must originate mutations from this app. Never forward arbitrary credentials or URLs.
  const origin = request.headers.get("origin");
  let sameOrigin = false;
  try { const parsed = new URL(origin || ""); sameOrigin = ["http:", "https:"].includes(parsed.protocol) && parsed.host === request.headers.get("host"); } catch { /* Missing/invalid origins cannot mutate data. */ }
  if (writing && !sameOrigin) {
    return NextResponse.json({ detail: "Invalid request origin." }, { status: 403 });
  }
  const { path } = await context.params;
  if (!path.length || path.some((part) => !/^[a-zA-Z0-9_-]+$/.test(part))) return new NextResponse(null, { status: 404 });
  const endpoint = path.join("/");
  const base = process.env.API_BASE_URL || process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";
  const headers = new Headers();
  const contentType = request.headers.get("content-type");
  if (contentType) headers.set("Content-Type", contentType);
  const token = request.cookies.get(cookieName)?.value;
  if (token) headers.set("Authorization", `Bearer ${token}`);
  let body: ArrayBuffer | undefined;
  if (writing) {
    const reader = request.body?.getReader();
    const parts: Uint8Array[] = [];
    let size = 0;
    if (reader) for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 12 * 1024 * 1024) { await reader.cancel(); return new NextResponse(null, { status: 413 }); }
      parts.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const part of parts) { bytes.set(part, offset); offset += part.length; }
    body = bytes.buffer;
  }
  try {
    const upstream = await fetch(`${base.replace(/\/$/, "")}/${endpoint}${request.nextUrl.search}`, {
      method: request.method, headers, body, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(endpoint === "recipes/scrape" || /^recipes\/\d+\/refresh-step-ingredients$/.test(endpoint) ? 75000 : 60000),
    });
    let response: NextResponse;
    if (endpoint === "auth/login" && upstream.ok) {
      const data = await upstream.json();
      const remember = body ? JSON.parse(new TextDecoder().decode(body)).remember === true : false;
      response = NextResponse.json({ expires_at: data.expires_at });
      response.cookies.set(cookieName, data.token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", ...(remember ? { maxAge: 30 * 86400 } : {}) });
    } else {
      response = new NextResponse(upstream.body, { status: upstream.status, headers: { "Content-Type": upstream.headers.get("content-type") || "application/json" } });
    }
    if (endpoint === "auth/logout" || upstream.status === 401) response.cookies.delete(cookieName);
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("X-Content-Type-Options", "nosniff");
    return response;
  } catch {
    return NextResponse.json({ detail: "The server is currently unavailable. Please try again." }, { status: 502 });
  }
}

export { proxy as GET, proxy as POST, proxy as PUT, proxy as PATCH, proxy as DELETE };
