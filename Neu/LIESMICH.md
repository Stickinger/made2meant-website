# Testversion des neuen Shops

- `seiten/` enthält nur die Seiten, die NEU sind. Alles andere kommt beim Bauen aus `../Website`.
- `bauen.py` setzt beides zusammen (Ergebnis: `dist/`, wird nicht hochgeladen).
- Fehlt absichtlich: Adminbereich, Kasse, Besucherzählung, Google/Meta. Schreiben in die Datenbank ist im Browser gesperrt (`seiten/js/testversion.js`).
- Netlify baut die Testversion neu, wenn sich in diesem Ordner etwas ändert.
