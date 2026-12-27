// Beispiel-Fotos: zeigt die Galerie-Fotos aller aktiven Produkte (aus der Shop-Datenbank).
// Auf /beispiele.html als Raster mit Filter, auf der Startseite als Streifen (#bsp-strip).
(async function () {
  const grid = document.getElementById('bsp-grid'), chips = document.getElementById('bsp-chips'), strip = document.getElementById('bsp-strip');
  if (!grid && !strip) return;
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fail = () => { if (grid) grid.innerHTML = '<p class="bsp-empty">Die Fotos konnten gerade nicht geladen werden. <a href="/shop.html">Zu den Produkten →</a></p>'; if (strip) { const s = strip.closest('section'); if (s) s.style.display = 'none'; } };
  let prods, aus = new Set(), haupt = {};
  try {
    // Im Admin abgewählte Fotos (Produkt bearbeiten → Bilder → „Bei Beispielen“): settings.site_images.bsp_hidden
    const [{ data, error }, set] = await Promise.all([
      db.from('products').select('slug, name, image_url, product_images(url, option_values, sort_order)').eq('active', true).order('name'),
      db.from('settings').select('value').eq('key', 'site_images').maybeSingle().then(r => r, () => null),
    ]);
    if (error) throw error;
    prods = data || [];
    const h = set && set.data && set.data.value && set.data.value.bsp_hidden;
    if (h) Object.values(h).forEach(l => (l || []).forEach(u => aus.add(u)));
    haupt = (set && set.data && set.data.value && set.data.value.bsp_main) || {};   // Hauptbild als Beispiel angekreuzt
  } catch (_) { return fail(); }
  // Nur Galerie-Fotos (ohne Farb-Zuordnung) – die Farbvarianten zeigen das unbestickte Stück.
  const leer = v => !v || !Object.keys(v).length;
  prods = prods.map(p => ({ slug: p.slug, name: p.name, fotos: (p.product_images || []).filter(i => i.url && leer(i.option_values) && !aus.has(i.url)).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0)).map(i => i.url) }))
    .map((p, k) => { const m = prods[k].image_url; if (haupt[p.slug] && m && !p.fotos.includes(m)) p.fotos.unshift(m); return p; })
    .filter(p => p.fotos.length);
  if (!prods.length) return fail();
  const item = (p, url, cls) => `<button type="button" class="${cls}" data-slug="${esc(p.slug)}" data-gal-src="${esc(url)}" data-gal-cap="${esc(p.name)}"><img src="${esc(url)}" alt="Beispiel: ${esc(p.name)} mit Namen bestickt" loading="lazy" decoding="async" width="260" height="260"><span>${esc(p.name)}</span></button>`;

  if (strip) {
    // je Produkt das erste Foto, höchstens 8
    strip.innerHTML = prods.slice(0, 8).map(p => item(p, p.fotos[0], 'bsp-tile')).join('');
  }
  if (grid) {
    // Fotos reihum mischen, damit nicht zehnmal dasselbe Produkt untereinander steht
    const alle = [], max = Math.max(...prods.map(p => p.fotos.length));
    for (let k = 0; k < max; k++) prods.forEach(p => { if (p.fotos[k]) alle.push([p, p.fotos[k]]); });
    let aktiv = '';
    const zeichne = () => {
      chips.innerHTML = [['', 'Alle']].concat(prods.map(p => [p.slug, p.name])).map(([s, n]) => `<button type="button" class="bsp-chip ${s === aktiv ? 'on' : ''}" data-f="${esc(s)}" aria-pressed="${s === aktiv}">${esc(n)}</button>`).join('');
      grid.innerHTML = alle.filter(([p]) => !aktiv || p.slug === aktiv).map(([p, u]) => item(p, u, 'bsp-item')).join('');
    };
    chips.addEventListener('click', e => { const b = e.target.closest('.bsp-chip'); if (!b) return; aktiv = b.dataset.f; zeichne(); });
    zeichne();
  }
})();
