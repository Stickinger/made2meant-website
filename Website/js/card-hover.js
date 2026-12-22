// ============================================================
// Tinkertraum — Produktkarten: Fotos durchblättern
// • Maus über der Karte: die Fotos laufen langsam von selbst durch (weiches Überblenden).
// • Kleine Pfeile links/rechts: der Kunde blättert selbst (auch am Handy).
// Die Fotos kommen aus window.cardPhotos[produktId] = [{ url, color }]
// (wird in shop.html / index.html beim Laden der Produktbilder gefüllt).
// ============================================================
(function () {
  const HOLD = 2600, FADE = 1300, FIRST = 900, QUICK = 380;   // ms: Standzeit, Überblenden, Wartezeit vor dem ersten Wechsel, Überblenden beim Klick
  const mm = q => !!(window.matchMedia && matchMedia(q).matches);
  const CAN_HOVER = mm('(hover: hover) and (pointer: fine)');
  window.cardPhotos = window.cardPhotos || {};

  const css = document.createElement('style');
  css.textContent =
    '.pcard__img{position:relative}' +
    '.pcard__fade{position:absolute;inset:0;z-index:0;border-radius:inherit;background-size:cover;background-position:center;opacity:0;transition:opacity ' + FADE + 'ms ease;pointer-events:none}' +
    '.pcard__fade.quick{transition-duration:' + QUICK + 'ms}.pcard__fade.on{opacity:1}' +
    '.pcard__img>:not(.pcard__fade){z-index:1}' +
    '.pcard__nav{position:absolute;top:50%;z-index:3!important;width:30px;height:30px;margin-top:-15px;padding:0;border:0;border-radius:50%;background:rgba(255,255,255,.9);color:#2b1d17;box-shadow:0 1px 5px rgba(0,0,0,.18);display:flex;align-items:center;justify-content:center;cursor:pointer;opacity:0;transition:opacity .25s ease,background .2s ease;-webkit-tap-highlight-color:transparent}' +
    '.pcard__nav svg{width:14px;height:14px;display:block}' +
    '.pcard__nav--prev{left:8px}.pcard__nav--next{right:8px}' +
    '.pcard__nav:hover{background:#fff}' +
    '.pcard:hover .pcard__nav,.pcard__nav:focus-visible{opacity:1}' +
    '@media (hover:none),(pointer:coarse){.pcard__nav{opacity:.92;width:28px;height:28px;margin-top:-14px}}' +
    '.pcard__dots{position:absolute;left:0;right:0;bottom:8px;z-index:3!important;display:flex;justify-content:center;gap:4px;pointer-events:none;opacity:0;transition:opacity .25s ease}' +
    '.pcard:hover .pcard__dots,.pcard__dots.show{opacity:1}' +
    '.pcard__dots i{width:5px;height:5px;border-radius:50%;background:rgba(255,255,255,.75);box-shadow:0 0 2px rgba(0,0,0,.35)}.pcard__dots i.on{background:#2b1d17}';
  document.head.appendChild(css);

  const ARROW = d => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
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

  // Zustand je Bild-Kasten: { box, list, i, layers, timer, auto }
  const states = new WeakMap();
  let active = null;   // Zustand der Karte, auf der gerade die Maus steht

  function stateFor(card) {
    const box = card.querySelector('.pcard__img'); if (!box) return null;
    let st = states.get(box);
    if (st) return st;
    const holder = card.closest('[data-pid]'); if (!holder) return null;
    const current = bgUrl(box); if (!current) return null;
    const list = photosFor(holder.dataset.pid, current);
    if (list.length < 2) return null;
    st = { card, box, list, i: 0, layers: [], timer: null, auto: false };
    states.set(box, st);
    // Pfeile + Punkte
    const mk = (cls, label, d) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'pcard__nav ' + cls; b.setAttribute('aria-label', label); b.innerHTML = ARROW(d); return b; };
    box.appendChild(mk('pcard__nav--prev', 'Vorheriges Foto', 'M15 5l-7 7 7 7'));
    box.appendChild(mk('pcard__nav--next', 'Nächstes Foto', 'M9 5l7 7-7 7'));
    if (list.length <= 8) {
      const dots = document.createElement('span'); dots.className = 'pcard__dots' + (CAN_HOVER ? '' : ' show');
      dots.innerHTML = list.map((_, k) => '<i' + (k === 0 ? ' class="on"' : '') + '></i>').join('');
      box.appendChild(dots);
    }
    return st;
  }
  function paintDots(st) {
    st.box.querySelectorAll('.pcard__dots i').forEach((d, k) => d.classList.toggle('on', k === st.i));
  }
  function show(st, idx, quick) {
    const n = st.list.length;
    st.i = ((idx % n) + n) % n;
    paintDots(st);
    const url = st.list[st.i], im = new Image(), want = st.i;
    im.onload = im.onerror = () => {
      if (st.i !== want || !st.box.isConnected) return;
      const layer = document.createElement('div'); layer.className = 'pcard__fade' + (quick ? ' quick' : '');
      layer.style.backgroundImage = "url('" + url.replace(/'/g, '%27') + "')";
      // neue Ebene kommt hinter die bisherigen im Aufbau = liegt darüber
      st.box.insertBefore(layer, st.layers.length ? st.layers[st.layers.length - 1].nextSibling : st.box.firstChild);
      void layer.offsetWidth; layer.classList.add('on');
      st.layers.push(layer);
      // ältere Ebenen wegräumen, sobald die neue ganz sichtbar ist
      setTimeout(() => { while (st.layers.length > 1) st.layers.shift().remove(); }, (quick ? QUICK : FADE) + 60);
    };
    im.src = url;
  }
  function schedule(st, wait) {
    clearTimeout(st.timer);
    if (!st.auto) return;
    st.timer = setTimeout(() => {
      if (!st.auto || !st.box.isConnected) return;
      show(st, st.i + 1, false);
      schedule(st, HOLD + FADE);
    }, wait);
  }
  function reset(st) {            // zurück zum Ausgangsfoto
    st.auto = false; clearTimeout(st.timer);
    st.i = 0; paintDots(st);
    const old = st.layers; st.layers = [];
    old.forEach(l => { l.classList.remove('on'); setTimeout(() => l.remove(), FADE + 50); });
  }
  function drop(st) {             // Karte zeigt jetzt eine andere Farbe: Fotoliste neu aufbauen lassen
    if (active === st) active = null;
    reset(st); states.delete(st.box);
    st.box.querySelectorAll('.pcard__nav,.pcard__dots').forEach(x => x.remove());
  }
  function leave() {
    if (!active) return;
    const st = active; active = null;
    reset(st);
  }

  // Maus: von selbst durchlaufen
  if (CAN_HOVER) {
    document.addEventListener('mouseover', e => {
      const card = e.target.closest && e.target.closest('.pcard');
      if (!card) return;
      if (e.target.closest('.pcard__sw')) { const b = card.querySelector('.pcard__img'), s0 = b && states.get(b); if (s0) drop(s0); else leave(); return; }   // Farbpunkte zeigen ihr eigenes Foto
      if (active && active.card === card && active.box.isConnected) return;
      leave();
      const st = stateFor(card); if (!st) return;
      active = st; st.auto = true; schedule(st, FIRST);
    });
    document.addEventListener('mouseout', e => {
      if (!active) return;
      const to = e.relatedTarget;
      if (!to || !active.card.contains(to)) leave();
    });
  }

  // Pfeile: selbst blättern (Klick darf nicht zum Produkt führen)
  document.addEventListener('click', e => {
    const t = e.target.closest ? e.target : null; if (!t) return;
    const sw = t.closest('.pcard__sw');
    if (sw) { const c = sw.closest('.pcard'); const b = c && c.querySelector('.pcard__img'); const st = b && states.get(b); if (st) drop(st); return; }
    const btn = t.closest('.pcard__nav'); if (!btn) return;
    e.preventDefault(); e.stopPropagation();
    const card = btn.closest('.pcard'); const st = card && stateFor(card); if (!st) return;
    show(st, st.i + (btn.classList.contains('pcard__nav--prev') ? -1 : 1), true);
    if (st.auto) schedule(st, HOLD + FADE + 1500);   // nach dem Klick etwas länger stehen lassen
  }, true);

  // Pfeile schon vorher auf die Karten setzen (wichtig am Handy, wo es keine Maus gibt)
  let scanT = null;
  function scan() { document.querySelectorAll('.pcard').forEach(c => { try { stateFor(c); } catch (_) {} }); }
  function scanSoon() { clearTimeout(scanT); scanT = setTimeout(scan, 250); }
  new MutationObserver(scanSoon).observe(document.documentElement, { childList: true, subtree: true });
  [600, 2000, 5000].forEach(ms => setTimeout(scan, ms));
})();
