"use client";
import { useEffect, useState } from "react";
import { usePersistentState } from "@/lib/use-persistent-state";

export default function RecipePersonal({ id }: { id: number }) {
  const [favorite, setFavorite, ready] = usePersistentState(`recipe-favorite-${id}`, false);
  const [notes, setNotes, , error] = usePersistentState(`recipe-my-notes-${id}`, "");
  const [last, setLast] = useState("");
  useEffect(() => { const update = () => setLast(localStorage.getItem(`recipe-last-cooked-${id}`) || ""); update(); window.addEventListener("recipe-preferences", update); return () => window.removeEventListener("recipe-preferences", update); }, [id]);
  return <section className="recipeDetailSection personalRecipe"><button className="secondaryButton" disabled={!ready} aria-pressed={favorite} onClick={() => { setFavorite(!favorite); }}>{favorite ? "♥ Als Favorit gespeichert" : "♡ Als Favorit merken"}</button>{last && <p>Zuletzt gekocht: {new Date(last).toLocaleDateString("de-DE")}</p>}<details><summary>Meine Kochnotizen</summary><label className="formLabel" htmlFor="my-notes">Was würdest du beim nächsten Mal anders machen?</label><textarea id="my-notes" className="textArea" value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={10000} /><p className="portionHelp">Favoriten, Notizen und Kochfortschritt werden auf diesem Gerät gespeichert.</p></details>{error && <p role="alert">{error}</p>}</section>;
}
