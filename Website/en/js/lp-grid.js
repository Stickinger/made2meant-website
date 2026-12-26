// ============================================================
// Tinkertraum — Produktkarten auf Themen-Seiten
// Füllt jedes Element mit [data-lp-grid] mit Produktkarten.
//   data-slugs="a,b,c"  → genau diese Produkte, in dieser Reihenfolge
//   ohne data-slugs     → alle Einzelprodukte (keine Sets)
// Im HTML steht bereits eine einfache Linkliste als Ersatz – sie bleibt
// stehen, falls die Datenbank nicht antwortet (und ist für Google lesbar).
// Braucht: js/supabase.js und js/products.js
// ============================================================
(function () {
  const euro = n => '€' + Number(n || 0).toFixed(2);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function card(p) {
    const img = p.image_url ? `<div class="pcard__img" role="img" aria-label="${esc(p.name)} embroidered with a name" style="background-image:url('${esc(p.image_url)}')"></div>` : `<div class="pcard__img"></div>`;
    return `<a class="pcard" href="/en/product.html?slug=${encodeURIComponent(p.slug)}">${img}<div class="pcard__name">${esc(p.name)}</div><div class="pcard__sub">Embroidered with a name · with you in 5–7 working days</div><div class="pcard__price">${euro(p.price)}</div></a>`;
  }
  async function run() {
    const grids = document.querySelectorAll('[data-lp-grid]');
    const neu = document.querySelector('.lp-idea[data-slug], [data-lp-photo], [data-lp-photos]');
    if ((!grids.length && !neu) || typeof loadProducts !== 'function') return;
    const all = await loadProducts();
    if (!all.length) return;   // Linkliste stehen lassen
    grids.forEach(g => {
      const want = (g.dataset.slugs || '').split(',').map(s => s.trim()).filter(Boolean);
      const list = want.length
        ? want.map(s => all.find(p => p.slug === s)).filter(Boolean)
        : all.filter(p => p.category_slug !== 'bundles');
      if (!list.length) return;
      g.classList.add('pgrid');
      g.innerHTML = list.map(card).join('');
    });
    fotos(all);
  }

  // ── Themen-Seiten im neuen Aufbau ──
  //   .lp-idea[data-slug]        → Foto und Preis des Produkts in die Ideen-Karte
  //   [data-lp-photo="slug"]     → ein Foto (das Produktfoto; mit data-n="2" das dritte Galerie-Foto)
  //   [data-lp-photos="a,b,c"]   → Streifen mit Galerie-Fotos dieser Produkte (bestickte Beispiele)
  // Der Abschnitt um den Streifen ist im HTML ausgeblendet und erscheint erst, wenn Fotos da sind.
  async function fotos(all) {
    const bySlug = {}; all.forEach(p => { bySlug[p.slug] = p; });
    const img = (url, alt, sofort) => `<img src="${esc(url)}" alt="${esc(alt)}" ${sofort ? '' : 'loading="lazy" '}decoding="async">`;
    document.querySelectorAll('.lp-idea[data-slug]').forEach(a => {
      const p = bySlug[a.dataset.slug]; if (!p) return;
      const box = a.querySelector('.lp-idea__img'), pr = a.querySelector('.lp-idea__price');
      if (box && p.image_url) box.innerHTML = img(p.image_url, '');
      if (pr) pr.textContent = euro(p.price);
    });
    const one = document.querySelectorAll('[data-lp-photo]'), many = document.querySelectorAll('[data-lp-photos]');
    if (!one.length && !many.length) return;
    let gal = {};
    try {
      const { data } = await db.from('products').select('slug, product_images(url, option_values, sort_order)').eq('active', true);
      const leer = v => !v || !Object.keys(v).length;
      (data || []).forEach(p => { gal[p.slug] = (p.product_images || []).filter(i => i.url && leer(i.option_values)).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0)).map(i => i.url); });
    } catch (_) { gal = {}; }
    one.forEach(el => {
      const p = bySlug[el.dataset.lpPhoto], g = gal[el.dataset.lpPhoto] || [];
      const url = (el.dataset.n ? g[Number(el.dataset.n)] : null) || (p && p.image_url) || g[0];
      if (url) el.innerHTML = img(url, '', el.classList.contains('lp-hero__img'));
    });
    many.forEach(el => {
      const slugs = el.dataset.lpPhotos.split(',').map(s => s.trim()).filter(s => bySlug[s] && (gal[s] || []).length);
      const max = Number(el.dataset.max) || 6, out = [];
      const tief = Math.max(0, ...slugs.map(s => gal[s].length));
      for (let k = 0; k < tief && out.length < max; k++) slugs.forEach(s => { if (gal[s][k] && out.length < max) out.push([s, gal[s][k]]); });
      if (!out.length) return;
      el.innerHTML = out.map(([s, url]) => `<button type="button" data-gal-src="${esc(url)}" data-gal-cap="${esc(bySlug[s].name)}">${img(url, 'Example: ' + bySlug[s].name + ' embroidered with a name')}</button>`).join('');
      const sec = el.closest('section'); if (sec) sec.hidden = false;
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
