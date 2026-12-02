"use client";

import { categoryLabel, recipeCategory, isInstagramSource } from "@/lib/recipe-browse.mjs";
import { parseRating } from "@/lib/amounts.mjs";
import { isLoggedIn } from "@/lib/auth";
import Link from "next/link";
import Navigation from "@/components/Navigation";
import { useEffect, useState } from "react";
import CookingMode from "@/components/CookingMode";
import RecipePersonal from "@/components/RecipePersonal";
import PortionCalculator from "@/components/PortionCalculator";
import { useParams } from "next/navigation";
import {
  Recipe,
  RecipeDraft,
  RecipeImage,
  deleteRecipe,
  deleteRecipeImage,
  getRecipe,
  getRecipeImages,
  setRecipeCoverImage,
  updateRecipe,
  uploadRecipeImage,
} from "@/lib/api";

function isInstagramRecipe(recipe: Recipe): boolean {
  return isInstagramSource(recipe.source_url);
}

export default function RecipeDetailPage() {
  const params = useParams();
  const id = params.id as string;

  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [draft, setDraft] = useState<RecipeDraft | null>(null);
  const [ratingInput, setRatingInput] = useState("");
  const [images, setImages] = useState<RecipeImage[]>([]);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);

  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [editNotice, setEditNotice] = useState("");
  const [admin, setAdmin] = useState(false);

  useEffect(() => {
    setAdmin(isLoggedIn());

    async function loadRecipe() {
      try {
        const loadedRecipe = await getRecipe(id);

        setRecipe(loadedRecipe);
        setDraft({
          title: loadedRecipe.title,
          source_url: loadedRecipe.source_url,
          image_url: loadedRecipe.image_url,
          servings: loadedRecipe.servings,
          total_time: loadedRecipe.total_time,
          ingredients: loadedRecipe.ingredients,
          instructions: loadedRecipe.instructions,
          category: loadedRecipe.category,
          notes: loadedRecipe.notes,
          rating: loadedRecipe.rating,
        });

        setRatingInput(
        loadedRecipe.rating !== null && loadedRecipe.rating !== undefined
          ? String(loadedRecipe.rating).replace(".", ",")
          : ""
      );

        const loadedImages = await getRecipeImages(loadedRecipe.id);
        setImages(loadedImages);

        const coverIndex = loadedImages.findIndex((image) => image.is_cover);
        setSelectedImageIndex(coverIndex >= 0 ? coverIndex : 0);
      } catch (error) {
        console.error(error);
        alert("Recipe could not be loaded.");
      } finally {
        setLoading(false);
      }
    }

    if (id) {
      loadRecipe();
    }
  }, [id]);

  useEffect(() => {
    if (!isEditing || !draft) return;
    try { localStorage.setItem(`recipe-edit-draft-${id}`, JSON.stringify({ draft, ratingInput })); }
    catch { setEditNotice("Der Entwurf konnte auf diesem Gerät nicht gespeichert werden."); }
  }, [id, isEditing, draft, ratingInput]);

  const selectedImage = images[selectedImageIndex];

  function showPreviousImage() {
    if (images.length === 0) return;

    setSelectedImageIndex((currentIndex) =>
      currentIndex === 0 ? images.length - 1 : currentIndex - 1
    );
  }

  function showNextImage() {
    if (images.length === 0) return;

    setSelectedImageIndex((currentIndex) =>
      currentIndex === images.length - 1 ? 0 : currentIndex + 1
    );
  }

  async function handleImageUpload(event: React.ChangeEvent<HTMLInputElement>) {
    if (!recipe) return;

    const file = event.target.files?.[0];

    if (!file) return;

    try {
      setUploading(true);

      const uploadedImage = await uploadRecipeImage(recipe.id, file);
      const updatedImages = await getRecipeImages(recipe.id);

      setImages(updatedImages);

      const newImageIndex = updatedImages.findIndex(
        (image) => image.id === uploadedImage.id
      );

      if (newImageIndex >= 0) {
        setSelectedImageIndex(newImageIndex);
      }

      if (uploadedImage.is_cover) {
        setRecipe({
          ...recipe,
          image_url: uploadedImage.image_url,
        });
      }

      alert("Image uploaded!");
    } catch (error) {
      console.error(error);
      alert(
  error instanceof Error
    ? error.message
    : "Image could not be uploaded."
    );
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  }

  async function handleSetCoverImage() {
    if (!recipe || !selectedImage) return;

    try {
      const coverImage = await setRecipeCoverImage(recipe.id, selectedImage.id);
      const updatedImages = await getRecipeImages(recipe.id);

      setImages(updatedImages);
      setRecipe({
        ...recipe,
        image_url: coverImage.image_url,
      });

      const coverIndex = updatedImages.findIndex(
        (image) => image.id === coverImage.id
      );

      setSelectedImageIndex(coverIndex >= 0 ? coverIndex : 0);

      alert("Cover image updated!");
    } catch (error) {
      console.error(error);
      alert("Cover image could not be updated.");
    }
  }

  async function handleDeleteImage() {
    if (!recipe || !selectedImage) return;

    const confirmed = confirm("Do you really want to delete this image?");
    if (!confirmed) return;

    try {
      await deleteRecipeImage(recipe.id, selectedImage.id);

      const updatedImages = await getRecipeImages(recipe.id);
      setImages(updatedImages);
      setSelectedImageIndex(0);

      const coverImage = updatedImages.find((image) => image.is_cover);

      setRecipe({ ...recipe, image_url: coverImage?.image_url ?? null });

      alert("Image deleted!");
    } catch (error) {
      console.error(error);
      alert("Image could not be deleted.");
    }
  }

  function updateDraftField(field: keyof RecipeDraft, value: string) {
    if (!draft) return;

    setDraft({
      ...draft,
      [field]: value,
    });
  }

  function updateIngredients(value: string) {
    if (!draft) return;

    setDraft({
      ...draft,
      ingredients: value
        .split("\n"),
    });
  }

  function updateInstructions(value: string) {
    if (!draft) return;

    setDraft({
      ...draft,
      instructions: value
        .split("\n"),
    });
  }

  const ratingError = ratingInput.trim() !== "" && parseRating(ratingInput) === null;

  function updateRating(value: string) {
    setRatingInput(value);
  }

  function beginEditing() {
    if (!recipe) return;
    setDraft({ ...recipe });
    setRatingInput(recipe.rating == null ? "" : String(recipe.rating).replace(".", ","));
    try {
      const saved = localStorage.getItem(`recipe-edit-draft-${id}`);
      if (saved) { const data = JSON.parse(saved); setDraft(data.draft); setRatingInput(data.ratingInput || ""); setEditNotice("Dein gespeicherter Bearbeitungsentwurf wurde wiederhergestellt."); }
    } catch { setEditNotice("Der gespeicherte Entwurf konnte nicht gelesen werden."); }
    setIsEditing(true);
  }

  async function handleSave() {
    if (!recipe || !draft || ratingError) return;
    const ingredients = draft.ingredients.map((item) => item.trim()).filter(Boolean);
    const instructions = draft.instructions.map((item) => item.trim()).filter(Boolean);
    if (!draft.title.trim() || !ingredients.length || !instructions.length) {
      alert("Please enter a title, ingredients and instructions.");
      return;
    }

    try {
      setSaving(true);
      const updatedRecipe = await updateRecipe(recipe.id, { ...draft, ingredients, instructions, rating: parseRating(ratingInput) });
      localStorage.removeItem(`recipe-edit-draft-${id}`);
      setRecipe(updatedRecipe);
      setIsEditing(false);
      alert("Recipe updated!");
    } catch (error) {
      console.error(error);
      alert(error instanceof Error ? error.message : "Recipe could not be updated.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!recipe) return;

    const confirmed = confirm("Do you really want to delete this recipe?");
    if (!confirmed) return;

    try {
      await deleteRecipe(recipe.id);
      window.location.href = "/recipes";
    } catch (error) {
      console.error(error);
      alert("Recipe could not be deleted.");
    }
  }

  if (loading) {
    return (
      <main className="appPage">
        <p>Loading recipe...</p>
      </main>
    );
  }

  if (!recipe || !draft) {
    return (
      <main className="appPage">
        <h1>Recipe not found</h1>
        <Link href="/recipes" className="primaryButton">
          Back to recipes
        </Link>
      </main>
    );
  }

  return (
    <main className="appPage recipeDetailPage">
      <Navigation />
      {editNotice && <p role="status">{editNotice}</p>}

      <section className="recipeDetailLayout">
        <article className="recipeDetailCard">
          {!isEditing && <header className="recipeIntro">
            <Link href="/recipes" className="backToRecipes">← Alle Rezepte</Link>
            <h1>{recipe.title}</h1>
            <div className="recipeDetailMeta">
              {recipe.total_time != null && <span>{recipe.total_time} min</span>}
              {recipe.servings && <span>{recipe.servings}</span>}
              {recipeCategory(recipe.category) && <span>{categoryLabel(recipeCategory(recipe.category))}</span>}
              {recipe.rating != null && <span>★ {recipe.rating}/10</span>}
              {isInstagramRecipe(recipe) && <span>Von Instagram</span>}
            </div>
            <nav className="recipeJumpLinks" aria-label="Rezeptabschnitte"><a href="#ingredients">Zutaten ↓</a><a href="#instructions">Zubereitung ↓</a></nav>
          </header>}

          {!isEditing && (
            <section className="recipeImageGallery">
              {selectedImage ? (
                <>
                  <div className="recipeMainImageWrapper">
                    <img
                      src={selectedImage.image_url}
                      alt={recipe.title}
                      className={
                        isInstagramRecipe(recipe)
                          ? "recipeGalleryMainImage instagramRecipeImage"
                          : "recipeGalleryMainImage"
                      }
                    />

                    {images.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={showPreviousImage}
                          aria-label="Vorheriges Bild"
                          className="galleryArrow galleryArrowLeft"
                        >
                          ‹
                        </button>

                        <button
                          type="button"
                          onClick={showNextImage}
                          aria-label="Nächstes Bild"
                          className="galleryArrow galleryArrowRight"
                        >
                          ›
                        </button>
                      </>
                    )}
                  </div>

                  {images.length > 1 && (
                    <div className="recipeThumbnailRow">
                      {images.map((image, index) => (
                        <button
                          key={image.id}
                          type="button"
                          onClick={() => setSelectedImageIndex(index)}
                          aria-label={`Show image ${index + 1}`}
                          aria-pressed={index === selectedImageIndex}
                          className="recipeThumbnailButton"
                        >
                          <img
                            src={image.image_url}
                            alt={`${recipe.title} image ${index + 1}`}
                            className={
                              index === selectedImageIndex
                                ? "recipeThumbnail recipeThumbnailActive"
                                : "recipeThumbnail"
                            }
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </>
              ) : recipe.image_url ? (
                <img
                  src={recipe.image_url}
                  alt={recipe.title}
                  className={
                    isInstagramRecipe(recipe)
                      ? "recipeGalleryMainImage instagramRecipeImage"
                      : "recipeGalleryMainImage"
                  }
                />
              ) : (
                <div className="recipeImagePlaceholder">
                  <span>🥘</span>
                  <p>Noch keine Bilder</p>
                </div>
              )}

              {admin && (
                <div className="galleryAdminControls">
                  <label className="imageUploadLabel">
                    {uploading ? "Hochladen …" : "Bild hochladen"}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      disabled={uploading}
                      className="imageUploadInput"
                    />
                  </label>

                  {selectedImage && (
                    <>
                      <button
                        type="button"
                        onClick={handleSetCoverImage}
                        className="secondaryButton"
                      >
                        Als Titelbild
                      </button>

                      <button
                        type="button"
                        onClick={handleDeleteImage}
                        className="dangerButton"
                      >
                        Bild entfernen
                      </button>
                    </>
                  )}
                </div>
              )}
            </section>
          )}

          {!isEditing ? (
            <>
            <PortionCalculator
            key={recipe.id}
            recipeId={recipe.id}
            ingredients={recipe.ingredients}
            servings={recipe.servings}
              />
              <CookingMode id={recipe.id} instructions={recipe.instructions} />
              <RecipePersonal id={recipe.id} />

              {recipe.notes && (
                <section className="recipeDetailSection">
                  <h2>Notizen</h2>
                  <p>{recipe.notes}</p>
                </section>
              )}

              <div className="recipeActionRow">
                {admin && (
                  <button
                    onClick={beginEditing}
                    className="primaryButton"
                  >
                    Rezept bearbeiten
                  </button>
                )}

                {/^https?:\/\//i.test(recipe.source_url) && <a
                  href={recipe.source_url}
                  target="_blank"
                  rel="noreferrer"
                  className="secondaryButton"
                >
                  Original öffnen
                </a>}

                {admin && (
                  <button onClick={handleDelete} className="dangerButton">
                    Rezept löschen
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <p className="eyebrow">Rezept bearbeiten</p>
              <h1>Edit recipe</h1>

              <label className="formLabel">Titel</label>
              <input
                value={draft.title}
                onChange={(event) =>
                  updateDraftField("title", event.target.value)
                }
                className="textInput"
              />

              <div className="twoColumnForm">
                <div>
                  <label className="formLabel">Kategorie</label>
                  <input
                    value={draft.category ?? ""}
                    onChange={(event) =>
                      updateDraftField("category", event.target.value)
                    }
                    className="textInput"
                  />
                </div>

                <div>
                  <label className="formLabel">Portionen</label>
                  <input
                    value={draft.servings ?? ""}
                    onChange={(event) =>
                      updateDraftField("servings", event.target.value)
                    }
                    className="textInput"
                  />
                </div>
              </div>

              <label className="formLabel">Rating 1-10</label>
              <input
                type="text"
                inputMode="decimal"
                value={ratingInput}
                onChange={(event) => updateRating(event.target.value)}
                aria-invalid={ratingError}
                aria-describedby={ratingError ? "rating-error" : undefined}
                placeholder="9,5"
                className="textInput"
              />

              {ratingError && <p id="rating-error" role="alert">Please enter a rating between 1 and 10, or leave it empty.</p>}
              <label className="formLabel">Zutaten</label>
              <textarea
                value={draft.ingredients.join("\n")}
                onChange={(event) => updateIngredients(event.target.value)}
                rows={10}
                className="textArea"
              />

              <label className="formLabel">Zubereitung</label>
              <textarea
                value={draft.instructions.join("\n")}
                onChange={(event) => updateInstructions(event.target.value)}
                rows={14}
                className="textArea"
              />

              <label className="formLabel">Notizen</label>
              <textarea
                value={draft.notes ?? ""}
                onChange={(event) =>
                  updateDraftField("notes", event.target.value)
                }
                rows={5}
                className="textArea"
              />

              <div className="recipeActionRow">
                <button
                  onClick={handleSave}
                  disabled={saving || ratingError}
                  className="saveButtonInline"
                >
                  {saving ? "Speichern …" : "Save Changes"}
                </button>

                <button
                  onClick={() => { localStorage.removeItem(`recipe-edit-draft-${id}`); setIsEditing(false); setEditNotice(""); }}
                  className="secondaryButton"
                >
                  Abbrechen
                </button>
              </div>
            </>
          )}
        </article>
      </section>
    </main>
  );
}
