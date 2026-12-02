"use client";

import Link from "next/link";
import Navigation from "@/components/Navigation";
import { useEffect, useState } from "react";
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

  useEffect(() => {
    try {
      const saved = localStorage.getItem("recipe-add-draft");
      if (saved) { const data = JSON.parse(saved); setDraft(data.draft); setUrl(data.url || ""); setRecipeText(data.recipeText || ""); setDraftNotice("Dein letzter Entwurf wurde wiederhergestellt."); }
    } catch { setDraftNotice("Der gespeicherte Entwurf konnte nicht gelesen werden."); }
    setDraftReady(true);
  }, []);
  useEffect(() => {
    if (!draftReady) return;
    try { localStorage.setItem("recipe-add-draft", JSON.stringify({ draft, url, recipeText })); }
    catch { setDraftNotice("Der Entwurf konnte auf diesem Gerät nicht gespeichert werden."); }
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
      setDraft(scrapedRecipe);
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
      setDraft(await importRecipeHtml(url.trim(), htmlFile));
    } catch (error) {
      if (handleAuthError(error, url.trim())) return;
      setImportError(error instanceof Error ? error.message : "Could not import this saved page.");
    } finally {
      setLoading(false);
    }
  }

  function handleManualRecipe() {
    setDraft({
      ...emptyRecipe,
      source_url: url.trim() || "Manual recipe",
    });
  }

  async function handleTextImport() {
    if (loading || !recipeText.trim()) return;
    setLoading(true);
    setImportError("");
    try {
      setDraft(await importRecipeText(url.trim(), recipeText));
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
          <p className="eyebrow">Rezept hinzufügen</p>
          <h1>Neues Rezept hinzufügen</h1>

          <p className="subtitle">
            Importiere ein Rezept über seinen Link oder schreibe dein eigenes Rezept auf.
          </p>

          <label htmlFor="import-recipe-url" className="formLabel">Rezept-Link</label>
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
              {loading ? "Importieren …" : "Rezept importieren"}
            </button>

            <button
              onClick={handleManualRecipe}
              disabled={loading || saving}
              className="secondaryButton"
              type="button"
            >
              Rezept selbst schreiben
            </button>
          </div>
          {importError && <p className="importError" role="alert">{importError}</p>}
          <details className="savedPageImport" open={importError ? true : undefined}>
            <summary>Import blockiert? Weitere Möglichkeiten</summary>
            <h3>Am Handy: Rezepttext einfügen</h3>
            <p>Kopiere Titel, Zutaten und Zubereitung hier hinein. Nutze die Überschriften Zutaten und Zubereitung und schreibe jede Zutat und jeden Schritt in eine eigene Zeile. Prüfe den Entwurf vor dem Speichern.</p>
            <label htmlFor="pasted-recipe" className="formLabel">Rezepttext</label>
            <textarea id="pasted-recipe" className="textArea" rows={8} maxLength={200000} value={recipeText} onChange={(event) => setRecipeText(event.target.value)} placeholder={"Recipe title\n\nIngredients\n200 g flour\n\nInstructions\nMix and bake."} />
            <button type="button" className="secondaryButton" disabled={!recipeText.trim() || !url.trim() || loading || saving} onClick={handleTextImport}>Entwurf aus Text erstellen</button>
            <h3>Am Computer: gespeicherte Webseite importieren</h3>
            <p>Öffne das Rezept und warte, bis Zutaten und Schritte sichtbar sind. Speichere die Seite als HTML (Strg+S oder Cmd+S) und lade sie hier hoch. Lass den Original-Link oben stehen. PDFs und Screenshots werden nicht unterstützt.</p>
            <label htmlFor="saved-recipe-page" className="formLabel">Gespeicherte Rezeptseite</label>
            <input id="saved-recipe-page" type="file" accept=".html,.htm,text/html" disabled={loading || saving} onChange={(event) => setHtmlFile(event.target.files?.[0] ?? null)} />
            <button type="button" className="secondaryButton" disabled={!htmlFile || loading || saving || !url.trim()} onClick={handleHtmlImport}>{loading ? "Importieren …" : "Gespeicherte Seite importieren"}</button>
          </details>
        </div>

        {draft && (
          <div className="addRecipeCard">
            <p className="eyebrow">
              {draft.source_url === "Manual recipe"
                ? "Eigenes Rezept"
                : "Rezept prüfen"}
            </p>

            <h2>Rezeptdetails</h2>

            <label className="formLabel">Titel</label>
            <input
              value={draft.title}
              onChange={(event) =>
                updateDraftField("title", event.target.value)
              }
              placeholder="Recipe title"
              className="textInput"
            />

            <label className="formLabel">Bild-Link</label>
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
                alt={draft.title || "Rezeptvorschau"}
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
                    aria-label="Dieses Bild verwenden"
                  >
                    <img src={imageUrl} alt="" />
                  </button>
                ))}
              </div>
            )}

            <div className="twoColumnForm">
              <div>
                <label className="formLabel">Kategorie</label>
                <input
                  value={draft.category ?? ""}
                  onChange={(event) =>
                    updateDraftField("category", event.target.value)
                  }
                  placeholder="Hauptgericht, Pasta, Dessert …"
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
                  placeholder="2 Portionen"
                  className="textInput"
                />
              </div>
            </div>

            <label className="formLabel">Gesamtzeit in Minuten</label>
            <input
              type="number"
              value={draft.total_time ?? ""}
              onChange={(event) => updateTotalTime(event.target.value)}
              placeholder="45"
              className="textInput"
            />

            <label className="formLabel">Zutaten</label>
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
                    <p className="unitSuggestionLabel">US-Einheiten erkannt</p>
                    <h3>Umrechnungsvorschlag</h3>
                  </div>

                  <div className="unitSuggestionActions">
                    {draft.converted_ingredients &&
                      draft.converted_ingredients.length > 0 && (
                        <button
                          type="button"
                          onClick={applyConvertedIngredients}
                          className="secondaryButton"
                        >
                          Vorschlag übernehmen
                        </button>
                      )}

                    <button
                      type="button"
                      onClick={dismissUnitSuggestions}
                      className="secondaryButton"
                    >
                      Schließen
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

            <label className="formLabel">Zubereitung</label>
            <textarea
              value={draft.instructions.join("\n")}
              onChange={(event) => updateInstructions(event.target.value)}
              placeholder={
                "Cut the vegetables.\nHeat oil in a pan.\nCook everything together."
              }
              rows={12}
              className="textArea"
            />

            <label className="formLabel">Notizen</label>
            <textarea
              value={draft.notes ?? ""}
              onChange={(event) =>
                updateDraftField("notes", event.target.value)
              }
              placeholder="Optionale Notizen …"
              rows={5}
              className="textArea"
            />

            <div className="recipeActionRow">
              <button
                onClick={handleSave}
                disabled={saving}
                className="saveButtonInline"
              >
                {saving ? "Speichern …" : "Rezept speichern"}
              </button>

              <button
                onClick={() => setDraft(null)}
                className="secondaryButton"
                type="button"
              >
                Abbrechen
              </button>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
