"use client";

import Link from "next/link";
import Navigation from "@/components/Navigation";
import { useEffect, useMemo, useState } from "react";
import RecipeCard from "@/components/RecipeCard";
import { getRecipes, Recipe } from "@/lib/api";
import { isLoggedIn } from "@/lib/auth";
import { categoryLabel, recipeCategory, readRecipeFilters, writeRecipeFilters } from "@/lib/recipe-browse.mjs";

type SortOption = "default" | "best-rated" | "lowest-rated";

export default function RecipesPage() {
  const [maxTime, setMaxTime] = useState(0);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [favorites, setFavorites] = useState<number[]>([]);
  const [recent, setRecent] = useState<Record<number, string>>({});
  const [recentFirst, setRecentFirst] = useState(false);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [admin, setAdmin] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [sortOption, setSortOption] = useState<SortOption>("default");
  const [filtersReady, setFiltersReady] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    function restoreFilters() {
      const filters = readRecipeFilters(window.location.search);
      setSearchText(filters.query);
      setSelectedCategory(filters.category);
      setSortOption(filters.sort as SortOption);
      const params = new URLSearchParams(window.location.search);
      const limit = Number(params.get("time"));
      setMaxTime([15, 30, 60].includes(limit) ? limit : 0);
      setFavoritesOnly(params.get("favorites") === "1");
      setRecentFirst(params.get("recent") === "1");
      setFiltersReady(true);
    }
    restoreFilters();
    setAdmin(isLoggedIn());
    window.addEventListener("popstate", restoreFilters);
    return () => window.removeEventListener("popstate", restoreFilters);
  }, []);

  useEffect(() => {
    if (!filtersReady) return;
    const params = new URLSearchParams(writeRecipeFilters(window.location.search, { query: searchText, category: selectedCategory, sort: sortOption }));
    for (const [key, value] of [["time", maxTime ? String(maxTime) : ""], ["favorites", favoritesOnly ? "1" : ""], ["recent", recentFirst ? "1" : ""]]) {
      if (value) params.set(key, value); else params.delete(key);
    }
    const search = params.size ? `?${params}` : "";
    if (search !== window.location.search) {
      window.history.replaceState(window.history.state, "", `${window.location.pathname}${search}${window.location.hash}`);
    }
  }, [searchText, selectedCategory, sortOption, filtersReady, maxTime, favoritesOnly, recentFirst]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    getRecipes().then((items) => {
      if (active) setRecipes(items);
    }).catch(() => {
      if (active) setError(true);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [retry]);

  useEffect(() => {
    setFavorites(recipes.filter((recipe) => localStorage.getItem(`recipe-favorite-${recipe.id}`) === "true").map((recipe) => recipe.id));
    setRecent(Object.fromEntries(recipes.map((recipe) => [recipe.id, localStorage.getItem(`recipe-last-cooked-${recipe.id}`) || ""])));
  }, [recipes]);

  const categories = useMemo(() => {
    const values = new Set(recipes.map((recipe) => recipeCategory(recipe.category)).filter(Boolean));
    if (selectedCategory !== "All") values.add(selectedCategory);
    return ["All", ...Array.from(values).sort()];
  }, [recipes, selectedCategory]);

  const filteredRecipes = useMemo(() => {
    const query = searchText.trim().toLocaleLowerCase();
    const filtered = recipes.filter((recipe) => {
      const category = recipeCategory(recipe.category);
      const text = [recipe.title, category, recipe.category, recipe.notes, recipe.servings, ...recipe.ingredients, ...recipe.instructions].filter(Boolean).join(" ").toLocaleLowerCase();
      return (!favoritesOnly || favorites.includes(recipe.id)) && (!maxTime || (recipe.total_time != null && recipe.total_time <= maxTime)) && (selectedCategory === "All" || category === selectedCategory) && (!query || text.includes(query));
    });
    if (sortOption === "best-rated") filtered.sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1));
    if (sortOption === "lowest-rated") filtered.sort((a, b) => (a.rating ?? Infinity) - (b.rating ?? Infinity));
    if (recentFirst) filtered.sort((a, b) => (recent[b.id] || "").localeCompare(recent[a.id] || ""));
    return filtered;
  }, [recipes, searchText, selectedCategory, sortOption, favoritesOnly, favorites, maxTime, recent, recentFirst]);

  const activeFilters = Number(selectedCategory !== "All") + Number(sortOption !== "default") + Number(maxTime > 0) + Number(favoritesOnly) + Number(recentFirst);
  const hasFilters = Boolean(searchText || activeFilters);
  function clearFilters() {
    setSearchText("");
    setSelectedCategory("All");
    setSortOption("default"); setMaxTime(0); setFavoritesOnly(false); setRecentFirst(false);
  }

  return (
    <main className="appPage collectionPage">
      <Navigation />
      <header className="recipesHeader">
        <div>
          <p className="eyebrow">Rabeas Sammlung</p>
          <h1>Worauf habt ihr Lust?</h1>
          <p className="subtitle">Eure Lieblingsrezepte an einem Ort.</p>
        </div>
        {admin && <Link href="/add" className="secondaryButton collectionAdd">+ Rezept hinzufügen</Link>}
      </header>

      <section className="collectionToolbar" aria-label="Rezepte finden">
        <div className="collectionSearchRow">
          <div className="collectionSearch">
            <label htmlFor="recipe-search" className="srOnly">Rezepte durchsuchen</label>
            <span aria-hidden="true" className="searchSymbol">⌕</span>
            <input id="recipe-search" type="search" value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder="Rezept oder Zutat" className="textInput" />
          </div>
          <button type="button" className="filterToggle" aria-expanded={filtersOpen} aria-controls="collection-filters" onClick={() => setFiltersOpen(!filtersOpen)}>
            Filters{activeFilters > 0 && <span className="filterCount">{activeFilters}</span>}<span aria-hidden="true">{filtersOpen ? "−" : "+"}</span>
          </button>
        </div>
        <div id="collection-filters" className={`collectionFilterPanel${filtersOpen ? " isOpen" : ""}`}>
          <div>
            <label htmlFor="recipe-category" className="formLabel">Kategorie</label>
            <select id="recipe-category" value={selectedCategory} onChange={(event) => setSelectedCategory(event.target.value)} className="selectInput">
              {categories.map((category) => <option key={category} value={category}>{category === "All" ? "Alle Kategorien" : categoryLabel(category)}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="recipe-sort" className="formLabel">Sortieren</label>
            <select id="recipe-sort" value={sortOption} onChange={(event) => setSortOption(event.target.value as SortOption)} className="selectInput">
              <option value="default">Neueste zuerst</option><option value="best-rated">Beste Bewertung</option><option value="lowest-rated">Niedrigste Bewertung</option>
            </select>
          </div>
          <div><label className="formLabel" htmlFor="recipe-max-time">Gesamtzeit</label><select className="selectInput" id="recipe-max-time" value={maxTime} onChange={(event) => setMaxTime(Number(event.target.value))}><option value={0}>Alle Zeiten</option><option value={15}>Bis 15 Minuten</option><option value={30}>Bis 30 Minuten</option><option value={60}>Bis 60 Minuten</option></select></div>
          <label className="rememberChoice"><input type="checkbox" checked={favoritesOnly} onChange={(event) => setFavoritesOnly(event.target.checked)} />Nur Favoriten auf diesem Gerät</label>
          <label className="rememberChoice"><input type="checkbox" checked={recentFirst} onChange={(event) => setRecentFirst(event.target.checked)} />Zuletzt gekocht zuerst</label>
          <button type="button" onClick={clearFilters} className="clearFiltersButton" disabled={!hasFilters}>Zurücksetzen</button>
        </div>
      </section>

      <div className="filterResultInfo" role="status">
        {!loading && !error && <p>{filteredRecipes.length} {filteredRecipes.length === 1 ? "Rezept" : "Rezepte"}{hasFilters ? ` von ${recipes.length}` : " in eurer Sammlung"}</p>}
        {hasFilters && <button className="clearFiltersButton" type="button" onClick={clearFilters}>Filter löschen</button>}
      </div>
      {loading ? <div className="recipeGrid" aria-busy="true" aria-label="Rezepte laden">{[0, 1, 2, 3].map((item) => <div key={item} className="recipeSkeleton" aria-hidden="true" />)}</div>
        : error ? <section className="emptyRecipesBox" role="alert"><h2>Couldn’t load your recipes</h2><p>Prüfe deine Verbindung und versuche es erneut.</p><button className="primaryButton" onClick={() => setRetry(retry + 1)}>Erneut versuchen</button></section>
        : filteredRecipes.length ? <section className="recipeGrid" aria-label="Rezepte">{filteredRecipes.map((recipe) => <RecipeCard key={recipe.id} recipe={recipe} />)}</section>
        : <section className="emptyRecipesBox"><h2>{recipes.length ? "Keine passenden Rezepte" : "Hier beginnt eure Sammlung"}</h2><p>{recipes.length ? "Probiere eine andere Zutat oder entferne die Filter." : "Hier erscheinen eure gespeicherten Rezepte."}</p>{hasFilters ? <button className="primaryButton" onClick={clearFilters}>Filter löschen</button> : admin && <Link href="/add" className="primaryButton">Erstes Rezept hinzufügen</Link>}</section>}
    </main>
  );
}

