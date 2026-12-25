// Logo-Vorschau: Logo und Text werden nur im Browser angezeigt. Erst beim Absenden der Anfrage gehen Logo und Vorschaubild als Anhang mit.
(() => {
  'use strict';
  const EN = document.documentElement.lang.startsWith('en');
  const $ = id => document.getElementById(id);
  const buehne = $('vs-buehne'), textil = $('vs-textil'), hinweis = $('vs-hinweis'), schema = $('vs-schema'), seitenBox = $('vs-seiten');
  if (!buehne) return;
  const EL = { logo: $('vs-logo'), text: $('vs-text') };
  const datei = $('vs-datei'), ablage = $('vs-ablage'), meldung = $('vs-meldung'), stick = $('vs-stick'), logoAn = $('vs-logoan');
  const hg = $('vs-hg'), hgInnen = $('vs-hginnen'), hgStark = $('vs-hgstark'), hgMehr = $('vs-hgmehr');
  const txt = $('vs-txt'), txtFarbe = $('vs-txtfarbe'), txtSchrift = $('vs-txtschrift'), farben = $('vs-farben');
  const auswahl = $('vs-auswahl'), alle = $('vs-alle'), zeile = $('vs-artikel'), groesse = $('vs-groesse'), anfrage = $('vs-anfrage'), speichern = $('vs-speichern'), nah = $('vs-nah');

  const BELIEBT = ['bcpui10', 'by284', 'z215', 'jn840', 'l742', 'rt231', 'l04094', 'ky036', 'th1050', 'wm540', 'cb653', 'kx140'];
  const RAND = 0.04;                                   // Abstand des Textilfotos zum Rand der Bühne
  const TYPEN = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
  const FLACH = ['frottee', 'taschen'];                // Handtücher, Taschen, Caps: nur eine Seite
  const GARN = ['#ffffff', '#1a1a1a', '#CB6843', '#1d3a5f', '#c0392b', '#d4a72c', '#2e7d4f', '#8a8580'];
  // Startplätze (Mitte des Motivs und Breite, als Anteil der Bühne)
  const PLATZ = {
    kleidung: { vorne: { brust: { x: .61, y: .31, b: .13 }, mitte: { x: .5, y: .37, b: .28 }, gross: { x: .5, y: .45, b: .44 } },
                hinten: { brust: { x: .5, y: .21, b: .14 }, mitte: { x: .5, y: .36, b: .3 }, gross: { x: .5, y: .42, b: .46 } } },
    flach: { vorne: { brust: { x: .62, y: .4, b: .14 }, mitte: { x: .5, y: .5, b: .3 }, gross: { x: .5, y: .5, b: .5 } } },
  };
  const PLATZNAME = { brust: EN ? ['left chest', 'neck'] : ['Brust links', 'Nacken'], mitte: EN ? ['centre', 'centre'] : ['Mitte', 'Mitte'], gross: EN ? ['large', 'large'] : ['groß', 'groß'], frei: EN ? ['placed freely', 'placed freely'] : ['frei gesetzt', 'frei gesetzt'] };
  const SEITENNAME = { vorne: EN ? 'Front' : 'Vorderseite', hinten: EN ? 'Back' : 'Rückseite' };

  const neu = () => ({ logo: { an: false, x: .5, y: .4, b: .2, platz: 'brust' }, text: { inhalt: '', farbe: '#ffffff', schrift: 'nunito', q: null, x: .5, y: .5, b: .22, platz: 'brust' } });
  const S = { vorne: neu(), hinten: neu() }; S.vorne.logo.an = true; S.hinten.logo.platz = 'gross'; S.hinten.text.platz = 'gross';
  let seite = 'vorne', wahl = 'logo', hintenBesucht = false, artikel = [], akt = null, rohBild = null, rohName = '', quellBild = null;
  const foto = { vorne: null, hinten: null }, letzteB = { logo: 0, text: 0 }; let warte = 0, schemaArt = '';

  // 3D-Ansicht (nur Caps): allgemeines Kappenmodell, wird erst beim Öffnen geladen
  const KAPPEN = ['cb653', 'cb655', 'mb022'], kn3 = $('vs-3dknopf'), c3 = $('vs-3d'), tipp3 = $('vs-3dtipp');
  let drei = null, in3d = false, warte3 = 0;
  const istKappe = () => !!akt && KAPPEN.includes(akt.id);
  function stoffFarbe(b) {
    const c = leinwand(b, 160), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let z = 0, r = 0, g = 0, bl = 0;
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 200 || Math.min(d[i], d[i + 1], d[i + 2]) > 236) continue; z++; r += d[i]; g += d[i + 1]; bl += d[i + 2]; }
    return z ? [Math.round(r / z), Math.round(g / z), Math.round(bl / z)] : [205, 205, 205];
  }
  function male3d() {
    if (!in3d || !drei || !foto.vorne) return;
    const motive = ['logo', 'text'].map(el => { const q = quelle('vorne', el); if (!q) return null; const p = S.vorne[el]; return { bild: stick.checked ? sticke(q, Math.min(1000, 1200 * p.b * 1.2)) : (q.getContext ? q : leinwand(q, 1000)), x: p.x, y: p.y + (el === 'text' && quelle('vorne', 'logo') ? .02 : 0), b: p.b }; }).filter(Boolean);
    if (motive.length) { const bx = motive[0].x, by = motive[0].y; motive.forEach(m => { m.x = .5 + (m.x - bx); m.y = .5 + (m.y - by); }); }   // auf der Kappe vorn mittig, Abstand Logo/Text bleibt
    drei.setze(stoffFarbe(foto.vorne), motive);
  }
  async function zeig3d(an) {
    in3d = an && istKappe(); buehne.classList.toggle('in3d', in3d); c3.hidden = !in3d; tipp3.hidden = !in3d; kn3.setAttribute('aria-pressed', String(in3d));
    if (!in3d) return setz();
    if (seite !== 'vorne') zeigSeite('vorne');
    try { if (!drei) drei = (await import('/js/kappe3d.js')).start(c3); drei.passe(); drei.nachVorn(); male3d(); setz(); }
    catch (e) { in3d = false; buehne.classList.remove('in3d'); c3.hidden = true; tipp3.hidden = true; kn3.setAttribute('aria-pressed', 'false'); sag(EN ? 'The 3D view could not be started on this device.' : 'Die 3D-Ansicht konnte auf diesem Gerät nicht gestartet werden.', true); setz(); }
  }
  kn3.addEventListener('click', () => zeig3d(!in3d));

  const sag = (t, fehler) => { meldung.textContent = t || ''; meldung.classList.toggle('fehler', !!fehler); };
  const name = a => EN ? a.name_en : a.name;
  const grenze = (v, a, b) => Math.min(b, Math.max(a, v));
  const gr = o => [o.naturalWidth || o.width || 1000, o.naturalHeight || o.height || 1000];
  const flach = () => !!akt && FLACH.includes(akt.kat);
  const quelle = (s, el) => el === 'logo' ? (S[s].logo.an ? quellBild : null) : S[s].text.q;
  const belegt = s => !!(quelle(s, 'logo') || quelle(s, 'text'));
  const bildAus = q => new Promise((ja, nein) => { const b = new Image(); b.onload = () => ja(b); b.onerror = nein; b.src = q; });
  const leinwand = (b, max) => {
    const [bw, bh] = gr(b), f = Math.min(1, max / Math.max(bw, bh));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bw * f)); c.height = Math.max(1, Math.round(bh * f));
    c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); return c;
  };

  // ---- Hintergrund entfernen: Die Hintergrundfarbe wird an den Ecken erkannt und vom Rand her (oder überall) entfernt ----
  const ecken = c => { const x = c.getContext('2d'), w = c.width, h = c.height; return [[1, 1], [w - 2, 1], [1, h - 2], [w - 2, h - 2]].map(([px, py]) => x.getImageData(grenze(px, 0, w - 1), grenze(py, 0, h - 1), 1, 1).data); };
  const hatGrund = c => { const e = ecken(c); return e.every(d => d[3] > 250 && Math.max(Math.abs(d[0] - e[0][0]), Math.abs(d[1] - e[0][1]), Math.abs(d[2] - e[0][2])) < 26); };
  function freistellen(b, tol, innen) {
    const c = leinwand(b, 1400), x = c.getContext('2d'), W = c.width, H = c.height, n = W * H, bild = x.getImageData(0, 0, W, H), d = bild.data;
    const e = ecken(c).filter(p => p[3] > 250), g = e.length ? [0, 1, 2].map(k => e.reduce((s, p) => s + p[k], 0) / e.length) : [255, 255, 255];
    const ab = i => { const a = i * 4; return Math.max(Math.abs(d[a] - g[0]), Math.abs(d[a + 1] - g[1]), Math.abs(d[a + 2] - g[2])); };
    const weg = new Uint8Array(n);
    if (innen) { for (let i = 0; i < n; i++) if (ab(i) <= tol) weg[i] = 1; }
    else {
      const stapel = new Int32Array(n); let o = 0;
      const rein = i => { if (!weg[i] && d[i * 4 + 3] > 0 && ab(i) <= tol) { weg[i] = 1; stapel[o++] = i; } };
      for (let px = 0; px < W; px++) { rein(px); rein((H - 1) * W + px); }
      for (let py = 0; py < H; py++) { rein(py * W); rein(py * W + W - 1); }
      while (o) { const i = stapel[--o], px = i % W; if (px > 0) rein(i - 1); if (px < W - 1) rein(i + 1); if (i >= W) rein(i - W); if (i < n - W) rein(i + W); }
    }
    // weicher Rand: fast-Hintergrundfarbe direkt neben Entferntem wird durchscheinend
    for (let i = 0; i < n; i++) {
      const a = i * 4;
      if (weg[i]) { d[a + 3] = 0; continue; }
      const px = i % W, nachbar = (px > 0 && weg[i - 1]) || (px < W - 1 && weg[i + 1]) || (i >= W && weg[i - W]) || (i < n - W && weg[i + W]);
      if (nachbar) { const k = ab(i); if (k < tol * 1.8) d[a + 3] = Math.round(d[a + 3] * grenze((k - tol) / (tol * .8), .15, 1)); }
    }
    x.putImageData(bild, 0, 0); return c;
  }

  // Leeren Rand um das Motiv wegschneiden, damit Rahmen und Größe zum sichtbaren Logo passen
  function stutze(q) {
    const c = q.getContext ? q : leinwand(q, 1400), W = c.width, H = c.height, d = c.getContext('2d').getImageData(0, 0, W, H).data;
    let l = W, r = -1, o = H, u = -1;
    for (let y = 0; y < H; y++) for (let px = 0; px < W; px++) if (d[(y * W + px) * 4 + 3] > 12) { if (px < l) l = px; if (px > r) r = px; if (y < o) o = y; if (y > u) u = y; }
    if (r < 0) return q;
    if (l < 3 && o < 3 && r > W - 4 && u > H - 4) return q;
    const z = document.createElement('canvas'); z.width = r - l + 1; z.height = u - o + 1; z.getContext('2d').drawImage(c, l, o, z.width, z.height, 0, 0, z.width, z.height); return z;
  }

  // ---- Stick-Look: wird im Browser berechnet (Fadenlinien, Stichrichtung je Farbe, Glanz, leichte Erhebung) ----
  const WINKEL = [-.6, .6, 1.35, .15, -1.1, .95, -.25, 1.6, .4, -.85, 1.15, -.05];
  function sticke(b, breite) {
    const [bw, bh] = gr(b), W = Math.max(40, Math.min(1600, Math.round(breite))), H = Math.max(1, Math.round(W * bh / bw));
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, W, H);
    const bild = x.getImageData(0, 0, W, H), d = bild.data, n = W * H;
    // Garnfarben: die häufigsten Farben, ähnliche zusammengefasst (höchstens 12)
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
    const nr = new Int8Array(n).fill(-1), al = new Float32Array(n);
    for (let i = 0; i < n; i++) { const a = i * 4; al[i] = d[a + 3] / 255; if (d[a + 3] < 10) continue; let best = 0, bd = 1e9; for (let g = 0; g < garn.length; g++) { const q = garn[g], dd = (q[0] - d[a]) ** 2 + (q[1] - d[a + 1]) ** 2 + (q[2] - d[a + 2]) ** 2; if (dd < bd) { bd = dd; best = g; } } nr[i] = best; }
    // Stichrichtung: quer zur Linie (wie Satinstich). Dafür wird die Richtung der Kanten in der Umgebung gemittelt.
    const jxx = new Float32Array(n), jxy = new Float32Array(n), jyy = new Float32Array(n);
    for (let y = 1; y < H - 1; y++) for (let px = 1; px < W - 1; px++) {
      const i = y * W + px, gx = al[i + 1] - al[i - 1] + .5 * (al[i + 1 - W] - al[i - 1 - W] + al[i + 1 + W] - al[i - 1 + W]), gy = al[i + W] - al[i - W] + .5 * (al[i + W - 1] - al[i - W - 1] + al[i + W + 1] - al[i - W + 1]);
      jxx[i] = gx * gx; jxy[i] = gx * gy; jyy[i] = gy * gy;
    }
    const r = Math.max(3, Math.round(W / 50)), zw = new Float32Array(n);
    const weich = f => {            // Mittelwert über ein Quadrat, in zwei Durchgängen
      for (let y = 0; y < H; y++) { let sum = 0; const o = y * W; for (let px = -r; px < W; px++) { if (px + r < W) sum += f[o + px + r]; if (px - r - 1 >= 0) sum -= f[o + px - r - 1]; if (px >= 0) zw[o + px] = sum; } }
      for (let px = 0; px < W; px++) { let sum = 0; for (let y = -r; y < H; y++) { if (y + r < H) sum += zw[(y + r) * W + px]; if (y - r - 1 >= 0) sum -= zw[(y - r - 1) * W + px]; if (y >= 0) f[y * W + px] = sum; } }
    };
    weich(jxx); weich(jxy); weich(jyy);
    const fad = Math.min(5, Math.max(2.6, W / 85));
    for (let y = 0; y < H; y++) for (let px = 0; px < W; px++) {
      const i = y * W + px, a = i * 4, k = nr[i];
      if (k < 0) { d[a + 3] = 0; continue; }
      const kraft = jxx[i] + jyy[i];
      const w = kraft > .6 ? .5 * Math.atan2(2 * jxy[i], jxx[i] - jyy[i]) : WINKEL[k % WINKEL.length];      // Fäden laufen in Richtung w
      const v = (y * Math.cos(w) - px * Math.sin(w)) / fad, rund = Math.sin(Math.PI * (v - Math.floor(v)));
      let f = (.6 + .46 * Math.pow(rund, .8)) * (.97 + .06 * ((((px * 73856093) ^ (y * 19349663)) >>> 0) % 1000) / 1000);
      if ((px + 1 < W && nr[i + 1] >= 0 && nr[i + 1] !== k && al[i + 1] > .5) || (y + 1 < H && nr[i + W] >= 0 && nr[i + W] !== k && al[i + W] > .5)) f *= .82;   // Naht zwischen zwei Farben
      const oben = px > 1 && y > 1 ? al[i - 2 * W - 2] : 0, unten = px < W - 2 && y < H - 2 ? al[i + 2 * W + 2] : 0;
      f *= 1 + .07 * (1 - oben) - .16 * (1 - unten);                                                          // leichte Wölbung: oben links heller, unten rechts dunkler
      const g = garn[k], glanz = Math.max(0, rund - .8) * 75;
      d[a] = Math.min(255, g[0] * f + glanz * (.4 + g[0] / 255)); d[a + 1] = Math.min(255, g[1] * f + glanz * (.4 + g[1] / 255)); d[a + 2] = Math.min(255, g[2] * f + glanz * (.4 + g[2] / 255));
    }
    x.putImageData(bild, 0, 0); return c;
  }

  // ---- Text als Bild ----
  function textBild(t) {
    const c = document.createElement('canvas'), x = c.getContext('2d');
    const f = t.schrift === 'serif' ? '700 200px Georgia, "Times New Roman", serif' : '800 200px Nunito, sans-serif';
    x.font = f; const m = x.measureText(t.inhalt), auf = Math.ceil(m.actualBoundingBoxAscent || 150), ab = Math.ceil(m.actualBoundingBoxDescent || 40);
    c.width = Math.max(20, Math.ceil(m.width) + 24); c.height = auf + ab + 24;
    const y = c.getContext('2d'); y.font = f; y.fillStyle = t.farbe; y.textBaseline = 'alphabetic'; y.fillText(t.inhalt, 12, auf + 12);
    return c;
  }

  // ---- Rückseite ohne Foto: Umriss des Textils in seiner Farbe (schematisch) ----
  function umriss(b) {
    const c = leinwand(b, 640), x = c.getContext('2d'), W = c.width, H = c.height, n = W * H, bild = x.getImageData(0, 0, W, H), d = bild.data;
    const hellPx = i => { const a = i * 4; return d[a + 3] < 20 || Math.min(d[a], d[a + 1], d[a + 2]) >= 240; };
    const aussen = new Uint8Array(n), stapel = new Int32Array(n); let o = 0;
    const rein = i => { if (!aussen[i] && hellPx(i)) { aussen[i] = 1; stapel[o++] = i; } };
    for (let px = 0; px < W; px++) { rein(px); rein((H - 1) * W + px); }
    for (let py = 0; py < H; py++) { rein(py * W); rein(py * W + W - 1); }
    while (o) { const i = stapel[--o], px = i % W; if (px > 0) rein(i - 1); if (px < W - 1) rein(i + 1); if (i >= W) rein(i - W); if (i < n - W) rein(i + W); }
    let z = 0, r = 0, g = 0, bl = 0;
    for (let i = 0; i < n; i++) if (!aussen[i]) { z++; r += d[i * 4]; g += d[i * 4 + 1]; bl += d[i * 4 + 2]; }
    if (z < n * .1 || z > n * .9) return null;
    r /= z; g /= z; bl /= z;
    const drin = (px, py) => px >= 0 && py >= 0 && px < W && py < H && !aussen[py * W + px];
    for (let y = 0; y < H; y++) for (let px = 0; px < W; px++) {
      const i = y * W + px, a = i * 4;
      if (aussen[i]) { d[a + 3] = 0; continue; }
      const kante = !(drin(px - 4, y) && drin(px + 4, y) && drin(px, y - 4) && drin(px, y + 4)), f = kante ? .84 : 1;
      d[a] = r * f; d[a + 1] = g * f; d[a + 2] = bl * f; d[a + 3] = 255;
    }
    x.putImageData(bild, 0, 0); return c;
  }

  // ---- Anzeige ----
  const zielB = el => Math.max(60, Math.round(S[seite][el].b * buehne.clientWidth * Math.min(2, devicePixelRatio || 1)));
  function zeichne() {
    ['logo', 'text'].forEach(el => {
      const q = quelle(seite, el), bild = EL[el];
      if (!q) { bild.hidden = true; return; }
      letzteB[el] = zielB(el); bild.classList.toggle('stick', stick.checked);
      bild.src = stick.checked ? sticke(q, letzteB[el]).toDataURL('image/png') : (q.toDataURL ? q.toDataURL('image/png') : q.src);
      bild.hidden = false;
    });
    setz(); zeigNah();
  }
  function setz() {
    const irgendwas = belegt('vorne') || belegt('hinten');
    if (!quelle(seite, wahl)) wahl = quelle(seite, 'logo') ? 'logo' : quelle(seite, 'text') ? 'text' : wahl;
    ['logo', 'text'].forEach(el => {
      const p = S[seite][el], bild = EL[el];
      bild.style.left = p.x * 100 + '%'; bild.style.top = p.y * 100 + '%'; bild.style.width = p.b * 100 + '%';
      bild.classList.toggle('aktiv', el === wahl);
      if (quelle(seite, el) && stick.checked && Math.abs(zielB(el) - letzteB[el]) > 2) { clearTimeout(warte); warte = setTimeout(zeichne, 90); }
    });
    groesse.value = Math.round(S[seite][wahl].b * 100);
    document.querySelectorAll('[data-platz]').forEach(k => {
      k.setAttribute('aria-pressed', String(k.dataset.platz === S[seite][wahl].platz));
      if (k.dataset.platz === 'brust') k.textContent = flach() ? (EN ? 'Corner' : 'Ecke') : (EN ? ['Left chest', 'Neck'] : ['Brust links', 'Nacken'])[seite === 'hinten' ? 1 : 0];
    });
    document.querySelectorAll('[data-seite]').forEach(k => { k.setAttribute('aria-pressed', String(k.dataset.seite === seite && !in3d)); if (k.dataset.seite === 'vorne') k.textContent = flach() ? (EN ? 'Photo' : 'Foto') : SEITENNAME.vorne; if (k.dataset.seite === 'hinten') k.hidden = flach(); });
    if (in3d) { clearTimeout(warte3); warte3 = setTimeout(male3d, 120); }
    document.querySelectorAll('[data-wahl]').forEach(k => { k.setAttribute('aria-pressed', String(k.dataset.wahl === wahl)); k.disabled = !quelle(seite, k.dataset.wahl); });
    logoAn.checked = S[seite].logo.an; logoAn.disabled = !quellBild;
    hinweis.hidden = belegt(seite) || in3d; if (!hinweis.hidden) hinweis.textContent = quellBild ? (EN ? 'Nothing on this side yet' : 'Auf dieser Seite ist noch nichts') : (EN ? 'Drop your logo here' : 'Logo hierher ziehen');
    buehne.classList.toggle('leer', !rohBild);
    speichern.disabled = !irgendwas;
    schema.hidden = !(seite === 'hinten' && schemaArt);
    if (!schema.hidden) schema.textContent = schemaArt === 'umriss' ? (EN ? 'Back shown as an outline – we have no back photo of this item.' : 'Rückseite als Umriss – von diesem Textil haben wir kein Rückenfoto.') : (EN ? 'We have no back photo of this item. The picture shows the front and only helps with placing.' : 'Von diesem Textil haben wir kein Rückenfoto. Das Bild zeigt die Vorderseite und dient nur zum Platzieren.');
    if (akt) {
      const q = new URLSearchParams({ artikel: name(akt) + ' (' + akt.marke + ' ' + akt.nr + ')' });
      if (quelle('vorne', 'logo')) q.set('vorschau', S.vorne.logo.platz);
      anfrage.href = (EN ? '/en' : '') + '/?' + q.toString() + '#anfrage';
    }
  }
  function nimmPlatz(p, el, s) {
    el = el || wahl; s = s || seite;
    const art = flach() ? 'flach' : 'kleidung', b = (PLATZ[art][s] || PLATZ[art].vorne)[p]; if (!b) return;
    const z = S[s][el]; z.platz = p;
    if (el === 'logo') { z.x = b.x; z.y = b.y; z.b = b.b; }
    else { z.x = b.x; z.b = Math.min(.7, b.b * 1.15); z.y = quelle(s, 'logo') && S[s].logo.platz === p ? grenze(b.y + b.b * .55 + .05, 0, 1) : b.y; }
  }
  function zeigSeite(s) {
    if (s === 'hinten' && (flach() || !foto.hinten)) s = 'vorne';
    seite = s;
    if (s === 'hinten' && !hintenBesucht) { hintenBesucht = true; if (quellBild) { S.hinten.logo.an = true; nimmPlatz('gross', 'logo', 'hinten'); } }
    const f = foto[s]; if (f) textil.src = f.toDataURL ? f.toDataURL('image/png') : f.src;
    textil.alt = akt ? name(akt) + ' – ' + SEITENNAME[s] : '';
    const t = S[s].text; txt.value = t.inhalt; txtFarbe.value = t.farbe; txtSchrift.value = t.schrift; zeigFarben();
    zeichne();
  }

  async function waehl(id) {
    const a = artikel.find(x => x.id === id) || artikel[0]; if (!a) return;
    akt = a; foto.vorne = foto.hinten = null; schemaArt = '';
    zeile.textContent = a.marke + ' · ' + a.nr + ' · ' + name(a);
    alle.value = a.id;
    auswahl.querySelectorAll('button').forEach(k => k.setAttribute('aria-pressed', String(k.dataset.id === a.id)));
    seitenBox.hidden = flach() && !istKappe(); kn3.hidden = !istKappe(); if (in3d && !istKappe()) zeig3d(false);
    ['vorne', 'hinten'].forEach(s => ['logo', 'text'].forEach(el => {
      const z = S[s][el];
      if (s === 'vorne' && z.platz !== 'frei') z.platz = flach() ? 'mitte' : (z.platz === 'mitte' && z.auto ? 'brust' : z.platz);
      if (s === 'vorne') z.auto = flach();
      if (z.platz !== 'frei') nimmPlatz(z.platz, el, s);
    }));
    try { foto.vorne = await bildAus('/assets/katalog/' + (a.gross ? 'gross/' : '') + a.id + '.webp'); } catch (e) { return sag(EN ? 'The product photo could not be loaded.' : 'Das Produktfoto konnte nicht geladen werden.', true); }
    if (akt !== a) return;
    if (!flach()) {
      if (a.rueck) { try { foto.hinten = await bildAus('/assets/katalog/rueck/' + a.id + '.webp'); } catch (e) {} }
      if (akt !== a) return;
      if (!foto.hinten) { const u = umriss(foto.vorne); foto.hinten = u || foto.vorne; schemaArt = u ? 'umriss' : 'vorne'; }
    }
    zeigSeite(flach() ? 'vorne' : seite);
  }

  // ---- Logo laden ----
  function zeigLogo() {
    if (!rohBild) return;
    try {
      quellBild = stutze(hg.checked ? freistellen(rohBild, +hgStark.value, hgInnen.checked) : rohBild);
      hgMehr.hidden = !hg.checked; wahl = 'logo'; zeichne();
    } catch (e) { sag(EN ? 'This image could not be read.' : 'Dieses Bild konnte nicht gelesen werden.', true); }
  }
  const nimmDatei = f => {
    if (!f) return;
    if (!TYPEN.includes(f.type)) return sag(EN ? 'Please use a PNG, JPG, WebP or SVG file.' : 'Bitte eine PNG-, JPG-, WebP- oder SVG-Datei verwenden.', true);
    if (f.size > 12 * 1024 * 1024) return sag(EN ? 'The file is larger than 12 MB.' : 'Die Datei ist größer als 12 MB.', true);
    const leser = new FileReader();
    leser.onerror = () => sag(EN ? 'This file could not be read.' : 'Diese Datei konnte nicht gelesen werden.', true);
    leser.onload = async () => {
      try {
        const b = await bildAus(leser.result); rohBild = b; rohName = f.name.replace(/\.[A-Za-z0-9]{1,5}$/, '').slice(0, 40);
        hg.checked = hatGrund(leinwand(b, 300)); hgStark.value = 40; hgInnen.checked = true;
        if (!S.vorne.logo.an && !S.hinten.logo.an) S[seite].logo.an = true;
        sag((EN ? 'Loaded: ' : 'Geladen: ') + f.name.slice(0, 60) + (hg.checked ? (EN ? ' · background removed' : ' · Hintergrund entfernt') : ''));
        zeigLogo();
      } catch (e) { sag(EN ? 'This image could not be read.' : 'Dieses Bild konnte nicht gelesen werden.', true); }
    };
    leser.readAsDataURL(f);
  };
  datei.addEventListener('change', () => { nimmDatei(datei.files[0]); datei.value = ''; });
  [hg, hgInnen].forEach(k => k.addEventListener('change', zeigLogo));
  let hgWarte = 0; hgStark.addEventListener('input', () => { clearTimeout(hgWarte); hgWarte = setTimeout(zeigLogo, 120); });
  stick.addEventListener('change', zeichne);
  logoAn.addEventListener('change', () => { S[seite].logo.an = logoAn.checked; if (logoAn.checked) wahl = 'logo'; zeichne(); });
  // Solange noch kein Logo da ist, öffnet ein Klick auf die Bühne die Dateiauswahl (praktisch am Handy).
  buehne.addEventListener('click', ev => { if (!rohBild && ev.target !== EL.text) datei.click(); });
  // Ablegen: auf der Bühne und auf dem Feld. Anderswo fallen gelassene Dateien öffnen die Seite nicht neu.
  addEventListener('dragover', ev => ev.preventDefault());
  addEventListener('drop', ev => ev.preventDefault());
  [buehne, ablage].forEach(el => {
    el.addEventListener('dragenter', () => el.classList.add('ziel'));
    el.addEventListener('dragover', ev => { ev.preventDefault(); el.classList.add('ziel'); });
    el.addEventListener('dragleave', ev => { if (!el.contains(ev.relatedTarget)) el.classList.remove('ziel'); });
    el.addEventListener('drop', ev => { ev.preventDefault(); el.classList.remove('ziel'); nimmDatei(ev.dataTransfer && ev.dataTransfer.files[0]); });
  });
  addEventListener('paste', ev => { if (ev.target === txt) return; const f = [...(ev.clipboardData ? ev.clipboardData.files : [])].find(x => x.type.startsWith('image/')); if (f) nimmDatei(f); });

  // ---- Text ----
  function zeigFarben() { farben.querySelectorAll('button').forEach(k => k.setAttribute('aria-pressed', String(k.dataset.farbe.toLowerCase() === S[seite].text.farbe.toLowerCase()))); }
  function neuerText() {
    const t = S[seite].text, vorher = !!t.q;
    t.inhalt = txt.value.replace(/\s+/g, ' ').trim().slice(0, 40); t.farbe = txtFarbe.value; t.schrift = txtSchrift.value;
    t.q = t.inhalt ? textBild(t) : null;
    if (t.q && !vorher) nimmPlatz(quelle(seite, 'logo') ? (S[seite].logo.platz === 'frei' ? 'mitte' : S[seite].logo.platz) : (seite === 'hinten' ? 'gross' : flach() ? 'mitte' : 'brust'), 'text');
    if (t.q) wahl = 'text';
    zeigFarben(); zeichne();
  }
  GARN.forEach(f => { const li = document.createElement('li'), k = document.createElement('button'); k.type = 'button'; k.dataset.farbe = f; k.style.background = f; k.setAttribute('aria-label', (EN ? 'Thread colour ' : 'Garnfarbe ') + f); k.setAttribute('aria-pressed', 'false'); k.addEventListener('click', () => { txtFarbe.value = f; neuerText(); }); li.appendChild(k); farben.appendChild(li); });
  txt.addEventListener('input', neuerText); txtFarbe.addEventListener('input', neuerText); txtSchrift.addEventListener('change', neuerText);
  if (document.fonts && document.fonts.load) document.fonts.load('800 200px Nunito').then(() => { ['vorne', 'hinten'].forEach(s => { const t = S[s].text; if (t.q) t.q = textBild(t); }); zeichne(); }).catch(() => {});

  // ---- Verschieben, Größe, Seite ----
  Object.keys(EL).forEach(el => {
    const bild = EL[el]; let zieh = null;
    bild.addEventListener('pointerdown', ev => {
      ev.preventDefault(); try { bild.setPointerCapture(ev.pointerId); } catch (e) {} bild.focus({ preventScroll: true }); wahl = el;
      const r = buehne.getBoundingClientRect(), p = S[seite][el]; zieh = { dx: ev.clientX - (r.left + p.x * r.width), dy: ev.clientY - (r.top + p.y * r.height) }; setz();
    });
    bild.addEventListener('pointermove', ev => {
      if (!zieh) return; const r = buehne.getBoundingClientRect(), p = S[seite][el];
      p.x = grenze((ev.clientX - zieh.dx - r.left) / r.width, 0, 1); p.y = grenze((ev.clientY - zieh.dy - r.top) / r.height, 0, 1); p.platz = 'frei'; setz();
    });
    const los = () => { if (zieh) { zieh = null; zeigNah(); } };
    bild.addEventListener('pointerup', los); bild.addEventListener('pointercancel', los);
    bild.addEventListener('focus', () => { if (wahl !== el) { wahl = el; setz(); zeigNah(); } });
    bild.addEventListener('keydown', ev => {
      const p = S[seite][el], s = ev.shiftKey ? .03 : .01, w = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[ev.key];
      if (w) { ev.preventDefault(); p.x = grenze(p.x + w[0], 0, 1); p.y = grenze(p.y + w[1], 0, 1); p.platz = 'frei'; setz(); }
      if (ev.key === '+' || ev.key === '-') { ev.preventDefault(); p.b = grenze(p.b + (ev.key === '+' ? .01 : -.01), .05, .7); setz(); }
    });
  });
  groesse.addEventListener('input', () => { S[seite][wahl].b = grenze(groesse.value / 100, .05, .7); setz(); });
  document.querySelectorAll('[data-platz]').forEach(k => k.addEventListener('click', () => { nimmPlatz(k.dataset.platz); setz(); zeigNah(); }));
  document.querySelectorAll('[data-wahl]').forEach(k => k.addEventListener('click', () => { wahl = k.dataset.wahl; setz(); zeigNah(); }));
  document.querySelectorAll('[data-seite]').forEach(k => k.addEventListener('click', () => { if (in3d) zeig3d(false); zeigSeite(k.dataset.seite); }));

  // Nahansicht: das gewählte Motiv groß auf der Stofffarbe, die an dieser Stelle im Foto liegt
  function zeigNah() {
    const q = quelle(seite, wahl), f = foto[seite];
    if (!nah || !q || !f) { if (nah) nah.hidden = true; return; }
    const c = nah.querySelector('canvas'), x = c.getContext('2d'), B = c.width, H = c.height, p = S[seite][wahl];
    let farbe = '#e9e6df';
    try {
      const k = document.createElement('canvas'); k.width = 120; k.height = 150; const kx = k.getContext('2d'); kx.fillStyle = '#fff'; kx.fillRect(0, 0, 120, 150);
      const [fw, fh] = gr(f), m = Math.min(120 * (1 - 2 * RAND) / fw, 150 * (1 - 2 * RAND) / fh), tb = fw * m, th = fh * m;
      kx.drawImage(f, (120 - tb) / 2, (150 - th) / 2, tb, th);
      const d = kx.getImageData(Math.min(119, Math.round(p.x * 120)), Math.min(149, Math.round(p.y * 150)), 1, 1).data; farbe = 'rgb(' + d[0] + ',' + d[1] + ',' + d[2] + ')';
    } catch (e) {}
    x.fillStyle = farbe; x.fillRect(0, 0, B, H);
    const [qw, qh] = gr(q), v = qh / qw, lb = Math.min(B * .78, H * .7 / v), lh = lb * v;
    x.save(); if (stick.checked) { x.shadowColor = 'rgba(0,0,0,.42)'; x.shadowBlur = 8; x.shadowOffsetY = 4; }
    x.drawImage(stick.checked ? sticke(q, lb) : q, (B - lb) / 2, (H - lh) / 2, lb, lh); x.restore();
    nah.hidden = false;
  }

  // ---- Vorschau als Bild (eine Seite oder beide nebeneinander) ----
  function male(s, x, links) {
    const B = 1200, H = 1500, f = foto[s]; if (!f) return;
    const [fw, fh] = gr(f), m = Math.min(B * (1 - 2 * RAND) / fw, H * (1 - 2 * RAND) / fh), tb = fw * m, th = fh * m;
    x.drawImage(f, links + (B - tb) / 2, (H - th) / 2, tb, th);
    ['logo', 'text'].forEach(el => {
      const q = quelle(s, el); if (!q) return;
      const p = S[s][el], [qw, qh] = gr(q), lb = p.b * B, lh = lb * qh / qw;
      x.save(); if (stick.checked) { x.shadowColor = 'rgba(0,0,0,.4)'; x.shadowBlur = 3; x.shadowOffsetY = 2; }
      x.drawImage(stick.checked ? sticke(q, lb) : q, links + p.x * B - lb / 2, p.y * H - lh / 2, lb, lh); x.restore();
    });
    x.fillStyle = 'rgba(250,249,246,.92)'; x.fillRect(links, H - 64, B, 64);
    x.fillStyle = '#2B120E'; x.font = '600 24px Nunito, sans-serif'; x.textBaseline = 'middle';
    x.fillText((EN ? 'Preview · made2meant · ' : 'Vorschau · made2meant · ') + (flach() ? '' : SEITENNAME[s] + ' · ') + (name(akt) + ' (' + akt.nr + ')').slice(0, 56), links + 28, H - 32);
  }
  function gesamtbild() {
    let welche = ['vorne', 'hinten'].filter(s => belegt(s) && foto[s]); if (!welche.length) welche = ['vorne'];
    const c = document.createElement('canvas'); c.width = 1200 * welche.length; c.height = 1500;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    welche.forEach((s, i) => male(s, x, i * 1200));
    return c;
  }
  speichern.addEventListener('click', () => {
    if (!akt || !foto.vorne) return;
    gesamtbild().toBlob(blob => {
      if (!blob) return sag(EN ? 'The image could not be saved.' : 'Das Bild konnte nicht gespeichert werden.', true);
      const a = document.createElement('a'), u = URL.createObjectURL(blob);
      a.href = u; a.download = 'made2meant-' + (EN ? 'preview-' : 'vorschau-') + akt.id + '.png'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 4000);
    }, 'image/png');
  });

  // ---- Anfrage: Logo, Vorschaubild und eine kurze Beschreibung für das Formular bereitlegen (bleibt im Browser, bis die Anfrage abgeschickt wird) ----
  function notiz() {
    const z = [];
    ['vorne', 'hinten'].forEach(s => {
      const t = [], n = s === 'hinten' ? 1 : 0;
      if (quelle(s, 'logo')) t.push('Logo (' + PLATZNAME[S[s].logo.platz][n] + ')');
      if (quelle(s, 'text')) t.push((EN ? 'text “' : 'Text „') + S[s].text.inhalt + (EN ? '” in ' : '“ in ') + S[s].text.farbe + (S[s].text.schrift === 'serif' ? (EN ? ', serif type' : ', Serifenschrift') : ''));
      if (t.length) z.push('– ' + (flach() ? '' : SEITENNAME[s] + ': ') + t.join(', '));
    });
    return z.length ? (EN ? 'From the preview:\n' : 'Aus der Vorschau:\n') + z.join('\n') + '\n' : '';
  }
  anfrage.addEventListener('click', () => {
    try {
      sessionStorage.removeItem('m2m-vorschau');
      if (!akt || !foto.vorne || !(belegt('vorne') || belegt('hinten'))) return;
      const paket = { notiz: notiz(), bild: { name: 'vorschau-' + akt.id + '.jpg', data: gesamtbild().toDataURL('image/jpeg', .85).split(',')[1] } };
      if (rohBild && (S.vorne.logo.an || S.hinten.logo.an)) {
        const c = leinwand(rohBild, 1400); let url = c.toDataURL('image/png'), endung = 'png';
        if (url.length > 2200000) { const x = c.getContext('2d'); x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); url = c.toDataURL('image/jpeg', .9); endung = 'jpg'; }
        paket.logo = { name: 'logo-' + (rohName || 'kunde') + '.' + endung, data: url.split(',')[1] };
      }
      sessionStorage.setItem('m2m-vorschau', JSON.stringify(paket));
    } catch (e) { try { sessionStorage.removeItem('m2m-vorschau'); } catch (_) {} }
  });

  // ---- Artikel laden ----
  fetch('/assets/katalog/artikel.json').then(r => r.json()).then(d => {
    artikel = d.artikel || [];
    BELIEBT.map(id => artikel.find(a => a.id === id)).filter(Boolean).forEach(a => {
      const li = document.createElement('li'), k = document.createElement('button'), b = document.createElement('img');
      k.type = 'button'; k.dataset.id = a.id; k.title = name(a); k.setAttribute('aria-label', name(a)); k.setAttribute('aria-pressed', 'false');
      b.src = '/assets/katalog/' + a.id + '.webp'; b.alt = ''; b.loading = 'lazy'; b.width = 80; b.height = 100;
      k.appendChild(b); k.addEventListener('click', () => waehl(a.id)); li.appendChild(k); auswahl.appendChild(li);
    });
    (d.kategorien || []).forEach(kat => {
      const g = document.createElement('optgroup'); g.label = EN ? kat.en : kat.de;
      artikel.filter(a => a.kat === kat.k).forEach(a => { const o = document.createElement('option'); o.value = a.id; o.textContent = name(a) + ' · ' + a.marke; g.appendChild(o); });
      if (g.children.length) alle.appendChild(g);
    });
    alle.addEventListener('change', () => waehl(alle.value));
    const wunsch = new URLSearchParams(location.search).get('artikel');
    waehl(artikel.some(a => a.id === wunsch) ? wunsch : BELIEBT[0]);
  }).catch(() => sag(EN ? 'The product list could not be loaded.' : 'Die Artikelliste konnte nicht geladen werden.', true));
})();
