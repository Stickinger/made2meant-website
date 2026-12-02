// ============================================================
// made2meant — Produktseite: SEO-Daten schon vom Server einsetzen
// Läuft bei Netlify (Edge Function) vor der Auslieferung von
// /product.html?slug=… und schreibt Titel, Beschreibung, Canonical,
// Social-Vorschau, Produktdaten für Google (JSON-LD) und eine
// Text-Vorschau direkt ins HTML. So sehen Google & Co. sofort das
// richtige Produkt und müssen dafür kein JavaScript ausführen.
// Schlägt etwas fehl, wird die normale Seite unverändert ausgeliefert.
// ============================================================
const SB_URL = 'https://xqeedhnajvftvcsjzfly.supabase.co';
const SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhxZWVkaG5hanZmdHZjc2p6Zmx5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODIzMzM4MTgsImV4cCI6MjA5NzkwOTgxOH0.Tdg6NCtiNmFwXzyRXaI5E7QX3dDdU4EToeclO0QqqTw';   // öffentlicher Anon-Key (derselbe wie in js/supabase.js)
const SITE = 'https://made2meant.com';

const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Reine Funktion: setzt die Produktdaten ins HTML ein (gleiche Regeln wie applyProductSEO in product.html)
export function transform(html, p) {
  const url = SITE + '/product.html?slug=' + encodeURIComponent(p.slug || '');
  const title = (p.seo_title && p.seo_title.trim()) || (p.name + ' — made2meant');
  const desc = String((p.seo_description && p.seo_description.trim()) || p.description || (p.name + ' – personalisiert mit Namen, liebevoll in Österreich bestickt.')).slice(0, 160);
  const img = p.image_url || SITE + '/assets/images/og-made2meant.jpg';
  const ld = {
    '@context': 'https://schema.org', '@type': 'Product',
    name: p.name, description: desc, image: img, url, sku: p.slug,
    brand: { '@type': 'Brand', name: 'made2meant' },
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
    + '<p>€ ' + price + ' inkl. MwSt. – mit Namen und Motiv bestickt in Österreich.</p>';
  html = html.replace(/<p class="loading">Produkt wird geladen…<\/p>/, () => pre);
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

  let p = null;
  try {
    const api = SB_URL + '/rest/v1/products?select=slug,name,description,price,stock,image_url,seo_title,seo_description'
      + '&active=eq.true&limit=1&slug=eq.' + encodeURIComponent(slug);
    const r = await fetch(api, { headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY }, signal: AbortSignal.timeout(2500) });
    if (r.ok) { const rows = await r.json(); p = rows && rows[0]; }
  } catch (_) { /* Datenbank nicht erreichbar → normale Seite */ }
  if (!p || !p.name) return res;

  const out = new Headers(res.headers);
  out.delete('content-length');
  out.delete('etag');
  return new Response(transform(await res.text(), p), { status: 200, headers: out });
};

export const config = { path: ['/product.html', '/product'], onError: 'bypass' };
