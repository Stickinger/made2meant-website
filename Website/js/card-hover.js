// ============================================================
// made2meant — Produktkarten: beim Darüberfahren mit der Maus
// laufen die Produktfotos langsam nacheinander durch (weiches Überblenden).
// Die Fotos kommen aus window.cardPhotos[produktId] = [{ url, color }]
// (wird in shop.html / index.html beim Laden der Produktbilder gefüllt).
// Nur mit Maus (kein Touch) und nicht bei „Bewegung reduzieren".
// ============================================================
(function () {
  const HOLD = 2600, FADE = 1300, FIRST = 900;   // ms: Standzeit, Überblenden, Wartezeit vor dem ersten Wechsel
  if (!window.matchMedia || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  window.cardPhotos = window.cardPhotos || {};

  const css = document.createElement('style');
  css.textContent = '.pcard__img{position:relative}.pcard__fade{position:absolute;inset:0;z-index:0;border-radius:inherit;background-size:cover;background-position:center;opacity:0;transition:opacity ' + FADE + 'ms ease;pointer-events:none}.pcard__fade.on{opacity:1}.pcard__img>:not(.pcard__fade){z-index:1}';
  document.head.appendChild(css);

  let run = null;   // { card, box, list, i, timer, layers }
  const bgUrl = el => { const m = /url\((['"]?)(.*?)\1\)/.exec(el.style.backgroundImage || ''); return m ? m[2] : ''; };
  const same = (a, b) => a && b && (a === b || a.split('?')[0] === b.split('?')[0]);

  function photosFor(pid, current) {
    const all = (window.cardPhotos[pid] || []).filter(p => p && p.url);
    const hit = all.find(p => same(p.url, current));
    const color = hit && hit.color;
    // gezeigte Farbe: ihre Fotos + allgemeine Fotos; sonst allgemeine Fotos, zur Not alle
    let list = color ? all.filter(p => p.color === color || !p.color) : all.filter(p => !p.color);
    if (list.length < 2 && !color) list = all;
    const urls = [];
    [current, ...list.map(p => p.url)].forEach(u => { if (u && !urls.some(x => same(x, u))) urls.push(u); });
    return urls;
  }
  function stop() {
    if (!run) return;
    const r = run; run = null;
    clearTimeout(r.timer);
    r.layers.forEach(l => { l.classList.remove('on'); setTimeout(() => l.remove(), FADE + 50); });
  }
  function next() {
    const r = run; if (!r) return;
    if (!r.box.isConnected) { stop(); return; }
    r.i = (r.i + 1) % r.list.length;
    const url = r.list[r.i], im = new Image();
    im.onload = im.onerror = () => {
      if (run !== r) return;
      const layer = document.createElement('div'); layer.className = 'pcard__fade';
      layer.style.backgroundImage = "url('" + url.replace(/'/g, '%27') + "')";
      r.box.insertBefore(layer, r.box.firstChild);
      void layer.offsetWidth; layer.classList.add('on');
      r.layers.push(layer);
      // ältere Ebenen wegräumen, sobald die neue ganz sichtbar ist
      setTimeout(() => { while (r.layers.length > 1) { const old = r.layers.shift(); old.remove(); } }, FADE + 60);
      r.timer = setTimeout(next, HOLD + FADE);
    };
    im.src = url;
  }
  function start(card) {
    const box = card.querySelector('.pcard__img'); if (!box) return;
    const holder = card.closest('[data-pid]'); if (!holder) return;
    const list = photosFor(holder.dataset.pid, bgUrl(box));
    if (list.length < 2) return;
    run = { card, box, list, i: 0, layers: [], timer: setTimeout(next, FIRST) };
  }
  document.addEventListener('mouseover', e => {
    const card = e.target.closest && e.target.closest('.pcard');
    if (!card) return;
    if (e.target.closest('.pcard__sw')) { if (run) stop(); return; }   // Farbpunkte zeigen ihr eigenes Foto
    if (run && run.card === card && run.box.isConnected) return;
    stop(); start(card);
  });
  document.addEventListener('mouseout', e => {
    if (!run) return;
    const to = e.relatedTarget;
    if (!to || !run.card.contains(to)) stop();
  });
})();
