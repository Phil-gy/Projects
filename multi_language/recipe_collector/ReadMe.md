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

Recipe responses include derived `structured_ingredients` (amount, unit, product, preparation, original and confidence). Stored recipe ingredient text is preserved. The shopping transfer preview allows corrections and scales the amount to the selected portions. Uncertain or edited products require an explicit opt-in before merging. Incompatible units remain separate even after confirmation. Original lines and preparation notes are available in the shopping item editor. Preview edits and selections survive a login round trip on the same device.

Shopping sync serializes writes and saves each change together with its operation acknowledgement in one transaction. Retrying an acknowledged operation does not apply its quantities twice. Startup migrations add shopping provenance/review columns without rewriting recipes or removing existing list entries. Deploy the backend before the frontend so the new matching endpoint and metadata are available.
