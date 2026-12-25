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
