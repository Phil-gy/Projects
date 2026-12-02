"use client";
import Link from "next/link";
import { useState } from "react";
import ShoppingEditor from "@/components/ShoppingEditor";
import Navigation from "@/components/Navigation";
import { useShopping } from "@/lib/use-shopping";
import { queueChange, queueProduct, syncShopping } from "@/lib/shopping-store";
import { productImage, searchProducts, groupByDepartment, isBeni } from "@/lib/groceries.mjs";
import { ShoppingItem } from "@/lib/api";
import "./shopping.css";

export default function ShoppingListPage() {
  const { items, loading, needsLogin, error, setError, pending, offline } = useShopping();
  const [query, setQuery] = useState("");
  const [quantity, setQuantity] = useState("");
  const [catalog, setCatalog] = useState(false);
  const [editing, setEditing] = useState<ShoppingItem | null>(null);
  const [undo, setUndo] = useState<ShoppingItem | null>(null);
  const needed = items.filter((item) => !item.completed), bought = items.filter((item) => item.completed);
  function safely(action: () => void) { try { action(); setError(""); } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save."); } }
  function add(name: string) { safely(() => { queueProduct(name, quantity); setQuery(""); setQuantity(""); }); }
  function tile(item: ShoppingItem) {
    return <article className="shoppingTileWrap" key={item.id}>
      <button className={`shoppingTile ${item.completed ? "boughtTile" : "neededTile"}`} onClick={() => safely(() => { queueChange(item.id, { completed: !item.completed }); setUndo(item.completed ? null : item); })} aria-label={`${item.name}: ${item.completed ? "put back on the list" : "bought"}`}>
        <img src={productImage(item.icon_key, item.name)} className={isBeni(item.name) ? "beniPhoto" : undefined} width={56} height={56} alt="" /><span className="tileName">{item.name}</span><span className="tileQuantity">{item.quantity || (item.completed ? "Buy again" : "Still to get")}</span>
      </button>
      <button className="tileEdit" aria-label={`Edit ${item.name}`} onClick={() => setEditing({ ...item })}>Edit</button>
    </article>;
  }
  return <main className="appPage shoppingPage"><Navigation /><div className="shoppingLayout">
    <header className="shoppingHeader"><div><p className="eyebrow">For your next shop</p><h1>Shopping list<span className="shoppingTitleDot">.</span></h1><p>One tap when it’s in the basket.</p></div><span className="shoppingTotal">{needed.length}<small>left</small></span></header>
    {needsLogin ? <section className="shoppingSignIn"><h2>Your shared list</h2><p>Log in to use your list on both phones. Unsynced changes stay on this device.</p><Link className="primaryButton" href="/login?next=%2Fshopping-list">Log in</Link></section> : <>
      <form className="shoppingAddForm" onSubmit={(event) => { event.preventDefault(); if (query.trim()) add(query); }}>
        <label className="srOnly" htmlFor="shopping-product">Product</label><div className="shoppingNameField"><span aria-hidden="true">+</span><input id="shopping-product" value={query} onChange={(event) => setQuery(event.target.value)} maxLength={120} required placeholder="What do we need?" /></div>
        <div className="shoppingAddBottom"><label className="srOnly" htmlFor="shopping-quantity">Amount</label><input id="shopping-quantity" value={quantity} onChange={(event) => setQuantity(event.target.value)} maxLength={80} placeholder="Amount, e.g. 2 packs" /><button type="submit" disabled={!query.trim()}>Add</button></div>
      </form>
      <p className="syncStatus" role="status">{offline ? "Offline · Changes stay on this device" : pending ? `${pending} change(s) waiting to sync` : "Connected to your shared list"}</p>
      {error && <div className="shoppingError" role="alert"><p>{error}</p><button onClick={() => { void syncShopping().then(() => setError("")).catch((reason) => setError(String(reason.message))); }}>Try again</button></div>}
      <div className="shoppingListHeading"><h2>Still to get</h2><span>{loading && !items.length ? "Loading list…" : "Tap to tick off"}</span></div>
      {!needed.length && <div className="shoppingEmpty"><img src="/groceries/basket.svg" width={56} height={56} alt="" /><p>{bought.length ? "All in the bag!" : "Add your first product above."}</p></div>}
      {groupByDepartment(needed).map((group) => <section className="shoppingGroup" key={group.key} aria-label={group.label}><h3>{group.label} <small>{group.items.length}</small></h3><div className="shoppingGrid">{group.items.map(tile)}</div></section>)}
      {bought.length > 0 && <details className="shoppingBought"><summary>Bought · {bought.length}</summary><p>Tap an item to put it back on your list.</p>{groupByDepartment(bought).map((group) => <section className="shoppingGroup" key={group.key}><h3>{group.label}</h3><div className="shoppingGrid">{group.items.map(tile)}</div></section>)}<button className="secondaryButton" onClick={() => safely(() => { bought.forEach((item) => queueChange(item.id, undefined, true)); setUndo(null); })}>Clear bought items</button></details>}
      <section className="shoppingCatalog"><button className="catalogHeading" aria-expanded={catalog} onClick={() => setCatalog(!catalog)}>Browse products <span>{catalog ? "−" : "+"}</span></button>{(catalog || query.trim()) && <div>{groupByDepartment(searchProducts(query)).map((group) => <section className="shoppingGroup" key={group.key}><h3>{group.label}</h3><div className="shoppingGrid catalogGrid">{group.items.map((product) => <button key={product.id} className="shoppingTile catalogTile" onClick={() => add(product.name)}><img src={productImage(product.id)} width={56} height={56} alt="" /><span className="tileName">{product.name}</span><span className="tileQuantity">+ Add</span></button>)}</div></section>)}</div>}</section>
      <footer className="shoppingFooter"><span>Plan together. Shop with ease.</span><a href="/groceries/ATTRIBUTION.md" target="_blank" rel="noreferrer">Illustrations: Twemoji · CC BY 4.0</a></footer>
    </>}
  </div>
  {editing && <ShoppingEditor key={editing.id} item={editing} onClose={() => setEditing(null)} onSave={(name, quantity) => safely(() => { queueChange(editing.id, { name, quantity }); setEditing(null); })} onDelete={() => safely(() => { queueChange(editing.id, undefined, true); setEditing(null); setUndo(null); })} />}

  {undo && <div className="shoppingUndo" role="status"><span>{undo.name} bought.</span><button onClick={() => safely(() => { queueChange(undo.id, { completed: false }); setUndo(null); })}>Undo</button><button aria-label="Dismiss confirmation" onClick={() => setUndo(null)}>×</button></div>}
  </main>;
}
