"use client";

import Link from "next/link";
import Navigation from "@/components/Navigation";
import { useEffect, useMemo, useState } from "react";
import RecipeCard from "@/components/RecipeCard";
import { getRecipes, Recipe, IngredientMatch } from "@/lib/api";
import { isLoggedIn } from "@/lib/auth";
import { categoryLabel, recipeCategory, readRecipeFilters, writeRecipeFilters } from "@/lib/recipe-browse.mjs";

import CookWithIngredients from "@/components/CookWithIngredients";

type SortOption = "default" | "best-rated" | "lowest-rated";

export default function RecipesPage() {
  const [pantry, setPantry] = useState<IngredientMatch[] | null>(null);
  const [pantryReset, setPantryReset] = useState(0);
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
      return (pantry === null || pantry.some((match) => match.recipe_id === recipe.id)) && (!favoritesOnly || favorites.includes(recipe.id)) && (!maxTime || (recipe.total_time != null && recipe.total_time <= maxTime)) && (selectedCategory === "All" || category === selectedCategory) && (!query || text.includes(query));
    });
    if (sortOption === "best-rated") filtered.sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1));
    if (sortOption === "lowest-rated") filtered.sort((a, b) => (a.rating ?? Infinity) - (b.rating ?? Infinity));
    if (recentFirst) filtered.sort((a, b) => (recent[b.id] || "").localeCompare(recent[a.id] || ""));
    if (pantry !== null) filtered.sort((a, b) => pantry.findIndex((match) => match.recipe_id === a.id) - pantry.findIndex((match) => match.recipe_id === b.id));
    return filtered;
  }, [recipes, searchText, selectedCategory, sortOption, favoritesOnly, favorites, maxTime, recent, recentFirst, pantry]);

  const activeFilters = Number(selectedCategory !== "All") + Number(sortOption !== "default") + Number(maxTime > 0) + Number(favoritesOnly) + Number(recentFirst);
  const hasFilters = Boolean(searchText || activeFilters || pantry !== null);
  function clearFilters() {
    setPantry(null); setPantryReset((key) => key + 1);
    setSearchText("");
    setSelectedCategory("All");
    setSortOption("default"); setMaxTime(0); setFavoritesOnly(false); setRecentFirst(false);
  }

  return (
    <main className="appPage collectionPage">
      <Navigation />
      <header className="recipesHeader">
        <div>
          <p className="eyebrow">Rabea’s collection</p>
          <h1>What sounds good?</h1>
          <p className="subtitle">Your favourite recipes, all in one place.</p>
        </div>
        {admin && <Link href="/add" className="secondaryButton collectionAdd">+ Add recipe</Link>}
      </header>

      <section className="collectionToolbar" aria-label="Find recipes">
        <div className="collectionSearchRow">
          <div className="collectionSearch">
            <label htmlFor="recipe-search" className="srOnly">Search recipes</label>
            <span aria-hidden="true" className="searchSymbol">⌕</span>
            <input id="recipe-search" type="search" value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder="Recipe or ingredient" className="textInput" />
          </div>
          <button type="button" className="filterToggle" aria-expanded={filtersOpen} aria-controls="collection-filters" onClick={() => setFiltersOpen(!filtersOpen)}>
            Filters{activeFilters > 0 && <span className="filterCount">{activeFilters}</span>}<span aria-hidden="true">{filtersOpen ? "−" : "+"}</span>
          </button>
        </div>
        <div id="collection-filters" className={`collectionFilterPanel${filtersOpen ? " isOpen" : ""}`}>
          <div>
            <label htmlFor="recipe-category" className="formLabel">Category</label>
            <select id="recipe-category" value={selectedCategory} onChange={(event) => setSelectedCategory(event.target.value)} className="selectInput">
              {categories.map((category) => <option key={category} value={category}>{category === "All" ? "All categories" : categoryLabel(category)}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="recipe-sort" className="formLabel">Sort by</label>
            <select id="recipe-sort" value={sortOption} onChange={(event) => setSortOption(event.target.value as SortOption)} className="selectInput">
              <option value="default">Newest first</option><option value="best-rated">Best rated</option><option value="lowest-rated">Lowest rated</option>
            </select>
          </div>
          <div><label className="formLabel" htmlFor="recipe-max-time">Total time</label><select className="selectInput" id="recipe-max-time" value={maxTime} onChange={(event) => setMaxTime(Number(event.target.value))}><option value={0}>Any time</option><option value={15}>Up to 15 minutes</option><option value={30}>Up to 30 minutes</option><option value={60}>Up to 60 minutes</option></select></div>
          <label className="rememberChoice"><input type="checkbox" checked={favoritesOnly} onChange={(event) => setFavoritesOnly(event.target.checked)} />Favourites on this device only</label>
          <label className="rememberChoice"><input type="checkbox" checked={recentFirst} onChange={(event) => setRecentFirst(event.target.checked)} />Recently cooked first</label>
          <button type="button" onClick={clearFilters} className="clearFiltersButton" disabled={!hasFilters}>Reset</button>
        </div>
      </section>

      <CookWithIngredients key={pantryReset} onResults={setPantry} />
      <div className="filterResultInfo" role="status">
        {!loading && !error && <p>{filteredRecipes.length} {filteredRecipes.length === 1 ? "Recipe" : "Recipes"}{hasFilters ? ` of ${recipes.length}` : " in your collection"}</p>}
        {hasFilters && <button className="clearFiltersButton" type="button" onClick={clearFilters}>Clear filters</button>}
      </div>
      {loading ? <div className="recipeGrid" aria-busy="true" aria-label="Loading recipes">{[0, 1, 2, 3].map((item) => <div key={item} className="recipeSkeleton" aria-hidden="true" />)}</div>
        : error ? <section className="emptyRecipesBox" role="alert"><h2>Couldn’t load your recipes</h2><p>Check your connection and try again.</p><button className="primaryButton" onClick={() => setRetry(retry + 1)}>Try again</button></section>
        : filteredRecipes.length ? <section className="recipeGrid" aria-label="Recipes">{filteredRecipes.map((recipe) => <div key={recipe.id}><RecipeCard recipe={recipe} />{pantry !== null && (() => { const match = pantry.find((item) => item.recipe_id === recipe.id)!; return <div className="pantryMatch"><strong>{match.matched.length} of {match.matched.length + match.missing.length} products available</strong><p>{match.missing.length ? `Missing: ${match.missing.join(", ")}` : "All products matched — check amounts."}</p>{match.uncertain.length > 0 && <details><summary>Review {match.uncertain.length} ingredient(s)</summary><ul>{match.uncertain.map((line, index) => <li key={index}>{line}</li>)}</ul></details>}</div>; })()}</div>)}</section>
        : <section className="emptyRecipesBox"><h2>{recipes.length ? "No matching recipes" : "Your collection starts here"}</h2><p>{recipes.length ? "Try another ingredient or clear your filters." : "Your saved recipes will appear here."}</p>{hasFilters ? <button className="primaryButton" onClick={clearFilters}>Clear filters</button> : admin && <Link href="/add" className="primaryButton">Add your first recipe</Link>}</section>}
    </main>
  );
}

