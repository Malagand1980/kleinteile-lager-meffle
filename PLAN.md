# Kleinteile Lager App Meffle – Plan

Stand: 24.12.2026

Die Kleinteile-App ist eine 1:1-Kopie der bestehenden Lager-App Meffle (Materiallager / Kartonlager),
Stand Version 2.12. Die Kleinteile-App startet mit eigener Zählung bei Version 1.0.
Wir bauen sie Schritt für Schritt zum Kleinteilelager um. Die Materiallager-App bleibt
dabei unverändert und läuft weiter.

## Wo liegt was?

| Teil | Materiallager (bestehend, bleibt) | Kleinteilelager (neu) |
|---|---|---|
| Oberfläche (PWA) | Repo `lager-app-meffle` → https://malagand1980.github.io/lager-app-meffle/ | Repo `kleinteile-lager-meffle` → https://malagand1980.github.io/kleinteile-lager-meffle/ |
| Server (Apps Script) | in der Tabelle „Lagerverwaltung Meffle (Prototyp)“ | `apps-script/Code.gs` und `Export.gs` (Kopie), kommt in eine **eigene** Tabelle |
| Daten | Google-Tabelle Materiallager | eigene Google-Tabelle „Kleinteilelager Meffle“ (noch anzulegen) |
| Anmeldung auf dem Handy | Speicher `lagerMeffle.v1` | eigener Speicher `kleinteileMeffle.v1` (beide Apps stören sich nicht) |
| Service Worker | Cache `lager-meffle-vNN` | Cache `kleinteile-meffle-vNN` |

`index.html` ist gleichzeitig die Datei „Index“ im Apps Script der neuen Tabelle
(wie bisher: beide Versionen immer gleich halten).

## Schritt 0 – Kopie (erledigt)

- Oberfläche, Manifest, Service Worker, Icons und Hintergrund in dieses eigene Repo kopiert.
- Namen geändert: Titel „Kleinteilelager“, App-Name „Kleinteile Lager Meffle“ (Kurzname „Kleinteile“).
- Server-Adresse (`API_URL`) ist **leer**, damit nichts versehentlich ins Materiallager gebucht wird.
  Bis Schritt 1 erledigt ist, funktioniert nur „Demo ausprobieren“.
- Code.gs und Export.gs (Stand 2.12) aus dem Repo lager-app-meffle nach `apps-script/` kopiert.

## Schritt 1 – Eigene Tabelle und eigener Server (Marcel, ca. 10 Minuten)

1. Tabelle „Lagerverwaltung Meffle (Prototyp)“ öffnen > Datei > **Kopie erstellen**.
   Name: „Kleinteilelager Meffle“, Ordner: z. B. *Claude-Ablage > Eigene Apps > Kleinteile Lager Meffle*.
   Das gebundene Apps Script wird dabei mitkopiert.
2. In der Kopie: Reiter **Buchungen** ab Zeile 2 leeren (Kopfzeile und Formel in Spalte J behalten),
   Beispiel-Lagerplätze und -Artikel löschen (nur die Spalten „von Hand: ja“). Mitarbeiter prüfen.
3. Erweiterungen > Apps Script: Code.gs, Export.gs und Index durch die Dateien aus diesem Repo ersetzen (Index = `index.html`).
4. **Bereitstellen > Neue Bereitstellung > Web-App**, „Ausführen als: Ich“, „Zugriff: Jeder“.
5. Die neue Web-App-URL an Claude geben. Claude trägt sie als `API_URL` in `index.html` ein.

## Schritt 2 – Lagerplätze für Kleinteile

Statt der heutigen Lagerarten (Stellplätze für Paletten, Farbe/Säcke, Kartonagen) eine Lagerart mit Fächern.
Vorschlag: Code nach dem Muster **Regal-Ebene-Fach**, z. B. `R1-2-05` (Regal 1, Ebene 2, Fach 5),
dazu eine Bezeichnung. Offene Fragen: Wie sind die Regale/Schubladen/Kisten heute beschriftet?
Gibt es mehrere Bereiche (z. B. Werkstatt, Ersatzteile, Verbrauchsmaterial)?

Betrifft: Reiter Lagerplätze, `platzArt_()` in Code.gs, Formular „Neu“, Bestandsanzeige.

## Schritt 3 – Einheiten: Stück statt Paletten und Säcke

- Einheit je Artikel: Stück (Standard), evtl. auch Packung / Karton / Meter.
- Voller Sack / Anbruchsack mit Kilo-Feld, Säcke pro Palette, Palettengewicht und Kartonagen-Blatt entfallen.
- Menge per − / + und direkt eintippbar (bei Kleinteilen oft größere Zahlen, z. B. 250 Schrauben).

Betrifft: Buchen-Reiter, `buchen()`, `bestandMap_()`, Spalte L (Kilo) in Buchungen, Bestand-Formeln.

## Schritt 4 – Artikel-Stammdaten

- Getrennte Felder **Artikelnummer** und **Bezeichnung** (heute ein Feld), evtl. Hersteller-/Lieferantennummer.
- **Mindestbestand** je Artikel (Grundlage für Schritt 5).
- Ein Artikel darf auf mehreren Plätzen liegen (wie bisher).

## Schritt 5 – Kleinteile-Funktionen (nach Bedarf)

- Warnung / Liste „unter Mindestbestand“ (Nachbestellliste), auch als CSV-Export.
- „Wofür?“: bleibt „Maschine [Zahl]“ oder freier Text / Auftragsnummer – zu klären.
- Barcode- oder QR-Code-Scan von Fach- und Artikeletiketten mit der Handykamera.
- Inventur-Modus: Fach für Fach den Ist-Bestand erfassen (heute: „Anfangsbestand“).

## Schritt 6 – Feinschliff

- Eigenes App-Symbol (damit man es auf dem Handy vom Materiallager unterscheiden kann) und evtl. Akzentfarbe.
- Demo-Daten auf Kleinteile umstellen.
- Export.gs: Spalten an die neue Struktur anpassen; CSV für Alpha Plus, sobald das Format bekannt ist.

## Hinweis

Beide Apps laufen unter malagand1980.github.io und teilen sich damit den Handy-Speicher dieser Adresse.
Deshalb hat die Kleinteile-App einen eigenen Anmeldespeicher (`kleinteileMeffle.v1`) und einen eigenen
Cache-Namen. Der Service Worker der Materiallager-App löscht beim Aktualisieren alle fremden Caches,
also auch den der Kleinteile-App. Das stört nur kurz die Offline-Anzeige; bei der nächsten Änderung an
der Materiallager-App lässt sich das mit einer Zeile beheben.
