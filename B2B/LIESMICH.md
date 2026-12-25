# Firmenkunden-Seite (made2meant für Firmen)

Eigene, kleine Seite für Firmenkunden. Kein Bau-Schritt, kein Framework: die Dateien werden so ausgeliefert, wie sie hier liegen.

- `index.html` – die ganze Seite (Einstieg mit Wechselwort, zwei Karten Firmen/Tinkertraum, Leistungen, Nadel-Szene Tinkertraum, Ablauf, Werkstatt, Projekte-Platzhalter, Fragen, Anfrage). Ansprache: „du“.
- `impressum.html` – Impressum, Angaben wie im Shop.
- `css/b2b.css`, `js/b2b.js` – Look und Verhalten.
- `js/stitch-font.js`, `js/stickwege.js`, `assets/schriften/` – die Stickschrift und ihre Strichführung (Kopien aus `Website/` und `Neu/`) für die Nadel-Szene.
- `assets/bild/firma.mp4`, `werkstatt.mp4` – eigene Werkstatt-Videos, entsättigt; `tinkertraum.mp4` – Kopie aus `Neu/`. Schrift: nur Nunito.
- `assets/bild/` – Videos und Fotos aus der eigenen Werkstatt (verkleinerte Kopien, Originale liegen in iCloud).

## Anfrage
Das Formular schickt an dieselbe Supabase-Funktion wie der Shop (`notify-inquiry`). Das Thema beginnt mit „Firmenkunde:“.

## Noch offen (vor dem Start)
- Bereich „Projekte“ ist ein markierter Platzhalter. Erst mit Freigabe der Kunden füllen, sonst entfernen.
- Die Seite ist auf „nicht bei Google zeigen“ gestellt: `<meta name="robots">` in beiden HTML-Dateien und `X-Robots-Tag` in `_headers`. Zum Start entfernen.
- Datenschutz verlinkt auf tinkertraum.com/datenschutz (Text des Babyshops). Für die Firmenkunden-Seite fehlt noch ein eigener Text.

## Netlify
Neues Projekt aus demselben GitHub-Repo, „Base directory“ = `B2B`. Mehr ist nicht einzustellen (`netlify.toml` liegt hier).

## Weiterleitungen
Diese Seite läuft künftig auf made2meant.com, der Babyshop auf tinkertraum.com. `_redirects` schickt alle alten Shop-Adressen (alles, was es hier nicht als Datei gibt) mit gleichem Pfad nach tinkertraum.com.

## Katalog (Stand 25.12.2026)

`katalog.html` und `en/katalog.html` werden gebaut, nicht von Hand geschrieben: Werkzeug und Daten liegen in iCloud unter `09_Made2Meant/Katalog-Werkzeug/` (dort stehen auch die Einkaufspreise, deshalb nicht im Repo). 96 Artikel in 11 Kategorien, Filter nach Kategorie und Branche (`js/katalog.js`), Preise als Richtpreise inkl. USt. ohne Bestickung. Das PDF hat ein Inhaltsverzeichnis mit Sprungmarken.
