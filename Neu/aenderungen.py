"""Änderungen an Seiten des echten Shops, die nur die neue Version bekommt: (Seite, alter Text, neuer Text).
Passt ein alter Text nicht mehr (weil im Shop etwas geändert wurde), bricht der Bau mit einer klaren Meldung ab."""

NAME = r'''
    // Neue Version: Name, Garn und Tier vom Besuch in die passende Stickstelle eintragen (gemerkt in js/neu.js)
    function nameEintragen(weiter) {
      const m = M2M.fuer(), q = new URLSearchParams(location.search), st = q.get('stelle');
      if (!POSITIONS.length || q.get('edit') || q.get('rec') || q.get('fix') || q.get('recdesign')) return;
      const pos = (st && POSITIONS.find(p => String(p.label).toLowerCase().includes(st))) || POSITIONS[0];
      const inp = document.getElementById('posinput-' + pos.id); if (!inp || designName()) return;
      if (isMulti() && pos.id !== cfg.cur) switchTextile(pos.id, 0);
      if (m.name) {
        inp.value = String(m.name).slice(0, 24);
        const cb = document.querySelector(`#poscard-${pos.id} input[type=checkbox]`); if (cb) cb.checked = true;
        togglePosition(pos.id, true); setPositionLine(pos.id, 1, inp.value);
      }
      const garn = q.get('garn') || m.garn || (m.name ? M2M.garnFuer(cfg.capColor) : ''), tier = q.get('motiv') || m.tier, fi = FONTS.findIndex(f => f.nr === parseInt(q.get('schrift')));
      if (isMulti() && fi >= 0) selectFont(fi);
      if (THREAD_COLORS.some(t => t.name === garn)) selectThread(garn);
      const mo = MOTIFS.find(x => x.code && x.code === tier);
      if (mo && !cfg.selectedMotifs[mo.id]) { if (!(pos.id in cfg.positions)) togglePosition(pos.id, true); addMotif(mo.id); }
      if (weiter && m.name) builderToText();
    }
    // Der Name auf dem Produktfoto der gewählten Farbe
    function blick() {
      const s = M2M.stelle(currentProduct, cfg.capColor, productImages), box = document.getElementById('namensblick'), m = M2M.fuer();
      if (!box) return; box.hidden = !(s && m.name && cfg.previewPos === null);
      if (!box.hidden) M2M.zeichne(box, s, { name: m.name, hex: M2M.garnHex(m.garn || M2M.garnFuer(cfg.capColor)), tier: m.tier, nah: .42 });
    }
    function fuerWen(v) {
      const i = document.getElementById('fuerwen'), neu = M2M.sauber(v); if (i.value !== neu) i.value = neu;
      M2M.merke({ name: neu.trim() });
      // Schon gestaltet? Dann den Namen auch dort ändern, sonst landet der alte im Korb
      const alt = Object.keys(cfg.positions)[0]; if (alt && designName()) { const inp = document.getElementById('posinput-' + alt); if (inp) inp.value = neu.trim(); setPositionLine(alt, 1, neu.trim()); }
      if (neu.trim() && cfg.previewPos !== null && M2M.stelle(currentProduct, cfg.capColor, productImages)) setPreview(null); else blick();
      checkReady();
    }
    addEventListener('resize', () => { if (currentProduct) blick(); });
'''

AENDERUNGEN = [
    ('product.html', "if (q.get('gestalten') === '1' && !q.get('edit') && !builderOpen) openBuilder(); });",
     "const g = q.get('gestalten') === '1' && !q.get('edit'); if (g && !builderOpen) openBuilder(); if (g) nameEintragen(true); else if (M2M.fuer().name && !q.get('edit') && M2M.stelle(currentProduct, cfg.capColor, productImages)) setPreview(null); });"),
    ('product.html', "    // ── „Das könnte dir auch gefallen\" ──", NAME + "\n    // ── „Das könnte dir auch gefallen\" ──"),
    ('product.html', '<div class="dims" id="dims" hidden></div>', '<div class="dims" id="dims" hidden></div><div class="nb" id="namensblick" hidden></div>'),
    ('product.html', "      // Kein Live-Text mehr: Es wird ausschließlich unser vorgegebenes Foto gezeigt.", "      blick();\n      // Kein Live-Text mehr: Es wird ausschließlich unser vorgegebenes Foto gezeigt."),
    ('product.html', "          ${setItems.length ? `<div class=\"set-box\">",
     "          ${personalizable ? `<label class=\"fuerwen\"><span>Für wen?</span><input id=\"fuerwen\" type=\"text\" maxlength=\"14\" placeholder=\"Name eintippen\" value=\"${escH(M2M.fuer().name || '')}\" autocomplete=\"off\" autocapitalize=\"words\" spellcheck=\"false\" enterkeyhint=\"done\" oninput=\"fuerWen(this.value)\" onkeydown=\"if(event.key==='Enter')this.blur()\"></label>` : ''}\n          ${setItems.length ? `<div class=\"set-box\">"),
    ('product.html', "if (POSITIONS.length > 0 && !personalizationReady()) { openBuilder(); return; }", "if (POSITIONS.length > 0 && !personalizationReady()) { openBuilder(); nameEintragen(false); return; }"),
    ('product.html', "btn.textContent = !ready ? 'Jetzt personalisieren' : 'In den Warenkorb';", "btn.textContent = !ready ? (M2M.fuer().name ? 'Für ' + M2M.fuer().name + ' gestalten' : 'Jetzt gestalten') : 'In den Warenkorb';"),
    ('product.html', "              ${personalizable ? 'Jetzt personalisieren' : 'In den Warenkorb'}", "              ${personalizable ? (M2M.fuer().name ? 'Für ' + escH(M2M.fuer().name) + ' gestalten' : 'Jetzt gestalten') : 'In den Warenkorb'}"),
    ('product.html', '<a href="/index.html#products">Shop</a>', '<a href="/shop.html">Shop</a>'),
    # Stücke mit mehreren Stickstellen bekommen auch ein Bild mit Namen im Korb, wenn nur eine Stelle bestickt wird
    ('product.html', "cfg.mode === 'ohne' || isMulti()) return null;", "cfg.mode === 'ohne' || (isMulti() && (Object.keys(cfg.positions).length !== 1 || !(cfg.cur in cfg.positions)))) return null;"),
    ('cart.html', '<h2>Dein Warenkorb ist leer</h2>', '<h1 class="gross">Noch nichts drin.</h1>'),
    ('cart.html', '<p>Schau dich im Shop um und füge Produkte hinzu.</p>', '<p>Das lässt sich ändern.</p>'),
    ('cart.html', '<a href="/index.html" class="btn btn--primary" style="width:auto">Zum Shop</a>', '<a href="/shop.html" class="btn btn--primary" style="width:auto">Zum Shop</a>'),
    ('cart.html', '<h1 style="margin-bottom:32px;">Warenkorb</h1>', '<h1 class="gross">Dein Korb</h1>'),
    ('cart.html', '<a href="/index.html" class="btn btn--outline"', '<a href="/shop.html" class="btn btn--outline"'),
    # Neue, scharfe Stickbuchstaben (assets/schriften). Große Namen bekommen je Buchstabe eine eigene Datei
    ('js/stitch-font.js', 'stick-schreibschrift.webp?v=1', 'stick-schreibschrift.webp?v=2'),
    ('js/stitch-font.js', 'stick-kinderschrift.webp?v=1', 'stick-kinderschrift.webp?v=2'),
    ('js/stitch-font.js', 'function html(text, nr, color) {', "function gross(ch) { return F[1].g[ch] ? '/assets/schriften/gross/' + ch.charCodeAt(0) + '.webp' : ''; }\n  function html(text, nr, color, riesig) {"),
    ('js/stitch-font.js', "'em ' + n(-g[1]) + 'em\"></i>'", "'em ' + n(-g[1]) + 'em' + (riesig && nr == 1 ? ';--u:url(' + gross(ch) + ');--p:0 0;--s:100% 100%' : '') + '\"></i>'"),
    ('js/stitch-font.js', 'window.M2MStitch = { html: html,', 'window.M2MStitch = { html: html, gross: gross,'),
]
