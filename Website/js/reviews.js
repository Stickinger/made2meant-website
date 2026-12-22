// ============================================================
// Tinkertraum — Google-Bewertungen automatisch aktuell halten
// Holt Sterne, Anzahl und die neuesten Bewertungen von der Server-Funktion
// „google-reviews". Klappt das nicht (Funktion fehlt, kein Schlüssel, Google
// nicht erreichbar), bleibt alles so, wie es fest auf der Seite steht.
//
// Als Karte gezeigt werden nur Bewertungen mit Text und 4–5 Sternen.
// Durchschnitt und Anzahl sind immer die echten Zahlen von Google.
// Fotos liefert Google nicht mit – Karten mit Foto bleiben deshalb die fest
// eingetragenen (erkannt am Namen).
// ============================================================
(function () {
  // Solange die Server-Funktion „google-reviews“ nicht eingerichtet ist (Google-Schlüssel fehlt), nicht abfragen:
  // sonst entsteht bei jedem Seitenaufruf ein Fehler (404) in der Browser-Konsole. Nach dem Einrichten auf true stellen.
  var ENABLED = false;
  var LS_KEY = 'm2m_google_reviews', LS_MAX = 6 * 60 * 60 * 1000;
  var BASE = (typeof SUPABASE_URL === 'string' && SUPABASE_URL) || 'https://xqeedhnajvftvcsjzfly.supabase.co';

  function shortName(n) { // „Yvonne Huber" → „Yvonne H."
    var p = String(n || '').trim().split(/\s+/).filter(Boolean);
    if (!p.length) return 'Google-Nutzer';
    if (p.length === 1) return p[0];
    return p[0] + ' ' + p[p.length - 1].charAt(0).toUpperCase() + '.';
  }
  function stars(r) { r = Math.max(1, Math.min(5, Math.round(r))); return '★★★★★'.slice(0, r) + '☆☆☆☆☆'.slice(0, 5 - r); }
  function norm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9äöüß]/g, ''); }

  function card(rv) {
    var f = document.createElement('figure'); f.className = 'revcard';
    var s = document.createElement('div'); s.className = 'revcard__stars'; s.setAttribute('role', 'img');
    s.setAttribute('aria-label', Math.round(rv.rating) + ' von 5 Sternen'); s.textContent = stars(rv.rating);
    var t = document.createElement('blockquote'); t.className = 'revcard__text'; t.textContent = '„' + rv.text + '“';
    var b = document.createElement('button'); b.type = 'button'; b.className = 'revcard__more'; b.hidden = true;
    b.textContent = 'Weiterlesen'; b.addEventListener('click', function () { if (window.openReview) window.openReview(b); });
    var w = document.createElement('figcaption'); w.className = 'revcard__who'; w.textContent = shortName(rv.name);
    f.appendChild(s); f.appendChild(t); f.appendChild(b); f.appendChild(w);
    return f;
  }

  function apply(d) {
    if (!d || !d.ok || !d.count || !d.rating) return;
    var sum = document.querySelector('.revsum');
    if (sum) {
      var avg = Number(d.rating).toFixed(1).replace('.', ',');
      sum.innerHTML = '<span class="revsum__stars" aria-hidden="true"></span> <strong></strong> · <span class="revsum__n"></span>';
      sum.querySelector('.revsum__stars').textContent = stars(d.rating);
      sum.querySelector('strong').textContent = avg + ' von 5';
      sum.querySelector('.revsum__n').textContent = d.count + (d.count === 1 ? ' Bewertung' : ' Bewertungen') + ' auf Google';
    }
    if (d.url) document.querySelectorAll('.revmore a').forEach(function (a) { a.href = d.url; });

    var grid = document.getElementById('revgrid');
    if (!grid || !Array.isArray(d.reviews)) return;
    var have = {};
    grid.querySelectorAll('.revcard').forEach(function (c) {
      var w = c.querySelector('.revcard__who'); if (w) have[norm(w.textContent)] = true;
    });
    var fresh = d.reviews
      .filter(function (r) { return r && r.text && r.rating >= 4 && !have[norm(shortName(r.name))]; })
      .sort(function (a, b) { return String(b.time || '').localeCompare(String(a.time || '')); });
    for (var i = fresh.length - 1; i >= 0; i--) grid.insertBefore(card(fresh[i]), grid.firstChild);
    if (fresh.length) grid.scrollLeft = 0;
    if (window.markLongReviews) window.markLongReviews();
    if (window.revNavState) window.revNavState();
  }

  function load() {
    if (!ENABLED) return;
    try {
      var c = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
      if (c && c.t && Date.now() - c.t < LS_MAX) { apply(c.d); return; }
    } catch (_) {}
    fetch(BASE + '/functions/v1/google-reviews')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || !d.ok) return;
        try { localStorage.setItem(LS_KEY, JSON.stringify({ t: Date.now(), d: d })); } catch (_) {}
        apply(d);
      })
      .catch(function () {});
  }

  window.m2mApplyReviews = apply; // zum Testen
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', load); else load();
})();
