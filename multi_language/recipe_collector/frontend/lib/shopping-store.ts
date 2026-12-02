import { AuthSessionExpiredError, getShoppingItems, ShoppingItem } from "./api";
import { removeToken } from "./auth";
import { shoppingDraft } from "./groceries.mjs";

type Draft = { name: string; quantity: string; icon_key: string; original?: string; preparation?: string; merge_confirmed?: boolean; keep_separate?: boolean };
type Operation = { operation_id: string; kind: "add" | "batch" | "update" | "delete"; items?: Draft[]; target_id?: number; target_ref?: string; target_index?: number; changes?: { name?: string; quantity?: string; completed?: boolean }; temporary_id?: number; created_at?: number };
const CACHE = "recipe-shopping-cache-v2", QUEUE = "recipe-shopping-operation-v2-";
let running: Promise<void> | null = null;
export const shoppingEvent = "recipe-shopping-changed";
function read<T>(key: string, fallback: T): T { try { return JSON.parse(localStorage.getItem(key) || "null") ?? fallback; } catch { return fallback; } }
export function cachedShopping(): ShoppingItem[] { return read(CACHE, []); }
export function queuedShopping(): Operation[] {
  const operations: Operation[] = [];
  for (let index = 0; index < localStorage.length; index++) {
    const key = localStorage.key(index);
    if (key?.startsWith(QUEUE)) { const value = read<Operation | null>(key, null); if (value) operations.push(value); }
  }
  return operations.sort((a, b) => (a.created_at || 0) - (b.created_at || 0) || a.operation_id.localeCompare(b.operation_id));
}
function emit() { window.dispatchEvent(new Event(shoppingEvent)); }
function project(items: ShoppingItem[], queue: Operation[]) {
  for (const op of queue) {
    if (op.kind === "add" || op.kind === "batch") {
      for (const [index, item] of (op.items || []).entries()) items = [{ ...item, source_lines: item.original ? [item.original] : [], id: (op.temporary_id || -1) - index, completed: false, updated_at: new Date().toISOString() }, ...items];
    } else {
      const id = op.target_id;
      if (op.kind === "delete") items = items.filter((item) => item.id !== id);
      else items = items.map((item) => item.id === id ? { ...item, ...op.changes } : item);
    }
  }
  return items;
}
export function shoppingView() { return project(cachedShopping(), queuedShopping()); }
function enqueue(op: Operation) {
  // Persist before updating the screen; a failed write must never pretend to save an item.
  localStorage.setItem(QUEUE + op.operation_id, JSON.stringify({ ...op, created_at: performance.timeOrigin + performance.now() }));
  emit();
  void syncShopping().catch(() => { /* Queue remains durable; hook displays offline status. */ });
}
export function queueProducts(items: Draft[], batch = false) {
  if (!items.length) return;
  enqueue({ operation_id: crypto.randomUUID(), kind: batch ? "batch" : "add", items, temporary_id: -(Date.now() * 1000 + Math.floor(Math.random() * 1000)) });
}
export function queueProduct(name: string, quantity: string) { queueProducts([shoppingDraft(name, quantity)]); }
export function queueChange(id: number, changes?: Operation["changes"], remove = false) {
  const creator = id < 0 ? queuedShopping().find((op) => op.temporary_id != null && id <= op.temporary_id && id > op.temporary_id - (op.items?.length || 0)) : undefined;
  if (id < 0 && !creator) throw new Error("Please sync these ingredients first.");
  enqueue({ operation_id: crypto.randomUUID(), kind: remove ? "delete" : "update", target_id: id, ...(creator ? { target_ref: creator.operation_id, target_index: creator.temporary_id! - id } : {}), changes });
}
export async function syncShopping() {
  if (running) return running;
  const work = async () => {
    const process = async () => {
      if (!navigator.onLine) { emit(); return; }
      while (queuedShopping().length) {
        const operation = queuedShopping()[0];
        const response = await fetch("/api/backend/shopping-items/sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(operation) });
        if (response.status === 401) { removeToken(); throw new AuthSessionExpiredError(); }
        if (!response.ok) {
          const error = await response.json().catch(() => null);
          throw new Error(error?.detail || "Sync failed. Your changes remain on this device.");
        }
        const data = await response.json();
        // Write the server snapshot before removing the acknowledged operation. The server deduplicates retries.
        localStorage.setItem(CACHE, JSON.stringify(data.items));
        const remaining = queuedShopping().filter((entry) => entry.operation_id !== operation.operation_id).map((entry) => entry.target_ref === operation.operation_id ? { ...entry, target_id: data.resolved_ids?.[entry.target_index || 0] ?? data.resolved_id } : entry);
        for (const entry of remaining) localStorage.setItem(QUEUE + entry.operation_id, JSON.stringify(entry));
        localStorage.removeItem(QUEUE + operation.operation_id);
        emit();
      }
      localStorage.setItem(CACHE, JSON.stringify(await getShoppingItems()));
      emit();
    };
    if (navigator.locks) await navigator.locks.request("recipe-shopping-sync", process);
    else await process();
  };
  running = work().finally(() => { running = null; });
  return running;
}
