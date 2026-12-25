// Logo-Vorschau: Das Logo wird nur im Browser angezeigt und nirgends hochgeladen.
(() => {
  'use strict';
  const EN = document.documentElement.lang.startsWith('en');
  const $ = id => document.getElementById(id);
  const buehne = $('vs-buehne'), textil = $('vs-textil'), logo = $('vs-logo'), hinweis = $('vs-hinweis');
  const datei = $('vs-datei'), ablage = $('vs-ablage'), weiss = $('vs-weiss'), meldung = $('vs-meldung');
  const auswahl = $('vs-auswahl'), alle = $('vs-alle'), zeile = $('vs-artikel');
  const groesse = $('vs-groesse'), anfrage = $('vs-anfrage'), speichern = $('vs-speichern');
  if (!buehne) return;

  const BELIEBT = ['bcpui10', 'by284', 'z215', 'jn840', 'l742', 'rt231', 'l04094', 'ky036', 'th1050', 'wm540', 'cb653', 'kx140'];
  const RAND = 0.04;                                   // Abstand des Textilfotos zum Rand der Bühne
  const TYPEN = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
  // Startplätze je Art des Textils (Mitte des Logos und Breite, als Anteil der Bühne)
  const PLATZ = {
    kleidung: { brust: { x: .61, y: .31, b: .13 }, mitte: { x: .5, y: .37, b: .28 }, gross: { x: .5, y: .45, b: .44 } },
    flach: { brust: { x: .62, y: .4, b: .14 }, mitte: { x: .5, y: .5, b: .3 }, gross: { x: .5, y: .5, b: .5 } },
  };
  const FLACH = ['frottee', 'taschen'];
  let artikel = [], akt = null, pos = { x: .61, y: .31, b: .13 }, platz = 'brust', roh = '', rohBild = null, rohName = '', fertig = false, quellBild = null, letzteB = 0, warte = 0;
  const stick = $('vs-stick'), nah = $('vs-nah');

  const sag = (t, fehler) => { meldung.textContent = t || ''; meldung.classList.toggle('fehler', !!fehler); };
  const name = a => EN ? a.name_en : a.name;

  const setz = () => {
    logo.style.left = pos.x * 100 + '%'; logo.style.top = pos.y * 100 + '%'; logo.style.width = pos.b * 100 + '%';
    groesse.value = Math.round(pos.b * 100);
    if (fertig && stick.checked && Math.abs(zielB() - letzteB) > 2) { clearTimeout(warte); warte = setTimeout(zeichne, 90); }
    document.querySelectorAll('[data-platz]').forEach(k => k.setAttribute('aria-pressed', String(k.dataset.platz === platz)));
    if (akt) {
      const q = new URLSearchParams({ artikel: name(akt) + ' (' + akt.marke + ' ' + akt.nr + ')' });
      if (fertig) q.set('vorschau', platz);
      anfrage.href = (EN ? '/en' : '') + '/?' + q.toString() + '#anfrage';
    }
  };
  const nimmPlatz = p => { const art = akt && FLACH.includes(akt.kat) ? 'flach' : 'kleidung'; platz = p; pos = { ...PLATZ[art][p] }; setz(); };

  const waehl = (id, platzNeu) => {
    const a = artikel.find(x => x.id === id) || artikel[0]; if (!a) return;
    akt = a; textil.src = '/assets/katalog/' + a.id + '.webp'; textil.alt = name(a);
    zeile.textContent = a.marke + ' · ' + a.nr + ' · ' + name(a);
    alle.value = a.id;
    auswahl.querySelectorAll('button').forEach(k => k.setAttribute('aria-pressed', String(k.dataset.id === a.id)));
    if (platzNeu || platz !== 'frei') nimmPlatz(FLACH.includes(a.kat) ? 'mitte' : (platz === 'frei' ? 'brust' : platz)); else setz();
  };

  // ---- Logo laden ----
  const bildAus = quelle => new Promise((ja, nein) => { const b = new Image(); b.onload = () => ja(b); b.onerror = nein; b.src = quelle; });
  const leinwand = (b, max) => {
    const bw = b.naturalWidth || 1000, bh = b.naturalHeight || 1000, f = Math.min(1, max / Math.max(bw, bh));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bw * f)); c.height = Math.max(1, Math.round(bh * f));
    c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); return c;
  };
  const hatWeissenGrund = c => {
    const x = c.getContext('2d'), w = c.width, h = c.height;
    return [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]].every(([px, py]) => { const d = x.getImageData(px, py, 1, 1).data; return d[3] > 250 && Math.min(d[0], d[1], d[2]) > 238; });
  };
  const ohneWeiss = c => {
    const x = c.getContext('2d'), bild = x.getImageData(0, 0, c.width, c.height), d = bild.data;
    for (let i = 0; i < d.length; i += 4) { const m = Math.min(d[i], d[i + 1], d[i + 2]); if (m > 236) d[i + 3] = 0; else if (m > 205) d[i + 3] = Math.round(d[i + 3] * (236 - m) / 31); }
    x.putImageData(bild, 0, 0); return c.toDataURL('image/png');
  };
  const zeigLogo = async () => {
    if (!roh) return;
    try {
      let quelle = roh;
      if (weiss.checked) quelle = ohneWeiss(leinwand(await bildAus(roh), 1400));
      quellBild = await bildAus(quelle); zeichne(); logo.hidden = false; hinweis.hidden = true; fertig = true; buehne.classList.remove('leer'); speichern.disabled = false; setz();
    } catch (e) { sag(EN ? 'This image could not be read.' : 'Dieses Bild konnte nicht gelesen werden.', true); }
  };
  const nimmDatei = f => {
    if (!f) return;
    if (!TYPEN.includes(f.type)) return sag(EN ? 'Please use a PNG, JPG, WebP or SVG file.' : 'Bitte eine PNG-, JPG-, WebP- oder SVG-Datei verwenden.', true);
    if (f.size > 12 * 1024 * 1024) return sag(EN ? 'The file is larger than 12 MB.' : 'Die Datei ist größer als 12 MB.', true);
    const leser = new FileReader();
    leser.onerror = () => sag(EN ? 'This file could not be read.' : 'Diese Datei konnte nicht gelesen werden.', true);
    leser.onload = async () => {
      try {
        const b = await bildAus(leser.result); roh = leser.result; rohBild = b; rohName = f.name.replace(/\.[A-Za-z0-9]{1,5}$/, '').slice(0, 40);
        weiss.checked = hatWeissenGrund(leinwand(b, 300));
        sag((EN ? 'Loaded: ' : 'Geladen: ') + f.name.slice(0, 60) + (weiss.checked ? (EN ? ' · white background hidden' : ' · weißer Hintergrund ausgeblendet') : ''));
        zeigLogo();
      } catch (e) { sag(EN ? 'This image could not be read.' : 'Dieses Bild konnte nicht gelesen werden.', true); }
    };
    leser.readAsDataURL(f);
  };
  // Solange noch kein Logo da ist, öffnet ein Klick auf die Bühne die Dateiauswahl (praktisch am Handy).
  buehne.classList.add('leer');
  buehne.addEventListener('click', () => { if (!fertig) datei.click(); });
  datei.addEventListener('change', () => { nimmDatei(datei.files[0]); datei.value = ''; });
  weiss.addEventListener('change', zeigLogo);
  // Ablegen: auf der Bühne und auf dem Feld. Anderswo fallen gelassene Dateien öffnen die Seite nicht neu.
  addEventListener('dragover', ev => ev.preventDefault());
  addEventListener('drop', ev => ev.preventDefault());
  [buehne, ablage].forEach(el => {
    el.addEventListener('dragenter', () => el.classList.add('ziel'));
    el.addEventListener('dragover', ev => { ev.preventDefault(); el.classList.add('ziel'); });
    el.addEventListener('dragleave', ev => { if (!el.contains(ev.relatedTarget)) el.classList.remove('ziel'); });
    el.addEventListener('drop', ev => { ev.preventDefault(); el.classList.remove('ziel'); nimmDatei(ev.dataTransfer && ev.dataTransfer.files[0]); });
  });
  addEventListener('paste', ev => { const f = [...(ev.clipboardData ? ev.clipboardData.files : [])].find(x => x.type.startsWith('image/')); if (f) nimmDatei(f); });

  // ---- Stick-Look: wird im Browser berechnet (Fadenlinien, Stichrichtung je Farbe, Glanz, leichte Erhebung) ----
  const WINKEL = [-.6, .6, 1.35, .15, -1.1, .95, -.25, 1.6, .4, -.85, 1.15, -.05];
  function sticke(b, breite) {
    const bw = b.naturalWidth || 1000, bh = b.naturalHeight || 1000, W = Math.max(40, Math.min(1400, Math.round(breite))), H = Math.max(1, Math.round(W * bh / bw));
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, W, H);
    const bild = x.getImageData(0, 0, W, H), d = bild.data, n = W * H;
    // Garnfarben: die häufigsten Farben des Logos, ähnliche zusammengefasst (höchstens 12)
    const topf = new Map();
    for (let i = 0; i < n; i++) { const a = i * 4; if (d[a + 3] < 128) continue; const k = (d[a] >> 4) << 8 | (d[a + 1] >> 4) << 4 | d[a + 2] >> 4; let e = topf.get(k); if (!e) topf.set(k, e = [0, 0, 0, 0]); e[0]++; e[1] += d[a]; e[2] += d[a + 1]; e[3] += d[a + 2]; }
    const garn = [];
    [...topf.values()].sort((p, q) => q[0] - p[0]).some(e => {
      if (garn.length && e[0] < n * .002) return true;
      const f = [e[1] / e[0], e[2] / e[0], e[3] / e[0]];
      if (!garn.some(g => (g[0] - f[0]) ** 2 + (g[1] - f[1]) ** 2 + (g[2] - f[2]) ** 2 < 1500)) garn.push(f);
      return garn.length >= 12;
    });
    if (!garn.length) return c;
    const nr = new Int8Array(n).fill(-1);
    for (let i = 0; i < n; i++) { const a = i * 4; if (d[a + 3] < 128) continue; let best = 0, bd = 1e9; for (let g = 0; g < garn.length; g++) { const q = garn[g], dd = (q[0] - d[a]) ** 2 + (q[1] - d[a + 1]) ** 2 + (q[2] - d[a + 2]) ** 2; if (dd < bd) { bd = dd; best = g; } } nr[i] = best; }
    const fad = Math.min(6, Math.max(2.6, W / 42)), lang = fad * 7, cs = WINKEL.map(Math.cos), sn = WINKEL.map(Math.sin);
    const da = (px, py) => px >= 0 && py >= 0 && px < W && py < H && nr[py * W + px] >= 0;
    for (let y = 0; y < H; y++) for (let px = 0; px < W; px++) {
      const i = y * W + px, a = i * 4, k = nr[i];
      if (k < 0) { d[a + 3] = 0; continue; }
      const w = k % WINKEL.length, u = px * cs[w] + y * sn[w], v = (y * cs[w] - px * sn[w]) / fad, reihe = Math.floor(v), rund = Math.sin(Math.PI * (v - reihe));
      const t = (((u + reihe * lang * .37) % lang) + lang) % lang / lang;
      let f = (.7 + .38 * rund) * (.9 + .12 * Math.sin(Math.PI * t)) * (.96 + .08 * ((((px * 73856093) ^ (y * 19349663)) >>> 0) % 1000) / 1000);
      if ((px + 1 < W && nr[i + 1] >= 0 && nr[i + 1] !== k) || (y + 1 < H && nr[i + W] >= 0 && nr[i + W] !== k)) f *= .7;      // Naht zwischen zwei Farben
      f *= 1 + .22 * ((da(px - 2, y - 2) ? 0 : 1) - (da(px + 2, y + 2) ? 0 : 1));                                              // Licht von links oben
      const glanz = Math.max(0, rund - .82) * 110, g = garn[k];
      d[a] = Math.min(255, g[0] * f + glanz); d[a + 1] = Math.min(255, g[1] * f + glanz); d[a + 2] = Math.min(255, g[2] * f + glanz); d[a + 3] = 255;
    }
    x.putImageData(bild, 0, 0); return c;
  }
  const zielB = () => Math.max(60, Math.round(pos.b * buehne.clientWidth * Math.min(2, devicePixelRatio || 1)));
  function zeichne() {
    if (!quellBild) return;
    letzteB = zielB(); logo.classList.toggle('stick', stick.checked);
    logo.src = stick.checked ? sticke(quellBild, letzteB).toDataURL('image/png') : quellBild.src;
    zeigNah();
  }
  // Nahansicht: das Logo groß auf der Stofffarbe, die an dieser Stelle im Foto liegt
  function zeigNah() {
    if (!nah || !quellBild || !textil.naturalWidth) return;
    const c = nah.querySelector('canvas'), x = c.getContext('2d'), B = c.width, H = c.height;
    let farbe = '#e9e6df';
    try {
      const k = document.createElement('canvas'); k.width = 120; k.height = 150; const kx = k.getContext('2d'); kx.fillStyle = '#fff'; kx.fillRect(0, 0, 120, 150);
      const f = Math.min(120 * (1 - 2 * RAND) / textil.naturalWidth, 150 * (1 - 2 * RAND) / textil.naturalHeight), tb = textil.naturalWidth * f, th = textil.naturalHeight * f;
      kx.drawImage(textil, (120 - tb) / 2, (150 - th) / 2, tb, th);
      const p = kx.getImageData(Math.min(119, Math.round(pos.x * 120)), Math.min(149, Math.round(pos.y * 150)), 1, 1).data; farbe = 'rgb(' + p[0] + ',' + p[1] + ',' + p[2] + ')';
    } catch (e) {}
    x.fillStyle = farbe; x.fillRect(0, 0, B, H);
    const v = (quellBild.naturalHeight || 1) / (quellBild.naturalWidth || 1), lb = Math.min(B * .78, H * .78 / v), lh = lb * v;
    x.save(); if (stick.checked) { x.shadowColor = 'rgba(0,0,0,.42)'; x.shadowBlur = 5; x.shadowOffsetY = 3; }
    x.drawImage(stick.checked ? sticke(quellBild, lb) : quellBild, (B - lb) / 2, (H - lh) / 2, lb, lh); x.restore();
    nah.hidden = false;
  }
  stick.addEventListener('change', zeichne);
  textil.addEventListener('load', zeigNah);

  // ---- Verschieben und Größe ----
  const grenze = (v, a, b) => Math.min(b, Math.max(a, v));
  let zieh = null;
  logo.addEventListener('pointerdown', ev => {
    ev.preventDefault(); logo.setPointerCapture(ev.pointerId); logo.focus({ preventScroll: true });
    const r = buehne.getBoundingClientRect(); zieh = { dx: ev.clientX - (r.left + pos.x * r.width), dy: ev.clientY - (r.top + pos.y * r.height) };
  });
  logo.addEventListener('pointermove', ev => {
    if (!zieh) return; const r = buehne.getBoundingClientRect();
    pos.x = grenze((ev.clientX - zieh.dx - r.left) / r.width, 0, 1); pos.y = grenze((ev.clientY - zieh.dy - r.top) / r.height, 0, 1); platz = 'frei'; setz();
  });
  const los = () => { zieh = null; zeigNah(); };
  logo.addEventListener('pointerup', los); logo.addEventListener('pointercancel', los);
  logo.addEventListener('keydown', ev => {
    const s = ev.shiftKey ? .03 : .01, w = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[ev.key];
    if (w) { ev.preventDefault(); pos.x = grenze(pos.x + w[0], 0, 1); pos.y = grenze(pos.y + w[1], 0, 1); platz = 'frei'; setz(); }
    if (ev.key === '+' || ev.key === '-') { ev.preventDefault(); pos.b = grenze(pos.b + (ev.key === '+' ? .01 : -.01), .05, .7); setz(); }
  });
  groesse.addEventListener('input', () => { pos.b = grenze(groesse.value / 100, .05, .7); setz(); });
  document.querySelectorAll('[data-platz]').forEach(k => k.addEventListener('click', () => nimmPlatz(k.dataset.platz)));

  // ---- Vorschau als Bild speichern ----
  const male = () => {
    const B = 1200, H = 1500, c = document.createElement('canvas'); c.width = B; c.height = H;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, B, H);
    const innenB = B * (1 - 2 * RAND), innenH = H * (1 - 2 * RAND);
    const f = Math.min(innenB / textil.naturalWidth, innenH / textil.naturalHeight), tb = textil.naturalWidth * f, th = textil.naturalHeight * f;
    x.drawImage(textil, (B - tb) / 2, (H - th) / 2, tb, th);
    const lb = pos.b * B, lh = lb * (logo.naturalHeight || 1) / (logo.naturalWidth || 1);
    x.save(); if (stick.checked) { x.shadowColor = 'rgba(0,0,0,.4)'; x.shadowBlur = 3; x.shadowOffsetY = 2; }
    x.drawImage(stick.checked ? sticke(quellBild, lb) : logo, pos.x * B - lb / 2, pos.y * H - lh / 2, lb, lh); x.restore();
    x.fillStyle = 'rgba(250,249,246,.92)'; x.fillRect(0, H - 64, B, 64);
    x.fillStyle = '#2B120E'; x.font = '600 24px Nunito, sans-serif'; x.textBaseline = 'middle';
    x.fillText((EN ? 'Preview · made2meant · ' : 'Vorschau · made2meant · ') + (name(akt) + ' (' + akt.nr + ')').slice(0, 70), 28, H - 32);
    return c;
  };
  speichern.addEventListener('click', () => {
    if (!fertig || !akt) return;
    male().toBlob(blob => {
      if (!blob) return sag(EN ? 'The image could not be saved.' : 'Das Bild konnte nicht gespeichert werden.', true);
      const a = document.createElement('a'), u = URL.createObjectURL(blob);
      a.href = u; a.download = 'made2meant-' + (EN ? 'preview-' : 'vorschau-') + akt.id + '.png'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 4000);
    }, 'image/png');
  });

  // ---- Anfrage: Logo und Vorschaubild für das Formular bereitlegen (bleibt im Browser, bis die Anfrage abgeschickt wird) ----
  anfrage.addEventListener('click', () => {
    try {
      sessionStorage.removeItem('m2m-vorschau');
      if (!fertig || !akt || !rohBild) return;
      const c = leinwand(rohBild, 1400); let url = c.toDataURL('image/png'), endung = 'png';
      if (url.length > 2200000) { const x = c.getContext('2d'); x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); url = c.toDataURL('image/jpeg', .9); endung = 'jpg'; }
      sessionStorage.setItem('m2m-vorschau', JSON.stringify({
        logo: { name: 'logo-' + (rohName || 'kunde') + '.' + endung, data: url.split(',')[1] },
        bild: { name: 'vorschau-' + akt.id + '.jpg', data: male().toDataURL('image/jpeg', .85).split(',')[1] },
      }));
    } catch (e) { try { sessionStorage.removeItem('m2m-vorschau'); } catch (_) {} }
  });

  // ---- Artikel laden ----
  fetch('/assets/katalog/artikel.json').then(r => r.json()).then(d => {
    artikel = d.artikel || [];
    BELIEBT.map(id => artikel.find(a => a.id === id)).filter(Boolean).forEach(a => {
      const li = document.createElement('li'), k = document.createElement('button'), b = document.createElement('img');
      k.type = 'button'; k.dataset.id = a.id; k.title = name(a); k.setAttribute('aria-label', name(a)); k.setAttribute('aria-pressed', 'false');
      b.src = '/assets/katalog/' + a.id + '.webp'; b.alt = ''; b.loading = 'lazy'; b.width = 80; b.height = 100;
      k.appendChild(b); k.addEventListener('click', () => waehl(a.id, true)); li.appendChild(k); auswahl.appendChild(li);
    });
    (d.kategorien || []).forEach(kat => {
      const g = document.createElement('optgroup'); g.label = EN ? kat.en : kat.de;
      artikel.filter(a => a.kat === kat.k).forEach(a => { const o = document.createElement('option'); o.value = a.id; o.textContent = name(a) + ' · ' + a.marke; g.appendChild(o); });
      if (g.children.length) alle.appendChild(g);
    });
    alle.addEventListener('change', () => waehl(alle.value, true));
    const wunsch = new URLSearchParams(location.search).get('artikel');
    waehl(artikel.some(a => a.id === wunsch) ? wunsch : BELIEBT[0], true);
  }).catch(() => sag(EN ? 'The product list could not be loaded.' : 'Die Artikelliste konnte nicht geladen werden.', true));
})();
