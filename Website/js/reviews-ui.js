// Tinkertraum — Bewertungs-Slider: Pfeile, „Weiterlesen" und Pop-up (Startseite + Shop)
// Bewertungen: „Weiterlesen" nur zeigen, wenn der Text wirklich abgeschnitten ist
function markLongReviews() {
  document.querySelectorAll('.revcard').forEach(c => { const t = c.querySelector('.revcard__text'), b = c.querySelector('.revcard__more'); if (t && b) b.hidden = t.scrollHeight <= t.clientHeight + 2; });
}
window.addEventListener('load', markLongReviews); window.addEventListener('resize', markLongReviews);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(markLongReviews);
// Pfeile: eine „Seite" weiter; am Rand verschwindet der jeweilige Pfeil
function revStep(d) { const g = document.getElementById('revgrid'); if (g) g.scrollBy({ left: d * g.clientWidth, behavior: 'smooth' }); }
function revNavState() {
  const g = document.getElementById('revgrid'); if (!g) return;
  const p = document.querySelector('.revnav--prev'), n = document.querySelector('.revnav--next');
  if (p) p.disabled = g.scrollLeft < 8; if (n) n.disabled = g.scrollLeft + g.clientWidth > g.scrollWidth - 8;
}
(function () { const g = document.getElementById('revgrid'); if (!g) return;
  g.addEventListener('scroll', revNavState, { passive: true }); window.addEventListener('resize', revNavState); window.addEventListener('load', revNavState); revNavState();
  g.addEventListener('keydown', e => { if (e.key === 'ArrowRight') { e.preventDefault(); revStep(1); } if (e.key === 'ArrowLeft') { e.preventDefault(); revStep(-1); } }); })();
function openReview(btn) {
  const c = btn.closest('.revcard'); if (!c) return;
  let o = document.getElementById('revpop');
  if (!o) {
    o = document.createElement('div'); o.id = 'revpop'; o.className = 'revpop'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', 'Bewertung');
    o.addEventListener('click', e => { if (e.target === o || e.target.closest('.revpop__x')) closeReview(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeReview(); });
    document.body.appendChild(o);
  }
  const all = document.querySelector('.revmore a');
  o.innerHTML = '<div class="revpop__box"><button type="button" class="revpop__x" aria-label="Schließen">×</button><div class="revpop__stars" aria-hidden="true"></div><p class="revpop__who"></p><p class="revpop__text"></p><div class="revpop__photos"></div>'
    + (all ? '<a class="revpop__all" target="_blank" rel="noopener">Alle Bewertungen auf Google lesen →</a>' : '') + '</div>';
  o.querySelector('.revpop__stars').textContent = c.querySelector('.revcard__stars').textContent;
  o.querySelector('.revpop__who').textContent = c.querySelector('.revcard__who').textContent + ' · Google-Bewertung';
  o.querySelector('.revpop__text').textContent = c.querySelector('.revcard__text').textContent;
  { const ph = o.querySelector('.revpop__photos'), imgs = [...c.querySelectorAll('.revcard__photos img')];
    imgs.forEach(im => { const n = document.createElement('img'); n.src = im.getAttribute('src'); n.alt = im.alt; ph.appendChild(n); });
    if (!imgs.length) ph.remove(); }
  if (all) o.querySelector('.revpop__all').href = all.href;
  o.hidden = false; document.body.style.overflow = 'hidden'; o.querySelector('.revpop__x').focus();
}
function closeReview() { const o = document.getElementById('revpop'); if (o) o.hidden = true; document.body.style.overflow = ''; }
