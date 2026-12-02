import test from "node:test";
import assert from "node:assert/strict";
import { exportDeviceData } from "../lib/device-backup.mjs";
test("device backup preserves timestamps and notes while excluding authentication", () => {
  const values = { "recipe-last-cooked-1": "2026-12-02T12:00:00.000Z", "recipe-favorite-1": "true", "recipe-my-notes-1": '"Mehr Apfel"', recipe_session_expiry: "123456", recipe_collector_admin_token: "never-export", "recipe-add-draft": '{"title":"Entwurf"}' };
  const keys = Object.keys(values);
  const data = exportDeviceData({ length: keys.length, key: (index) => keys[index], getItem: (key) => values[key] });
  assert.equal(data["recipe-last-cooked-1"], values["recipe-last-cooked-1"]);
  assert.equal(data["recipe-favorite-1"], true);
  assert.equal(data["recipe-my-notes-1"], "Mehr Apfel");
  assert.deepEqual(data["recipe-add-draft"], { title: "Entwurf" });
  assert.equal(Object.keys(data).length, 4);
});
