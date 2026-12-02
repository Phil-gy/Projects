import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";
import ts from "typescript";
import { NextRequest } from "next/server.js";

const source = new URL("../app/api/backend/[...path]/route.ts", import.meta.url);
const compiled = ts.transpileModule(readFileSync(source, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const loaded = { exports: {} };
vm.runInThisContext(`(function(require,module,exports) { ${compiled}\n})`)(createRequire(source), loaded, loaded.exports);
const context = { params: Promise.resolve({ path: ["auth", "login"] }) };
function request(origin, body = { password: "test-only-password", remember: true }) {
  return new NextRequest("http://localhost:3000/api/backend/auth/login", { method: "POST", headers: { Host: "recipes.example", ...(origin ? { Origin: origin } : {}), "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

test("proxy blocks missing and cross-site origins before contacting the backend", async () => {
  const previous = globalThis.fetch;
  let contacted = false;
  globalThis.fetch = async () => { contacted = true; throw new Error("must not run"); };
  try {
    for (const origin of [undefined, "null", "https://evil.example", "https://recipes.example.evil.example"]) assert.equal((await loaded.exports.POST(request(origin), context)).status, 403);
    assert.equal(contacted, false);
  } finally { globalThis.fetch = previous; }
});

test("login uses forwarded host, strips credentials from JSON and issues secure HttpOnly cookies", async () => {
  const previous = globalThis.fetch, environment = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  globalThis.fetch = async () => new Response(JSON.stringify({ token: "opaque-test-credential", expires_at: 1234567890 }), { headers: { "Content-Type": "application/json" } });
  try {
    for (const remember of [true, false]) {
      const response = await loaded.exports.POST(request("https://recipes.example", { password: "test-only-password", remember }), context);
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { expires_at: 1234567890 });
      const cookie = response.headers.get("set-cookie");
      assert.match(cookie, /HttpOnly/i); assert.match(cookie, /Secure/i); assert.match(cookie, /SameSite=lax/i);
      assert.equal(/Max-Age=2592000/i.test(cookie), remember);
      assert.equal(response.headers.get("cache-control"), "no-store");
    }
  } finally { globalThis.fetch = previous; if (environment === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = environment; }
});
