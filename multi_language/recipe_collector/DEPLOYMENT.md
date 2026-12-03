# Deployment und Betrieb

## Vor dem Push

Die Änderung umfasst Backend **und** Frontend. Zuerst eine Datenbanksicherung erstellen, dann beide Railway-Dienste aus demselben Commit deployen (Backend zuerst). Bestehende JWT-Anmeldungen werden bewusst ungültig; danach einmal neu anmelden.

| Railway-Einstellung | Backend | Frontend |
| --- | --- | --- |
| Root Directory | `/multi_language/recipe_collector/backend` | `/multi_language/recipe_collector/frontend` |
| Runtime | Python 3.13 (mindestens 3.11.5) | Node 22 |
| Build | `backend/Dockerfile` verwenden (inklusive Chromium) | `npm ci && npm run build` |
| Start | `python -m app.start` | `npm run start -- --hostname 0.0.0.0 --port $PORT` |

Backend-Variablen: `DATABASE_URL` (persistentes PostgreSQL), `ADMIN_PASSWORD` (mindestens 12 Zeichen), `JWT_SECRET` (mindestens 32 zufällige Zeichen), die bestehenden `CLOUDINARY_*`-Zugangsdaten. Die Startprüfung bleibt aktiv. Keine schwachen Ersatzschlüssel verwenden. Ein Passwort- oder Secretwechsel macht bestehende Sitzungen ungültig.

Frontend: `API_BASE_URL` auf die Backend-URL setzen. Das ist eine **serverseitige** Variable. Die bestehende Variable `NEXT_PUBLIC_API_BASE_URL` funktioniert als Fallback weiter. Ohne eine dieser Variablen zeigt das Frontend auf localhost und erreicht Railway nicht. Es werden keine neuen externen Dienste benötigt.

Das Frontend verwendet `/api/backend/*` als Proxy. Anmeldedaten bleiben im HttpOnly-Cookie; in Produktion ist es immer Secure und SameSite=Lax. Schreibzugriffe prüfen den Origin gegen den tatsächlich angefragten Host, auch hinter einem Reverse Proxy. Keine Browser-Cookies zwischen Railway- und IONOS-Domains teilen. Backend-API-Aufrufe bleiben serverseitig authentifiziert. Ohne Häkchen gibt es ein Browser-Sitzungscookie mit höchstens 12 Stunden Serverlaufzeit; mit Häkchen 30 Tage. Abmelden widerruft die Sitzung in der Datenbank. Das Passwort wird nicht im Browser gespeichert.

Neue Tabellen werden automatisch angelegt. Vorhandene Rezepte/Einkaufsprodukte bleiben erhalten. Die Migrationen sind wiederholbar; vorhandene Duplikate werden nicht ungefragt gelöscht.

## Prüfen

```powershell
cd backend
python -m pip install -r requirements-dev.txt
python -m unittest discover -s tests -v
python -m pip_audit -r requirements.txt --no-deps --disable-pip
cd ../frontend
npm ci
npm audit --omit=dev
npm run build
```

`npm run build` führt über `prebuild` automatisch Tests und Typprüfung aus. Damit scheitert auch ein Railway-Frontend-Build bei fehlgeschlagenen Prüfungen.

Der GitHub-Workflow ist in `ci/recipe-checks.yml` vorbereitet. GitHub entdeckt Workflows nur im **Repository-Hauptverzeichnis**, das außerhalb dieses beschreibbaren Projektbereichs liegt. Einmal vom Projektordner aus ausführen:

```powershell
./ci/install-github-workflow.ps1
```

Danach auch `.github/workflows/recipe-checks.yml` im Projects-Repository prüfen und committen. Der Workflow testet Backend und Frontend und prüft beide Abhängigkeitslisten. In Railway zusätzlich „Wait for CI“ aktivieren, wenn das Deployment auf die GitHub-Prüfungen warten soll. Diese Kontoeinstellung wurde hier nicht verändert.

## Alltag und Offline-Verhalten

- Gemeinsame Einkaufsliste: serverseitig geschützt, Aktualisierung alle 15 Sekunden und bei Rückkehr zur Seite. Ein Produkt antippen zum Abhaken; Rückgängig oder erneut antippen stellt es wieder her. Produkte lassen sich bearbeiten und entfernen.
- Änderungen landen zuerst dauerhaft im Gerätespeicher und werden anschließend synchronisiert. Die Warteschlange bleibt nach Neuladen und Verbindungsfehlern erhalten. Eindeutige Operations-IDs verhindern doppelte Mengen bei Wiederholungen. Abmelden wartet auf ausstehende Änderungen.
- Der Service Worker speichert nur die Oberfläche und lokale Assets, niemals API-Antworten oder Anmelde-Endpunkte. Die Einkaufsliste muss nach dem Update mindestens einmal online geöffnet werden, damit Oberfläche und Skripte für einen Offline-Neustart vorhanden sind. Browser können lokalen Speicher bei Platzmangel löschen.
- Zutaten können mit den angepassten Portionen ausgewählt werden. Vorräte lassen sich abwählen. Gleiche Produkte mit kompatiblen Zahlen/Einheiten werden zusammengezählt; Varianten, unbekannte Mengen und verschiedene Einheiten bleiben getrennt. Bildzuordnungen sind keine Produktidentitäten: Hafermilch wird nicht zu Milch.
- Entwürfe, Favoriten, Kochnotizen, Portionen und Kochfortschritt bleiben auf dem jeweiligen Gerät. Diese persönlichen Daten werden nicht automatisch zwischen Handys synchronisiert. Die Einkaufsliste und Rezepte werden gemeinsam gespeichert.
- Der Kochmodus versucht, den Bildschirm wach zu halten. Der Browser kann das ablehnen; dann erscheint ein Hinweis. Zahlen in Zubereitungsschritten werden nicht automatisch skaliert.
- Produktillustrationen: bestehende Twemoji-SVGs, lokal mit CC-BY-4.0-Attribution. Keine KI-Bilder.

## Backups und Wiederherstellung

Unter `/settings` lässt sich ein JSON-Backup herunterladen: Rezepte, Bildverweise, Einkaufsliste und persönliche Daten dieses Geräts. Keine Passwörter oder Sitzungs-Tokens. Bilddateien selbst müssen separat bei Cloudinary beziehungsweise dem ursprünglichen Bildanbieter gesichert werden.

Für einen privaten zeitgesteuerten Sicherungsjob:

```bash
# DATABASE_URL ausschließlich als geheime Umgebungsvariable des Jobs setzen.
cd backend
python export_backup.py /private/backups/recipes-YYYY-MM-DD.json
```

Der Zielpfad sollte pro Lauf ein neues Datum verwenden. Job/Speicher und Railway-PostgreSQL-Backups müssen im Hostingkonto eingerichtet werden; hier wurde kein wiederkehrender Hostingjob angelegt.

Wiederherstellung nur mit `DATABASE_URL` einer **leeren** Datenbank:

```bash
python restore_backup.py /private/backups/recipes-YYYY-MM-DD.json
```

Das Skript akzeptiert auch die unter `/settings` exportierte Datei und stellt deren Serverteil transaktional wieder her. Bestehende Daten werden nicht überschrieben; Browserdaten im optionalen `device`-Teil bleiben im Backup und werden nicht vom Backend importiert. Ein automatisierter Roundtrip-Test prüft Rezepte, Bilder und anschließende neue Datensätze. Ein Wiederherstellungstest mit eurem echten Railway-Backup steht noch aus.

## Git

Vom Ordner `multi_language` aus gezielt den Projektordner aufnehmen:

```powershell
git status --short
git diff -- recipe_collector
git add -- recipe_collector
git diff --cached --stat
git diff --cached
# Bei installiertem CI-Workflow diesen zusätzlich aus dem Repository-Hauptverzeichnis aufnehmen.
git commit -m "Secure sessions and improve mobile cooking and shopping"
git push
```

Kein blindes `git add .`: Im Monorepo könnten andere Projekte oder bereits getrackte sensible Dateien mitkommen. Die Ignore-Regeln schließen lokale Secrets, Datenbanken, Abhängigkeiten, Build-Ausgaben und Backups aus; sie entfernen bereits getrackte Dateien nicht automatisch. Hier wurde nichts committed, gepusht oder live deployt.

## Verifikation dieser Änderung

- 32 Backend-Tests mit vollständig installierten Produktionsanforderungen unter Python 3.12; 16 Frontend-Tests.
- Typprüfung bestanden. Vollständiger Next.js-Produktionsbuild einschließlich statischer Seiten bestanden.
- Der lokale Windows-Sandbox-Dateirechtefehler beim Anlegen generierter `.segments`-Ordner erforderte für den Build einen temporären Quellkopie-Ordner, vorbereitete Ausgabeordner und einen einzelnen Build-Worker. Diese lokalen Testeinstellungen wurden nicht in die Produktionskonfiguration übernommen. Ein frischer Railway/Linux-Build bleibt vor Livebetrieb zu prüfen.
- npm-Audit und Audit der gepinnten Python-Abhängigkeiten melden keine bekannten Schwachstellen. Das ersetzt keine vollständige Sicherheitsprüfung.
- Browserprüfung: 320/390 Pixel, Anmeldung, skalierte Zutatenübernahme ohne Vorrat, Mengenbearbeitung, Abhaken/Rückgängig, Neuladen von Portionen/Kochschritt/Favoriten/Notizen; Offline-Warteschlange nach Neuladen und spätere Synchronisierung. Produktionsoberfläche ließ sich mit gestopptem Frontend-Server erneut öffnen und weiter bedienen.
- Kein Live-Deployment und kein produktiver Datenbank-Restore ausgeführt. Git-Status/Index des übergeordneten Repositories konnten wegen Dateizugriffsrechten nicht mit Git geprüft werden.


## Automatischer Browser-Fallback für Rezeptimporte

Neu ergänzt, auf ausdrücklichen Wunsch ohne Testlauf, Browser-Abruf oder Docker-Build in dieser Änderung.

Der URL-Import versucht zuerst den bisherigen HTTP-Abruf und gegebenenfalls Chefkochs öffentliche Druckansicht. Bei HTTP 403 oder fehlenden/unvollständigen Rezeptdaten startet anschließend ein kurzlebiger Chromium-Prozess. Er lädt die Originaladresse mit JavaScript und eigenen temporären Cookies. Das gerenderte HTML wird mit den vorhandenen Parsern ausgewertet; die Original-URL bleibt die Rezeptquelle. Keine neue Bedienung und kein iPhone-Kurzbefehl nötig. Instagram nutzt weiterhin seinen bisherigen Importweg.

### Railway

- Backend-Dienst mit Root Directory `/multi_language/recipe_collector/backend` neu deployen. Der neue `Dockerfile` installiert die gepinnten Python-Abhängigkeiten sowie Chromium und seine Linux-Systembibliotheken. Railway erkennt einen `Dockerfile` im Quellverzeichnis normalerweise automatisch. In den Build-Logs nach `Using detected Dockerfile!` schauen; gegebenenfalls den Builder im Backend-Dienst auf Dockerfile stellen. Einen alten benutzerdefinierten Build-Befehl, der nur pip ausführt, nicht als Ersatz für den Docker-Build verwenden.
- Frontend ebenfalls neu deployen: Der Proxy lässt für `/recipes/scrape` jetzt bis zu 75 Sekunden zu; andere API-Aufrufe behalten ihr bisheriges Limit.
- `BROWSER_IMPORT_ENABLED=true` ist im Image voreingestellt. Mit `false` lässt sich nur der zusätzliche Browser-Schritt abschalten.
- Der erste Docker-Build dauert wegen der Browser-Installation länger und das Image benötigt mehr Speicher. Es wird kein kostenpflichtiger externer Browserdienst verwendet.

### Lokal

Im Backend-Python-Environment zusätzlich zur normalen Installation:

```bash
python -m pip install -r requirements.txt
python -m playwright install chromium
# Linux zusätzlich: python -m playwright install --with-deps chromium
```

### Grenzen und Schutzmaßnahmen

Chromium läuft als nicht privilegierter Containerbenutzer mit aktivierter Browser-Sandbox. Falls die Hostingumgebung die nötigen Linux-Namespaces/Sandboxfunktionen nicht unterstützt, scheitert nur der Browserimport. Im Backend-Log steht dann `Browser import unavailable: The host does not support Chromium sandboxing`. Die Sandbox wird nicht automatisch abgeschaltet; ein kompatibler isolierter Browser-Host wäre dann nötig.

Der Browser übernimmt weder eure Anmeldesitzung noch Datenbank-, JWT- oder Cloudinary-Umgebungsvariablen. Jede Sitzung ist neu. Ausgehende HTTP-/HTTPS-Verbindungen gehen durch einen nur lokal erreichbaren Proxy, der öffentliche IP-Adressen prüft und die tatsächliche Verbindung auf eine geprüfte numerische IP festlegt. Private Netze und interne Metadaten-Endpunkte bleiben gesperrt, auch bei Redirects und nachgeladenen Ressourcen. TLS-Zertifikate werden weiterhin geprüft. Der Browser hat Zeit-, Verbindungs- und Datenlimits; pro Backend-Prozess läuft höchstens ein Browserimport gleichzeitig.

HTTP 401 und 429 werden nicht mit einem zusätzlichen Browserabruf beantwortet. Es gibt keine automatische CAPTCHA-Lösung, keine Proxyrotation und keine Anmeldung auf der Rezeptseite. Eine echte IP-Sperre kann deshalb weiterhin verhindern, dass ein Rezept importiert wird. Browserfehler führen zu einer englischen Fehlermeldung beziehungsweise einem weiterhin bearbeitbaren Teilentwurf.


## Startfehler: `$PORT` is not a valid integer

Bei Docker-Deployments führt Railway einen benutzerdefinierten Start Command ohne Shell-Expansion aus. Ein noch eingetragener Befehl `uvicorn ... --port $PORT` überschreibt den Start aus dem Dockerfile und übergibt Uvicorn deshalb wörtlich `$PORT`.

Der Dockerfile startet nun `python -m app.start`. Das Skript liest `PORT` direkt aus der Umgebung. Nach dem Push im Backend-Dienst unter Settings → Deploy → Custom Start Command den alten Befehl entfernen, damit der Dockerfile-Standard verwendet wird; alternativ `python -m app.start` eintragen. Danach neu deployen. Ein Code-Push allein entfernt einen bestehenden Railway-Override nicht.

Zum sofortigen Wiederanlauf mit dem bereits vorhandenen Image lässt sich stattdessen dieser Start Command verwenden:

```sh
/bin/sh -c 'exec uvicorn app.main:app --host 0.0.0.0 --port "$PORT"'
```

Dann übernimmt die explizite Shell die Expansion des Ports. Diese Korrektur wurde auf Wunsch ohne Testlauf oder Live-Deployment vorgenommen.


## Instagram ohne Chromium / Sandbox-Fehler auf Railway

`Browser import unavailable ... worker exit 6` bedeutet, dass der Browserstart an der Sandbox scheitert. Ein erneut gestarteter identischer Container behebt das nicht automatisch. Die Sandbox des Backends wird nicht abgeschaltet.

Der Instagram-Import fragt jetzt zuerst die offizielle öffentliche oEmbed-Schnittstelle (`graph.facebook.com/v27.0/instagram_oembed`) ab, mit eingeblendeter Caption und ohne Skripte oder Zugangstoken. Enthält deren HTML Zutaten und Zubereitung, wird das Rezept direkt übernommen und Chromium gar nicht gestartet. Gibt Meta nur einen Einbettungsrahmen, einen unvollständigen Text oder einen Fehler zurück, folgen die bisherigen HTTP-/Embed-Wege. Der letzte lokale Browser-Schritt bleibt von der Host-Sandbox abhängig. Das ist keine Garantie, dass Meta zu jedem Reel eine vollständige Caption ausliefert.

Beide Reel-URLs enthalten dieselbe Art von öffentlichen Shortcodes; Share-Parameter werden nicht an Meta weitergereicht. Es gibt keine neue App-Registrierung, keinen Zugriff auf euer Instagram-Konto und keine zusätzlichen Secrets für diesen Weg. Der JSON-Abruf ist auf 256 KiB begrenzt und verwendet dieselbe Prüfung öffentlicher IP-Adressen, TLS-Zertifikate und Redirects wie andere Importe.

Nach dem Backend-Deployment müssen die betreffenden Reels erneut ausprobiert werden. Bei einem Fehler die komplette `RECIPE_IMPORT_FAILED`-Zeile und die Referenz aus dem Importformular prüfen. Die alte Ausgabe `SCRAPER ERROR` gehört zum vorherigen Fehlerhandler. Ein reiner Access-Log-Eintrag mit `400 Bad Request` reicht nicht zur Diagnose.

Wenn die öffentlichen Schnittstellen keinen Rezepttext liefern und der Browser weiterhin benötigt wird, muss er auf einem Host mit unterstützter Sandbox laufen. Die App kann diese Host-Beschränkung nicht durch Parser-Änderungen aufheben. Hier wurde kein zusätzlicher Browserdienst angelegt und kein Hostingvertrag geändert.
