"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import Navigation from "@/components/Navigation";
import RecipeCard from "@/components/RecipeCard";
import { getRecipes, Recipe } from "@/lib/api";

export default function HomePage() {
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [random, setRandom] = useState<Recipe | null>(null);
  const [recent, setRecent] = useState<Recipe[]>([]);
  const [favorites, setFavorites] = useState<Recipe[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    getRecipes().then((items) => {
      if (!active) return;
      setRecipes(items); setRandom(items.length ? items[Math.floor(Math.random() * items.length)] : null);
      setFavorites(items.filter((item) => localStorage.getItem(`recipe-favorite-${item.id}`) === "true").slice(0, 4));
      setRecent(items.filter((item) => localStorage.getItem(`recipe-last-cooked-${item.id}`)).sort((a, b) => (localStorage.getItem(`recipe-last-cooked-${b.id}`) || "").localeCompare(localStorage.getItem(`recipe-last-cooked-${a.id}`) || "")).slice(0, 4));
      setError("");
    }).catch(() => { if (active) setError("Could not load your recipes."); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [retry]);
  return <main className="appPage homeDaily"><Navigation /><header className="homeDailyIntro"><p className="eyebrow">For Rabea, from Philipp</p><h1>What shall we cook today?</h1><p className="subtitle">Your recipes. Your next shop.</p></header>
    <div className="homeActions"><Link className="primaryButton" href="/recipes">Browse recipes</Link><Link className="shoppingButton" href="/shopping-list">Open shopping list</Link><Link className="secondaryButton" href="/add">Add recipe</Link><button className="randomButton" disabled={!recipes.length} onClick={() => { const options = recipes.filter((recipe) => recipe.id !== random?.id); const pool = options.length ? options : recipes; setRandom(pool[Math.floor(Math.random() * pool.length)]); document.getElementById("today-recipe")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>Surprise me</button></div>
    {error && <p role="alert">{error} <button className="secondaryButton" onClick={() => setRetry(retry + 1)}>Try again</button></p>}
    <div className="homeDailySections"><section id="today-recipe"><p className="eyebrow">An idea for today</p>{random ? <RecipeCard recipe={random} /> : <p>{loading ? "Loading recipes…" : "Your first recipe is waiting to be saved."}</p>}</section>
    {!!favorites.length && <section><h2>Your favourites</h2><div className="recipeGrid">{favorites.map((recipe) => <RecipeCard key={recipe.id} recipe={recipe} />)}</div></section>}
    {!!recent.length && <section><h2>Recently cooked</h2><div className="recipeGrid">{recent.map((recipe) => <RecipeCard key={recipe.id} recipe={recipe} />)}</div></section>}</div>
  </main>;
}
