"use client";
import { useEffect, useRef, useState } from "react";
import { ShoppingItem } from "@/lib/api";

export default function ShoppingEditor({ item, onSave, onDelete, onClose }: { item: ShoppingItem; onSave: (name: string, quantity: string) => void; onDelete: () => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState(item.name), [quantity, setQuantity] = useState(item.quantity);
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} className="editDialog" aria-labelledby="edit-product-title" onCancel={onClose}><form onSubmit={(event) => { event.preventDefault(); onSave(name, quantity); }}><h2 id="edit-product-title">Produkt bearbeiten</h2><label>Produkt<input autoFocus className="textInput" required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></label><label>Menge<input className="textInput" maxLength={80} value={quantity} onChange={(event) => setQuantity(event.target.value)} /></label><div className="buttonGroup"><button className="saveButton" type="submit">Speichern</button><button type="button" className="secondaryButton" onClick={onClose}>Abbrechen</button><button type="button" className="deleteButton" onClick={onDelete}>Entfernen</button></div></form></dialog>;
}
