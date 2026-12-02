"use client";

import Link from "next/link";
import { useState } from "react";
import { Recipe } from "@/lib/api";
import { categoryLabel, recipeCategory, isInstagramSource } from "@/lib/recipe-browse.mjs";

export default function RecipeCard({ recipe }: { recipe: Recipe }) {
  const [failedImage, setFailedImage] = useState<string | null>(null);
  const category = recipeCategory(recipe.category);
  return (
    <article className="recipeCard">
      <Link href={`/recipes/${recipe.id}`} className="recipeCardClickableArea">
        {recipe.image_url && failedImage !== recipe.image_url ? (
          <img src={recipe.image_url} alt="" loading="lazy" decoding="async" width={600} height={400}
            onError={() => setFailedImage(recipe.image_url ?? null)}
            className={isInstagramSource(recipe.source_url) ? "recipeImage instagramRecipeCardImage" : "recipeImage"} />
        ) : <div className="recipeCardPlaceholder" aria-hidden="true"><span>Mit Liebe gekocht</span></div>}
        <div className="recipeCardContent">
          <div className="recipeCardTopline">
            <span className="recipeCategory">{categoryLabel(category || "Recipe")}</span>
            {recipe.rating != null && <span className="recipeRating"><span aria-hidden="true">★ </span>{recipe.rating}/10</span>}
          </div>
          <h2>{recipe.title}</h2>
          <div className="recipeCardFooter">
            <span>{recipe.total_time != null ? `${recipe.total_time} min` : "Keine Zeitangabe"}</span>
            <span aria-hidden="true">Rezept ansehen →</span>
          </div>
        </div>
      </Link>
    </article>
  );
}

