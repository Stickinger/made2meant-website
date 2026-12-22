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
  const euro = n => '€ ' + Number(n || 0).toFixed(2).replace('.', ',');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function card(p) {
    const img = p.image_url ? `<div class="pcard__img" role="img" aria-label="${esc(p.name)} mit Namen bestickt" style="background-image:url('${esc(p.image_url)}')"></div>` : `<div class="pcard__img"></div>`;
    return `<a class="pcard" href="/product.html?slug=${encodeURIComponent(p.slug)}">${img}<div class="pcard__name">${esc(p.name)}</div><div class="pcard__sub">Mit Namen bestickt · in 5–7 Werktagen bei dir</div><div class="pcard__price">${euro(p.price)}</div></a>`;
  }
  async function run() {
    const grids = document.querySelectorAll('[data-lp-grid]');
    if (!grids.length || typeof loadProducts !== 'function') return;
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
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
