# Kleinteile Lager App Meffle – Plan und Stand

Stand: 26.12.2026, Version 2.5 (Versionen zählen weiter 2.2, 2.3 …)

Die App ist aus der Lager-App Meffle (Materiallager, Version 2.12) entstanden und jetzt auf das
Kleinteilelager umgebaut. Die Materiallager-App bleibt unverändert im Repo `lager-app-meffle`.

## Wo liegt was?

| Teil | Kleinteilelager |
|---|---|
| Oberfläche (PWA) | dieses Repo → https://malagand1980.github.io/kleinteile-lager-meffle/ |
| Server (Apps Script) | `apps-script/Code.gs` und `Export.gs`, in der Tabelle „Kleinteilelager Meffle“ |
| Anmeldung auf dem Handy | eigener Speicher `kleinteileMeffle.v1` |
| Service Worker | Cache `kleinteile-meffle-vX.Y` (gleiche Zahl wie `APP_VERSION` in index.html) |

## So funktioniert das Kleinteilelager (ab Version 2.0)

- **Lagerplätze**: Regalplätze RFK1 bis RFK50 (Regalfach Kleinteile). Auf einem Platz liegen mehrere Artikel gemischt.
- **Artikel**: Bezeichnung und Artikelnummer (beides Pflicht), „Stück pro Karton / Verpackungseinheit“, Mindestbestand (freiwillig).
  Die Suche findet beides, Bezeichnung und Nummer.
- **Buchen** in Kartons oder Stück:
  - Einlagern in Kartons (volle Kartons) oder in Stück (volle Kartons plus ein Anbruchkarton mit dem Rest).
  - Auslagern in Kartons oder Stück. Bei Stück nimmt die App einen genau passenden Anbruchkarton,
    sonst zuerst die kleinsten Anbruchkartons, dann wird ein voller Karton geöffnet. Was übrig bleibt,
    liegt als Anbruchkarton zurück. Beispiel: 2 Kartons à 500, 200 Stück raus → 1 Karton + 1 Anbruchkarton mit 300.
  - Keine Abfrage „Wofür?“ beim Auslagern.
  - Anfangsbestand: setzt den Bestand eines Artikels auf einem Platz.
- **Bestand**: je Platz, was dort liegt, und aufklappbar „Artikel gesamt (alle Regale)“ mit der Gesamtstückzahl je Artikel.
  Artikel unter dem Mindestbestand stehen oben rot.
- **Storno** nimmt eine ganze Buchung zurück (eigene Buchungen, fremde nur der Admin).

## Tabelle „Kleinteilelager Meffle“

- **Buchungen**: A Zeitpunkt, B Mitarbeiter, C Gerät, D Aktion, E Lagerplatz, F Artikelnummer,
  G Bezeichnung, H Menge, I Einheit (Karton/Anbruchkarton), J Stück je Karton, K Stück (±), L–N Storno,
  O Stück der Buchung, P Gehört zu Zeile, Q Beschreibung. Eine Buchung kann mehrere Zeilen haben
  (z. B. 1 Karton raus, 1 Anbruchkarton zurück).
- **Bestand**: Formel, Lagerplatz, Artikelnummer, Bezeichnung, Stück.
- **Lagerplätze**: A Lagerplatz, B Bezeichnung, C Aktiv, D Stück auf dem Platz (Formel).
- **Artikel**: A Artikelnummer, B Bezeichnung, C Stück pro Karton / Verpackungseinheit, D Mindestbestand, E Aktiv,
  F Bestand gesamt (Formel), G Hinweis „Unter Mindestbestand“ (Formel).
- **Mitarbeiter**: Name, PIN, Aktiv, Admin, Darf Anfangsbestand / Einlagern / Auslagern / Artikel / Lagerort.

## Nach einer Änderung an Code.gs

Apps Script der Tabelle öffnen, Code.gs (und Export.gs) ersetzen, speichern, dann
**Bereitstellen > Bereitstellungen verwalten > Bearbeiten (Stift) > Version: Neue Version > Bereitstellen**.
Die Web-App-Adresse bleibt gleich.

## Ideen für später

- Mindestbestände eintragen (klärt Marcel mit der Kleinteile-Lagerchefin).
- Nachbestellliste als CSV-Export.
- Barcode- oder QR-Code-Scan von Platz- und Artikeletiketten.
- Inventur-Modus: Platz für Platz den Ist-Bestand erfassen.
- Eigenes App-Symbol, damit man es auf dem Handy vom Materiallager unterscheiden kann.
