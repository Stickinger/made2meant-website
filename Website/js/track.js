// Tinkertraum — eigene, cookielose Besucherstatistik
// Speichert nur: Seite (ohne persönliche Daten), Herkunfts-Website (nur Domain) und Zeitpunkt.
// Kein Cookie, keine IP, keine Geräte-ID → keine Einwilligung nötig.
// Aktionen (Warenkorb, Kasse) werden als „event:…“-Zeilen in derselben Tabelle gespeichert.
(function () {
  // ── Knöpfe benennen (wird hier und für die Knopf-Liste admin/knoepfe.json verwendet) ──
  const BTN = 'a, button, summary, [role="button"], [data-track], input[type="submit"], input[type="button"], input[type="checkbox"], input[type="radio"]';
  // Preise, Mengen und Zähler weglassen, damit derselbe Knopf immer gleich heißt.
  // Die Statistik im Admin verwendet dieselbe Funktion (window.m2mButtons.clean).
  function cleanLabel(t) {
    return String(t || '').replace(/\s+/g, ' ').trim()
      .replace(/^[€\d., ]+ pro Stück · /, '')
      .replace(/ \(\d+× im Design\)/, '')
      .replace(/, plus (€ ?)?[\d.,]+( ?€)?$/, '')
      .replace(/ (· )?\(?\+ ?€ ?[\d.,]+.*$/, '')
      .replace(/ · (€ ?[\d.,]+|[\d.,]+ ?€)$/, '')
      .replace(/^(Auswahl: .*\D) ?\d+$/, (_, a) => a.trim())
      .replace(/^[A-Z]{1,2}\d+ .+ (einmal weniger|noch einmal)( hinzufügen)?$/, 'Motiv $1')
      .replace(/^([A-Z]{1,2}\d+ .+) hinzufügen$/, '$1')
      .replace(/^(\d+ )?weitere Fotos zeigen$/, 'Weitere Fotos zeigen')
      .replace(/ – ausverkauft$/, '').replace(/^✓ /, '').replace(/ noch offen$/, '')
      .trim();
  }
  // Text eines Knopfs; zwischen einzelnen Zeilen/Elementen ein Leerzeichen
  function textOf(el) {
    const out = [], w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) { const t = w.currentNode.nodeValue.trim(); if (t && !w.currentNode.parentElement.closest('style, script')) out.push(t); }
    return out.join(' ');
  }
  // Nur die Beschriftung, nie eingegebene Texte
  function clickLabel(el) {
    if (el.dataset.track) return el.dataset.track;
    const href = el.getAttribute('href') || '';
    const m = href.match(/product(?:\.html)?\?(?:.*&)?slug=([^&#]+)/);
    if (m && !/[?&]edit=/.test(href)) return 'Produkt: ' + decodeURIComponent(m[1]);
    let t = el.getAttribute('aria-label') || '';
    if (!t && el.tagName === 'INPUT') {
      const l = el.closest('label') || (el.id && document.querySelector('label[for="' + el.id + '"]'));
      t = /submit|button/.test(el.type) ? el.value : 'Auswahl: ' + (l ? textOf(l.querySelector('strong') || l) : el.name || el.id);
    }
    t = t || textOf(el) || el.title || '';
    return cleanLabel(t || href).slice(0, 60);
  }
  // Menü und Fußzeile bzw. Cookie-/Newsletter-Fenster gibt es auf jeder Seite → eigener Bereich
  function clickArea(el) {
    if (el.closest('.navbar, .footer, .ck-foot, .skip-link')) return '#menu';
    if (el.closest('[class^="nlp"], [class*=" nlp"], [class^="ck-"], [class*=" ck-"], [id^="ck-"]')) return '#fenster';
    return '';
  }
  window.m2mButtons = { sel: BTN, label: clickLabel, area: clickArea, clean: cleanLabel };
  if (/^\/admin(\/|$)/.test(location.pathname)) return;   // im Admin nur die Namen, nichts zählen

  // Eigene Geräte nicht mitzählen: Wer sich im Admin anmeldet, wird auf diesem Gerät/Browser
  // dauerhaft ausgenommen (localStorage „m2m_notrack“). Von Hand: Seite mit ?notrack=1 öffnen
  // (ausnehmen) bzw. ?notrack=0 (wieder mitzählen).
  try {
    const nt = new URLSearchParams(location.search).get('notrack');
    if (nt === '1') localStorage.setItem('m2m_notrack', '1');
    if (nt === '0') localStorage.removeItem('m2m_notrack');
    if (localStorage.getItem('m2m_notrack') === '1') { window.m2mTrack = function () {}; return; }
  } catch (_) {}

  function hasDb() { return typeof db !== 'undefined' && db && db.from; }

  // /index.html → /, /shop.html → /shop; bei Produkten den slug behalten, dazu utm-Parameter
  function normPage() {
    let p = location.pathname.replace(/\/index(\.html)?$/, '/').replace(/\.html$/, '') || '/';
    const q = new URLSearchParams(location.search), keep = [];
    const slug = q.get('slug');
    if (slug && /^\/(product|personalize)/.test(p)) keep.push('slug=' + encodeURIComponent(slug.slice(0, 80)));
    ['utm_source', 'utm_medium', 'utm_campaign'].forEach(k => {
      const v = q.get(k); if (v) keep.push(k + '=' + encodeURIComponent(v.slice(0, 60)));
    });
    return p + (keep.length ? '?' + keep.join('&') : '');
  }

  // Nur externe Herkunft, gekürzt auf die Domain (z. B. „www.google.com“)
  function externalRef() {
    try {
      if (!document.referrer) return null;
      const u = new URL(document.referrer);
      return u.origin === location.origin ? null : u.hostname;
    } catch (_) { return null; }
  }

  function insert(row) {
    try {
      // keepalive: Der Klick wird auch dann noch gespeichert, wenn der Link gleich die Seite wechselt
      if (typeof SUPABASE_URL !== 'undefined' && typeof SUPABASE_ANON_KEY !== 'undefined' && window.fetch) {
        fetch(SUPABASE_URL + '/rest/v1/page_views', {
          method: 'POST', keepalive: true, body: JSON.stringify(row),
          headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + SUPABASE_ANON_KEY, Prefer: 'return=minimal' }
        }).catch(() => {});
      } else if (hasDb()) db.from('page_views').insert(row).then(() => {}, () => {});
    } catch (_) {}
  }

  // Aktion zählen, z. B. m2mTrack('cart', 'bio-musselintuch')
  window.m2mTrack = function (event, detail, area) {
    insert({ page: 'event:' + event + (detail ? ':' + String(detail).slice(0, 80) : ''), referrer: normPage() + (area || '') });
  };

  insert({ page: normPage(), referrer: externalRef() });

  // Jeden Klick auf Knöpfe, Links, FAQ-Fragen und Auswahlkästchen zählen
  document.addEventListener('click', function (e) {
    if (!e.isTrusted) return;   // vom Programm ausgelöste Klicks nicht zählen
    const el = e.target.closest && e.target.closest(BTN);
    if (!el || el.closest('[data-notrack]')) return;
    const label = clickLabel(el);
    if (label) window.m2mTrack('click', label, clickArea(el));
  }, true);
})();
