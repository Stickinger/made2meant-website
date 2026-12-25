// Katalog: zeigt je Artikel nur die ersten 3 Farben, der Rest klappt über den Plus-Knopf auf.
(() => {
  'use strict';
  const ZEIGEN = 3, EN = document.documentElement.lang.startsWith('en');
  document.querySelectorAll('.tupfer').forEach(liste => {
    const rest = liste.children.length - ZEIGEN;
    if (rest < 1) return;
    const li = document.createElement('li'); li.className = 'mehr';
    const knopf = document.createElement('button'); knopf.type = 'button';
    const setz = zu => {
      liste.classList.toggle('kurz', zu);
      knopf.textContent = zu ? '+ ' + rest : (EN ? 'Less' : 'Weniger');
      knopf.setAttribute('aria-expanded', String(!zu));
      knopf.setAttribute('aria-label', zu ? (EN ? 'Show ' + rest + ' more colours' : rest + ' weitere Farben zeigen') : (EN ? 'Show fewer colours' : 'Weniger Farben zeigen'));
    };
    knopf.addEventListener('click', () => setz(!liste.classList.contains('kurz')));
    li.appendChild(knopf); liste.appendChild(li); setz(true);
  });
})();

// Katalog: Auswahl nach Kategorie und Branche. Ohne Skript sind die Kategorien Sprungmarken.
(() => {
  'use strict';
  const wahl = document.getElementById('wahl');
  if (!wahl) return;
  const EN = document.documentElement.lang.startsWith('en');
  const waren = [...document.querySelectorAll('.ware[data-kat]')], teile = [...document.querySelectorAll('.kat__teil[data-teil]')];
  const knoepfe = [...wahl.querySelectorAll('a[data-kat]')], branche = document.getElementById('wahl-branche');
  const zahl = document.getElementById('wahl-zahl'), leer = document.getElementById('wahl-leer');
  const katWahl = document.getElementById('wahl-kat'), neu = document.getElementById('wahl-neu');
  wahl.classList.add('wahl--js');   // am Bildschirm zwei Auswahlfelder statt der vielen Knöpfe
  let kat = '';
  const passt = (el, b) => (!kat || el.dataset.kat === kat) && (!b || (el.dataset.br || '').split('|').includes(b));
  const zeig = () => {
    const b = branche.value; let n = 0;
    waren.forEach(w => { const ok = passt(w, b); w.hidden = !ok; if (ok) n++; });
    teile.forEach(t => { t.hidden = t.dataset.teil === 'sets' ? !passt(t, b) : !t.querySelector('.ware:not([hidden])'); });
    knoepfe.forEach(k => { const an = k.dataset.kat === kat; k.classList.toggle('an', an); k.setAttribute('aria-current', an ? 'true' : 'false'); });
    const an = knoepfe.find(k => k.dataset.kat === kat), reihe = an && an.parentElement;
    if (reihe && reihe.scrollWidth > reihe.clientWidth) reihe.scrollLeft += an.getBoundingClientRect().left - reihe.getBoundingClientRect().left - 16;
    zahl.textContent = n + (EN ? (n === 1 ? ' item' : ' items') : ' Artikel');
    leer.hidden = n > 0;
    if (katWahl) katWahl.value = kat;
    if (neu) neu.hidden = !kat && !b;
  };
  const davor = wahl.previousElementSibling;
  const nachOben = () => { if (wahl.getBoundingClientRect().top <= 1 && davor) window.scrollTo({ top: davor.offsetTop + davor.offsetHeight, behavior: 'auto' }); };
  knoepfe.forEach(k => k.addEventListener('click', ev => {
    ev.preventDefault(); kat = k.dataset.kat; zeig(); nachOben();
    history.replaceState(null, '', kat ? '#k-' + kat : location.pathname + location.search);
  }));
  branche.addEventListener('change', () => { zeig(); nachOben(); });
  const setzKat = k => { kat = k; zeig(); nachOben(); history.replaceState(null, '', kat ? '#k-' + kat : location.pathname + location.search); };
  if (katWahl) katWahl.addEventListener('change', () => setzKat(katWahl.value));
  if (neu) neu.addEventListener('click', () => { branche.value = ''; setzKat(''); });
  const start = () => {
    const h = location.hash.slice(1), b = new URLSearchParams(location.search).get('branche');
    if (b && [...branche.options].some(o => o.value === b)) branche.value = b;
    if (h.startsWith('k-') && knoepfe.some(k => k.dataset.kat === h.slice(2))) kat = h.slice(2);
    zeig();
    if (kat && davor) requestAnimationFrame(() => window.scrollTo({ top: davor.offsetTop + davor.offsetHeight, behavior: 'auto' }));
  };
  start();
})();
