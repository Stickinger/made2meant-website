// made2meant für Firmen: Wechselwort, Videos, Einblenden, Leistungs-Karten, Nadel-Szene, Ablauf, Anfrage.
(function () {
  const $ = (s, w) => (w || document).querySelector(s), $$ = (s, w) => [...(w || document).querySelectorAll(s)];
  const ruhig = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const grenze = v => Math.max(0, Math.min(1, v));

  /* Wechselwort im Einstieg */
  const wechsel = $('#wechsel');
  if (wechsel && !ruhig) {
    const worte = $$('span', wechsel); wechsel.appendChild(worte[0].cloneNode(true));
    const alle = $$('span', wechsel); let nr = 0;
    const setze = weich => alle.forEach(s => { s.style.transition = weich ? '' : 'none'; s.style.transform = 'translateY(' + (-nr * 100) + '%)'; });
    setInterval(() => {
      nr++; setze(true);
      if (nr === worte.length) setTimeout(() => { nr = 0; setze(false); }, 800);   // unbemerkt zurück an den Anfang
    }, 2200);
  }

  /* Videos erst laden, wenn sie zu sehen sind; außerhalb des Bilds pausieren */
  const filme = new IntersectionObserver(es => es.forEach(e => {
    const v = e.target;
    if (e.isIntersecting) { if (!v.src && !ruhig) v.src = v.dataset.film; if (!ruhig) v.play().catch(() => {}); } else if (v.src) v.pause();
  }), { rootMargin: '200px' });
  $$('video[data-film]').forEach(v => filme.observe(v));

  /* Einblenden */
  const zeig = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('da'); zeig.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  $$('.zeig').forEach(el => zeig.observe(el));

  /* Leistungs-Karten: Pfeile schieben eine Karte weiter; Knopf wählt das Thema im Formular vor */
  const reihe = $('#reihe');
  $$('.pfeile button').forEach(b => b.addEventListener('click', () => {
    const karte = $('li', reihe); reihe.scrollBy({ left: Number(b.dataset.richtung) * (karte.offsetWidth + 12), behavior: ruhig ? 'auto' : 'smooth' });
  }));
  // Aus dem Katalog: gewähltes Textil in die Anfrage übernehmen
  const EN = document.documentElement.lang.startsWith('en');
  const artikel = new URLSearchParams(location.search).get('artikel');
  if (artikel) { const t = $('#f-text'), th = $('#f-thema'); if (t && !t.value) t.value = (EN ? 'I am interested in: ' : 'Ich interessiere mich für: ') + artikel.slice(0, 120) + '\n'; if (th) th.value = 'Logo auf euren Textilien'; }
  const vorschau = new URLSearchParams(location.search).get('vorschau'), PLAETZE = { brust: EN ? 'left chest' : 'Brust links', mitte: EN ? 'centre' : 'Mitte', gross: EN ? 'large' : 'groß', frei: EN ? 'placed freely' : 'frei gesetzt' };
  if (artikel && PLAETZE[vorschau]) { const t = $('#f-text'); if (t && !t.value.includes('Logo-')) t.value += (EN ? 'Logo position from the preview: ' : 'Logo-Platz aus der Vorschau: ') + PLAETZE[vorschau] + '\n'; }
  $$('[data-branche]').forEach(a => a.addEventListener('click', () => { const s = $('#f-branche'); if (s) s.value = a.dataset.branche; }));
  $$('[data-thema]').forEach(a => a.addEventListener('click', () => { const s = $('#f-thema'); if (s) s.value = a.dataset.thema; }));

  /* ── Nadel-Szene: Der Name wird entlang der echten Striche gestickt, so weit wie gescrollt ist ── */
  const szene = $('#tinkertraum'), halt = $('#tthalt'), wort = $('#ttwort'), nadel = $('#ttnadel'), stange = $('#ttstange'), faden = $('#ttfaden'), fadenweg = $('#ttfadenweg'), zahl = $('#ttzahl');
  const WEGE = window.M2MWege || {}, QUER = [[0, -150, 0, 1150, 1000, -150, 1000, 1150]], ZU = 'polygon(0 0,0 0,0 0)', TEXT = 'Tinkertraum';
  let plan = [], ganz = 0, em = 100, stich = 8;

  function baue() {
    if (!wort || !window.M2MStitch) return;
    const mitte = wort.parentElement;
    wort.style.fontSize = '100px'; wort.innerHTML = M2MStitch.html(TEXT, 1, '#A94F2D') || '';
    const k = Math.min(mitte.clientWidth * .84 / (wort.offsetWidth || 1), mitte.clientHeight * .5 / (wort.offsetHeight || 1));
    wort.style.fontSize = Math.max(34, 100 * k).toFixed(1) + 'px';
    em = parseFloat(getComputedStyle($('.stt', wort) || wort).fontSize) || 100; stich = em * .075;
    const zeichen = Array.from(TEXT); plan = []; ganz = 0;
    $$('i,b,u', wort).forEach((t, n) => {
      if (t.tagName === 'U') return;
      const w = t.offsetWidth || 1, h = t.offsetHeight || 1;
      const striche = (t.tagName === 'I' && WEGE[zeichen[n]] || QUER).map(q => {
        const L = [], R = [], weg = [0];
        for (let i = 0; i < q.length; i += 4) { L.push([q[i] * w / 1000, q[i + 1] * h / 1000]); R.push([q[i + 2] * w / 1000, q[i + 3] * h / 1000]); }
        for (let i = 1; i < L.length; i++) weg.push(weg[i - 1] + Math.hypot(L[i][0] + R[i][0] - L[i - 1][0] - R[i - 1][0], L[i][1] + R[i][1] - L[i - 1][1] - R[i - 1][1]) / 2);
        const x = { L: L, R: R, weg: weg, lang: weg[weg.length - 1] || 1, ab: ganz }; ganz += x.lang; return x;
      });
      plan.push({ t: t, w: w, h: h, striche: striche, ab: striche[0].ab, bis: ganz });
    });
  }
  // Punkt auf einem Rand bei Strecke d
  const bei = (x, rand, d) => { const w = x.weg; let i = 1; while (i < w.length - 1 && w[i] < d) i++; const f = grenze((d - w[i - 1]) / ((w[i] - w[i - 1]) || 1)), a = rand[i - 1], b = rand[i]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; };
  // Fläche eines Strichs bis Strecke d, etwas breiter als der Strich, damit kein Faden abgeschnitten wird
  function band(x, d, P) {
    const l = [], r = [], w = x.weg, n = w.length;
    const dazu = (a, b, vx, vy) => { const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; l.push([mx + (a[0] - mx) * 1.9 + vx, my + (a[1] - my) * 1.9 + vy]); r.push([mx + (b[0] - mx) * 1.9 + vx, my + (b[1] - my) * 1.9 + vy]); };
    const kappe = (i, j) => { const v = [(x.L[i][0] + x.R[i][0] - x.L[j][0] - x.R[j][0]) / 2, (x.L[i][1] + x.R[i][1] - x.L[j][1] - x.R[j][1]) / 2], k = em * .07 / (Math.hypot(v[0], v[1]) || 1); dazu(x.L[i], x.R[i], v[0] * k, v[1] * k); };
    kappe(0, 1);
    for (let i = 0; i < n && w[i] <= d; i++) dazu(x.L[i], x.R[i], 0, 0);
    if (d < x.lang) dazu(bei(x, x.L, d), bei(x, x.R, d), 0, 0); else kappe(n - 1, n - 2);
    const pz = q => (q[0] / P.w * 100).toFixed(1) + '% ' + (q[1] / P.h * 100).toFixed(1) + '%';
    return l.map(pz).concat(r.reverse().map(pz), pz(l[0])).join(',');
  }
  function sticke() {
    if (!szene || !plan.length) return;
    const r = szene.getBoundingClientRect(), p = grenze(-r.top / ((r.height - innerHeight) || 1));
    const q = ruhig ? 1 : grenze((p - .03) / .66), t = ruhig ? 1 : grenze((p - .74) / .14), d = q * ganz;
    halt.style.setProperty('--q', q.toFixed(4)); halt.style.setProperty('--t', t.toFixed(3));
    if (zahl) zahl.textContent = String(Math.round(q * 100)).padStart(3, '0') + ' %';
    let ort = null;
    plan.forEach(P => {
      if (d >= P.bis) { P.t.style.clipPath = ''; return; }
      if (d <= P.ab) { P.t.style.clipPath = ZU; if (!ort && d === 0 && P === plan[0]) ort = [P, P.striche[0], 0]; return; }
      const teile = [];
      P.striche.forEach(x => {
        if (d >= x.ab + x.lang) teile.push(band(x, x.lang, P));
        else if (d > x.ab) { teile.push(band(x, d - x.ab, P)); ort = [P, x, d - x.ab]; }
      });
      if (!ort) { const x = P.striche.find(s => s.ab >= d) || P.striche[P.striche.length - 1]; ort = [P, x, 0]; }
      P.t.style.clipPath = 'polygon(0 0,' + teile.join(',0 0,') + ',0 0)';
    });
    const an = !ruhig && p > .005 && t < 1 && r.bottom > 0 && r.top < innerHeight;
    nadel.classList.toggle('an', an); faden.classList.toggle('an', an && t < .3);
    if (!an) return;
    if (!ort) { const P = plan[plan.length - 1], x = P.striche[P.striche.length - 1]; ort = [P, x, x.lang]; }
    // Die Nadel sticht im Zickzack über die Strichbreite, wie beim Satinstich
    const P = ort[0], x = ort[1], s = ort[2], b = P.t.getBoundingClientRect(), h0 = halt.getBoundingClientRect();
    const nr = Math.floor(s / stich), f = s / stich - nr, A = bei(x, nr % 2 ? x.R : x.L, nr * stich), B = bei(x, nr % 2 ? x.L : x.R, Math.min(x.lang, (nr + 1) * stich)), e = f * f * (3 - 2 * f);
    const nx = b.left - h0.left + A[0] + (B[0] - A[0]) * e, ny = b.top - h0.top + A[1] + (B[1] - A[1]) * e - t * t * h0.height * 1.2;
    const hub = q >= 1 ? 1 : Math.sin(Math.PI * f), K = Math.min(1, Math.max(.45, em / 190)) * .85, h = hub * 30;
    nadel.style.transform = 'translate(' + nx.toFixed(1) + 'px,' + ny.toFixed(1) + 'px) scale(' + (K / .85).toFixed(3) + ')';
    nadel.style.filter = 'drop-shadow(' + (8 + hub * 8).toFixed(1) + 'px ' + (6 + hub * 8).toFixed(1) + 'px ' + (4 + hub * 3).toFixed(1) + 'px rgba(43,18,14,.3))';
    stange.setAttribute('transform', 'translate(0 ' + (-h).toFixed(1) + ')');
    // Faden: von oben durch die Öse am Nadelhalter ins Nadelöhr und weiter zum letzten Stich
    const ox = nx + 20 * K, oy = ny - (108 + h) * K, ey = ny - (15 + h) * K;
    fadenweg.setAttribute('d', 'M' + (nx + 130).toFixed(1) + ' -10 C' + (nx + 150).toFixed(1) + ' ' + (oy * .45).toFixed(1) + ' ' + (ox + 60).toFixed(1) + ' ' + (oy - 120).toFixed(1) + ' ' + ox.toFixed(1) + ' ' + oy.toFixed(1)
      + ' Q' + (nx + 12 * K).toFixed(1) + ' ' + (ey - 30 * K).toFixed(1) + ' ' + nx.toFixed(1) + ' ' + ey.toFixed(1)
      + ' L' + (b.left - h0.left + A[0]).toFixed(1) + ' ' + (b.top - h0.top + A[1]).toFixed(1));
  }

  /* Scrollen: Leiste unten, Nadel-Szene, Linien im Ablauf */
  const leiste = $('#leiste'), anfrage = $('#anfrage'), punkte = $$('#schritte li');
  let wartet = false;
  function rolle() {
    wartet = false;
    const sz = szene ? szene.getBoundingClientRect() : null, inSzene = sz && sz.top < innerHeight * .5 && sz.bottom > innerHeight * .5;   // in der Nadel-Szene stört die Leiste
    if (leiste) leiste.classList.toggle('da', scrollY > 500 && !inSzene && (!anfrage || anfrage.getBoundingClientRect().top > innerHeight * .6));
    sticke();
    punkte.forEach(li => li.classList.toggle('an', li.getBoundingClientRect().bottom < innerHeight * .78));
  }
  const bald = () => { if (!wartet) { wartet = true; requestAnimationFrame(rolle); } };
  addEventListener('scroll', bald, { passive: true });
  addEventListener('resize', () => { baue(); rolle(); });
  baue(); rolle();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { baue(); rolle(); });
  addEventListener('load', () => { baue(); rolle(); });

  /* Anfrage: geht an dieselbe Stelle wie das Formular im Shop (Supabase-Funktion notify-inquiry) */
  const URL_ANFRAGE = 'https://xqeedhnajvftvcsjzfly.supabase.co/functions/v1/notify-inquiry';
  const SCHLUESSEL = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhxZWVkaG5hanZmdHZjc2p6Zmx5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODIzMzM4MTgsImV4cCI6MjA5NzkwOTgxOH0.Tdg6NCtiNmFwXzyRXaI5E7QX3dDdU4EToeclO0QqqTw'; // öffentlicher Schlüssel, derselbe wie im Shop
  const form = $('#formular'), offen = Date.now();

  /* Anhänge: Logo und Vorschaubild aus der Logo-Vorschau (liegen bis zum Absenden nur im Browser) oder ein im Formular gewähltes Bild */
  const SPEICHER = 'm2m-vorschau', logoFeld = $('#f-logo'), anhangZeile = $('#f-anhang'), BILDARTEN = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
  let ausVorschau = null;
  try { ausVorschau = JSON.parse(sessionStorage.getItem(SPEICHER) || 'null'); } catch (_) {}
  if (!ausVorschau || !((ausVorschau.logo && ausVorschau.logo.data) || (ausVorschau.bild && ausVorschau.bild.data))) ausVorschau = null;
  if (ausVorschau && typeof ausVorschau.notiz === 'string' && ausVorschau.notiz) { const t = $('#f-text'); if (t && !t.value.includes(ausVorschau.notiz.split('\n')[0])) t.value = t.value.replace(/^Logo(-Platz aus der Vorschau| position from the preview): .*\n?/m, '') + ausVorschau.notiz.slice(0, 600); }
  const vergiss = () => { ausVorschau = null; try { sessionStorage.removeItem(SPEICHER); } catch (_) {} zeigAnhang(); };
  function zeigAnhang(fehler) {
    if (!anhangZeile) return;
    const f = logoFeld && logoFeld.files[0];
    anhangZeile.textContent = ''; anhangZeile.classList.toggle('fehler', !!fehler);
    if (fehler) anhangZeile.textContent = fehler;
    else if (ausVorschau) {
      const mitLogo = ausVorschau.logo && ausVorschau.logo.data;
      anhangZeile.textContent = (f ? (EN ? 'Attached: your file and the preview image. ' : 'Wird angehängt: deine Datei und das Vorschaubild. ') : mitLogo ? (EN ? 'Attached from the preview: your logo and the preview image. ' : 'Aus der Vorschau angehängt: dein Logo und das Vorschaubild. ') : (EN ? 'Attached from the preview: the preview image. ' : 'Aus der Vorschau angehängt: das Vorschaubild. '));
      const k = document.createElement('button'); k.type = 'button'; k.textContent = EN ? 'Remove preview' : 'Vorschau entfernen'; k.addEventListener('click', vergiss); anhangZeile.appendChild(k);
    }
    anhangZeile.hidden = !anhangZeile.textContent;
  }
  if (logoFeld) logoFeld.addEventListener('change', () => {
    const f = logoFeld.files[0];
    if (f && !BILDARTEN.includes(f.type)) { logoFeld.value = ''; return zeigAnhang(EN ? 'Please use a PNG, JPG, WebP or SVG file. Send other files by email.' : 'Bitte eine PNG-, JPG-, WebP- oder SVG-Datei verwenden. Andere Dateien bitte per E-Mail schicken.'); }
    if (f && f.size > 12 * 1024 * 1024) { logoFeld.value = ''; return zeigAnhang(EN ? 'The file is larger than 12 MB.' : 'Die Datei ist größer als 12 MB.'); }
    zeigAnhang();
  });
  zeigAnhang();
  const lies = f => new Promise((ja, nein) => { const l = new FileReader(); l.onload = () => ja(l.result); l.onerror = nein; l.readAsDataURL(f); });
  const alsBild = q => new Promise((ja, nein) => { const b = new Image(); b.onload = () => ja(b); b.onerror = nein; b.src = q; });
  // SVG und sehr große Bilder werden im Browser zu einem PNG (notfalls JPG) mit höchstens 1600 px verkleinert
  async function dateiAnhang(f) {
    let url = await lies(f);
    if (f.type === 'image/svg+xml' || url.length > 2000000) {
      const b = await alsBild(url), bw = b.naturalWidth || 1000, bh = b.naturalHeight || 1000, k = Math.min(1, 1600 / Math.max(bw, bh));
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bw * k)); c.height = Math.max(1, Math.round(bh * k));
      const x = c.getContext('2d'); x.drawImage(b, 0, 0, c.width, c.height); url = c.toDataURL('image/png');
      if (url.length > 2500000) { x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); url = c.toDataURL('image/jpeg', .88); }
    }
    return { name: f.name, data: url.split(',')[1] };
  }
  async function anhaenge() {
    const aus = [], f = logoFeld && logoFeld.files[0];
    if (f) aus.push(await dateiAnhang(f)); else if (ausVorschau && ausVorschau.logo && ausVorschau.logo.data) aus.push(ausVorschau.logo);
    if (ausVorschau && ausVorschau.bild && ausVorschau.bild.data) aus.push(ausVorschau.bild);
    return aus;
  }
  if (form) form.addEventListener('submit', async e => {
    e.preventDefault();
    const knopf = $('#senden'), schrift = $('span', knopf), meldung = $('#meldung');
    if (!form.checkValidity()) { form.reportValidity(); return; }
    const d = Object.fromEntries(new FormData(form).entries());
    Object.keys(d).forEach(k => d[k] = String(d[k]).trim());
    // Angaben aus dem Preisrechner mitschicken, falls sie noch nicht in der Nachricht stehen
    { const r = window.M2MRechner && window.M2MRechner.text(); if (r && !d.message.includes(r.split('\n')[0])) d.message = (d.message + '\n\n' + r).slice(0, 4000); }
    d.topic = 'Firmenkunde' + (EN ? ' [Englisch]' : '') + (d.branche ? ' (' + d.branche + ')' : '') + ': ' + d.topic; delete d.branche; d.elapsed = Date.now() - offen;
    let dabei = [];
    try { dabei = await anhaenge(); } catch (_) { meldung.textContent = EN ? 'The image could not be read. Please choose another file or remove it.' : 'Das Bild konnte nicht gelesen werden. Bitte wähl eine andere Datei oder entferne sie.'; return; }
    if (dabei.length) d.attachments = dabei;
    knopf.disabled = true; schrift.textContent = EN ? 'Sending …' : 'Wird gesendet …'; meldung.textContent = '';
    try {
      const r = await fetch(URL_ANFRAGE, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SCHLUESSEL, Authorization: 'Bearer ' + SCHLUESSEL }, body: JSON.stringify(d) });
      const a = await r.json().catch(() => ({}));
      if (!r.ok || a.error) throw new Error(a.error || 'Fehler');
      form.reset(); vergiss(); schrift.textContent = EN ? 'Sent' : 'Gesendet';
      meldung.textContent = EN ? 'Thank you, your enquiry has reached us. We will reply by email.' : 'Danke, deine Anfrage ist bei uns angekommen. Wir melden uns per E-Mail.';
    } catch (_) {
      // Ersatzweg per E-Mail, damit keine Anfrage verloren geht
      const zeilen = ['Name: ' + d.name, d.company ? 'Firma: ' + d.company : null, 'E-Mail: ' + d.email, d.phone ? 'Telefon: ' + d.phone : null, 'Thema: ' + d.topic, d.quantity ? 'Stückzahl: ' + d.quantity : null, d.wish_date ? 'Wunschtermin: ' + d.wish_date : null, '', d.message].filter(z => z !== null);
      const post = 'mailto:office@made2meant.com?subject=' + encodeURIComponent('Anfrage: ' + d.topic) + '&body=' + encodeURIComponent(zeilen.join('\n'));
      meldung.innerHTML = EN ? 'Sending did not work just now. Please send us your enquiry by email: <a href="' + post + '">Send enquiry by email</a>.' : 'Das Senden hat gerade nicht funktioniert. Bitte schick uns die Anfrage per E-Mail: <a href="' + post + '">Anfrage per E-Mail senden</a>.';
      if (dabei.length) meldung.appendChild(document.createTextNode(EN ? ' Please attach your logo to that email.' : ' Bitte häng dein Logo an diese E-Mail an.'));
      knopf.disabled = false; schrift.textContent = EN ? 'Send enquiry' : 'Anfrage senden';
    }
  });

  // Beispielbilder: weiterklicken
  const proben = $('#proben'), zurueck = $('#proben-zurueck'), weiter = $('#proben-weiter');
  if (proben && zurueck && weiter) {
    const stand = () => { zurueck.disabled = proben.scrollLeft < 4; weiter.disabled = proben.scrollLeft + proben.clientWidth > proben.scrollWidth - 4; };
    const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const geh = r => proben.scrollBy({ left: r * (proben.clientWidth + parseFloat(getComputedStyle(proben).columnGap || 0)), behavior: ruhig ? 'auto' : 'smooth' });
    zurueck.addEventListener('click', () => geh(-1)); weiter.addEventListener('click', () => geh(1));
    proben.addEventListener('scroll', stand, { passive: true }); addEventListener('resize', stand); stand();
  }

  // Beispielbilder: Klick öffnet das Bild groß, mit Weiter/Zurück, Esc und Klick daneben zum Schließen.
  const bilder = proben ? $$('img', proben) : [];
  if (bilder.length && typeof HTMLDialogElement === 'function') {
    const d = document.createElement('dialog'); d.className = 'gross';
    d.setAttribute('aria-label', EN ? 'Enlarged image' : 'Bild in groß');
    const knopf = (kl, name, zeichen) => { const b = document.createElement('button'); b.type = 'button'; b.className = kl; b.setAttribute('aria-label', name); b.textContent = zeichen; return b; };
    const bild = document.createElement('img'), text = document.createElement('p');
    const zu = knopf('gross__zu', EN ? 'Close' : 'Schließen', '×'), vor = knopf('gross__vor', EN ? 'Previous image' : 'Vorheriges Bild', '←'), nach = knopf('gross__nach', EN ? 'Next image' : 'Nächstes Bild', '→');
    d.append(zu, vor, bild, nach, text); document.body.appendChild(d);
    let nr = 0;
    const zeig = i => { nr = (i + bilder.length) % bilder.length; const q = bilder[nr]; bild.src = q.currentSrc || q.src; bild.alt = q.alt; text.textContent = q.alt; };
    bilder.forEach((q, i) => {
      q.tabIndex = 0; q.setAttribute('role', 'button');
      const auf = () => { zeig(i); d.showModal(); };
      q.addEventListener('click', auf);
      q.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); auf(); } });
    });
    zu.addEventListener('click', () => d.close());
    vor.addEventListener('click', () => zeig(nr - 1)); nach.addEventListener('click', () => zeig(nr + 1));
    d.addEventListener('click', ev => { if (ev.target === d) d.close(); });
    d.addEventListener('keydown', ev => { if (ev.key === 'ArrowLeft') zeig(nr - 1); if (ev.key === 'ArrowRight') zeig(nr + 1); });
    d.addEventListener('close', () => { bilder[nr].focus({ preventScroll: true }); });
  }
})();
