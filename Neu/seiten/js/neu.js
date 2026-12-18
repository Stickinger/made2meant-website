// Neue Version: merkt sich Name, Garn und Tier für den Besuch (nur im Browser) und stickt den Namen auf die Produktfotos.
(function () {
  const KEY = 'm2m_fuer', D = window.M2MDaten || { garne: [], stufen: [], ganz: [] };
  const M = window.M2M = { daten: D };
  M.fuer = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || '{}') || {}; } catch (_) { return {}; } };
  M.merke = o => { try { sessionStorage.setItem(KEY, JSON.stringify({ ...M.fuer(), ...o })); } catch (_) {} };
  M.sauber = v => String(v || '').replace(/[\u{1F000}-\u{1FFFF}\u2600-\u27BF]/gu, '').replace(/\s+/g, ' ').replace(/^ /, '');
  M.garnHex = n => (D.garne.find(g => g.name === n) || {}).hex;
  M.tierBild = c => '/assets/motive-frei/' + String(c).toLowerCase() + '.webp?v=3';
  // Ohne eigene Wahl: helles Garn auf dunklem Stoff, braunes auf hellem
  M.garnFuer = farbe => /braun|blau(?!beer)|salbei|caramel|taupe|senf|pink/i.test(farbe || '') ? 'Creme' : 'Braun';

  // Wo auf welchem Foto gestickt wird. Dieselben Angaben wie im Gestalter: zuerst das ganze Stück, dann der Rahmen aus dem Admin, dann die festen Stufen.
  // Ergebnis: Foto, Seitenverhältnis a, Mitte x/y und Größe w/h des Stickbereichs (Anteile 0–1) oder null.
  const cmFit = (r, a, cm) => {   // wie im Gestalter: Rahmen auf die echten Zentimeter bringen
    if (!cm || !(+cm.w > 0) || !(+cm.h > 0)) return { ...r, k: 1 };
    const q = cm.w / cm.h, w = Math.min(r.w, r.h * q / a), h = w * a / q;
    return { x: r.x, y: r.y, w: w, h: h, k: w / r.w };
  };
  M.stelle = (p, farbe, bilder) => {
    const slug = String(p.slug).toLowerCase(), f = String(farbe || '').toLowerCase(), pos = p.positions || [];
    if (!pos.length) return null;
    const rahmen = q => {
      const k = Object.keys(q.areas || {}).find(k => k.toLowerCase() === f), r = k && q.areas[k];
      const im = r && r.w > 0 && (bilder || []).find(i => { const o = i.option_values || {}; return o.Stelle === q.label && Object.keys(o).some(n => n !== 'Stelle' && String(o[n]).toLowerCase() === f); });
      if (im) return { img: im.url, a: r.a || 1, ...cmFit({ x: r.x + r.w / 2, y: r.y + r.h / 2, w: r.w, h: r.h }, r.a || 1, q.cm), label: q.label };
      const T = D.stufen.find(t => t.match.test(slug)), c = T && T.colors[f]; if (!c) return null;
      const w = c.w || T.rect.w, h = c.h || T.rect.h;
      return { img: c.img, a: T.aspect, ...cmFit({ x: c.v[0] + T.rect.dx + w / 2, y: c.v[1] + T.rect.dy + h / 2, w: w, h: h }, T.aspect, q.cm), label: q.label };
    };
    for (const e of D.ganz) {
      const c = e.match.test(slug) && e.colors[f], q = c && pos.find(x => !e.stelle || e.stelle.test(x.label)), r = q && rahmen(q);
      if (r) { const w = c.w * r.k; return { img: c.img, a: c.a, x: c.x, y: c.y, w: w, h: w * c.a * r.h / (r.w * r.a), label: q.label }; }
    }
    for (const q of pos) { const r = (q.areas || pos.length === 1) && rahmen(q); if (r) return r; }
    return rahmen(pos[0]);
  };

  // Anordnung wie im Gestalter (presetLayout): Name und Tier nebeneinander, Maße in Prozent der Rahmenbreite
  M.lage = (name, tier) => ({ x: tier ? 42 : 50, fs: 14 * Math.min(1, (tier ? 8 : 11) / Math.max(4, Array.from(name).length)) });
  // Langer Name: so weit verkleinern, dass er das Motiv (links ab 69,5 %) nicht berührt
  M.passe = sp => {
    const r = sp && sp.parentElement; if (!r || !r.querySelector('img:not([hidden])')) return;
    const max = (.695 - .04 - .42) * 2 * r.clientWidth, w = sp.offsetWidth;
    if (w > max && max > 0) sp.style.fontSize = (parseFloat(sp.style.fontSize) * max / w).toFixed(2) + 'cqw';
  };
  M.rahmen = (name, hex, tier) => {
    const L = M.lage(name, tier);
    return `<span style="left:${L.x}%;font-size:${L.fs.toFixed(2)}cqw">${M2MStitch.html(name, 1, hex)}</span>` + (tier ? `<img src="${M.tierBild(tier)}" alt="" style="left:80%">` : '');
  };
  // Foto in den Kasten legen und Namen/Tier in echter Größe an die Stickstelle setzen. nah = Stickbereich mindestens so breit (Anteil des Kastens)
  M.zeichne = (box, s, o) => {
    const W = box.clientWidth, H = box.clientHeight; if (!W || !H) return;
    const voll = Math.max(W, H * s.a), iw = Math.min(Math.max(voll, (o.nah || 0) * W / s.w), voll * 2.2), ih = iw / s.a;
    const l = Math.min(0, Math.max(W - iw, W / 2 - s.x * iw)), t = Math.min(0, Math.max(H - ih, H * .5 - s.y * ih));
    let im = box.querySelector(':scope>img'), auf = box.querySelector('.rahmen');
    if (!im) { im = new Image(); im.alt = ''; im.loading = o.faul ? 'lazy' : 'eager'; box.prepend(im); }
    if (im.getAttribute('src') !== s.img) im.src = s.img;
    im.style.cssText = `width:${iw}px;height:${ih}px;left:${l}px;top:${t}px`;
    if (!auf) { auf = document.createElement('div'); auf.className = 'rahmen'; box.appendChild(auf); }
    auf.style.cssText = `left:${l + (s.x - s.w / 2) * iw}px;top:${t + (s.y - s.h / 2) * ih}px;width:${s.w * iw}px;height:${s.h * ih}px`;
    auf.innerHTML = o.name ? M.rahmen(o.name, o.hex, o.tier) : '';
    M.passe(auf.querySelector('span'));
  };

  /* ── Kopf: beim Runterscrollen weg, Menü am Handy ── */
  const kopf = document.getElementById('kopf'), menue = document.getElementById('menue'), auf = document.getElementById('menueauf');
  if (kopf) {
    let alt = scrollY;
    addEventListener('scroll', () => { const y = scrollY; if (Math.abs(y - alt) < 4) return; kopf.classList.toggle('weg', y > alt && y > 200); alt = y; }, { passive: true });
    const stelle = an => { menue.hidden = !an; document.documentElement.classList.toggle('menue-auf', an); auf.setAttribute('aria-expanded', an); auf.textContent = an ? 'Zu' : 'Menü'; };
    auf.addEventListener('click', () => stelle(menue.hidden));
    addEventListener('keydown', e => { if (e.key === 'Escape' && !menue.hidden) { stelle(false); auf.focus(); } });
    if (typeof updateCartBadge === 'function') updateCartBadge();
    else try { const n = JSON.parse(localStorage.getItem('cart') || '[]').reduce((s, x) => s + (+x.quantity || 1), 0), b = document.getElementById('cart-badge'); if (n) { b.textContent = n; b.style.display = 'inline'; } } catch (_) {}
  }
  /* ── Fuß: der Name vom Besuch ── */
  addEventListener('DOMContentLoaded', () => { const fn = document.getElementById('fussname'), wer = M.fuer().name;
  if (fn && wer && window.M2MStitch) { document.getElementById('fusssatz').textContent = 'wartet schon.'; fn.innerHTML = M2MStitch.html(wer, 1, '#F2EDDC'); fn.setAttribute('role', 'img'); fn.setAttribute('aria-label', wer); } });
})();
