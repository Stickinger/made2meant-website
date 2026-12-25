// ============================================================
// Tinkertraum — Sprache (Deutsch / Englisch)
// Die englischen Seiten liegen unter /en/… und werden aus den
// deutschen Seiten erzeugt (tools/i18n/build_en.py).
// Diese Datei: 1) merkt sich die Sprache der Seite,
// 2) übersetzt Datenbank-Texte für die Anzeige (m2mT),
// 3) setzt den Umschalter DE | EN ins Menü.
// ============================================================
(function () {
  var en = /^\/en(\/|$)/.test(location.pathname);
  window.M2M_LANG = en ? 'en' : 'de';
  var D = (en && window.M2M_EN) || {};

  // Text aus der Datenbank für die Anzeige übersetzen.
  // kind: 'names' | 'colors' | 'positions' | 'categories' | 'labels'
  // Auf deutschen Seiten (oder ohne Eintrag) kommt der Text unverändert zurück.
  window.m2mT = function (kind, s) {
    if (!en || s == null) return s;
    var map = D[kind] || {};
    var key = String(s);
    return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : s;
  };
  // Produkt für die Anzeige übersetzen (Name, Beschreibung, Suchmaschinen-Texte).
  // Gibt eine Kopie zurück; slug, Farben und alles andere bleiben wie gespeichert.
  // Produkt für die Anzeige übersetzen (Beschreibung, Suchmaschinen-Texte).
  // Gibt eine Kopie zurück. Name, slug und Farben bleiben wie gespeichert,
  // weil sie in Warenkorb und Bestellung landen – den Namen übersetzt unten
  // der Anzeige-Übersetzer nur auf dem Bildschirm.
  window.m2mProduct = function (p) {
    if (!en || !p) return p;
    var t = (D.products || {})[p.slug] || {};
    var out = Object.assign({}, p);
    if (t.description) out.description = t.description;
    if (t.seo_title) out.seo_title = t.seo_title;
    if (t.seo_description) out.seo_description = t.seo_description;
    return out;
  };

  // ── Anzeige-Übersetzer (nur englische Seiten) ──
  // Texte aus der Datenbank und aus gespeicherten Bestell-Angaben bleiben in
  // den Daten deutsch; hier werden sie nur auf dem Bildschirm ersetzt.
  if (en) (function () {
    var own = function (m, k) { return Object.prototype.hasOwnProperty.call(m, k); };
    var names = D.names || {};
    var nameKeys = Object.keys(names).sort(function (a, b) { return b.length - a.length; });
    var esc = function (x) { return x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
    var nameRx = nameKeys.length ? new RegExp(nameKeys.map(esc).join('|'), 'g') : null;
    var labels = D.labels || {};
    var mc = D.motifCodes || {}, mn = D.motifs || {};
    // Werte, die hinter einer Beschriftung stehen dürfen (Farbe: Salbei)
    var vals = Object.assign({}, D.positions, D.fonts, D.threads, D.colors, D.values);
    // Wörter, die auch alleine stehend übersetzt werden. Bewusst ohne Farben,
    // die auch Vornamen sein können (Rosa, Bär …) – die würden sonst einen
    // gestickten Namen verfälschen.
    var solo = Object.assign({}, D.categories, D.positions, D.fonts, D.threads, D.colors, D.values, labels);
    ['Rosa', 'Bär', 'Reh', 'Igel', 'Blume', 'Sand', 'Name', 'Front'].forEach(function (k) { delete solo[k]; });
    var labelKeys = Object.keys(labels).concat(['Colour', 'Thread colour', 'Thread', 'Font', 'Animal', 'Position'])
      .sort(function (a, b) { return b.length - a.length; });
    // „Farbe: Salbei“, „Bär – Tier: Reh“ … Wert endet vor · | , – oder Zeilenende
    var pairRx = new RegExp('(^|[\\s·|(–-])(' + labelKeys.map(esc).join('|') + ')(:\\s*)([^·|,;:()\\n]+?)(?=\\s*(?:[·|,;()\\n]|\\s[–-]\\s|$))', 'g');
    var posKeys = Object.keys(D.positions || {}).filter(function (k) { return k !== 'Name' && k !== 'Front'; }).sort(function (x, y) { return y.length - x.length; });
    var posRx = posKeys.length ? new RegExp('(^|[\\s·|(])(' + posKeys.map(esc).join('|') + ')( – Stelle| – Text)?:', 'g') : null;
    var valLong = Object.keys(D.values || {}).filter(function (k) { return k.length > 25; });
    var SKIP = 'script,style,textarea,input,select,[contenteditable],blockquote,.revcard,[class*="cdz"],[class*="dz__"],[data-no-translate]';

    function tr(text, node) {
      var t = text;
      if (nameRx) t = t.replace(nameRx, function (m) { return names[m]; });
      // Stickstelle als Beschriftung („Ecke horizanal: Rosa“): nur die Beschriftung, nie den Wert dahinter
      if (posRx) t = t.replace(posRx, function (all, pre, pos, suf) {
        return pre + D.positions[pos] + (suf ? (suf === ' – Stelle' ? ' – position' : suf) : '') + ':';
      });
      t = t.replace(pairRx, function (all, pre, lab, sep, val) {
        var v = val.trim(), num = /^(\d+ – )(.+)$/.exec(v), key = num ? num[2] : v;   // „1 – Schreibschrift“
        return pre + (own(labels, lab) ? labels[lab] : lab) + sep + (own(vals, key) ? val.replace(key, vals[key]) : val);
      });
      // Schrift mit Nummer: „1 – Schreibschrift“
      t = t.replace(/\b(\d – )(Schreibschrift|Kinderschrift|Klassisch)\b/g, function (all, n, f) { return n + ((D.fonts || {})[f] || f); });
      // ganze Sätze aus der Datenbank (Stickplatz), auch mitten in einer Aufzählung
      valLong.forEach(function (k) { if (t.indexOf(k) >= 0) t = t.split(k).join(vals[k]); });
      // Motive: „A5 Löwe“ → „A5 Lion“
      t = t.replace(/\b(A\d{1,2}) ([^·,+|()\n:]+?)(?=\s*(?:[·,+|()\n]|$))/g, function (all, code) {
        return own(mc, code) ? code + ' ' + mc[code] : all;
      });
      var core = t.trim();
      if (core && own(mn, core)) return t.replace(core, mn[core]);
      // Aufzählungen: „Schreibschrift · Schwarz“ und „Reh + Name“ – jedes Stück einzeln
      if (core.indexOf(' · ') > 0) t = t.replace(core, core.split(' · ').map(function (x) { return own(solo, x.trim()) ? solo[x.trim()] : x; }).join(' · '));
      else if (core.indexOf(' + ') > 0) t = t.replace(core, core.split(' + ').map(function (x) { return own(mn, x.trim()) ? mn[x.trim()] : x; }).join(' + '));
      core = t.trim();
      // Farbe neben dem Produktnamen im Warenkorb: „· Weiß“
      var dm = /^·\s*(.+)$/.exec(core);
      if (dm && own(vals, dm[1])) return t.replace(dm[1], vals[dm[1]]);
      if (!node) {   // Attribute (title, aria-label, alt): „Colour Bär (Grau)“ oder nur „Bär“
        var m = /^(Colour|Farbe) (.+)$/.exec(core);
        if (m && own(vals, m[2])) return t.replace(core, 'Colour ' + vals[m[2]]);
        if (own(vals, core)) return t.replace(core, vals[core]);
      }
      if (core && own(solo, core)) {
        // Wert einer „Name“-/„Text“-Zeile nie anfassen
        var el = node && node.parentElement, prev = el && el.previousElementSibling;
        var lab = prev && prev.textContent.trim();
        if (!(el && el.tagName === 'DD' && lab && !own(labels, lab) && !/^(Colour|Thread|Font|Animal|Position|Embroidery)/.test(lab)))
          t = t.replace(core, solo[core]);
      }
      // Wert direkt hinter einer Beschriftung im Nachbar-Element (<dt>Farbe</dt><dd>Rosa</dd>)
      if (core && node && node.parentElement && node.parentElement.tagName === 'DD') {
        var p2 = node.parentElement.previousElementSibling, l2 = p2 && (p2.dataset.de || p2.textContent.trim());
        if (l2 && /^(Farbe|Tier|Colour|Animal)$/.test(l2) && own(vals, core)) t = t.replace(core, vals[core]);
      }
      return t;
    }
    function walk(root) {
      if (root.nodeType === 3) { one(root); return; }
      if (root.nodeType !== 1 || root.closest(SKIP)) return;
      var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), n, list = [];
      while ((n = w.nextNode())) list.push(n);
      list.forEach(one);
      var els = root.querySelectorAll ? [root].concat([].slice.call(root.querySelectorAll('[alt],[title],[aria-label]'))) : [];
      els.forEach(function (e) {
        if (e.closest(SKIP)) return;
        ['alt', 'title', 'aria-label'].forEach(function (a) {
          var v = e.getAttribute && e.getAttribute(a); if (!v) return;
          var x = tr(v, null); if (x !== v) e.setAttribute(a, x);
        });
      });
    }
    function one(n) {
      var v = n.nodeValue; if (!v || !v.trim()) return;
      var el = n.parentElement; if (!el || el.closest(SKIP)) return;
      var x = tr(v, n);
      if (x !== v) { if (el.tagName === 'DT' && !el.dataset.de) el.dataset.de = v.trim(); n.nodeValue = x; }
    }
    function start() {
      walk(document.body);
      var t = document.querySelector('title');
      new MutationObserver(function (muts) {
        muts.forEach(function (m) {
          if (m.type === 'characterData') one(m.target);
          else if (m.type === 'attributes') { var e = m.target, v = e.getAttribute(m.attributeName); if (v && !e.closest(SKIP)) { var x = tr(v, null); if (x !== v) e.setAttribute(m.attributeName, x); } }
          else m.addedNodes.forEach(walk);
        });
      }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['alt', 'title', 'aria-label'] });
    }
    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  })();

  // Adresse derselben Seite in der anderen Sprache
  function otherUrl() {
    var p = location.pathname;
    p = en ? (p.replace(/^\/en(?=\/|$)/, '') || '/') : '/en' + p;
    return p + location.search + location.hash;
  }

  function addSwitch() {
    var box = document.querySelector('.nav-icons');
    if (!box || document.getElementById('lang-switch')) return;
    var a = document.createElement('a');
    a.id = 'lang-switch';
    a.href = otherUrl();
    a.setAttribute('hreflang', en ? 'de' : 'en');
    a.setAttribute('lang', en ? 'de' : 'en');
    a.setAttribute('aria-label', en ? 'Auf Deutsch wechseln' : 'Switch to English');
    a.textContent = en ? 'DE' : 'EN';
    a.style.cssText = 'font-size:.78rem;font-weight:700;letter-spacing:.06em;text-decoration:none;line-height:1;padding:5px 7px;border:1px solid var(--color-border);border-radius:99px';
    a.addEventListener('click', function () { a.href = otherUrl(); });
    box.insertBefore(a, box.firstChild);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addSwitch);
  else addSwitch();
})();
