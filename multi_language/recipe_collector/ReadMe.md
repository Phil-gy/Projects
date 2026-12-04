# Rabeas Rezepte

Eine private Rezeptsammlung für Rabea und Philipp: Rezepte importieren, gemeinsam einkaufen und unterwegs kochen.

[Webseite](https://www.rabeasrezepte.de) · [Deployment und Betrieb](DEPLOYMENT.md)

- **Rezepte sammeln:** URL-Import mit automatischem Chromium-Fallback, gespeicherte HTML-Seiten, eingefügter Rezepttext und manuelle Eingabe. Importentwürfe lassen sich prüfen und bearbeiten. Bestehende Quell-URLs werden erkannt.
- **Kochen:** Portionsrechner, Zutaten-Checkliste und Kochmodus mit gespeichertem Fortschritt und optionaler Bildschirmsperren-Verhinderung. Favoriten, Zeitfilter, zuletzt gekochte Gerichte und persönliche Notizen.
- **Einkaufen:** Gewünschte Rezeptzutaten mit angepassten Mengen übernehmen; gemeinsame Liste mit Illustrationen und Ein-Tipp-Abhaken. Dauerhafte Offline-Warteschlange und idempotente Synchronisierung.
- **Mobile Oberfläche:** Englische Bedienung, große Touchflächen und untere Navigation. Produktillustrationen sind lokal gespeicherte Twemoji-Grafiken mit Attribution, keine KI-Bilder.
- **Anmeldung:** HttpOnly-Cookie, serverseitig widerrufbare Sitzungen, optionale 30-Tage-Anmeldung, Origin-Prüfung und persistente Anmelderatenbegrenzung. Öffentliches Lesen der Rezepte; geschützte Schreibzugriffe und Einkaufsliste.
- **Datensicherung:** JSON-Export und transaktionale Wiederherstellung in eine leere Datenbank. Bilddateien separat sichern.

## Technik

Next.js 16 / React / TypeScript als Frontend, FastAPI / SQLModel als Backend, PostgreSQL in Produktion und Cloudinary für hochgeladene Rezeptbilder. Der Next.js-Server vermittelt authentifizierte API-Aufrufe, damit Browser keine lesbaren Sitzungs-Tokens speichern müssen. Backend-Importe beschränken Größe, Laufzeit, Redirects und erreichbare öffentliche Adressen.

Die Einkaufsliste wird zwischen Geräten synchronisiert. Favoriten, Notizen, Entwürfe und Kochfortschritt bleiben im jeweiligen Browser. Mengen werden nur für passende Produktnamen und kompatible Einheiten addiert; Bild-Aliasse allein führen nie zum Zusammenlegen verschiedener Lebensmittel.

## Lokal starten und prüfen

**Windows:** Node.js 22 LTS und Python 3.12 oder neuer installieren, danach `start-dev.bat` im Projektordner doppelklicken. Der Starter erkennt `.venv`/`venv`, erstellt bei Bedarf `backend/.venv`, installiert fehlende Abhängigkeiten und öffnet die Seite erst, wenn Frontend und Backend antworten. Beim ersten Start ist eine Internetverbindung für pip/npm nötig.

Die lokale Seite läuft unter **http://127.0.0.1:3000**, die API-Dokumentation unter **http://127.0.0.1:8000/docs**. Das Terminal offen lassen; mit **Strg+C** werden beide Server beendet. Änderungen laden automatisch nach. Fehler stehen in `logs/backend-error.log` und `logs/frontend-error.log`.

Fehlt `backend/.env`, erzeugt der Starter zufällige lokale Zugangsdaten. Das Login-Passwort steht dort unter `ADMIN_PASSWORD`. Vorhandene Zugangsdaten werden nicht überschrieben; sie müssen die Sicherheitsanforderungen erfüllen. Keine echten `.env`-Dateien committen. Der Starter erzwingt die lokale SQLite-Datei `backend/recipes.db` und die lokale API; die Railway-Datenbank wird nicht verwendet. Eine neue lokale Datenbank ist zunächst leer. Browser-Import ist in einer neu erzeugten Konfiguration deaktiviert, bis Chromium separat installiert wurde.

Nur Voraussetzungen prüfen, ohne Dateien zu ändern oder Server zu starten:

```powershell
.\start-dev.bat -CheckOnly
# Bei mehreren installierten Versionen:
.\start-dev.bat -NodePath "C:\Program Files\nodejs\node.exe" -PythonPath "C:\path\to\python.exe"
```

Falls der Starter Node 18 meldet, auf Node 22 aktualisieren und das Terminal neu öffnen. Für den manuellen Start: Python mindestens 3.12 und Node 22 verwenden, Umgebungsbeispiele kopieren und eigene sichere Werte setzen.

```bash
cd backend
python -m pip install -r requirements-dev.txt
python -m unittest discover -s tests -v
uvicorn app.main:app --reload
```

In einem zweiten Terminal:

```bash
cd frontend
npm ci
npm run dev
# Tests, Typprüfung und Produktionsbuild:
npm run build
```

`API_BASE_URL` zeigt auf das Backend. Die genaue Railway-Konfiguration, Backup-Befehle, Grenzen der Offline-Nutzung und Aktivierung des vorbereiteten GitHub-Workflows stehen in [DEPLOYMENT.md](DEPLOYMENT.md).

Für den zusätzlichen Browserimport Chromium installieren (`python -m playwright install chromium`) oder den neuen Backend-Dockerfile verwenden. Details und Hosting-Anforderungen stehen in [DEPLOYMENT.md](DEPLOYMENT.md).


### Shopping departments and ingredient matching

The interface remains English. Shopping items keep their entered names and are grouped into Fruit & vegetables, Chilled & fresh, Pantry, Drinks, Household and Other. Unknown products remain visible in Other.

On Recipes, **Cook with what you have** accepts comma- or newline-separated German and English product names. Results show matched and missing products, ranked by coverage. It compares ingredient identity, not available quantities; milk and oat milk remain distinct. Ambiguous recipe lines are shown for review.

Recipe responses include derived `structured_ingredients` (amount, unit, product, preparation, original and confidence). Stored recipe ingredient text is preserved. The shopping transfer preview allows corrections and scales the amount to the selected portions. Uncertain or edited products require an explicit opt-in before merging. Incompatible units remain separate even after confirmation. Original lines and preparation notes remain stored with the shopping items. Shopping tiles are tap-to-complete controls; there is no product editor. Preview edits and selections survive a login round trip on the same device.

Shopping sync serializes writes and saves each change together with its operation acknowledgement in one transaction. Retrying an acknowledged operation does not apply its quantities twice. Startup migrations add shopping provenance/review columns without rewriting recipes or removing existing list entries. Deploy the backend before the frontend so the new matching endpoint and metadata are available.


### Appearance and import troubleshooting

The sun/moon control in the top navigation switches between Light and Dark mode. Light remains the default and retains the original palette. The selection is stored on the current device and applied before page content appears. Recipe photos and grocery illustrations retain their original colours.

URL recipe imports now try the bounded, browser-compatible HTTP transport first: HTTP 200 can still be a login/challenge page, so selecting this transport only after HTTP 403 misses those cases. The standard HTTP path remains available if the optional transport is missing or fails. Install the updated backend requirements (`curl_cffi` is included). DNS pinning, certificate checks, public-only destinations, per-redirect validation, response limits and the Chromium sandbox remain enabled. HTTP 401 and 429 stop further attempts.

Instagram post and reel links are normalized for downloading, including links containing an account name or share parameters. Normal HTML, the captioned embed and the browser fallback are tried; partial captions no longer end the search prematurely. Caption extraction supports embedded JSON and German social metadata, and saved Instagram HTML uses the same parser. The importer reads public captions; it does not transcribe videos or sign into Instagram.

Use the updated backend Dockerfile on Railway so Chromium and its native dependencies are installed. Browser errors now distinguish a missing installation, an unsupported sandbox and a page load/extraction failure. A successful visit in your own browser does not guarantee that the same site accepts the Railway server IP. Test the supplied Instagram reel and Chefkoch recipe after deploying the backend; local parser tests cannot establish production IP access.


Browser imports permit small JSON/form data requests over HTTPS to the original page origin, so public GraphQL caption loads and cookie choices can work. Cross-origin POST, uploads, media, downloads, private-network destinations and non-web protocols remain blocked. On Instagram the worker chooses the normal decline-optional-cookies button when present; it never signs in or solves a challenge. The browser has one shared time budget.

Import failures now log `RECIPE_IMPORT_FAILED` with a reference, failure type and reason, and the same reference is shown in the form. Instagram failures summarize which of the page, embed and browser stages failed. A Uvicorn `POST /recipes/scrape ... 400` line alone does not identify the cause; use the corresponding failure line or form message. Validation logs include field names only, not imported text or credentials.


Instagram now tries Meta's official public oEmbed endpoint before loading the post HTML. An embed is accepted only when actual recipe text is present; video-only embed shells are rejected. This path does not start Chromium, require an Instagram login, or disable the backend browser sandbox. It still depends on Meta returning a usable public caption. See DEPLOYMENT.md for the Railway sandbox failure and deployment checks.


REWE imports require an individual `/rezepte/<dish>/` URL. `/rezeptsammlung/...` and the recipe index are rejected before downloading or launching Chromium, with an English explanation to choose a dish first. A collection is not imported as a random recommended recipe, including through saved HTML.


### Grocery artwork and flexible recipe wording

The catalogue contains 110 products, including cold cuts (`Aufschnitt`), baking ingredients, nuts, spices, canned products, herbs and household supplies. All artwork remains local, licensed Twemoji SVGs; related products can share a pictogram. Category headings and catalogue names remain English.

Artwork/department recognition handles German/English aliases, umlaut spellings, recipe quantities, packages, egg sizes, flour types and preparation notes. Longer specific phrases take priority (paprika powder versus fresh peppers); a single unambiguous spelling error can be recognized. Alternatives or multiple products remain unclassified rather than guessing. This matching is only visual: entered names, quantities and backend product identities are preserved, and no new automatic ingredient merging is introduced.

Existing shopping entries are recognized from their current names when displayed, even if they were saved with the generic basket icon. There is no need to recreate those entries or migrate the database; deploy the updated frontend and assets.


### Shopping quantity merging

Recipe transfers add compatible quantities including fractions (`½ TL`, `1/3 TL`), mixed numbers, decimal commas, grams/kilograms, litres/millilitres, counts and equivalent package spellings (`Pck.`, `Packung`, `packet`). Package sizes and weight/volume conversions are never guessed. Simple preparation notes such as `Butter (kalt)` are recognized without changing existing list labels. Repeated sync retries do not add the amount twice.

Exact translations and spellings such as `Mehl Typ 405` / `Mehl Type405` match. Different flour types, unspecified flour versus a particular grain/type, ground versus whole almonds, milk versus oat milk, and incompatible or unknown units remain separate. For an intentional substitution, edit the product name in the recipe transfer preview and explicitly allow merging. Uncertain ingredients still require review; illustration matches are never enough to merge foods.


### Ingredients for each cooking step

URL and saved-HTML imports retain explicit ingredients supplied for individual steps: JSON-LD `HowToStep.supply` / `recipeIngredient` and ingredient lists inside individual instruction blocks (including eat.de-style lists). Step quantities are not inferred from the global ingredient list. Ambiguous steps and sources without explicit information keep the ordinary instruction text.

Optional `instruction_details` are stored alongside `instructions`; startup migration adds the column with an empty default. Old recipes/backups remain compatible. Metadata survives saving, unrelated edits and backup/restore. When instruction text changes, unmatched metadata is discarded rather than attached to the wrong step. The optional **Ingredients per step** editor lets users review/correct titles and amounts.

The recipe view and cooking mode show **For this step** cards with local product icons. Their amounts follow the portion calculator; numbers embedded in instruction prose stay original. The interface stays English and source labels keep their original language.

For saved recipes, logged-in users can choose **Refresh step ingredients** near **Open original**. This only imports metadata for matching saved instructions. It preserves recipe text and unannotated steps' existing metadata. No matching ingredients produces a message without overwriting existing step data. Deploy the backend before the frontend.
