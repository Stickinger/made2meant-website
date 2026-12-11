// ── Stick-Motive: unsere Vorlage A1–A24 ─────────────────────────────
// Es gibt nur noch diese eine Vorlage (keine Gruppen wie Mittelalter, Fahrzeuge … mehr).
// Bilder: /assets/motive-palette/einzeln/<code>.webp (Karte in der Auswahl)
// und /assets/motive-frei/<code>.webp (freigestellt für den Design-Editor) – aus dem Stickprogramm.
// Preise laut Preisliste: weiteres kleines Motiv +5,90 €, weiteres großes Motiv +9,90 €.
// Ob klein oder groß gilt, bestimmt das Textil (product.html → motifTier); ohne feste Regel gilt die Größe hier.
// WICHTIG: Preise & Größen identisch halten mit
// supabase/functions/create-checkout-session/index.ts (MOTIF_CATALOG_SIZES).
const MOTIF_PRICES = { klein: 5.90, gross: 9.90 };

const MOTIF_GROUPS = [
  { key: 'A', name: 'Motive' },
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
  code, name, size, group: code.replace(/\d+$/, ''),
  label: `${code} ${name}`,                       // so landet es in Bestellung & Mail
  url: `/assets/motive-palette/einzeln/${code.toLowerCase()}.webp?v=2`,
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
const MOTIF_PALETTES = {"A":{"img":"/assets/motive-palette/a.webp?v=4","ratio":1.3333,"boxes":{"A1":[4.63,2.03,10.5,22.56],"A2":[21.62,2.03,8.84,22.56],"A3":[38.26,2.03,8.77,22.56],"A4":[52.97,2.03,10.15,22.56],"A5":[68.65,2.03,8.98,22.56],"A6":[83.49,2.03,12.09,22.56],"A7":[2.97,27.99,11.67,19.89],"A8":[20.03,27.99,13.12,19.89],"A9":[37.98,27.99,9.88,19.89],"A10":[53.25,27.99,10.29,19.89],"A11":[68.72,27.99,11.19,19.89],"A12":[84.12,27.99,12.91,19.89],"A13":[2.14,51.47,14.16,21.09],"A14":[19.82,51.47,13.05,21.09],"A15":[37.15,51.47,11.67,21.09],"A16":[52.9,51.47,11.19,21.09],"A17":[69.96,51.47,8.49,21.09],"A18":[80.11,51.47,17.89,21.09],"A19":[3.87,75.6,9.19,21.09],"A20":[19.41,75.6,12.85,21.09],"A21":[36.95,75.6,11.88,21.09],"A22":[52.56,75.6,11.4,21.09],"A23":[69.41,75.6,9.81,21.09],"A24":[85.64,75.6,11.12,21.09]}}};
