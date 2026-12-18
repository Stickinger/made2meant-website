# Neue Version des Shops (Test)

- `seiten/` enthält nur die Seiten, die NEU sind (Startseite, Shop) und den neuen Look (`css/teile.css`, `css/neu.css`, `js/neu.js`).
- `teile/` enthält Kopf und Fuß, die auf jede Seite kommen.
- `aenderungen.py` enthält die kleinen Textänderungen an Produktseite und Warenkorb. Alles andere kommt beim Bauen aus `../Website`.
- `bauen.py` setzt alles zusammen (Ergebnis: `dist/`, wird nicht hochgeladen). Garne, Stickstellen und Stickpreise holt es aus `../Website/product.html`. Produkte, Preise, Farben und Fotos kommen live aus der Datenbank.
- Wird im echten Shop eine Stelle geändert, die `aenderungen.py` braucht, bricht der Bau mit einer Meldung ab. Dann die Stelle dort anpassen.
- Fehlt absichtlich: Adminbereich, Kasse, Besucherzählung, Google/Meta. Schreiben in die Datenbank ist im Browser gesperrt (`seiten/js/testversion.js`).
- Netlify baut die Testversion neu, wenn sich in diesem Ordner etwas ändert.

## Gestickte Buchstaben

Die Buchstaben in `seiten/assets/schriften/` sind neu gezeichnet: aus den Formen der echten Stickprobe, Faden für Faden, damit sie auch riesig scharf bleiben. `gross/` enthält jeden Buchstaben einzeln für die großen Namen auf der Startseite. Das Programm dazu liegt in `werkzeug/stickschrift.cpp`.

Wo Name und Motiv auf einem Foto sitzen, rechnet `js/neu.js` (`M2M.stelle`, `M2M.lage`) genau wie der Gestalter im echten Shop.

Die Stick-Animation auf der Startseite deckt jeden Buchstaben entlang seiner echten Striche auf (`js/stickwege.js`, ebenfalls aus `werkzeug/stickschrift.cpp`). Der Maschinenkopf ist eine kleine Zeichnung in `index.html` (`#nadel`).

## Bilder der fünf Stücke auf der Startseite (assets/entwurf)
- baer, gans: aus den Rohaufnahmen (4284 × 5712) freigestellt, nicht aus den Shopfotos. Stickrahmen deshalb von Hand auf das neue Foto übertragen (x/y/w in `STUECKE`).
- tuch: `GrünFront.jpg` (2000 px). decke, latz: Shopfotos, es gibt kein größeres Original; deshalb kleiner gezeigt (`h`/`m`).
- Lange Namen: `M2M.passe` verkleinert die Schrift, bis sie das Motiv nicht mehr berührt.
