/* Preisrechner im Anfrage-Formular: grobe Schätzung aus Textil, Motivgröße und Stückzahl.
   Die Zahlen unten sind die Standardwerte. Im Admin (made2meant → Preisrechner) hinterlegte Werte
   ersetzen sie (kommen über js/inhalt.js, Feld „rechner“). Alle Preise inkl. USt. */
(() => {
  'use strict';
  const box = document.getElementById('rechner');
  if (!box) return;
  const EN = document.documentElement.lang.startsWith('en');
  const T = (de, en) => EN ? en : de;
  const $ = (s, r = box) => r.querySelector(s);

  // Stickpreis je Stelle bei 5 × 5 cm und bei 25 × 25 cm, dazwischen und darüber hinaus nach Fläche gerechnet
  const P = { voll5: 13, voll25: 45, einfach5: 9, einfach25: 20, datei: 30, spanne: 12, ab1: 10, p1: 3, ab2: 50, p2: 5, ab3: 100, p3: 10 };
  const KLEIN = 2, LANG = 40, KURZ = 30, MAX_STELLEN = 4;

  const geld = n => EN ? '€' + n.toLocaleString('en-GB') : n.toLocaleString('de-AT') + ' €';
  const geldGenau = n => EN ? '€' + n.toFixed(2) : n.toFixed(2).replace('.', ',') + ' €';
  const zahl = v => { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : NaN; };

  let artikel = [], kategorien = [];
  const stellen = [{ art: 'voll', b: '', h: '' }];

  function stickpreis(art, flaeche) {
    const a = P[art + '5'], b = P[art + '25'];
    return Math.max(a * 0.6, a + (b - a) * (flaeche - 25) / 600);
  }
  function rabatt(menge) {
    let r = 0;
    [[P.ab1, P.p1], [P.ab2, P.p2], [P.ab3, P.p3]].forEach(([ab, p]) => { if (ab > 0 && menge >= ab && p > r) r = p; });
    return r;
  }

  box.innerHTML = `
    <p class="klein">${T('Preisrechner (freiwillig)', 'Price calculator (optional)')}</p>
    <p class="rechner__vor">${T('Für ein erstes Gefühl: Gib an, wie groß dein Motiv ungefähr werden soll.', 'For a first idea: tell us roughly how large your design should be.')}</p>
    <div class="feld"><label for="r-textil">${T('Textil', 'Textile')}</label><select id="r-textil"><option value="">${T('Eigene Textilien (bringe oder schicke ich)', 'My own textiles (I bring or send them)')}</option></select></div>
    <div id="r-stellen"></div>
    <button type="button" class="rechner__mehr" id="r-plus">+ ${T('Weitere Stickstelle', 'Another embroidery position')}</button>
    <div class="feld rechner__menge"><label for="r-menge">${T('Stückzahl', 'Quantity')}</label><input id="r-menge" type="number" inputmode="numeric" min="1" max="100000" step="1" value="1"></div>
    <div class="rechner__aus" id="r-aus" aria-live="polite"></div>
    <button type="button" class="knopf" id="r-nimm" hidden>${T('In die Anfrage übernehmen', 'Add to my enquiry')} <i><svg viewBox="0 0 16 16"><path d="M2 8h11M9 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></i></button>
    <small>${T('Unverbindliche Schätzung inkl. USt. Der genaue Preis hängt von Motiv, Textil und Stickstelle ab und steht in unserem Angebot. Namen je Person kosten nichts extra.', 'Non-binding estimate incl. Austrian VAT. The exact price depends on design, textile and position and is stated in our quote. Names per person cost nothing extra.')}</small>`;

  function zeichneStellen() {
    $('#r-stellen').innerHTML = stellen.map((s, i) => `
      <fieldset class="rechner__stelle" data-i="${i}">
        <legend class="klein">${T('Stickstelle', 'Position')} ${i + 1}${stellen.length > 1 ? ` <button type="button" data-weg="${i}" aria-label="${T('Stickstelle entfernen', 'Remove position')}">×</button>` : ''}</legend>
        <div class="feld"><label for="r-art${i}">${T('Art des Motivs', 'Type of design')}</label><select id="r-art${i}" data-k="art">
          <option value="voll"${s.art === 'voll' ? ' selected' : ''}>${T('Ausgefülltes Logo', 'Filled logo')}</option>
          <option value="einfach"${s.art === 'einfach' ? ' selected' : ''}>${T('Schriftzug oder Logo aus Linien', 'Lettering or outline logo')}</option></select></div>
        <div class="feld"><label for="r-b${i}">${T('Breite in cm', 'Width in cm')}</label><input id="r-b${i}" data-k="b" inputmode="decimal" maxlength="5" placeholder="${T('z. B. 10', 'e.g. 10')}" value="${s.b}"></div>
        <div class="feld"><label for="r-h${i}">${T('Höhe in cm', 'Height in cm')}</label><input id="r-h${i}" data-k="h" inputmode="decimal" maxlength="5" placeholder="${T('z. B. 8', 'e.g. 8')}" value="${s.h}"></div>
      </fieldset>`).join('');
    $('#r-plus').hidden = stellen.length >= MAX_STELLEN;
  }

  let stand = null;   // letzte gültige Schätzung
  function rechne() {
    const aus = $('#r-aus'), nimm = $('#r-nimm');
    stand = null; nimm.hidden = true;
    const menge = Math.floor(zahl($('#r-menge').value));
    let fehler = '', stick = 0, offen = false;
    stellen.forEach(s => {
      const b = zahl(s.b), h = zahl(s.h);
      if (s.b === '' || s.h === '') { offen = true; return; }
      if (!(b > 0) || !(h > 0)) { fehler = T('Bitte Breite und Höhe als Zahl in cm angeben.', 'Please enter width and height as numbers in cm.'); return; }
      if (b < KLEIN || h < KLEIN) { fehler = T(`Kleiner als ${KLEIN} × ${KLEIN} cm sticken wir nicht.`, `We do not embroider smaller than ${KLEIN} × ${KLEIN} cm.`); return; }
      if (Math.max(b, h) > LANG || Math.min(b, h) > KURZ) { fehler = T(`Größer als ${LANG} × ${KURZ} cm sticken wir nicht.`, `We do not embroider larger than ${LANG} × ${KURZ} cm.`); return; }
      stick += stickpreis(s.art, b * h);
    });
    if (!fehler && !(menge >= 1)) fehler = T('Bitte eine Stückzahl ab 1 angeben.', 'Please enter a quantity of 1 or more.');
    if (fehler) { aus.innerHTML = `<p class="rechner__fehler">${fehler}</p>`; return; }
    if (offen) { aus.innerHTML = `<p class="rechner__leer">${T('Trag Breite und Höhe ein, dann siehst du hier die Schätzung.', 'Enter width and height to see the estimate here.')}</p>`; return; }

    const ware = artikel.find(a => a.id === $('#r-textil').value), textil = ware && ware.preis ? ware.preis : 0;
    const sp = P.spanne / 100, r = rabatt(menge) / 100;
    const von = Math.round((textil + stick * (1 - sp)) * (1 - r)), bis = Math.round((textil + stick * (1 + sp)) * (1 - r));
    const sVon = Math.round(stick * (1 - sp)), sBis = Math.round(stick * (1 + sp));
    const gVon = von * menge + P.datei, gBis = bis * menge + P.datei;
    const zeilen = [];
    if (ware) zeilen.push([T('Textil', 'Textile'), (ware.ab ? T('ab ', 'from ') : '') + geldGenau(textil)]);
    zeilen.push([T(stellen.length > 1 ? `Stickerei (${stellen.length} Stellen)` : 'Stickerei', stellen.length > 1 ? `Embroidery (${stellen.length} positions)` : 'Embroidery'), `${geld(sVon)} – ${geld(sBis)}`]);
    if (r) zeilen.push([T(`Mengenrabatt ab ${menge >= P.ab3 ? P.ab3 : menge >= P.ab2 ? P.ab2 : P.ab1} Stück`, `Volume discount from ${menge >= P.ab3 ? P.ab3 : menge >= P.ab2 ? P.ab2 : P.ab1} pieces`), `− ${rabatt(menge)} %`]);
    zeilen.push([T('Stickdatei, einmalig je Logo', 'Embroidery file, one-off per logo'), geld(P.datei)]);
    aus.innerHTML = `
      <p class="rechner__gross">${T('ca.', 'approx.')} <b>${geld(von)} – ${geld(bis)}</b> ${T('pro Stück', 'per piece')}</p>
      <dl>${zeilen.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}
        <div class="rechner__summe"><dt>${T(`Gesamt bei ${menge} Stück`, `Total for ${menge} ${menge === 1 ? 'piece' : 'pieces'}`)}</dt><dd>${T('ca.', 'approx.')} ${geld(gVon)} – ${geld(gBis)}</dd></div></dl>`;
    stand = { ware, menge, von, bis, gVon, gBis };
    nimm.hidden = false;
  }

  // Text für die Anfrage: so sehen wir Größe, Art und Stückzahl gleich in der Mail
  function text() {
    if (!stand) return '';
    const z = [T('Aus dem Preisrechner:', 'From the price calculator:')];
    z.push(T('Textil: ', 'Textile: ') + (stand.ware ? `${stand.ware.name} (${stand.ware.nr})` : T('eigene Textilien', 'own textiles')));
    stellen.forEach((s, i) => z.push(`${T('Stickstelle', 'Position')} ${i + 1}: ${s.art === 'voll' ? T('ausgefülltes Logo', 'filled logo') : T('Schriftzug oder Logo aus Linien', 'lettering or outline logo')}, ${s.b} × ${s.h} cm`));
    z.push(T('Stückzahl: ', 'Quantity: ') + stand.menge);
    z.push(T('Schätzung: ca. ', 'Estimate: approx. ') + `${geld(stand.von)} – ${geld(stand.bis)} ` + T('pro Stück, gesamt ca. ', 'per piece, total approx. ') + `${geld(stand.gVon)} – ${geld(stand.gBis)}`);
    return z.join('\n');
  }
  // Setzt den aktuellen Stand in eine Nachricht ein. Ein früher eingefügter Stand wird ersetzt, eigener Text davor und danach bleibt.
  let letzter = '', letzteMenge = '';
  function fuegeEin(nachricht) {
    const neu = text();
    if (!neu || nachricht.includes(neu)) { if (neu) letzter = neu; return nachricht; }
    let aus;
    if (letzter && nachricht.includes(letzter)) aus = nachricht.split(letzter).join(neu);
    else { const davor = nachricht.trimEnd().slice(0, 4000 - neu.length - 2); aus = davor ? davor + '\n\n' + neu : neu; }
    letzter = neu;
    return aus.slice(0, 4000);
  }
  function uebernimm() {
    const t = document.getElementById('f-text'), m = document.getElementById('f-menge'), neu = text();
    if (!t || !neu) return;
    t.value = fuegeEin(t.value);
    if (m) { m.value = stand.menge; letzteMenge = String(stand.menge); }
    t.dispatchEvent(new Event('input', { bubbles: true }));
    $('#r-nimm').firstChild.textContent = T('Übernommen ', 'Added ');
  }

  box.addEventListener('input', e => {
    const f = e.target.closest('.rechner__stelle');
    if (f && e.target.dataset.k) stellen[+f.dataset.i][e.target.dataset.k] = e.target.value.trim();
    $('#r-nimm').firstChild.textContent = T('In die Anfrage übernehmen ', 'Add to my enquiry ');
    rechne();
    // Schon übernommene Stückzahl mitziehen, solange sie im Formular nicht von Hand geändert wurde
    const m = document.getElementById('f-menge');
    if (stand && m && letzteMenge && m.value === letzteMenge) m.value = letzteMenge = String(stand.menge);
  });
  box.addEventListener('click', e => {
    const weg = e.target.closest('[data-weg]');
    if (weg) { stellen.splice(+weg.dataset.weg, 1); zeichneStellen(); rechne(); }
    else if (e.target.closest('#r-plus') && stellen.length < MAX_STELLEN) { stellen.push({ art: 'voll', b: '', h: '' }); zeichneStellen(); rechne(); }
    else if (e.target.closest('#r-nimm')) uebernimm();
  });
  // Enter in einem Rechner-Feld soll nicht die ganze Anfrage abschicken
  box.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.preventDefault(); });

  zeichneStellen(); rechne(); box.hidden = false;

  // Textilien mit Richtpreis aus dem Katalog; ein im Katalog gewähltes Textil ist schon ausgewählt
  fetch('/assets/katalog/artikel.json').then(r => r.ok ? r.json() : null).then(d => {
    if (!d) return;
    artikel = (d.artikel || []).filter(a => a.preis > 0); kategorien = d.kategorien || [];
    const wahl = $('#r-textil');
    kategorien.forEach(k => {
      const liste = artikel.filter(a => a.kat === k.k); if (!liste.length) return;
      const g = document.createElement('optgroup'); g.label = EN ? k.en : k.de;
      liste.forEach(a => { const o = document.createElement('option'); o.value = a.id; o.textContent = `${EN ? a.name_en : a.name} (${a.nr}) · ${a.ab ? T('ab ', 'from ') : ''}${geldGenau(a.preis)}`; g.appendChild(o); });
      wahl.appendChild(g);
    });
    const gewaehlt = new URLSearchParams(location.search).get('artikel') || '';
    const nr = (/\(([^()]+)\)\s*$/.exec(gewaehlt) || [])[1];
    const treffer = nr && artikel.find(a => a.nr.toLowerCase() === nr.toLowerCase());
    if (treffer) { wahl.value = treffer.id; rechne(); }
  }).catch(() => {});

  // Nach dem Absenden wird das Formular geleert: Rechner ebenfalls zurücksetzen
  const formular = box.closest('form');
  if (formular) formular.addEventListener('reset', () => setTimeout(() => { stellen.splice(0, stellen.length, { art: 'voll', b: '', h: '' }); letzter = letzteMenge = ''; zeichneStellen(); rechne(); }));

  window.M2MRechner = {
    text,
    fuegeEin,
    // Werte aus dem Admin übernehmen: nur Zahlen, die Sinn ergeben
    setze(w) {
      if (!w || typeof w !== 'object') return;
      Object.keys(P).forEach(k => { const n = zahl(w[k]); if (n >= 0 && n < 100000 && !(k === 'spanne' && n > 60) && !(/^p\d$/.test(k) && n > 90)) P[k] = n; });
      rechne();
    },
  };
})();
