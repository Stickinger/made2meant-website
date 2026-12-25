// ── FAQ aus dem Admin ──
// Die FAQ liegen (wie die Website-Bilder) im Eintrag settings → site_images, Feld „faqs":
//   { cats: [ { title, items: [ { q, a, home } ] } ] }
// „a" ist einfacher Text mit wenig Auszeichnung: **fett**, [Text](Link), Zeilen mit „- " = Liste, Leerzeile = Absatz.
// Solange im Admin nichts gespeichert ist, bleibt der feste Text in faq.html / index.html stehen.

function faqEsc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

function faqSlug(t) {
  return String(t || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/&/g, ' ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'thema';
}

// Text einer Zeile: erst alles entschärfen, dann **fett** und [Text](Link) zulassen
function faqInline(t) {
  let s = faqEsc(t);
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, txt, url) => {
    const u = url.replace(/&amp;/g, '&');
    if (!/^(https?:\/\/|mailto:|tel:|\/|#)/i.test(u)) return m;   // nur echte Links, kein „javascript:"
    const ext = /^https?:\/\//i.test(u);
    return `<a href="${faqEsc(u)}"${ext ? ' target="_blank" rel="noopener"' : ''}>${txt}</a>`;
  });
  return s;
}

function faqToHtml(text) {
  const blocks = String(text || '').replace(/\r/g, '').split(/\n{2,}/).map(b => b.trim()).filter(Boolean);
  return blocks.map((b, i) => {
    const lines = b.split('\n');
    const out = []; let list = [];
    const flush = () => { if (list.length) { out.push('<ul>' + list.map(l => '<li>' + faqInline(l) + '</li>').join('') + '</ul>'); list = []; } };
    lines.forEach(l => { const m = l.match(/^\s*[-•]\s+(.*)$/); if (m) list.push(m[1]); else { flush(); out.push(faqInline(l)); } });
    flush();
    // Textzeilen mit <br> verbinden, Listen stehen für sich
    let html = '';
    out.forEach((p, k) => { html += (k && !p.startsWith('<ul>') && !out[k - 1].startsWith('<ul>') ? '<br>' : '') + p; });
    return i ? '<br><br>' + html : html;
  }).join('');
}

// Reiner Text (für die Angaben an Google)
function faqToPlain(text) {
  return String(text || '').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '$1').replace(/^\s*[-•]\s+/gm, '').replace(/\s*\n+\s*/g, ' ').trim();
}

// Fester Text der Seite → einfacher Text (nur fürs erste Befüllen im Admin)
function faqFromHtml(el) {
  const walk = n => {
    if (n.nodeType === 3) return n.nodeValue.replace(/\s+/g, ' ');
    if (n.nodeType !== 1) return '';
    const inner = [...n.childNodes].map(walk).join('');
    const tag = n.tagName;
    if (tag === 'STRONG' || tag === 'B') return '**' + inner.trim() + '**';
    if (tag === 'A') return '[' + inner.trim() + '](' + (n.getAttribute('href') || '') + ')';
    if (tag === 'BR') return '\n';
    if (tag === 'LI') return '\n- ' + inner.trim();
    if (tag === 'UL' || tag === 'OL') return inner + '\n\n';
    if (tag === 'P') return inner.trim() + '\n\n';
    return inner;
  };
  return [...el.childNodes].map(walk).join('').replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

function faqValid(v) {
  return v && Array.isArray(v.cats) && v.cats.some(c => c && Array.isArray(c.items) && c.items.some(i => i && String(i.q || '').trim()));
}

let _faqCache;
async function faqLoad() {
  if (_faqCache !== undefined) return _faqCache;
  _faqCache = null;
  try {
    const { data } = await db.from('settings').select('value').eq('key', 'site_images').maybeSingle();
    const f = data && data.value && data.value.faqs_en;
    if (faqValid(f)) _faqCache = f;
  } catch (e) { /* fester Text bleibt stehen */ }
  return _faqCache;
}

// FAQ-Seite: Themen, Fragen und die Angaben für Google neu aufbauen
async function faqRenderPage() {
  const box = document.querySelector('.faq'); if (!box) return;
  const f = await faqLoad(); if (!f) return;
  const cats = f.cats.map(c => ({ title: String(c.title || '').trim(), items: (c.items || []).filter(i => String(i.q || '').trim()) })).filter(c => c.items.length);
  if (!cats.length) return;
  const used = {};
  cats.forEach(c => { let id = faqSlug(c.title); while (used[id]) id += '-2'; used[id] = 1; c.id = id; });
  const contact = box.querySelector('.faq__contact');
  // Nur ein Thema: keine Themen-Knöpfe und keine Überschrift, einfach die Fragen
  const solo = cats.length === 1;
  const html = (solo ? '' : `<nav class="faq__nav" aria-label="Topics">${cats.map(c => `<a href="#${c.id}">${faqEsc(c.title)}</a>`).join('')}</nav>`)
    + cats.map(c => (solo ? '' : `<h2 class="faq__cat" id="${c.id}">${faqEsc(c.title)}</h2>`)
      + c.items.map(i => `<details class="qa"><summary>${faqEsc(i.q)}</summary><div class="qa__body">${faqToHtml(i.a)}</div></details>`).join('')).join('');
  box.innerHTML = html;
  if (contact) box.appendChild(contact);
  const ld = [...document.querySelectorAll('script[type="application/ld+json"]')].find(s => /FAQPage/.test(s.textContent));
  if (ld) ld.textContent = JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage',
    mainEntity: cats.flatMap(c => c.items).map(i => ({ '@type': 'Question', name: i.q, acceptedAnswer: { '@type': 'Answer', text: faqToPlain(i.a) } })) });
  if (location.hash) { const t = document.getElementById(location.hash.slice(1)); if (t) t.scrollIntoView(); }
}

// Startseite: die Fragen mit Häkchen „Auch auf der Startseite"
async function faqRenderHome() {
  const box = document.querySelector('.hfaq__list'); if (!box) return;
  const f = await faqLoad(); if (!f) return;
  const items = f.cats.flatMap(c => c.items || []).filter(i => i && i.home && String(i.q || '').trim());
  if (!items.length) return;
  box.innerHTML = items.map(i => `<details><summary>${faqEsc(i.q)}</summary><div class="hfaq__a">${faqToHtml(i.a)}</div></details>`).join('');
}
