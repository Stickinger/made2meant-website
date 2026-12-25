#!/usr/bin/env python3
"""Tinkertraum – englische Seiten erzeugen.

Die deutschen Seiten in Website/ bleiben die einzige Quelle. Dieses Skript
kopiert jede Seite nach Website/en/ und ersetzt dabei die deutschen Texte
durch die englischen aus den Wörterbüchern in tools/i18n/.

  tools/i18n/common.json          Texte, die auf allen Seiten gleich sind (Menü, Fußzeile …)
  tools/i18n/pages/<seite>.json   Texte einer Seite (z. B. faq.json, ratgeber__index.json)
  tools/i18n/js/<datei>.json      Texte einer Skript-Datei aus Website/js/

Jedes Wörterbuch ist eine Liste von Paaren ["deutsch", "englisch"]. "deutsch"
muss ein exaktes Stück aus der Quelldatei sein (inklusive Tags/Anführungszeichen,
wenn es sonst nicht eindeutig wäre). Alle Fundstellen werden ersetzt.

Aufruf:
  python3 tools/i18n/build_en.py            alles bauen
  python3 tools/i18n/build_en.py faq        nur eine Seite + Bericht dazu
  python3 tools/i18n/build_en.py --js cart  nur eine Skript-Datei + Bericht
"""
import json, re, sys, html
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SITE = ROOT / 'Website'
OUT = SITE / 'en'
I18N = Path(__file__).resolve().parent
ORIGIN = 'https://tinkertraum.com'

PAGES = sorted(p.name for p in SITE.glob('*.html')) + sorted('ratgeber/' + p.name for p in (SITE / 'ratgeber').glob('*.html'))
# Namen, die als interne Links vorkommen (mit und ohne .html)
LINK_NAMES = sorted({p[:-5] for p in PAGES} | {'thanks_for_your_order'}, key=len, reverse=True)
LINK_RE = re.compile(r'''(?P<pre>["'`(=]|''' + re.escape(ORIGIN) + r''')/(?P<name>''' + '|'.join(re.escape(n) for n in LINK_NAMES) + r''')(?P<ext>\.html)?(?=["'`?#)\s]|&amp;|$)''')
HOME_RE = re.compile(r'''(?P<pre>(?:href=|["'`]\s*)?)(?P<q>["'`])(?P<o>''' + re.escape(ORIGIN) + r''')?/(?P=q)''')
RATGEBER_RE = re.compile(r'''(?P<pre>["'`(=]|''' + re.escape(ORIGIN) + r''')/ratgeber/(?=["'`?#])''')

GERMAN_HINT = re.compile(r'[äöüÄÖÜß]|\b(und|oder|der|die|das|den|dem|für|mit|nicht|dein|deine|deinen|wir|ist|sind|zum|zur|auch|eine|einen|einem|bei|nach|von|wird|werden|kannst|bitte|mehr|jetzt|alle|unsere|unser|dich|dir|wie|aus|auf|noch|nur|hier|zurück|weiter|Warenkorb|Bestellung|Versand|Stickerei|Geschenk)\b')


def load(path):
    if not path.exists():
        return []
    data = json.loads(path.read_text(encoding='utf-8'))
    return [(a, b) for a, b in data if a]


def apply_pairs(text, pairs):
    """Ersetzt in einem Durchgang (längste Treffer zuerst). Gibt Text + Zähler zurück."""
    if not pairs:
        return text, {}
    table = {}
    for de, en in pairs:
        table.setdefault(de, en)
    keys = sorted(table, key=len, reverse=True)
    counts = dict.fromkeys(keys, 0)
    rx = re.compile('|'.join(re.escape(k) for k in keys))

    def sub(m):
        counts[m.group(0)] += 1
        return table[m.group(0)]
    return rx.sub(sub, text), counts


def js_with_dict():
    return {p.stem for p in (I18N / 'js').glob('*.json')}


def rewrite_links(text, translated_js):
    text = LINK_RE.sub(lambda m: f"{m.group('pre')}/en/{m.group('name')}{m.group('ext') or ''}", text)
    text = RATGEBER_RE.sub(lambda m: f"{m.group('pre')}/en/ratgeber/", text)
    text = re.sub(r'href="/"', 'href="/en/"', text)
    text = text.replace(f'"{ORIGIN}/"', f'"{ORIGIN}/en/"')
    for name in translated_js:
        text = re.sub(r'(src=["\'])/js/' + re.escape(name) + r'\.js', r'\1/en/js/' + name + '.js', text)
    return text


def en_url(page):
    if page == 'index.html':
        return f'{ORIGIN}/en/'
    if page == 'ratgeber/index.html':
        return f'{ORIGIN}/en/ratgeber/'
    return None


def hreflang_block(text):
    """Baut die hreflang-Zeilen aus der Canonical-Adresse der deutschen Seite."""
    m = re.search(r'<link rel="canonical" href="([^"]+)">', text)
    if not m:
        return None, None
    de = m.group(1)
    en = de.replace(ORIGIN + '/', ORIGIN + '/en/', 1)
    block = (f'\n  <link rel="alternate" hreflang="de" href="{de}">'
             f'\n  <link rel="alternate" hreflang="en" href="{en}">'
             f'\n  <link rel="alternate" hreflang="x-default" href="{de}">')
    return m.group(0), block


def prepare_source(path):
    """Deutsche Seite: hreflang und Sprach-Skript einmalig eintragen (wenn noch nicht da)."""
    text = path.read_text(encoding='utf-8')
    orig = text
    if 'hreflang=' not in text:
        canon, block = hreflang_block(text)
        if canon:
            text = text.replace(canon, canon + block, 1)
    text = text.replace('  <script src="/js/lang.js" defer></script>\n</body>', '</body>')
    if '/js/lang.js' not in text and '</head>' in text:
        text = text.replace('</head>', '  <script src="/js/lang.js"></script>\n</head>', 1)
    if text != orig:
        path.write_text(text, encoding='utf-8')
    return text


def visible_text(doc):
    doc = re.sub(r'<!--.*?-->', ' ', doc, flags=re.S)
    attrs = re.findall(r'\b(?:alt|title|placeholder|aria-label|content|value)="([^"]*)"', doc)
    scripts = re.findall(r'<script(?![^>]*src=)[^>]*>(.*?)</script>', doc, flags=re.S)
    body = re.sub(r'<(script|style)\b.*?</\1>', ' ', doc, flags=re.S)
    parts = re.split(r'<[^>]+>', body)
    out = [html.unescape(p).strip() for p in parts + attrs]
    return [p for p in out if p], scripts


def js_strings(code):
    """Zeichenketten in Skripten, die deutsch aussehen (nur als Hinweis)."""
    code = re.sub(r'/\*.*?\*/', ' ', code, flags=re.S)
    code = re.sub(r'(?m)(^|\s)//.*$', ' ', code)
    found = []
    for m in re.finditer(r"'((?:[^'\\\n]|\\.)*)'|\"((?:[^\"\\\n]|\\.)*)\"|`((?:[^`\\]|\\.)*)`", code):
        s = next(g for g in m.groups() if g is not None)
        t = re.sub(r'<[^>]+>|\$\{[^}]*\}', ' ', s)
        if len(t.strip()) > 2 and GERMAN_HINT.search(t) and not re.fullmatch(r'[\w./#?=&:-]+', t.strip()):
            found.append(s.strip()[:160])
    return found


def report(name, counts_page, leftovers, js_left):
    unused = [k for k, v in counts_page.items() if v == 0]
    print(f'\n=== {name}: {len(counts_page) - len(unused)} Einträge benutzt, {len(unused)} ohne Treffer, '
          f'{len(leftovers)} deutsche Textstellen übrig, {len(js_left)} deutsche Skript-Texte übrig')
    for k in unused:
        print('  OHNE TREFFER:', repr(k[:140]))
    for t in leftovers:
        print('  TEXT:', t[:160].replace('\n', ' '))
    for t in js_left:
        print('  SKRIPT:', t.replace('\n', ' '))


def build_page(page, common, translated_js, verbose=False):
    src = SITE / page
    text = prepare_source(src)
    key = page[:-5].replace('/', '__')
    page_pairs = load(I18N / 'pages' / f'{key}.json')
    page_keys = {a for a, _ in page_pairs}
    text, counts = apply_pairs(text, page_pairs + [(a, b) for a, b in common if a not in page_keys])
    text = text.replace('<html lang="de">', '<html lang="en">', 1)
    text = text.replace('og:locale" content="de_AT"', 'og:locale" content="en_GB"')
    text = rewrite_links(text, translated_js)
    # englische Seiten laden zusätzlich die Übersetzungen für Datenbank-Texte
    text = text.replace('<script src="/js/lang.js"></script>', '<script src="/js/en-data.js"></script>\n  <script src="/js/lang.js"></script>', 1)
    # hreflang zeigt weiter auf die deutsche Adresse, Canonical/og:url auf die englische
    text = re.sub(r'(hreflang="(?:de|x-default)" href="' + re.escape(ORIGIN) + r')/en/', r'\1/', text)
    dst = OUT / page
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_text(text, encoding='utf-8')
    if verbose:
        parts, scripts = visible_text(text)
        left = sorted({p for p in parts if GERMAN_HINT.search(p)}, key=len, reverse=True)
        js_left = sorted({s for sc in scripts for s in js_strings(sc)})
        report(page, {k: v for k, v in counts.items() if k in page_keys}, left, js_left)
    return {k: v for k, v in counts.items() if k not in page_keys}


def build_js(name, verbose=False):
    src = SITE / 'js' / f'{name}.js'
    text, counts = apply_pairs(src.read_text(encoding='utf-8'), load(I18N / 'js' / f'{name}.json'))
    text = rewrite_links(text, set())
    dst = OUT / 'js' / f'{name}.js'
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_text(text, encoding='utf-8')
    if verbose:
        report(f'js/{name}.js', counts, [], sorted(set(js_strings(text))))


def main():
    args = sys.argv[1:]
    common = load(I18N / 'common.json')
    translated_js = js_with_dict()
    if args and args[0] == '--js':
        for n in args[1:]:
            build_js(n, verbose=True)
        return
    if args:
        for a in args:
            page = a if a.endswith('.html') else a + '.html'
            build_page(page.replace('__', '/'), common, translated_js, verbose=True)
        return
    used = {}
    for page in PAGES:
        for k, v in build_page(page, common, translated_js).items():
            used[k] = used.get(k, 0) + v
    for name in sorted(translated_js):
        build_js(name)
    never = [k for k, v in used.items() if v == 0]
    print(f'{len(PAGES)} Seiten und {len(translated_js)} Skripte nach Website/en/ geschrieben.')
    for k in never:
        print('  common.json ohne Treffer:', repr(k[:120]))


if __name__ == '__main__':
    main()
