/* Inhalte aus dem Admin: Bilder, Videos, Texte und Projekte der Firmen-Website.
   Die Seite zeigt zuerst die fest eingebauten Inhalte. Ist im Admin (Reiter „Firmen-Website") etwas hinterlegt,
   wird es hier ausgetauscht. Gespeichert in Supabase: settings → site_images → Feld „b2b". */
(() => {
  'use strict';
  const BASIS = 'https://xqeedhnajvftvcsjzfly.supabase.co';
  const SCHLUESSEL = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhxZWVkaG5hanZmdHZjc2p6Zmx5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODIzMzM4MTgsImV4cCI6MjA5NzkwOTgxOH0.Tdg6NCtiNmFwXzyRXaI5E7QX3dDdU4EToeclO0QqqTw';
  const erlaubt = u => typeof u === 'string' && (u.startsWith(BASIS + '/storage/v1/object/public/') || u.startsWith('/assets/'));
  const istFilm = u => /\.(mp4|webm|mov|m4v)(\?|$)/i.test(u);

  // Text setzen; *so markierte* Wörter werden terracotta
  function setze(el, text) {
    el.textContent = '';
    String(text).split(/(\*[^*]+\*)/).forEach(teil => {
      if (/^\*[^*]+\*$/.test(teil)) { const em = document.createElement('em'); em.className = 't'; em.textContent = teil.slice(1, -1); el.appendChild(em); }
      else if (teil) el.appendChild(document.createTextNode(teil));
    });
  }

  function wende(b) {
    if (!b || typeof b !== 'object') return;
    const texte = (document.documentElement.lang.startsWith('en') ? b.texte_en : b.texte) || {}, medien = b.medien || {}, katalog = b.katalog || {};
    document.querySelectorAll('[data-t]').forEach(el => { const t = texte[el.dataset.t]; if (typeof t === 'string' && t.trim()) setze(el, t.trim().slice(0, 600)); });
    document.querySelectorAll('video[data-m]').forEach(v => {
      const u = medien[v.dataset.m]; if (!erlaubt(u)) return;
      if (istFilm(u)) { v.removeAttribute('poster'); v.dataset.film = u; if (v.src) { v.src = u; v.play().catch(() => {}); } }
      else { delete v.dataset.film; v.pause(); v.removeAttribute('src'); v.poster = u; v.load(); }
    });
    document.querySelectorAll('img[data-m]').forEach(img => { const u = medien[img.dataset.m]; if (erlaubt(u) && !istFilm(u)) img.src = u; });
    document.querySelectorAll('img[data-k]').forEach(img => { const u = katalog[img.dataset.k]; if (erlaubt(u)) img.src = u; });
    if (b.rechner && window.M2MRechner) window.M2MRechner.setze(b.rechner);
    const kunden = document.querySelector('.kunden');
    const logos = (Array.isArray(b.logos) ? b.logos : []).filter(l => l && erlaubt(l.img) && !istFilm(l.img)).slice(0, 24);
    if (kunden && logos.length) {
      kunden.textContent = '';
      logos.forEach(l => { const li = document.createElement('li'), img = document.createElement('img'); img.src = l.img; img.alt = String(l.name || 'Kunde').slice(0, 120); img.loading = 'lazy'; li.appendChild(img); kunden.appendChild(li); });
    }
    const liste = document.getElementById('projektliste');
    const projekte = (Array.isArray(b.projekte) ? b.projekte : []).filter(p => p && erlaubt(p.img)).slice(0, 12);
    if (liste && projekte.length) {
      liste.textContent = '';
      projekte.forEach(p => {
        const f = document.createElement('figure'); f.className = 'projekt';
        const img = document.createElement('img'); img.src = p.img; img.alt = String(p.titel || 'Projekt').slice(0, 120); img.loading = 'lazy';
        const c = document.createElement('figcaption');
        if (p.titel) { const t = document.createElement('b'); t.textContent = String(p.titel).slice(0, 120); c.appendChild(t); }
        if (p.text) { const t = document.createElement('span'); t.textContent = String(p.text).slice(0, 300); c.appendChild(t); }
        f.append(img, c); liste.appendChild(f);
      });
    }
  }

  fetch(BASIS + '/rest/v1/settings?key=eq.site_images&select=b2b:value->b2b', { headers: { apikey: SCHLUESSEL, Authorization: 'Bearer ' + SCHLUESSEL } })
    .then(r => r.ok ? r.json() : [])
    .then(z => wende(z && z[0] && z[0].b2b))
    .catch(() => {});
  window.M2MInhalt = wende; // für die Vorschau im Admin und zum Testen
})();
