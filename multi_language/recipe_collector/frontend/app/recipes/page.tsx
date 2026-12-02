"use client";

import Link from "next/link";
import Navigation from "@/components/Navigation";
import { useEffect, useMemo, useState } from "react";
import RecipeCard from "@/components/RecipeCard";
import { getRecipes, Recipe } from "@/lib/api";
import { isLoggedIn } from "@/lib/auth";
import { recipeCategory, readRecipeFilters, writeRecipeFilters } from "@/lib/recipe-browse.mjs";

type SortOption = "default" | "best-rated" | "lowest-rated";

export default function RecipesPage() {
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
      setFiltersReady(true);
    }
    restoreFilters();
    setAdmin(isLoggedIn());
    window.addEventListener("popstate", restoreFilters);
    return () => window.removeEventListener("popstate", restoreFilters);
  }, []);

  useEffect(() => {
    if (!filtersReady) return;
    const search = writeRecipeFilters(window.location.search, { query: searchText, category: selectedCategory, sort: sortOption });
    if (search !== window.location.search) {
      window.history.replaceState(window.history.state, "", `${window.location.pathname}${search}${window.location.hash}`);
    }
  }, [searchText, selectedCategory, sortOption, filtersReady]);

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
      return (selectedCategory === "All" || category === selectedCategory) && (!query || text.includes(query));
    });
    if (sortOption === "best-rated") filtered.sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1));
    if (sortOption === "lowest-rated") filtered.sort((a, b) => (a.rating ?? Infinity) - (b.rating ?? Infinity));
    return filtered;
  }, [recipes, searchText, selectedCategory, sortOption]);

  const activeFilters = Number(selectedCategory !== "All") + Number(sortOption !== "default");
  const hasFilters = Boolean(searchText || activeFilters);
  function clearFilters() {
    setSearchText("");
    setSelectedCategory("All");
    setSortOption("default");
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
              {categories.map((category) => <option key={category} value={category}>{category === "All" ? "All categories" : category}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="recipe-sort" className="formLabel">Sort by</label>
            <select id="recipe-sort" value={sortOption} onChange={(event) => setSortOption(event.target.value as SortOption)} className="selectInput">
              <option value="default">Newest first</option><option value="best-rated">Best rated</option><option value="lowest-rated">Lowest rated</option>
            </select>
          </div>
          <button type="button" onClick={clearFilters} className="clearFiltersButton" disabled={!hasFilters}>Reset</button>
        </div>
      </section>

      <div className="filterResultInfo" role="status">
        {!loading && !error && <p>{filteredRecipes.length} {filteredRecipes.length === 1 ? "recipe" : "recipes"}{hasFilters ? ` of ${recipes.length}` : " to enjoy"}</p>}
        {hasFilters && <button className="clearFiltersButton" type="button" onClick={clearFilters}>Clear filters</button>}
      </div>
      {loading ? <div className="recipeGrid" aria-busy="true" aria-label="Loading recipes">{[0, 1, 2, 3].map((item) => <div key={item} className="recipeSkeleton" aria-hidden="true" />)}</div>
        : error ? <section className="emptyRecipesBox" role="alert"><h2>Couldn’t load your recipes</h2><p>Please check your connection and try again.</p><button className="primaryButton" onClick={() => setRetry(retry + 1)}>Try again</button></section>
        : filteredRecipes.length ? <section className="recipeGrid" aria-label="Recipes">{filteredRecipes.map((recipe) => <RecipeCard key={recipe.id} recipe={recipe} />)}</section>
        : <section className="emptyRecipesBox"><h2>{recipes.length ? "No matching recipes" : "Your collection starts here"}</h2><p>{recipes.length ? "Try a different ingredient or clear your filters." : "Recipes you save will appear here."}</p>{hasFilters ? <button className="primaryButton" onClick={clearFilters}>Clear filters</button> : admin && <Link href="/add" className="primaryButton">Add your first recipe</Link>}</section>}
    </main>
  );
}

