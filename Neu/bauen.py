"""Baut die Testversion: alter Shop (../Website) + neue Seiten (seiten/) -> dist/. Bricht ab, wenn eine Sperre nicht greift."""
import re, shutil, sys
from pathlib import Path

HIER = Path(__file__).resolve().parent
SHOP, NEU = HIER.parent / 'Website', HIER / 'seiten'
ZIEL = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else HIER / 'dist'
OHNE = shutil.ignore_patterns('admin', 'supabase', 'netlify', '*.sql', '*.md', 'sitemap.xml', 'llms.txt', 'robots.txt', '.DS_Store', 'Gantari*')

if ZIEL.exists(): shutil.rmtree(ZIEL)
shutil.copytree(SHOP, ZIEL, ignore=OHNE)
shutil.copytree(NEU, ZIEL, dirs_exist_ok=True, ignore=shutil.ignore_patterns('.DS_Store'))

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
