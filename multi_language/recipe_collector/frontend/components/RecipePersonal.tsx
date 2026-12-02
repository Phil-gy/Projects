"use client";
import { useEffect, useState } from "react";
import { usePersistentState } from "@/lib/use-persistent-state";

export default function RecipePersonal({ id }: { id: number }) {
  const [favorite, setFavorite, ready] = usePersistentState(`recipe-favorite-${id}`, false);
  const [notes, setNotes, , error] = usePersistentState(`recipe-my-notes-${id}`, "");
  const [last, setLast] = useState("");
  useEffect(() => { const update = () => setLast(localStorage.getItem(`recipe-last-cooked-${id}`) || ""); update(); window.addEventListener("recipe-preferences", update); return () => window.removeEventListener("recipe-preferences", update); }, [id]);
  return <section className="recipeDetailSection personalRecipe"><button className="secondaryButton" disabled={!ready} aria-pressed={favorite} onClick={() => { setFavorite(!favorite); }}>{favorite ? "♥ Saved as favourite" : "♡ Save as favourite"}</button>{last && <p>Last cooked: {new Date(last).toLocaleDateString("en-GB")}</p>}<details><summary>My cooking notes</summary><label className="formLabel" htmlFor="my-notes">What would you change next time?</label><textarea id="my-notes" className="textArea" value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={10000} /><p className="portionHelp">Favourites, notes and cooking progress are saved on this device.</p></details>{error && <p role="alert">{error}</p>}</section>;
}
