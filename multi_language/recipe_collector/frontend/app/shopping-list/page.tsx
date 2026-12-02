"use client";
import Link from "next/link";
import { useState } from "react";
import ShoppingEditor from "@/components/ShoppingEditor";
import Navigation from "@/components/Navigation";
import { useShopping } from "@/lib/use-shopping";
import { queueChange, queueProduct, syncShopping } from "@/lib/shopping-store";
import { productImage, searchProducts } from "@/lib/groceries.mjs";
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
  function safely(action: () => void) { try { action(); setError(""); } catch (reason) { setError(reason instanceof Error ? reason.message : "Speichern fehlgeschlagen."); } }
  function add(name: string) { safely(() => { queueProduct(name, quantity); setQuery(""); setQuantity(""); }); }
  function tile(item: ShoppingItem) {
    return <article className="shoppingTileWrap" key={item.id}>
      <button className={`shoppingTile ${item.completed ? "boughtTile" : "neededTile"}`} onClick={() => safely(() => { queueChange(item.id, { completed: !item.completed }); setUndo(item.completed ? null : item); })} aria-label={`${item.name}: ${item.completed ? "wieder auf die Liste" : "erledigt"}`}>
        <img src={productImage(item.icon_key, item.name)} width={56} height={56} alt="" /><span className="tileName">{item.name}</span><span className="tileQuantity">{item.quantity || (item.completed ? "Wieder kaufen" : "Noch besorgen")}</span>
      </button>
      <button className="tileEdit" aria-label={`${item.name} bearbeiten`} onClick={() => setEditing({ ...item })}>Bearbeiten</button>
    </article>;
  }
  return <main className="appPage shoppingPage"><Navigation /><div className="shoppingLayout">
    <header className="shoppingHeader"><div><p className="eyebrow">Für euren nächsten Einkauf</p><h1>Einkaufsliste<span className="shoppingTitleDot">.</span></h1><p>Einmal tippen, schon im Korb.</p></div><span className="shoppingTotal">{needed.length}<small>offen</small></span></header>
    {needsLogin ? <section className="shoppingSignIn"><h2>Eure gemeinsame Liste</h2><p>Melde dich an, um die Liste auf beiden Handys zu nutzen. Nicht synchronisierte Änderungen bleiben auf diesem Gerät.</p><Link className="primaryButton" href="/login?next=%2Fshopping-list">Anmelden</Link></section> : <>
      <form className="shoppingAddForm" onSubmit={(event) => { event.preventDefault(); if (query.trim()) add(query); }}>
        <label className="srOnly" htmlFor="shopping-product">Produkt</label><div className="shoppingNameField"><span aria-hidden="true">+</span><input id="shopping-product" value={query} onChange={(event) => setQuery(event.target.value)} maxLength={120} required placeholder="Was brauchen wir?" /></div>
        <div className="shoppingAddBottom"><label className="srOnly" htmlFor="shopping-quantity">Menge</label><input id="shopping-quantity" value={quantity} onChange={(event) => setQuantity(event.target.value)} maxLength={80} placeholder="Menge, z. B. 2 Packungen" /><button type="submit" disabled={!query.trim()}>Hinzufügen</button></div>
      </form>
      <p className="syncStatus" role="status">{offline ? "Offline · Änderungen bleiben auf diesem Gerät" : pending ? `${pending} Änderung(en) warten auf Synchronisierung` : "Mit eurer gemeinsamen Liste verbunden"}</p>
      {error && <div className="shoppingError" role="alert"><p>{error}</p><button onClick={() => { void syncShopping().then(() => setError("")).catch((reason) => setError(String(reason.message))); }}>Erneut versuchen</button></div>}
      <div className="shoppingListHeading"><h2>Noch besorgen</h2><span>{loading && !items.length ? "Liste laden …" : "Antippen zum Abhaken"}</span></div>
      {!needed.length && <div className="shoppingEmpty"><img src="/groceries/basket.svg" width={56} height={56} alt="" /><p>{bought.length ? "Alles im Korb!" : "Füge oben euer erstes Produkt hinzu."}</p></div>}
      <div className="shoppingGrid">{needed.map(tile)}</div>
      {bought.length > 0 && <details className="shoppingBought"><summary>Erledigt · {bought.length}</summary><p>Antippen, um ein Produkt wieder auf die Liste zu setzen.</p><div className="shoppingGrid">{bought.map(tile)}</div><button className="secondaryButton" onClick={() => safely(() => { bought.forEach((item) => queueChange(item.id, undefined, true)); setUndo(null); })}>Erledigte entfernen</button></details>}
      <section className="shoppingCatalog"><button className="catalogHeading" aria-expanded={catalog} onClick={() => setCatalog(!catalog)}>Produkte entdecken <span>{catalog ? "−" : "+"}</span></button>{(catalog || query.trim()) && <div className="shoppingGrid catalogGrid">{searchProducts(query).map((product) => <button key={product.id} className="shoppingTile catalogTile" onClick={() => add(product.label || product.name)}><img src={productImage(product.id)} width={56} height={56} alt="" /><span className="tileName">{product.label || product.name}</span><span className="tileQuantity">+ Hinzufügen</span></button>)}</div>}</section>
      <footer className="shoppingFooter"><span>Gemeinsam planen, entspannt einkaufen.</span><a href="/groceries/ATTRIBUTION.md" target="_blank" rel="noreferrer">Illustrationen: Twemoji · CC BY 4.0</a></footer>
    </>}
  </div>
  {editing && <ShoppingEditor key={editing.id} item={editing} onClose={() => setEditing(null)} onSave={(name, quantity) => safely(() => { queueChange(editing.id, { name, quantity }); setEditing(null); })} onDelete={() => safely(() => { queueChange(editing.id, undefined, true); setEditing(null); setUndo(null); })} />}

  {undo && <div className="shoppingUndo" role="status"><span>{undo.name} erledigt.</span><button onClick={() => safely(() => { queueChange(undo.id, { completed: false }); setUndo(null); })}>Rückgängig</button><button aria-label="Hinweis schließen" onClick={() => setUndo(null)}>×</button></div>}
  </main>;
}
