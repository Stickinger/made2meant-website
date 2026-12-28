// ============================================================
// Tinkertraum — Foto-Galerie zum Ansehen
// Jedes Element mit [data-gal-src] öffnet beim Antippen das Foto groß.
// Blättern geht durch alle Fotos im selben Behälter [data-gal].
//   data-gal-src  → Adresse des Fotos
//   data-gal-cap  → Text unter dem Foto (z. B. Produktname)
//   data-slug     → Produkt zum Foto: dann steht unter dem großen Foto ein Knopf, der direkt in den Gestalter führt.
// Die kleinen Fotos selbst führen nirgends hin – sie öffnen nur die große Ansicht.
// ============================================================
(function () {
  let box, pic, cap, cta, liste = [], pos = 0, zurueck = null;
  function bauen() {
    box = document.createElement('div');
    box.className = 'gal'; box.hidden = true;
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Foto-Galerie');
    box.innerHTML = '<button type="button" class="gal__x" aria-label="Schließen">×</button>'
      + '<button type="button" class="gal__nav gal__nav--prev" aria-label="Vorheriges Foto"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>'
      + '<figure class="gal__fig"><img class="gal__img" alt=""><figcaption class="gal__cap"></figcaption><a class="gal__cta btn btn--primary" hidden>Selbst gestalten →</a></figure>'
      + '<button type="button" class="gal__nav gal__nav--next" aria-label="Nächstes Foto"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>';
    document.body.appendChild(box);
    pic = box.querySelector('.gal__img'); cap = box.querySelector('.gal__cap'); cta = box.querySelector('.gal__cta');
    box.addEventListener('click', e => {
      if (e.target.closest('.gal__nav--prev')) return zeig(pos - 1);
      if (e.target.closest('.gal__nav--next')) return zeig(pos + 1);
      if (e.target.closest('.gal__cta')) { document.documentElement.style.overflow = ''; return; }   // Link zum Produkt normal folgen
      if (e.target.closest('.gal__x') || !e.target.closest('.gal__fig')) zu();
    });
    let x0 = null;
    box.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
    box.addEventListener('touchend', e => { if (x0 == null) return; const d = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(d) > 45) zeig(pos + (d < 0 ? 1 : -1)); }, { passive: true });
  }
  function zeig(i) {
    if (!liste.length) return;
    pos = (i + liste.length) % liste.length;
    const el = liste[pos];
    pic.src = el.dataset.galSrc; pic.alt = el.dataset.galCap || '';
    cap.textContent = el.dataset.galCap || '';
    const slug = el.dataset.slug || '';
    cta.hidden = !slug; box.classList.toggle('gal--cta', !!slug);
    if (slug) { cta.href = '/product.html?slug=' + encodeURIComponent(slug) + '&gestalten=1'; cta.setAttribute('aria-label', (el.dataset.galCap ? el.dataset.galCap + ': ' : '') + 'selbst gestalten'); }
    box.classList.toggle('gal--one', liste.length < 2);
  }
  function auf(el) {
    if (!box) bauen();
    const wrap = el.closest('[data-gal]') || document;
    liste = Array.from(wrap.querySelectorAll('[data-gal-src]'));
    zurueck = el;
    box.hidden = false; document.documentElement.style.overflow = 'hidden';
    zeig(Math.max(0, liste.indexOf(el)));
    box.querySelector('.gal__x').focus();
  }
  function zu() {
    if (!box || box.hidden) return;
    box.hidden = true; document.documentElement.style.overflow = '';
    if (zurueck) zurueck.focus();
  }
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-gal-src]');
    if (el && !el.closest('.gal')) { e.preventDefault(); auf(el); }
  });
  document.addEventListener('keydown', e => {
    if (!box || box.hidden) return;
    if (e.key === 'Escape') zu();
    else if (e.key === 'ArrowLeft') zeig(pos - 1);
    else if (e.key === 'ArrowRight') zeig(pos + 1);
    else if (e.key === 'Tab') { // Tasten-Fokus bleibt im Fenster
      const f = Array.from(box.querySelectorAll('button, a[href]')).filter(b => b.offsetParent !== null);
      const a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    }
  });
})();
