import test from "node:test";
import assert from "node:assert/strict";
import { safeNextPath } from "../lib/redirects.mjs";

test("login returns to local pages and rejects external redirect variants", () => {
  const origin = "https://rabeasrezepte.de";
  assert.equal(safeNextPath("/add?url=https%3A%2F%2Fexample.com", origin), "/add?url=https%3A%2F%2Fexample.com");
  for (const path of [null, "https://evil.example", "//evil.example", "/\\evil.example", "/\n/evil.example"]) {
    assert.equal(safeNextPath(path, origin), "/recipes");
  }
});
