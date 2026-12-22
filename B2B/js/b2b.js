// made2meant für Firmen: Einstieg, Einblenden, Faden im Ablauf, Stick-Probe, Anfrage.
(function () {
  const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  /* Überschrift: jedes Wort einzeln einblenden */
  $$('[data-worte]').forEach(h => {
    const text = h.textContent.trim();
    h.setAttribute('aria-label', text);
    h.innerHTML = text.split(' ').map((w, i) => `<span class="wort" aria-hidden="true" style="--i:${i}">${w}</span>`).join(' ');
  });

  /* Film im Einstieg: quer am Bildschirm, hoch am Handy */
  const film = $('#film');
  if (film) {
    const basis = matchMedia('(max-aspect-ratio: 4/5)').matches ? film.dataset.hoch : film.dataset.quer;
    film.poster = basis + '.webp';
    if (!ruhig) { film.src = basis + '.mp4'; film.play().catch(() => {}); }
  }

  /* Einblenden beim Scrollen, Videos erst laden, wenn sie in Sicht kommen */
  const sicht = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    const el = e.target; el.classList.add('da'); sicht.unobserve(el);
    const v = el.querySelector && el.querySelector('video[data-faul]');
    if (v && !ruhig) { v.src = v.dataset.faul; v.play().catch(() => {}); }
  }), { rootMargin: '0px 0px -8% 0px' });
  $$('.zeig').forEach(el => sicht.observe(el));

  /* Kopf: beim Runterscrollen weg, beim Hochscrollen wieder da */
  const kopf = $('#kopf'); let alt = scrollY;
  /* Ablauf: der Faden läuft bis zur Mitte des Bildschirms mit */
  const schritte = $('#schritte'), punkte = schritte ? $$('li', schritte) : [];
  /* Tinkertraum: die Nadel fährt mit dem Scrollen über den Stoff und stickt den Namen */
  const szene = $('#tinkertraum'), halt = $('#tthalt'), wort = $('#ttwort'), nadel = $('#ttnadel'), stange = $('#ttstange');
  const grenze = v => Math.max(0, Math.min(1, v));
  function wortgroesse() {   // Schriftgröße so wählen, dass der Name gut drei Viertel der Breite füllt
    if (!wort || !wort.firstChild) return;
    wort.style.fontSize = '100px';
    wort.style.fontSize = (100 * Math.min(halt.clientWidth * .78, 1150) / wort.offsetWidth).toFixed(1) + 'px';
  }
  if (wort && window.M2MStitch) { wort.innerHTML = M2MStitch.html('Tinkertraum', 1, '#A94F2D') || 'Tinkertraum'; wortgroesse(); addEventListener('resize', wortgroesse); }
  function sticke() {
    if (!szene || ruhig) return;
    const r = szene.getBoundingClientRect(), p = grenze(-r.top / (r.height - innerHeight));
    const q = grenze((p - .04) / .62), t = grenze((p - .72) / .16);   // erst sticken, dann kommt der Text
    halt.style.setProperty('--q', q.toFixed(4)); halt.style.setProperty('--t', t.toFixed(3));
    const w = wort.getBoundingClientRect(), h = halt.getBoundingClientRect(), n = nadel.getBoundingClientRect();
    const x = w.left - h.left + w.width * 1.05 * q, y = w.top - h.top + w.height * (.6 + .12 * Math.sin(q * 30));
    nadel.style.transform = `translate(${(x - n.width / 2).toFixed(1)}px,${(y - n.height * 1200 / 1210 - t * h.height).toFixed(1)}px)`;
    const hoch = q <= 0 || q >= 1 ? 1 : (1 + Math.sin(q * 300)) / 2;   // die Nadelstange geht auf und ab
    stange.setAttribute('transform', 'translate(0,' + (-70 * hoch).toFixed(1) + ')');
  }
  function rolle() {
    const y = scrollY;
    if (kopf && Math.abs(y - alt) > 4) { kopf.classList.toggle('weg', y > alt && y > 400); kopf.classList.toggle('fest', y > innerHeight * .7); alt = y; }
    sticke();
    if (schritte) {
      const r = schritte.getBoundingClientRect(), mitte = innerHeight * .55;
      const p = Math.max(0, Math.min(1, (mitte - r.top) / r.height));
      schritte.style.setProperty('--faden', (p * 100).toFixed(1) + '%');
      punkte.forEach(li => li.classList.toggle('an', li.getBoundingClientRect().top < mitte));
    }
  }
  addEventListener('scroll', rolle, { passive: true }); addEventListener('resize', rolle); rolle();

  /* Stick-Probe: Name in echter Stickschrift */
  const feld = $('#probe-name'), stich = $('#stich'), stoff = stich && stich.parentElement;
  if (feld && stich && window.M2MStitch) {
    let garn = '#2B120E';
    const sticke = () => {
      const name = feld.value.replace(/[^A-Za-zÄÖÜäöü ]/g, '').replace(/\s+/g, ' ').replace(/^ /, '');
      if (name !== feld.value) feld.value = name;
      stich.innerHTML = M2MStitch.html(name.trim() || 'Eure Firma', 1, garn) || '';
      stich.setAttribute('aria-label', 'Gestickte Vorschau: ' + (name.trim() || 'Eure Firma'));
      const max = stoff.clientWidth * .8, w = stich.offsetWidth;   // langer Name: verkleinern, bis er auf den Stoff passt
      stich.style.setProperty('--k', w > max ? (max / w).toFixed(3) : 1);
      stich.classList.remove('neu'); void stich.offsetWidth; stich.classList.add('neu');
    };
    feld.addEventListener('input', sticke);
    $$('.garne button').forEach(b => b.addEventListener('click', () => {
      $$('.garne button').forEach(x => x.setAttribute('aria-pressed', x === b)); garn = b.dataset.g; sticke();
    }));
    addEventListener('resize', sticke); sticke();
  }

  /* Anfrage: geht an dieselbe Stelle wie das Formular im Shop (Supabase-Funktion notify-inquiry) */
  const URL_ANFRAGE = 'https://xqeedhnajvftvcsjzfly.supabase.co/functions/v1/notify-inquiry';
  const SCHLUESSEL = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhxZWVkaG5hanZmdHZjc2p6Zmx5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODIzMzM4MTgsImV4cCI6MjA5NzkwOTgxOH0.Tdg6NCtiNmFwXzyRXaI5E7QX3dDdU4EToeclO0QqqTw'; // öffentlicher Schlüssel, derselbe wie im Shop
  const form = $('#formular'), offen = Date.now();
  if (form) form.addEventListener('submit', async e => {
    e.preventDefault();
    const knopf = $('#senden'), meldung = $('#meldung');
    if (!form.checkValidity()) { form.reportValidity(); return; }
    const d = Object.fromEntries(new FormData(form).entries());
    Object.keys(d).forEach(k => d[k] = String(d[k]).trim());
    d.topic = 'Firmenkunde: ' + d.topic; d.elapsed = Date.now() - offen;
    knopf.disabled = true; knopf.textContent = 'Wird gesendet …'; meldung.textContent = '';
    try {
      const r = await fetch(URL_ANFRAGE, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SCHLUESSEL, Authorization: 'Bearer ' + SCHLUESSEL }, body: JSON.stringify(d) });
      const a = await r.json().catch(() => ({}));
      if (!r.ok || a.error) throw new Error(a.error || 'Fehler');
      form.reset(); knopf.textContent = 'Gesendet';
      meldung.textContent = 'Danke, eure Anfrage ist bei uns angekommen. Wir melden uns per E-Mail.';
    } catch (_) {
      // Ersatzweg per E-Mail, damit keine Anfrage verloren geht
      const zeilen = ['Name: ' + d.name, d.company ? 'Firma: ' + d.company : null, 'E-Mail: ' + d.email, d.phone ? 'Telefon: ' + d.phone : null, 'Thema: ' + d.topic, d.quantity ? 'Stückzahl: ' + d.quantity : null, d.wish_date ? 'Wunschtermin: ' + d.wish_date : null, '', d.message].filter(z => z !== null);
      const post = 'mailto:office@made2meant.com?subject=' + encodeURIComponent('Anfrage: ' + d.topic) + '&body=' + encodeURIComponent(zeilen.join('\n'));
      meldung.innerHTML = 'Das Senden hat gerade nicht funktioniert. Bitte schickt uns die Anfrage per E-Mail: <a href="' + post + '">Anfrage per E-Mail senden</a>.';
      knopf.disabled = false; knopf.textContent = 'Anfrage senden';
    }
  });
})();
