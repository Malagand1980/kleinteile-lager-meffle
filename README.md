# Kleinteile Lager App Meffle

App für das Kleinteilelager (Regale RFK1 bis RFK50): Einlagern und Auslagern in Kartons oder Stück,
mit automatischem Anbruchkarton, Gesamtstückzahl je Artikel und Mindestbestand.
Adresse: https://malagand1980.github.io/kleinteile-lager-meffle/

- `index.html`, `manifest.webmanifest`, `sw.js`, Icons: installierbare App (PWA)
- `apps-script/Code.gs`, `apps-script/Export.gs`: Server-Teil in der Google-Tabelle „Kleinteilelager Meffle“
- `PLAN.md`: Aufbau, Tabellenspalten und Ideen

Die Rechenregeln für Buchungen (`planBuchung_`) stehen gleich in `Code.gs` und in `index.html`
(dort für Vorschau und Demo). Bei Änderungen beide Stellen gleich halten.
In diesem Repository stehen keine PINs und keine Lagerdaten.

## Testversion

Neue Änderungen kommen zuerst in die Testversion: https://malagand1980.github.io/kleinteile-lager-meffle/test/
Sie läuft nur als Demo (kein Server, nichts wird gespeichert, eigener Handy-Speicher).
Gearbeitet wird in `test/index.html`. Wenn Marcel sie freigibt:
`python3 werkzeuge/testversion.py freigeben` macht daraus `index.html` (dann APP_VERSION und Cache in sw.js hochzählen).
`python3 werkzeuge/testversion.py neu` macht die Testversion wieder gleich der echten App.
