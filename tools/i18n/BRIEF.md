# Translating the Tinkertraum shop into English – working rules

Repo: `~/Documents/GitHub/made2meant-website`. The German shop lives in `Website/`.
The English pages in `Website/en/` are **generated** by `tools/i18n/build_en.py`
(read its docstring first). You never edit a page by hand. You only write
dictionary files:

- `tools/i18n/pages/<page>.json` for `Website/<page>.html`
  (`ratgeber/x.html` → `pages/ratgeber__x.json`)
- `tools/i18n/js/<name>.json` for `Website/js/<name>.js`

A dictionary is a JSON list of pairs `["exact German source fragment", "English replacement"]`.

## How replacement works
- The German fragment must be an **exact substring of the source file** (same whitespace,
  entities like `&amp;`, line breaks). Every occurrence in that file is replaced.
- Longest fragments win; everything happens in one pass.
- `tools/i18n/common.json` already covers menu, footer links, announcement bar and
  shared aria-labels. Read it, don't repeat those. A page entry overrides a common one.
- Make fragments unambiguous by including surrounding syntax: `>Text<`, `alt="…"`,
  `'…'` inside scripts. Never use a bare short word like `Shop` or `Name` – it would
  also hit class names, ids, URLs or object keys.
- Prefer whole sentences/paragraphs (including inline tags such as `<strong>`, `<a …>`)
  over word fragments, so the English word order is natural.
- Internal links (`/shop.html` → `/en/shop.html`), `lang`, canonical and hreflang are
  handled by the script. Do not translate URLs, slugs, file names, ids, classes,
  `data-*` values, tracking event names, localStorage keys or anything the code compares against.

## What must be translated
Everything a visitor can see or a search engine reads: text, `<title>`, meta description,
og/twitter texts, `alt`, `title`, `placeholder`, `aria-label`, button values, JSON-LD texts,
and user-visible strings inside inline `<script>` blocks and in the JS files assigned to you
(messages, labels, button texts, error texts, template strings that render HTML).
Also change `toLocaleDateString('de-AT')`-style locale arguments to `'en-GB'`.

## Do NOT translate / change
- Real customer reviews (quoted review texts, reviewer names) – leave exactly as they are.
- Company name `Made2Meant GmbH`, address, e-mail addresses, phone, registration numbers,
  the brand `Tinkertraum`, the slogan `Made personal. Meant forever.`
- Values coming from the database or compared in code: colour names (`Salbei`, `Creme` …),
  option names (`Farbe`), category slugs, product slugs, status keys. If a German string
  in a script is used as a key/comparison (`=== 'Farbe'`, `opts['Farbe']`, object keys),
  leave it. Dynamic database texts (product names, colour names, descriptions) are
  translated separately at display time – not your job.
- Code comments (not visible), `console.*` messages.
- Do not invent facts, prices, materials, delivery times, certificates or reviews.
  Translate faithfully; if the German is vague, stay equally vague.
- Never edit files in `Website/` (other than what the build script writes), never edit
  `build_en.py`, `common.json` or another agent's dictionaries. No git commands that change
  anything (no add/commit/checkout/stash). No network access needed.

## Style
- British English, warm, simple and direct (German uses informal "du" → plain "you").
- Glossary (use consistently):
  Stickerei/Bestickung = embroidery · besticken = embroider · mit Namen bestickt = embroidered with a name ·
  personalisiert = personalised · Warenkorb = basket · Kasse/Checkout = checkout · Bestellung = order ·
  Versand/Lieferung = delivery · kostenloser Versand = free delivery · Werktage = working days ·
  Gestalten = design / personalise ("Jetzt gestalten" = "Personalise now") · Motiv = motif ·
  Stickstelle/Position = embroidery position · Schrift = font · Garnfarbe = thread colour ·
  Favoriten = favourites · Konto = account · Anmelden = sign in · Registrieren = create account ·
  Ratgeber = Guide · Geschenk-Set = gift set · Beispiele = examples · Sonstige Anfragen = other enquiries ·
  Widerruf = withdrawal · Widerrufsbelehrung = withdrawal policy · AGB = Terms and Conditions ·
  Impressum = Legal notice · Datenschutz(erklärung) = Privacy (policy) · Taufe = christening ·
  Geburt = birth · Babyparty = baby shower.
- Product names: Bio-Musselindecke = Organic muslin blanket · Bio-Musselintuch = Organic muslin cloth ·
  Bio-Kapuzenhandtuch mit Hasenohren = Organic hooded towel with bunny ears · Strickdecke = Knitted blanket ·
  Bio-Kuschelgans = Organic cuddly goose · Baumwoll-Lätzchen = Cotton bib · Bio-Tier-Waschlappen = Organic animal washcloth ·
  Tierrucksack von Lapidou = Animal backpack by Lapidou · Kinderponcho = Children's poncho · Kinderhaube = Children's hat ·
  Badeset = Bath set · Kuschelset = Cuddle set.
- Prices: write `€9.90` (symbol first, decimal point). In scripts, price formatters like
  `'€ ' + Number(n).toFixed(2).replace('.', ',')` become `'€' + Number(n).toFixed(2)`
  (translate the exact formatter expression as a fragment; keep the function's behaviour otherwise).
- Legal references (`§ 18 Abs. 1 Z 3 FAGG`) stay; you may write `Section 18(1)(3) FAGG`.

## Checking your work (required)
After writing a dictionary run, from the repo root:

    python3 tools/i18n/build_en.py <page>          # e.g. faq  or  ratgeber__index
    python3 tools/i18n/build_en.py --js <name>     # e.g. cart

Only ever run it with **your own** page/script names (never without arguments – other
agents are working in parallel). The report lists
- `OHNE TREFFER`: a fragment that matched nothing → fix it (must be exact),
- `TEXT`: visible text that still looks German → translate it,
- `SKRIPT`: script strings that still look German → translate if visible to the visitor;
  keys/comparisons/DB values and untouched customer reviews may stay.
Repeat until `OHNE TREFFER` is 0 and the remaining TEXT/SKRIPT lines are only things
that must stay German by the rules above. Then also run `tools/i18n/jscheck.sh <file>` (there is no Node on this machine; this script is the replacement for `node --check`) on generated
`Website/en/js/<name>.js` files, and for pages with inline scripts make sure you did
not break quoting (an apostrophe inside a `'…'` JS string must be escaped or avoided).

## Report back (short)
List the dictionaries you wrote, the final report counts per file, anything that
intentionally stays German and why, and anything you were unsure about.
