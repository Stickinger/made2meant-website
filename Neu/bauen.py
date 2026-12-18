"""Baut die neue Version: echter Shop (../Website) + neue Seiten (seiten/) + gemeinsamer Kopf und Fuß (teile/) -> dist/.
Alle Daten (Garne, Stickstellen, Preise) kommen aus dem echten Shop. Bricht ab, wenn etwas nicht mehr passt."""
import re, shutil, sys
sys.dont_write_bytecode = True
sys.path.insert(0, __file__.rsplit('/', 1)[0] if '/' in __file__ else '.')
from pathlib import Path
from aenderungen import AENDERUNGEN

HIER = Path(__file__).resolve().parent
SHOP, NEU = HIER.parent / 'Website', HIER / 'seiten'
ZIEL = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else HIER / 'dist'
OHNE = shutil.ignore_patterns('admin', 'supabase', 'netlify', '*.sql', '*.md', 'sitemap.xml', 'llms.txt', 'robots.txt', '.DS_Store', 'Gantari*')

if ZIEL.exists(): shutil.rmtree(ZIEL)
shutil.copytree(SHOP, ZIEL, ignore=OHNE)
shutil.copytree(NEU, ZIEL, dirs_exist_ok=True, ignore=shutil.ignore_patterns('.DS_Store'))

# Garnfarben, Stickstellen und Stickpreis aus der echten Produktseite holen
quelle = (SHOP / 'product.html').read_text('utf-8')
def hole(muster):
    m = re.search(muster, quelle, re.S | re.M)
    if not m: sys.exit('product.html: nicht gefunden: ' + muster)
    return m.group(0)
daten = '\n'.join(hole(m) for m in (r'^    const THREAD_COLORS = .*?^    \][^\n]*;', r'^    const TEXTILE_STAGES = .*?^    \];', r'^    const PIMG = [^\n]*', r'^    const WHOLE_PHOTOS = .*?^    \];', r'^    const STITCH_PRICE = [^\n]*', r'^    const MOTIF_TIER_PRICES = [^\n]*'))
(ZIEL / 'js/daten.js').write_text('// Automatisch aus dem echten Shop übernommen (Neu/bauen.py)\nwindow.M2MDaten = (function () {\n' + daten + '\n    return { garne: THREAD_COLORS, stufen: TEXTILE_STAGES, ganz: WHOLE_PHOTOS, stickpreis: STITCH_PRICE, tierpreis: MOTIF_TIER_PRICES.klein };\n})();\n', 'utf-8')

for seite, alt, neu in AENDERUNGEN:
    f = ZIEL / seite; s = f.read_text('utf-8')
    if s.count(alt) != 1: sys.exit(f'{seite}: {s.count(alt)} Treffer statt 1 für: {alt[:90]}')
    f.write_text(s.replace(alt, neu), 'utf-8')

# Gemeinsamer Kopf, Fuß und Look
kopf, fuss = ((HIER / 'teile' / n).read_text('utf-8').strip() for n in ('kopf.html', 'fuss.html'))
ENDE = '<footer class="footer ende">\n    <p class="gross"><span class="stick" id="fussname"></span> <span id="fusssatz">Made personal. Meant forever.</span></p>\n    ' + fuss + '\n  </footer>'
for f in ZIEL.rglob('*.html'):
    s = re.sub(r'stitch-font\.js(\?v=\d+)?', 'stitch-font.js?v=2', f.read_text('utf-8')); start = f == ZIEL / 'index.html'
    skripte = ('' if 'stitch-font.js' in s and start else '<script src="/js/stitch-font.js?v=2"></script>') + '<script src="/js/daten.js"></script><script src="/js/neu.js"></script>'
    a, e = s.find('<nav class="navbar">'), 0
    if a < 0: print('ohne Kopf:', f.relative_to(ZIEL)); continue
    e, b = s.index('</nav>', a) + 6, s.rfind('<div class="announcebar">', 0, a)
    s = s[:b if b >= 0 else a] + kopf + '\n' + skripte + s[e:]
    if start:
        s, n = re.subn(r'<div class="fuss"></div>', lambda m: fuss, s); css = '<link rel="stylesheet" href="/css/teile.css">'
    else:
        s, n = re.subn(r'<footer class="footer">.*?</footer>', lambda m: ENDE, s, count=1, flags=re.S)
        if not n: s, n = re.subn(r'</main>', lambda m: '</main>\n  ' + ENDE, s, count=1)
        css = '<link rel="stylesheet" href="/css/teile.css"><link rel="stylesheet" href="/css/neu.css">'
        s = re.sub(r'<link rel="stylesheet" href="/css/design-v2.css[^"]*">', lambda m: m.group(0) + css, s, count=1)
        if '/css/neu.css' not in s: sys.exit(f'{f}: Look fehlt')
    if n != 1: sys.exit(f'{f}: kein Fuß')
    f.write_text(s, 'utf-8')

# Google Tag Manager und Meta Pixel raus. Ohne Dienste zeigt consent.js auch kein Cookie-Fenster.
p = ZIEL / 'js/consent.js'
s, n = re.subn(r'const TRACKING = \{.*?\n  \};', "const TRACKING = { ga4: '', googleAds: '', gtm: [], metaPixel: '', tiktokPixel: '' };", p.read_text('utf-8'), flags=re.S)
if n != 1: sys.exit('consent.js: Dienste nicht gefunden')
p.write_text(s, 'utf-8')

# Sperre als allererstes Skript in jede Seite, dazu "nicht bei Google zeigen"
sperre = (NEU / 'js/testversion.js').read_text('utf-8')
for f in ZIEL.rglob('*.html'):
    s = f.read_text('utf-8')
    s = re.sub(r'<meta name="robots"[^>]*>\s*', '', s)
    s, n = re.subn(r'<head>', lambda m: '<head>\n<meta charset="utf-8">\n<meta name="robots" content="noindex,nofollow">\n<script>' + sperre + '</script>', s, count=1)
    if n != 1: sys.exit(f'{f}: kein <head>')
    f.write_text(s, 'utf-8')

(ZIEL / 'robots.txt').write_text('User-agent: *\nAllow: /\n', 'utf-8')   # lesen erlaubt, damit Google das noindex sieht

f = ZIEL / '_redirects'
f.write_text('\n'.join(z for z in f.read_text('utf-8').splitlines() if not re.search(r'\.(sql|md)\b|supabase|/admin|sitemap', z)) + '\n', 'utf-8')
f = ZIEL / '_headers'
s = re.sub(r'(?m)^(#[^\n]*\n)?/admin[^\n]*\n(?:[ \t]+[^\n]*\n)+', '', f.read_text('utf-8'))
s, n = re.subn(r"Content-Security-Policy: frame-ancestors 'none';", "X-Robots-Tag: noindex, nofollow\n  Content-Security-Policy: script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; frame-ancestors 'none';", s)
if n != 1: sys.exit('_headers: Regel nicht gefunden')
f.write_text(s, 'utf-8')

for weg in ('admin', 'supabase', 'netlify'):
    if (ZIEL / weg).exists(): sys.exit(weg + ' darf nicht in die Testversion')
print('Testversion fertig:', sum(1 for x in ZIEL.rglob('*') if x.is_file()), 'Dateien')
