// ── Stick-Motive: unsere Vorlage A1–A24 ─────────────────────────────
// Es gibt nur noch diese eine Vorlage (keine Gruppen wie Mittelalter, Fahrzeuge … mehr).
// Bilder: /assets/motive-palette/einzeln/<code>.webp (Karte in der Auswahl)
// und /assets/motive-frei/<code>.webp (freigestellt für den Design-Editor) – aus dem Stickprogramm.
// Preise laut Preisliste: weiteres kleines Motiv +5,90 €, weiteres großes Motiv +9,90 €.
// Ob klein oder groß gilt, bestimmt das Textil (product.html → motifTier); ohne feste Regel gilt die Größe hier.
// WICHTIG: Preise & Größen identisch halten mit
// supabase/functions/create-checkout-session/index.ts (MOTIF_CATALOG_SIZES).
const MOTIF_PRICES = { klein: 5.90, gross: 9.90 };

// Jedes Motiv gibt es in KLEIN und GROSS – der Kunde wählt die Größe im Gestalter (klein + 5,90 €, groß + 9,90 €).
// Echte Stickmaße je Motiv in cm: Code → { klein: [Breite, Höhe], gross: [Breite, Höhe] }.
// Mit Maß wird das Motiv im Gestalter maßstabsgetreu im Stickbereich gezeigt, und „groß" wird nur dort
// angeboten, wo es in den Stickbereich passt. Ohne Maß gilt die bisherige ungefähre Darstellung.
// Beispiel:  A8: { klein: [4, 3.5], gross: [7, 6] },
// Maße vom Stickprogramm: [Breite, Höhe] in cm.
const MOTIF_CM = {
  A1: { klein: [3.5, 4.3], gross: [5.2, 6.5] },
  A2: { klein: [2.8, 3.3], gross: [4.7, 5.7] },
  A3: { klein: [2.9, 3.1], gross: [4.9, 5.4] },
  A4: { klein: [3.2, 2.5], gross: [5.1, 3.9] },
  A5: { klein: [2.95, 3.4], gross: [3.9, 4.5] },
  A6: { klein: [3.75, 4.2], gross: [6.1, 6.8] },
  A7: { klein: [3.8, 3.2], gross: [5.6, 4.5] },
  A8: { klein: [4.2, 3.3], gross: [5.1, 4] },
  A9: { klein: [3.3, 2.45], gross: [4.65, 3.5] },
  A10: { klein: [3.4, 3.5], gross: [4.16, 4.27] },
  A11: { klein: [3.6, 2.875], gross: [5.7, 4.5] },
  A12: { klein: [3.94, 2.85], gross: [5.1, 3.7] },
  A13: { klein: [4.85, 2.6], gross: [6.9, 3.7] },
  A14: { klein: [4.1, 3.5], gross: [5.3, 4.5] },
  A15: { klein: [3.9, 3.54], gross: [5.26, 4.98] },
  A16: { klein: [3.55, 3.7], gross: [4, 4.2] },
  A17: { klein: [2.3, 3.6], gross: [2.58, 4.06] },
  A18: { klein: [5.85, 3.75], gross: [7.4, 4.7] },
  A19: { klein: [2.76, 3.2], gross: [4.3, 5] },
  A20: { klein: [4.25, 3.4], gross: [7.775, 5.87] },
  A21: { klein: [3.5, 2.7], gross: [6.1, 4.66] },
  A22: { klein: [3.3, 2.7], gross: [6.1, 4.66] },
  A23: { klein: [2.5, 2.7], gross: [4.4, 4.66] },
  A24: { klein: [3, 2.76], gross: [5.2, 4.66] }
};

const MOTIF_GROUPS = [
  { key: 'A', name: 'Motifs' },
];

// [Code, Name, Größe]
const MOTIF_CATALOG = [
  ['A1', 'Reh', 'klein'], ['A2', 'Hase', 'klein'], ['A3', 'Katze', 'klein'], ['A4', 'Schlafender Fuchs', 'klein'],
  ['A5', 'Löwe', 'klein'], ['A6', 'Bär auf Mond', 'klein'], ['A7', 'Eichhörnchen', 'klein'], ['A8', 'Otter', 'klein'],
  ['A9', 'Schnecke', 'klein'], ['A10', 'Delfin', 'klein'], ['A11', 'Wal', 'klein'], ['A12', 'Schildkröte', 'klein'],
  ['A13', 'Dackel', 'klein'], ['A14', 'Ente', 'klein'], ['A15', 'T-Rex', 'klein'], ['A16', 'Drache', 'klein'],
  ['A17', 'Dino im Ei', 'klein'], ['A18', 'Drache mit Feuer', 'klein'], ['A19', 'Teddy', 'klein'], ['A20', 'Elefant', 'klein'],
  ['A21', 'Bagger', 'klein'], ['A22', 'Lok', 'klein'], ['A23', 'Rakete', 'klein'], ['A24', 'Traktor', 'klein'],
].map(([code, name, size]) => ({
  code, name: { A1: 'Deer', A2: 'Bunny', A3: 'Cat', A4: 'Sleeping fox', A5: 'Lion', A6: 'Bear on the moon', A7: 'Squirrel', A8: 'Otter', A9: 'Snail', A10: 'Dolphin', A11: 'Whale', A12: 'Turtle', A13: 'Dachshund', A14: 'Duck', A15: 'T-Rex', A16: 'Dragon', A17: 'Dino in an egg', A18: 'Fire-breathing dragon', A19: 'Teddy', A20: 'Elephant', A21: 'Digger', A22: 'Locomotive', A23: 'Rocket', A24: 'Tractor' }[code] || name, size, group: code.replace(/\d+$/, ''),
  label: `${code} ${name}`,                       // so landet es in Bestellung & Mail
  url: `/assets/motive-palette/einzeln/${code.toLowerCase()}.webp?v=3`,
  price: MOTIF_PRICES[size],
}));

// Alte Motiv-Nummern (frühere Paletten) → neue Nummer, damit alte Links und gespeicherte Empfehlungen weiter passen.
// Alte Nummern ohne Eintrag gibt es nicht mehr.
const MOTIF_ALIASES = {
  T2: 'A1', T18: 'A1', T5: 'A2', T13: 'A2', T25: 'A2', T26: 'A3', T9: 'A4', T24: 'A4', T32: 'A5', G2: 'A6', G3: 'A6',
  T17: 'A9', T19: 'A9', T31: 'A10', T35: 'A11', T36: 'A12', T34: 'A13', T15: 'A14', D7: 'A15', D10: 'A15',
  M4: 'A16', M13: 'A16', D9: 'A17', D11: 'A17', M7: 'A18', M14: 'A18', T33: 'A19', T37: 'A20',
  C2: 'A21', C17: 'A21', C7: 'A22', C18: 'A22', C10: 'A23', C19: 'A23', C4: 'A24', C20: 'A24',
};
function motifCode(code) { const c = String(code || '').trim().toUpperCase(); return MOTIF_ALIASES[c] || c; }

// Unsere Vorlage als Bild (aus dem Stickprogramm) mit Klickfläche je Motiv: [links, oben, Breite, Höhe] in % des Bildes.
const MOTIF_PALETTES = {"A":{"img":"/assets/motive-palette/a.webp?v=5","ratio":1.3393,"boxes":{"A1":[0.4,0.54,15.87,23.93],"A2":[17.07,0.54,15.87,23.93],"A3":[33.73,0.54,15.87,23.93],"A4":[50.4,0.54,15.87,23.93],"A5":[67.07,0.54,15.87,23.93],"A6":[83.73,0.54,15.87,23.93],"A7":[0.4,25.54,15.87,23.93],"A8":[17.07,25.54,15.87,23.93],"A9":[33.73,25.54,15.87,23.93],"A10":[50.4,25.54,15.87,23.93],"A11":[67.07,25.54,15.87,23.93],"A12":[83.73,25.54,15.87,23.93],"A13":[0.4,50.54,15.87,23.93],"A14":[17.07,50.54,15.87,23.93],"A15":[33.73,50.54,15.87,23.93],"A16":[50.4,50.54,15.87,23.93],"A17":[67.07,50.54,15.87,23.93],"A18":[83.73,50.54,15.87,23.93],"A19":[0.4,75.54,15.87,23.93],"A20":[17.07,75.54,15.87,23.93],"A21":[33.73,75.54,15.87,23.93],"A22":[50.4,75.54,15.87,23.93],"A23":[67.07,75.54,15.87,23.93],"A24":[83.73,75.54,15.87,23.93]}}};
