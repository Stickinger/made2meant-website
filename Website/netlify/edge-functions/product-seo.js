// ============================================================
// Tinkertraum — Produktseite: SEO-Daten schon vom Server einsetzen
// Läuft bei Netlify (Edge Function) vor der Auslieferung von
// /product.html?slug=… und schreibt Titel, Beschreibung, Canonical,
// Social-Vorschau, Produktdaten für Google (JSON-LD) und eine
// Text-Vorschau direkt ins HTML. So sehen Google & Co. sofort das
// richtige Produkt und müssen dafür kein JavaScript ausführen.
// Schlägt etwas fehl, wird die normale Seite unverändert ausgeliefert.
// ============================================================
const SB_URL = 'https://xqeedhnajvftvcsjzfly.supabase.co';
const SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhxZWVkaG5hanZmdHZjc2p6Zmx5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODIzMzM4MTgsImV4cCI6MjA5NzkwOTgxOH0.Tdg6NCtiNmFwXzyRXaI5E7QX3dDdU4EToeclO0QqqTw';   // öffentlicher Anon-Key (derselbe wie in js/supabase.js)
const SITE = 'https://tinkertraum.com';

const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Reine Funktion: setzt die Produktdaten ins HTML ein (gleiche Regeln wie applyProductSEO in product.html)
// Produktdetails (Material, Maße, Pflege, Stickerei, Lieferung) – dieselben Texte wie auf der Seite:
// Standardtexte aus dem JSON-Block id="pinfo-defaults" in product.html, im Admin gepflegte Texte (own) haben Vorrang.
export function detailRows(html, p, own) {
  try {
    const m = html.match(/<script type="application\/json" id="pinfo-defaults">([\s\S]*?)<\/script>/);
    if (!m) return [];
    const info = JSON.parse(m[1]);
    const slug = String(p.slug || '').toLowerCase();
    const def = (info.items || []).find(d => new RegExp(d.match).test(slug)) || {};
    const pick = k => String((own && own[k]) || def[k] || '').trim();
    return [
      ['Material', pick('material')], ['Maße', pick('size')], ['Pflege', pick('care')],
      ['Unsere Stickerei', info.stickerei || ''], ['Lieferung', info.lieferung || ''],
    ].filter(r => r[1]);
  } catch (_) { return []; }
}

export function transform(html, p, own) {
  const url = SITE + '/product.html?slug=' + encodeURIComponent(p.slug || '');
  const title = (p.seo_title && p.seo_title.trim()) || (p.name + ' — Tinkertraum');
  const desc = String((p.seo_description && p.seo_description.trim()) || p.description || (p.name + ' – personalisiert mit Namen, liebevoll in Österreich bestickt.')).slice(0, 160);
  const img = p.image_url || SITE + '/assets/images/og-tinkertraum.jpg';
  const ld = {
    '@context': 'https://schema.org', '@type': 'Product',
    name: p.name, description: desc, image: img, url, sku: p.slug,
    brand: { '@type': 'Brand', name: 'Tinkertraum' },
    offers: {
      '@type': 'Offer', price: (Number(p.price) || 0).toFixed(2), priceCurrency: 'EUR', url,
      availability: (p.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock'),
    },
  };
  const attr = (id, name, val) => {
    const re = new RegExp('(<[^>]*\\bid="' + id + '"[^>]*\\b' + name + '=")[^"]*(")');
    html = html.replace(re, (_, a, b) => a + esc(val) + b);
  };
  html = html.replace(/<title>[^<]*<\/title>/, () => '<title>' + esc(title) + '</title>');
  attr('seo-desc', 'content', desc);
  attr('seo-canonical', 'href', url);
  attr('seo-og-title', 'content', title);
  attr('seo-og-desc', 'content', desc);
  attr('seo-og-url', 'content', url);
  attr('seo-og-image', 'content', img);
  html = html.replace(/(<script type="application\/ld\+json" id="seo-jsonld">)[\s\S]*?(<\/script>)/,
    (_, a, b) => a + JSON.stringify(ld).replace(/</g, '\\u003c') + b);
  // Text-Vorschau im Seiteninhalt (wird vom Seiten-Skript beim Laden ersetzt)
  const price = (Number(p.price) || 0).toFixed(2).replace('.', ',');
  const pre = '<h1 class="pinfo__title">' + esc(p.name) + '</h1>'
    + (p.description ? '<p>' + esc(p.description) + '</p>' : '')
    + (Array.isArray(p.colors) && p.colors.length ? '<p>Farben: ' + esc(p.colors.join(', ')) + '</p>' : '')
    + '<p>€ ' + price + ' inkl. MwSt. – mit Namen und Motiv bestickt in Österreich.</p>';
  html = html.replace(/<p class="loading">Produkt wird geladen…<\/p>/, () => pre);
  // Produktdetails schon im HTML (das Seiten-Skript schreibt dieselbe Liste beim Laden neu)
  const rows = detailRows(html, p, own);
  if (rows.length) {
    const list = rows.map((r, i) => '<details class="pdetails__item"' + (i === 0 ? ' open' : '') + '><summary>' + esc(r[0]) + '</summary><p>'
      + esc(r[1]).replace(/\n/g, '<br>') + (/GOTS/.test(r[1]) ? ' <a href="/qualitaet.html#gots">Was bedeutet GOTS?</a>' : '') + '</p></details>').join('');
    html = html.replace('<section class="pdetails" id="pdetails" hidden ', () => '<section class="pdetails" id="pdetails" ')
      .replace('<div class="pdetails__list" id="pdetails-list"></div>', () => '<div class="pdetails__list" id="pdetails-list">' + list + '</div>');
  }
  return html;
}

export default async (request, context) => {
  const slug = new URL(request.url).searchParams.get('slug');
  if (!slug) return context.next();

  // Immer die volle Seite holen (kein „304 unverändert“), damit wir sie umschreiben können
  const headers = new Headers(request.headers);
  headers.delete('if-none-match');
  headers.delete('if-modified-since');
  const res = await context.next(new Request(request, { headers }));
  if (res.status !== 200 || !(res.headers.get('content-type') || '').includes('text/html')) return res;

  let p = null, own = null;
  const sbHeaders = { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY };
  // Im Admin gepflegte Produktdetails (optional; fehlt das, gelten die Standardtexte)
  const ownReq = fetch(SB_URL + '/rest/v1/settings?select=value&key=eq.site_images&limit=1', { headers: sbHeaders, signal: AbortSignal.timeout(2500) })
    .then(r => r.ok ? r.json() : null).then(rows => rows && rows[0] && rows[0].value && rows[0].value.product_info || null).catch(() => null);
  try {
    const api = SB_URL + '/rest/v1/products?select=slug,name,description,price,stock,image_url,seo_title,seo_description,colors'
      + '&active=eq.true&limit=1&slug=eq.' + encodeURIComponent(slug);
    const r = await fetch(api, { headers: sbHeaders, signal: AbortSignal.timeout(2500) });
    if (r.ok) { const rows = await r.json(); p = rows && rows[0]; }
  } catch (_) { /* Datenbank nicht erreichbar → normale Seite */ }
  if (!p || !p.name) return res;
  const info = await ownReq;
  own = info && info[p.slug] || null;

  const out = new Headers(res.headers);
  out.delete('content-length');
  out.delete('etag');
  return new Response(transform(await res.text(), p, own), { status: 200, headers: out });
};

export const config = { path: ['/product.html', '/product'], onError: 'bypass' };
