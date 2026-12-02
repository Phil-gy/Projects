"use client";

import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";
import Navigation from "@/components/Navigation";
import { isLoggedIn } from "@/lib/auth";
import { addShoppingItem, AuthSessionExpiredError, getShoppingItems, setShoppingItemCompleted, ShoppingItem } from "@/lib/api";
import { GROCERY_CATALOG, normalizeProductName, productImage, searchProducts, shoppingDraft } from "@/lib/groceries.mjs";
import "./shopping.css";

const categories = ["All", "Produce", "Fridge", "Cupboard", "Household"];
const groupOrder = ["Produce", "Fridge", "Cupboard", "Household", "Other"];

function Illustration({ icon }: { icon: string }) {
  return <img src={productImage(icon)} width={56} height={56} alt="" loading="lazy" decoding="async" draggable={false} />;
}

export default function ShoppingListPage() {
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [quantity, setQuantity] = useState("");
  const [category, setCategory] = useState("All");
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [pendingIds, setPendingIds] = useState<Set<number>>(new Set());
  const [undo, setUndo] = useState<{ id: number; name: string; completed: boolean } | null>(null);
  const [reload, setReload] = useState(0);
  const busy = useRef(new Set<string>());
  const revision = useRef(0);

  function reportError(reason: unknown) {
    if (reason instanceof AuthSessionExpiredError) {
      setNeedsLogin(true);
      setItems([]);
    } else {
      setError(reason instanceof Error ? reason.message : "Couldn’t update the list. Please try again.");
    }
  }

  useEffect(() => {
    if (!isLoggedIn()) {
      setNeedsLogin(true);
      setLoading(false);
      return;
    }
    let active = true;
    async function refresh() {
      if (busy.current.size || document.visibilityState === "hidden") return;
      if (!isLoggedIn()) { setNeedsLogin(true); setItems([]); setLoading(false); return; }
      const requestRevision = ++revision.current;
      try {
        const result = await getShoppingItems();
        if (active && requestRevision === revision.current && !busy.current.size) {
          setItems(result);
          setError("");
        }
      } catch (reason) {
        if (active && requestRevision === revision.current) reportError(reason);
      } finally {
        if (active) setLoading(false);
      }
    }
    void refresh();
    const timer = window.setInterval(() => { void refresh(); }, 15000);
    const onFocus = () => { void refresh(); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [reload]);

  async function addProduct(name: string) {
    if (!name.trim() || busy.current.has("add")) return;
    const queryAtStart = query;
    const quantityAtStart = quantity;
    busy.current.add("add");
    revision.current++;
    setAdding(true);
    setError("");
    try {
      const result = await addShoppingItem(shoppingDraft(name, quantityAtStart));
      setItems((current) => [result, ...current.filter((item) => item.id !== result.id)]);
      setQuery((current) => current === queryAtStart ? "" : current);
      setQuantity((current) => current === quantityAtStart ? "" : current);
    } catch (reason) {
      reportError(reason);
    } finally {
      busy.current.delete("add");
      setAdding(false);
    }
  }

  async function changeItem(item: ShoppingItem, completed: boolean, showUndo = true) {
    const key = String(item.id);
    if (busy.current.has(key)) return;
    busy.current.add(key);
    revision.current++;
    setPendingIds((current) => new Set(current).add(item.id));
    setError("");
    setItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, completed } : entry));
    if (showUndo && completed) setUndo({ id: item.id, name: item.name, completed: item.completed });
    else setUndo(null);
    try {
      const result = await setShoppingItemCompleted(item.id, completed);
      setItems((current) => current.map((entry) => entry.id === result.id ? result : entry));
    } catch (reason) {
      setItems((current) => current.map((entry) => entry.id === item.id ? item : entry));
      setUndo(null);
      reportError(reason);
    } finally {
      busy.current.delete(key);
      setPendingIds((current) => { const next = new Set(current); next.delete(item.id); return next; });
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void addProduct(query);
  }

  const needed = items.filter((item) => !item.completed);
  const bought = items.filter((item) => item.completed);
  const activeNames = new Set(needed.map((item) => normalizeProductName(item.name)));
  const suggestions = searchProducts(query, category);
  const showCatalog = catalogOpen;

  return (
    <main className="appPage shoppingPage">
      <Navigation />
      <div className="shoppingLayout">
        <header className="shoppingHeader">
          <div><p className="eyebrow">For the next shop</p><h1>Shopping list<span className="shoppingTitleDot">.</span></h1><p>A little list. One less thing to remember.</p></div>
          {!needsLogin && !loading && <span className="shoppingTotal" aria-label={`${needed.length} items left`}>{needed.length}<small>to get</small></span>}
        </header>

        {needsLogin ? <section className="shoppingSignIn"><Illustration icon="basket" /><h2>Your shared shopping list</h2><p>Use your existing admin login to open the list on both phones.</p><Link className="primaryButton" href="/login?next=%2Fshopping-list">Log in to your list</Link></section>
        : <>
          <form className="shoppingAddForm" onSubmit={submit}>
            <label htmlFor="shopping-product" className="srOnly">Product</label>
            <div className="shoppingNameField"><span aria-hidden="true">+</span><input id="shopping-product" value={query} onChange={(event) => { setQuery(event.target.value); if (event.target.value.trim()) setCatalogOpen(true); }} maxLength={120} required autoComplete="off" placeholder="What do we need?" disabled={loading} /></div>
            <div className="shoppingAddBottom"><label htmlFor="shopping-quantity" className="srOnly">Amount (optional)</label><input id="shopping-quantity" value={quantity} onChange={(event) => setQuantity(event.target.value)} maxLength={80} placeholder="Amount, e.g. 2 packs" disabled={loading} /><button type="submit" disabled={loading || adding || !query.trim()}>{adding ? "Adding…" : "Add to list"}<span aria-hidden="true"> ↗</span></button></div>
          </form>

          {error && <div className="shoppingError" role="alert"><p>{error}</p><button onClick={() => setReload((value) => value + 1)}>Refresh list</button></div>}
          <div className="shoppingListHeading"><h2>Still to get</h2><span role="status">{loading ? "Loading…" : adding || pendingIds.size ? "Saving…" : "Tap an item when it’s in the basket"}</span></div>

          {loading ? <div className="shoppingLoading" role="status">Getting your list ready…</div>
            : !needed.length ? <div className="shoppingEmpty"><Illustration icon="basket" /><div><h3>{bought.length ? "All in the bag." : "Start with the essentials."}</h3><p>{bought.length ? "You’re done. Add anything else above." : "Type a product above, or pick a few below."}</p></div></div>
            : groupOrder.map((group) => {
              const groupItems = needed.filter((item) => (GROCERY_CATALOG.find((product) => product.id === item.icon_key)?.category || "Other") === group);
              return groupItems.length ? <section className="shoppingGroup" key={group}><h3>{group}</h3><div className="shoppingGrid">{groupItems.map((item) => <button className="shoppingTile neededTile" key={item.id} disabled={pendingIds.has(item.id)} onClick={() => { void changeItem(item, true); }} aria-label={`Mark ${item.quantity ? item.quantity + " " : ""}${item.name} as bought`}><span className="tileAction" aria-hidden="true">✓</span><Illustration icon={item.icon_key} /><span className="tileName">{item.name}</span><span className="tileQuantity">{item.quantity || "On the list"}</span></button>)}</div></section> : null;
            })}

          {bought.length > 0 && <details className="shoppingBought"><summary><span>In the bag <small>{bought.length}</small></span><span aria-hidden="true">↶</span></summary><p>Tap to put an item back on your list.</p><div className="shoppingGrid">{bought.map((item) => <button className="shoppingTile boughtTile" key={item.id} disabled={pendingIds.has(item.id)} onClick={() => { void changeItem(item, false, false); }} aria-label={`Add ${item.name} back to the list`}><Illustration icon={item.icon_key} /><span className="tileName">{item.name}</span><span className="tileQuantity">{item.quantity || "Buy again"}</span></button>)}</div></details>}

          <section className="shoppingCatalog">
            <button type="button" className="catalogHeading" onClick={() => setCatalogOpen(!showCatalog)} aria-expanded={showCatalog} aria-controls="product-catalog"><span>Pick from the cupboard</span><span aria-hidden="true">{showCatalog ? "−" : "+"}</span></button>
            {!showCatalog && <p className="catalogHint">Fruit, fridge favourites and everyday things.</p>}
            {showCatalog && <div id="product-catalog"><div className="shoppingCategories" aria-label="Product categories">{categories.map((value) => <button key={value} type="button" aria-pressed={category === value} onClick={() => setCategory(value)}>{value}</button>)}</div><div className="shoppingGrid catalogGrid">{suggestions.map((product) => {
              const onList = activeNames.has(normalizeProductName(product.name));
              return <button key={product.id} className={`shoppingTile catalogTile${onList ? " onList" : ""}`} disabled={onList || adding || loading} onClick={() => { void addProduct(product.name); }} aria-label={onList ? `${product.name} is on your list` : `Add ${product.name}`}><span className="tileAction" aria-hidden="true">{onList ? "✓" : "+"}</span><Illustration icon={product.id} /><span className="tileName">{product.name}</span><span className="tileQuantity">{onList ? "On the list" : "Add"}</span></button>;
            })}</div>{!suggestions.length && <p className="catalogHint">No matching tile? You can add “{query}” with the button above.</p>}</div>}
          </section>
          <footer className="shoppingFooter"><span>A shared list for your next shop.</span><a href="/groceries/ATTRIBUTION.md" target="_blank" rel="noreferrer">Illustrations: Twemoji · CC BY 4.0</a></footer>
        </>}
      </div>
      {undo && !needsLogin && <div className="shoppingUndo" role="status"><span>{undo.name} is in the bag.</span><button disabled={pendingIds.has(undo.id)} onClick={() => { const item = items.find((entry) => entry.id === undo.id); if (item) void changeItem(item, undo.completed, false); }}>Undo</button><button className="undoDismiss" aria-label="Dismiss confirmation" onClick={() => setUndo(null)}>×</button></div>}
    </main>
  );
}
