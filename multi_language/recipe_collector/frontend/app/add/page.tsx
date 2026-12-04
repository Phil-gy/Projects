"use client";

import Link from "next/link";
import Navigation from "@/components/Navigation";
import InstructionDetailsEditor from "@/components/InstructionDetailsEditor";
import { useEffect, useRef, useState } from "react";
import {
  AuthSessionExpiredError,
  RecipeDraft,
  scrapeRecipe,
  importRecipeHtml,
  importRecipeText,
  saveRecipe,
} from "@/lib/api";
import { isLoggedIn } from "@/lib/auth";

const emptyRecipe: RecipeDraft = {
  title: "",
  source_url: "",
  image_url: "",
  image_options: [],
  converted_ingredients: [],
  unit_warnings: [],
  servings: "",
  total_time: null,
  ingredients: [],
  instructions: [],
  category: "",
  notes: "",
};

function isInstagramRecipe(recipe: RecipeDraft): boolean {
  return (
    recipe.category?.toLowerCase() === "instagram" ||
    recipe.source_url.toLowerCase().includes("instagram.com")
  );
}

function hasUnitSuggestions(recipe: RecipeDraft): boolean {
  const convertedIngredients = recipe.converted_ingredients ?? [];
  const unitWarnings = recipe.unit_warnings ?? [];
  const hasChangedIngredient = convertedIngredients.some(
    (ingredient, index) => ingredient !== recipe.ingredients[index],
  );

  return hasChangedIngredient || unitWarnings.length > 0;
}

export default function AddRecipePage() {
  const [draftReady, setDraftReady] = useState(false);
  const [draftNotice, setDraftNotice] = useState("");
  const [allowed, setAllowed] = useState(false);
  const [url, setUrl] = useState("");
  const [draft, setDraft] = useState<RecipeDraft | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [importError, setImportError] = useState("");
  const [htmlFile, setHtmlFile] = useState<File | null>(null);
  const [recipeText, setRecipeText] = useState("");
  const [revealDraft, setRevealDraft] = useState(false);
  const draftSection = useRef<HTMLDivElement>(null);
  const titleField = useRef<HTMLInputElement>(null);

  function openDraft(value: RecipeDraft) {
    setDraft(value);
    setRevealDraft(true);
  }

  useEffect(() => {
    if (!revealDraft || !draft || !allowed) return;
    draftSection.current?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      block: "start",
    });
    titleField.current?.focus({ preventScroll: true });
    setRevealDraft(false);
  }, [revealDraft, draft, allowed]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("recipe-add-draft");
      if (saved) { const data = JSON.parse(saved); setDraft(data.draft); setUrl(data.url || ""); setRecipeText(data.recipeText || ""); setDraftNotice("Your last draft has been restored."); }
    } catch { setDraftNotice("Could not read the saved draft."); }
    setDraftReady(true);
  }, []);
  useEffect(() => {
    if (!draftReady) return;
    try { localStorage.setItem("recipe-add-draft", JSON.stringify({ draft, url, recipeText })); }
    catch { setDraftNotice("Could not save your draft on this device."); }
  }, [draftReady, draft, url, recipeText]);

  function redirectToLogin(nextPath?: string) {
    const fallbackPath =
      typeof window === "undefined"
        ? "/add"
        : `${window.location.pathname}${window.location.search}`;

    window.location.href = `/login?next=${encodeURIComponent(
      nextPath ?? fallbackPath,
    )}`;
  }

  function handleAuthError(error: unknown, retryUrl?: string): boolean {
    if (!(error instanceof AuthSessionExpiredError)) {
      return false;
    }

    alert("Your admin login has expired. Please log in again.");

    const nextPath = retryUrl
      ? `/add?url=${encodeURIComponent(retryUrl)}`
      : undefined;

    redirectToLogin(nextPath);
    return true;
  }

  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const recipeUrl = searchParams.get("url");

    if (recipeUrl) {
      setUrl(recipeUrl);
    }

    if (!isLoggedIn()) {
      redirectToLogin();
      return;
    }

    setAllowed(true);
  }, []);

  if (!allowed) {
    return (
      <main className="appPage">
        <p>Redirecting to login...</p>
      </main>
    );
  }

  async function handleScrape() {
    if (!url.trim()) {
      alert("Please enter a recipe URL.");
      return;
    }

    try {
      setImportError("");
      setLoading(true);
      const scrapedRecipe = await scrapeRecipe(url.trim());
      openDraft(scrapedRecipe);
    } catch (error) {
      console.error(error);

      if (handleAuthError(error, url.trim())) {
        return;
      }

      setImportError(
        error instanceof Error
          ? error.message
          : "Recipe could not be scraped."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleHtmlImport() {
    if (!htmlFile || loading) return;
    try {
      const source = new URL(url.trim());
      if (!["http:", "https:"].includes(source.protocol)) throw new Error();
    } catch {
      setImportError("Enter the original recipe URL above before importing a saved page.");
      return;
    }
    if (htmlFile.size === 0 || htmlFile.size > 5 * 1024 * 1024) {
      setImportError("Please select a nonempty HTML file no larger than 5 MB.");
      return;
    }
    setLoading(true);
    setImportError("");
    try {
      openDraft(await importRecipeHtml(url.trim(), htmlFile));
    } catch (error) {
      if (handleAuthError(error, url.trim())) return;
      setImportError(error instanceof Error ? error.message : "Could not import this saved page.");
    } finally {
      setLoading(false);
    }
  }

  function handleManualRecipe() {
    openDraft({
      ...emptyRecipe,
      source_url: url.trim() || "Manual recipe",
    });
  }

  async function handleTextImport() {
    if (loading || !recipeText.trim()) return;
    setLoading(true);
    setImportError("");
    try {
      openDraft(await importRecipeText(url.trim(), recipeText));
    } catch (error) {
      if (handleAuthError(error, url.trim())) return;
      setImportError(error instanceof Error ? error.message : "Could not import the text.");
    } finally {
      setLoading(false);
    }
  }

  function updateDraftField(field: keyof RecipeDraft, value: string) {
    if (!draft) return;

    setDraft({
      ...draft,
      [field]: value,
    });
  }

  function chooseImageOption(imageUrl: string) {
    if (!draft) return;

    setDraft({
      ...draft,
      image_url: imageUrl,
    });
  }

  function applyConvertedIngredients() {
    if (!draft?.converted_ingredients?.length) return;

    setDraft({
      ...draft,
      ingredients: draft.converted_ingredients,
      converted_ingredients: [],
      unit_warnings: [],
    });
  }

  function dismissUnitSuggestions() {
    if (!draft) return;

    setDraft({
      ...draft,
      converted_ingredients: [],
      unit_warnings: [],
    });
  }

  function updateTotalTime(value: string) {
    if (!draft) return;

    setDraft({
      ...draft,
      total_time: value === "" ? null : Number(value),
    });
  }

  function updateIngredients(value: string) {
    if (!draft) return;

    setDraft({
      ...draft,
      ingredients: value
        .split("\n"),
      converted_ingredients: [],
      unit_warnings: [],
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

  async function handleSave() {
    if (!draft) return;
    const ingredients = draft.ingredients.map((item) => item.trim()).filter(Boolean);
    const instructions = draft.instructions.map((item) => item.trim()).filter(Boolean);

    if (!draft.title.trim()) {
      alert("Please enter a recipe title.");
      return;
    }

    if (ingredients.length === 0) {
      alert("Please enter at least one ingredient.");
      return;
    }

    if (instructions.length === 0) {
      alert("Please enter at least one instruction.");
      return;
    }

    try {
      setSaving(true);
      const savedRecipe = await saveRecipe({ ...draft, ingredients, instructions });
      alert("Recipe saved!");
      localStorage.removeItem("recipe-add-draft");
      window.location.href = `/recipes/${savedRecipe.id}`;
    } catch (error) {
      console.error(error);

      if (handleAuthError(error)) {
        return;
      }

      alert(error instanceof Error ? error.message : "Recipe could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="appPage">
      <Navigation />
      {draftNotice && <p role="status">{draftNotice}</p>}

      <section className="addRecipeLayout">
        <div className="addRecipeCard">
          <p className="eyebrow">Add recipe</p>
          <h1>Add a new recipe</h1>

          <p className="subtitle">
            Import a recipe using its link, or write your own.
          </p>

          <label htmlFor="import-recipe-url" className="formLabel">Recipe URL</label>
          <input
            id="import-recipe-url"
            type="url"
            inputMode="url"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://example.com/my-recipe"
            className="textInput"
          />

          <div className="recipeActionRow">
            <button
              onClick={handleScrape}
              disabled={loading || saving || !url.trim()}
              className="primaryButton"
            >
              {loading ? "Importing …" : "Import recipe"}
            </button>

            <button
              onClick={handleManualRecipe}
              disabled={loading || saving}
              className="secondaryButton"
              type="button"
            >
              Write recipe manually
            </button>
          </div>
          {importError && <p className="importError" role="alert">{importError}</p>}
          <details className="savedPageImport" open={importError ? true : undefined}>
            <summary>Import blocked? More ways to import</summary>
            <h3>On your phone: paste the recipe</h3>
            <p>Paste the title, ingredients and method here. Use Ingredients and Instructions headings, with one ingredient or step per line. Review the draft before saving.</p>
            <label htmlFor="pasted-recipe" className="formLabel">Recipe text</label>
            <textarea id="pasted-recipe" className="textArea" rows={8} maxLength={200000} value={recipeText} onChange={(event) => setRecipeText(event.target.value)} placeholder={"Recipe title\n\nIngredients\n200 g flour\n\nInstructions\nMix and bake."} />
            <button type="button" className="secondaryButton" disabled={!recipeText.trim() || !url.trim() || loading || saving} onClick={handleTextImport}>Create draft from text</button>
            <h3>On a computer: import a saved page</h3>
            <p>Open the recipe and wait until ingredients and steps appear. Save the page as HTML (Ctrl+S or Cmd+S), then upload it here. Keep the original URL above. PDFs and screenshots are not supported.</p>
            <label htmlFor="saved-recipe-page" className="formLabel">Saved recipe page</label>
            <input id="saved-recipe-page" type="file" accept=".html,.htm,text/html" disabled={loading || saving} onChange={(event) => setHtmlFile(event.target.files?.[0] ?? null)} />
            <button type="button" className="secondaryButton" disabled={!htmlFile || loading || saving || !url.trim()} onClick={handleHtmlImport}>{loading ? "Importing …" : "Import saved page"}</button>
          </details>
        </div>

        {draft && (
          <div className="addRecipeCard recipeDraftForm" ref={draftSection}>
            <p className="eyebrow">
              {draft.source_url === "Manual recipe"
                ? "Manual recipe"
                : "Review recipe"}
            </p>

            <h2>Recipe details</h2>

            <label className="formLabel" htmlFor="recipe-draft-title">Title</label>
            <input
              id="recipe-draft-title"
              ref={titleField}
              value={draft.title}
              onChange={(event) =>
                updateDraftField("title", event.target.value)
              }
              placeholder="Recipe title"
              className="textInput"
            />

            <label className="formLabel">Image URL</label>
            <input
              value={draft.image_url ?? ""}
              onChange={(event) =>
                updateDraftField("image_url", event.target.value)
              }
              placeholder="https://example.com/image.jpg"
              className="textInput"
            />

            {draft.image_url && (
              <img
                src={draft.image_url}
                alt={draft.title || "Recipe preview"}
                className={
                  isInstagramRecipe(draft)
                    ? "manualRecipePreviewImage instagramRecipeImage"
                    : "manualRecipePreviewImage"
                }
              />
            )}

            {draft.image_options && draft.image_options.length > 1 && (
              <div className="scrapedImageOptions">
                {draft.image_options.map((imageUrl) => (
                  <button
                    key={imageUrl}
                    type="button"
                    onClick={() => chooseImageOption(imageUrl)}
                    className={
                      imageUrl === draft.image_url
                        ? "scrapedImageOption scrapedImageOptionActive"
                        : "scrapedImageOption"
                    }
                    aria-label="Use this image"
                  >
                    <img src={imageUrl} alt="" />
                  </button>
                ))}
              </div>
            )}

            <div className="twoColumnForm">
              <div>
                <label className="formLabel">Category</label>
                <input
                  value={draft.category ?? ""}
                  onChange={(event) =>
                    updateDraftField("category", event.target.value)
                  }
                  placeholder="Dinner, Pasta, Dessert…"
                  className="textInput"
                />
              </div>

              <div>
                <label className="formLabel">Portions</label>
                <input
                  value={draft.servings ?? ""}
                  onChange={(event) =>
                    updateDraftField("servings", event.target.value)
                  }
                  placeholder="2 servings"
                  className="textInput"
                />
              </div>
            </div>

            <label className="formLabel">Total time in minutes</label>
            <input
              type="number"
              value={draft.total_time ?? ""}
              onChange={(event) => updateTotalTime(event.target.value)}
              placeholder="45"
              className="textInput"
            />

            <label className="formLabel">Ingredients</label>
            <textarea
              value={draft.ingredients.join("\n")}
              onChange={(event) => updateIngredients(event.target.value)}
              placeholder={"1 onion\n2 cloves garlic\n200g pasta"}
              rows={10}
              className="textArea"
            />

            {hasUnitSuggestions(draft) && (
              <section className="unitSuggestionBox">
                <div className="unitSuggestionHeader">
                  <div>
                    <p className="unitSuggestionLabel">US units detected</p>
                    <h3>Conversion suggestion</h3>
                  </div>

                  <div className="unitSuggestionActions">
                    {draft.converted_ingredients &&
                      draft.converted_ingredients.length > 0 && (
                        <button
                          type="button"
                          onClick={applyConvertedIngredients}
                          className="secondaryButton"
                        >
                          Use suggestion
                        </button>
                      )}

                    <button
                      type="button"
                      onClick={dismissUnitSuggestions}
                      className="secondaryButton"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>

                {draft.unit_warnings && draft.unit_warnings.length > 0 && (
                  <ul className="unitWarningList">
                    {draft.unit_warnings.map((warning, index) => (
                      <li key={index}>{warning}</li>
                    ))}
                  </ul>
                )}

                {draft.converted_ingredients &&
                  draft.converted_ingredients.length > 0 && (
                    <ul className="convertedIngredientList">
                      {draft.converted_ingredients.map((ingredient, index) => (
                        <li key={index}>{ingredient}</li>
                      ))}
                    </ul>
                  )}
              </section>
            )}

            <label className="formLabel">Instructions</label>
            <textarea
              value={draft.instructions.join("\n")}
              onChange={(event) => updateInstructions(event.target.value)}
              placeholder={
                "Cut the vegetables.\nHeat oil in a pan.\nCook everything together."
              }
              rows={12}
              className="textArea"
            />

            <InstructionDetailsEditor instructions={draft.instructions} details={draft.instruction_details} onChange={(instruction_details) => setDraft({ ...draft, instruction_details })} />
            <label className="formLabel">Notes</label>
            <textarea
              value={draft.notes ?? ""}
              onChange={(event) =>
                updateDraftField("notes", event.target.value)
              }
              placeholder="Optional notes…"
              rows={5}
              className="textArea"
            />

            <div className="recipeActionRow">
              <button
                onClick={handleSave}
                disabled={saving}
                className="saveButtonInline"
              >
                {saving ? "Save …" : "Save recipe"}
              </button>

              <button
                onClick={() => setDraft(null)}
                className="secondaryButton"
                type="button"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
