# Rabeas Rezepte

Eine private Rezeptsammlung für Rabea und Philipp: Rezepte importieren, gemeinsam einkaufen und unterwegs kochen.

[Webseite](https://www.rabeasrezepte.de) · [Deployment und Betrieb](DEPLOYMENT.md)

- **Rezepte sammeln:** URL-Import mit automatischem Chromium-Fallback, gespeicherte HTML-Seiten, eingefügter Rezepttext und manuelle Eingabe. Importentwürfe lassen sich prüfen und bearbeiten. Bestehende Quell-URLs werden erkannt.
- **Kochen:** Portionsrechner, Zutaten-Checkliste und Kochmodus mit gespeichertem Fortschritt und optionaler Bildschirmsperren-Verhinderung. Favoriten, Zeitfilter, zuletzt gekochte Gerichte und persönliche Notizen.
- **Einkaufen:** Gewünschte Rezeptzutaten mit angepassten Mengen übernehmen; gemeinsame Liste mit Illustrationen, Bearbeitung und Ein-Tipp-Abhaken. Dauerhafte Offline-Warteschlange und idempotente Synchronisierung.
- **Mobile Oberfläche:** Englische Bedienung, große Touchflächen und untere Navigation. Produktillustrationen sind lokal gespeicherte Twemoji-Grafiken mit Attribution, keine KI-Bilder.
- **Anmeldung:** HttpOnly-Cookie, serverseitig widerrufbare Sitzungen, optionale 30-Tage-Anmeldung, Origin-Prüfung und persistente Anmelderatenbegrenzung. Öffentliches Lesen der Rezepte; geschützte Schreibzugriffe und Einkaufsliste.
- **Datensicherung:** JSON-Export und transaktionale Wiederherstellung in eine leere Datenbank. Bilddateien separat sichern.

## Technik

Next.js 16 / React / TypeScript als Frontend, FastAPI / SQLModel als Backend, PostgreSQL in Produktion und Cloudinary für hochgeladene Rezeptbilder. Der Next.js-Server vermittelt authentifizierte API-Aufrufe, damit Browser keine lesbaren Sitzungs-Tokens speichern müssen. Backend-Importe beschränken Größe, Laufzeit, Redirects und erreichbare öffentliche Adressen.

Die Einkaufsliste wird zwischen Geräten synchronisiert. Favoriten, Notizen, Entwürfe und Kochfortschritt bleiben im jeweiligen Browser. Mengen werden nur für passende Produktnamen und kompatible Einheiten addiert; Bild-Aliasse allein führen nie zum Zusammenlegen verschiedener Lebensmittel.

## Lokal starten und prüfen

Python mindestens 3.11.5, empfohlen 3.13; Node 22. Umgebungsbeispiele kopieren und eigene sichere Werte setzen. Keine echten `.env`-Dateien committen.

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
