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
  url: `/assets/motive-palette/einzeln/${code.toLowerCase()}.webp`,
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
const MOTIF_PALETTES = {"A":{"img":"/assets/motive-palette/a.webp","ratio":1.3073,"boxes":{"A1":[2.0,3.5,15.9,23.6],"A2":[17.4,3.5,15.9,23.6],"A3":[34.0,3.5,15.9,23.6],"A4":[50.3,3.5,15.9,23.6],"A5":[65.3,3.5,15.9,23.6],"A6":[81.6,3.5,15.9,23.6],"A7":[2.0,27.9,15.9,23.6],"A8":[17.4,27.9,15.9,23.6],"A9":[34.0,27.9,15.9,23.6],"A10":[50.3,27.9,15.9,23.6],"A11":[65.3,27.9,15.9,23.6],"A12":[81.6,27.9,15.9,23.6],"A13":[2.0,51.5,15.9,23.6],"A14":[17.4,51.5,15.9,23.6],"A15":[34.0,51.5,15.9,23.6],"A16":[50.3,51.5,15.9,23.6],"A17":[65.3,51.5,15.9,23.6],"A18":[81.6,51.5,15.9,23.6],"A19":[2.0,76.1,15.9,23.6],"A20":[17.4,76.1,15.9,23.6],"A21":[34.0,76.1,15.9,23.6],"A22":[50.3,76.1,15.9,23.6],"A23":[65.3,76.1,15.9,23.6],"A24":[81.6,76.1,15.9,23.6]}}};
