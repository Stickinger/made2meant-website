// ============================================================
// MADE2MEANT — Finanzen (Kunden, Rechnungen, Zahlungen)
// Zugriff nur für Admins mit zweitem Faktor. Die Datenbank prüft das
// selbst (is_admin_mfa) — diese Datei ist nur die Bedienoberfläche.
// ============================================================
'use strict';

// ── Helfer ──────────────────────────────────────────────────
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eur = n => new Intl.NumberFormat('de-AT', { style: 'currency', currency: 'EUR' }).format(Number(n) || 0);
const num = n => new Intl.NumberFormat('de-AT', { maximumFractionDigits: 3 }).format(Number(n) || 0);
const dmy = d => d ? new Date(String(d).length === 10 ? d + 'T12:00:00' : d).toLocaleDateString('de-AT', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';
const iso = dt => new Date(dt.getTime() - dt.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const today = () => iso(new Date());
const r2 = n => { n = Number(n) || 0; return Math.sign(n) * Math.round(Math.abs(n) * 100 + 1e-9) / 100; };
const custName = c => !c ? '—' : (c.company || [c.first_name, c.last_name].filter(Boolean).join(' ') || c.email || '—');

const TAX_NOTES = [
  'Steuerfreie innergemeinschaftliche Lieferung gemäß Art. 6 Abs. 1 UStG',
  'Steuerschuldnerschaft des Leistungsempfängers (Reverse Charge)',
  'Steuerfreie Ausfuhrlieferung gemäß § 7 UStG',
];
const METHODS = { ueberweisung: 'Überweisung', stripe: 'Karte / Stripe', klarna: 'Klarna', bar: 'Bar', sonstige: 'Sonstige' };
const TABLES = { fin_settings: 'Einstellungen', fin_customers: 'Kunde', fin_invoices: 'Rechnung', fin_invoice_items: 'Position', fin_payments: 'Zahlung' };
const ACTIONS = { INSERT: 'angelegt', UPDATE: 'geändert', DELETE: 'gelöscht', MAIL: 'per E-Mail gesendet' };

let toastTimer;
function toast(t) {
  const el = $('#toast'); el.textContent = t; el.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 3500);
}
// Wirft bei Datenbank-Fehlern, damit nichts still schiefgeht
function ok(res) {
  if (res.error) throw new Error(res.error.message || 'Unbekannter Fehler');
  return res.data;
}
function fail(e) { console.error(e); toast('Fehler: ' + (e.message || e)); }

function calcLine(it) {
  const q = Number(it.quantity) || 0, u = Number(it.unit_price) || 0, r = (Number(it.tax_rate) || 0) / 100;
  if (it.price_is_gross) { const g = r2(q * u), n = r2(g / (1 + r)); return { net: n, tax: r2(g - n), gross: g }; }
  const n = r2(q * u), t = r2(n * r); return { net: n, tax: t, gross: r2(n + t) };
}
function payState(i) {
  if (i.status === 'draft') return ['Entwurf', 'grey'];
  if (i.kind === 'storno') return ['Stornorechnung', 'grey'];
  if (i.status === 'cancelled') return ['Storniert', 'grey'];
  if (Number(i.open_total) <= 0.004) return ['Bezahlt', 'green'];
  if (i.due_date && i.due_date < today()) return ['Überfällig', 'red'];
  if (Number(i.paid_total) > 0) return ['Teilbezahlt', 'amber'];
  return ['Offen', 'amber'];
}
function numberExample(seq) {
  const d = Math.min(Math.max(Number(cfg.digits) || 4, 1), 8);
  return (cfg.prefix || 'RE-') + (cfg.with_year === false ? '' : today().slice(0, 4) + '-') + String(seq).padStart(d, '0');
}
const badge = i => { const [l, c] = payState(i); return `<span class="badge badge--${c}">${l}</span>`; };

// ── Zustand ─────────────────────────────────────────────────
let me = null;          // angemeldeter Benutzer
let cfg = {};           // fin_settings.value
let customers = [];     // Kundenliste (für Auswahl)
let current = null;     // geöffnete Rechnung
// Zwei Marken, eine Firma: Firmendaten, Bank und Nummernkreis sind gleich, nur das Logo auf der Rechnung wechselt.
const MARKEN = {
  made2meant:  { name: 'made2meant',  team: 'Made2Meant',  logo: '/assets/images/logo-terracotta.png' },
  tinkertraum: { name: 'Tinkertraum', team: 'Tinkertraum', logo: '/assets/images/logo-tinkertraum.png' },
};
const marke = c => MARKEN[c && c.brand] || MARKEN.made2meant;
let hatMarke = false;   // gibt es die Spalte fin_invoices.brand schon? (finanzen-marke.sql)
// Aus welchem Admin-Reiter der Aufruf kam, bestimmt das Logo neuer Rechnungen
let startMarke = 'made2meant';
try {
  const m = new URLSearchParams(location.search).get('marke');
  if (MARKEN[m]) localStorage.setItem('m2m_fin_marke', m);
  const g = localStorage.getItem('m2m_fin_marke'); if (MARKEN[g]) startMarke = g;
} catch (_) {}

// ══════════════════════════════════════════════════════════
// ZUGANG: Login → Admin → zweiter Faktor
// ══════════════════════════════════════════════════════════
const gateBody = html => { $('#gate-body').innerHTML = html; };

async function gate() {
  const { data: { user } } = await db.auth.getUser();
  if (!user) { location.href = '/login.html?next=' + encodeURIComponent('/admin/finanzen.html'); return; }
  me = user;

  const adm = await db.from('admins').select('user_id').eq('user_id', user.id).maybeSingle();
  if (adm.error) { gateBody('<p class="err">Der Server ist gerade nicht erreichbar. Bitte Seite neu laden.</p>'); return; }
  if (!adm.data) { gateBody('<p class="err">Kein Admin-Zugang für dieses Konto.</p><p><a href="/index.html">Zur Website</a></p>'); return; }

  const aal = await db.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal.error) { gateBody('<p class="err">Sicherheitsprüfung fehlgeschlagen. Bitte Seite neu laden.</p>'); return; }
  if (aal.data.currentLevel === 'aal2') return start();

  const factors = await db.auth.mfa.listFactors();
  const totp = (factors.data?.totp || []).filter(f => f.status === 'verified');
  if (totp.length) return gateChallenge(totp[0].id);
  return gateEnroll(factors.data?.all || []);
}

function gateChallenge(factorId) {
  gateBody(`
    <h2>Zweiter Faktor</h2>
    <p class="muted">Bitte den 6-stelligen Code aus deiner Authenticator-App eingeben.</p>
    <form id="mfa-form">
      <input id="mfa-code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required placeholder="123456" autofocus>
      <p id="mfa-err" class="err"></p>
      <div class="row"><button class="btn">Bestätigen</button><a href="#" data-act="logout">Abmelden</a></div>
    </form>`);
  $('#mfa-form').addEventListener('submit', async e => {
    e.preventDefault();
    const res = await db.auth.mfa.challengeAndVerify({ factorId, code: $('#mfa-code').value.trim() });
    if (res.error) { $('#mfa-err').textContent = 'Der Code stimmt nicht. Bitte nochmal versuchen.'; $('#mfa-code').select(); return; }
    start();
  });
}

async function gateEnroll(all) {
  // Angefangene, nie bestätigte Einrichtungen aufräumen
  for (const f of all.filter(f => f.status !== 'verified')) await db.auth.mfa.unenroll({ factorId: f.id });
  const en = await db.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Authenticator ' + today() });
  if (en.error) { gateBody(`<p class="err">Einrichtung nicht möglich: ${esc(en.error.message)}</p>`); return; }
  gateBody(`
    <h2>Zweiten Faktor einrichten</h2>
    <p class="muted">Der Finanzbereich braucht zusätzlich zum Passwort einen Code vom Handy.
    Scanne den QR-Code mit einer Authenticator-App (z.&nbsp;B. Google Authenticator, Microsoft Authenticator, 1Password).</p>
    <img class="qr" alt="QR-Code für die Authenticator-App" src="${esc(en.data.totp.qr_code)}">
    <p class="muted">Kein Scan möglich? Diesen Schlüssel von Hand eintragen:</p>
    <code>${esc(en.data.totp.secret)}</code>
    <form id="mfa-form" style="margin-top:14px">
      <label for="mfa-code">Code aus der App</label>
      <input id="mfa-code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required placeholder="123456">
      <p id="mfa-err" class="err"></p>
      <div class="row"><button class="btn">Einrichtung abschließen</button><a href="#" data-act="logout">Abmelden</a></div>
    </form>`);
  $('#mfa-form').addEventListener('submit', async e => {
    e.preventDefault();
    const res = await db.auth.mfa.challengeAndVerify({ factorId: en.data.id, code: $('#mfa-code').value.trim() });
    if (res.error) { $('#mfa-err').textContent = 'Der Code stimmt nicht. Bitte nochmal versuchen.'; return; }
    start();
  });
}

async function start() {
  // Aufruf kam vom Shop-Admin: nach bestandenem zweiten Faktor dorthin zurück
  if (location.hash === '#shop-admin') { location.replace('/admin/index.html'); return; }
  try {
    cfg = ok(await db.from('fin_settings').select('value').eq('id', 1).maybeSingle())?.value || {};
  } catch (e) {
    gateBody(`<p class="err">Der Finanzbereich ist in der Datenbank noch nicht eingerichtet (finanzen-setup.sql) oder der Zugriff wurde abgelehnt.</p><p class="muted">${esc(e.message)}</p>`);
    return;
  }
  hatMarke = !(await db.from('fin_invoices').select('brand').limit(1)).error;
  $('#gate').hidden = true; $('#app').hidden = false;
  $('#who').textContent = me.email;
  try { localStorage.setItem('m2m_notrack', '1'); } catch (_) {}
  watchIdle();
  showTab('overview');
}

// Automatische Abmeldung nach 15 Minuten ohne Eingabe.
// Die Anmeldung gilt für alle offenen Admin-Tabs gemeinsam, deshalb zählt auch,
// ob im Shop-Admin gerade gearbeitet wird (gemeinsamer Zeitstempel m2m_admin_active).
function watchIdle() {
  let last = Date.now(), wrote = 0;
  const mark = () => { last = Date.now(); if (last - wrote > 20000) { wrote = last; try { localStorage.setItem('m2m_admin_active', String(last)); } catch (_) {} } };
  mark();
  ['pointerdown', 'keydown', 'scroll'].forEach(ev => addEventListener(ev, mark, { passive: true }));
  setInterval(() => {
    let other = 0; try { other = Number(localStorage.getItem('m2m_admin_active')) || 0; } catch (_) {}
    if (Date.now() - Math.max(last, other) > 15 * 60 * 1000) logout();
  }, 30000);
}
async function logout() {
  await db.auth.signOut();
  location.href = '/login.html';
}

// ══════════════════════════════════════════════════════════
// NAVIGATION
// ══════════════════════════════════════════════════════════
const VIEWS = {};
async function showTab(name) {
  $$('.side__nav a').forEach(a => a.classList.toggle('active', a.dataset.tab === name));
  $('#view').innerHTML = '<p class="muted">Lädt …</p>';
  try { await VIEWS[name](); } catch (e) { $('#view').innerHTML = `<p class="err">${esc(e.message)}</p>`; }
}
async function loadCustomers() {
  customers = ok(await db.from('fin_customers').select('*').order('company', { nullsFirst: false }).order('last_name'));
  customers.sort((a, b) => custName(a).localeCompare(custName(b), 'de'));
  return customers;
}
async function loadInvoices() {
  if (!customers.length) await loadCustomers();
  return ok(await db.from('fin_invoice_overview').select('*').order('created_at', { ascending: false }));
}

// ══════════════════════════════════════════════════════════
// ÜBERSICHT
// ══════════════════════════════════════════════════════════
VIEWS.overview = async () => {
  const inv = await loadInvoices();
  const real = inv.filter(i => i.status === 'issued' && i.kind === 'invoice');
  const open = real.filter(i => Number(i.open_total) > 0.004);
  const overdue = open.filter(i => i.due_date && i.due_date < today());
  const sum = (a, k) => a.reduce((s, i) => s + Number(i[k]), 0);
  const month = today().slice(0, 7);
  const thisMonth = real.filter(i => (i.issue_date || '').startsWith(month));

  $('#view').innerHTML = `
    <div class="head"><div><h1>Übersicht</h1><p class="muted">Wer schuldet uns was?</p></div>
      <div class="row"><button class="btn" data-act="inv-new">Neue Rechnung</button></div></div>
    <div class="stats">
      <div class="stat"><div class="stat__l">Offen gesamt</div><div class="stat__v">${eur(sum(open, 'open_total'))}</div><div class="muted">${open.length} Rechnung(en)</div></div>
      <div class="stat stat--red"><div class="stat__l">Davon überfällig</div><div class="stat__v">${eur(sum(overdue, 'open_total'))}</div><div class="muted">${overdue.length} Rechnung(en)</div></div>
      <div class="stat"><div class="stat__l">Verrechnet diesen Monat (netto)</div><div class="stat__v">${eur(sum(thisMonth, 'net_total'))}</div><div class="muted">brutto ${eur(sum(thisMonth, 'gross_total'))}</div></div>
      <div class="stat"><div class="stat__l">Entwürfe</div><div class="stat__v">${inv.filter(i => i.status === 'draft').length}</div></div>
    </div>
    <div class="card"><h2>Offene Rechnungen</h2>${invTable(open.sort((a, b) => (a.due_date || '').localeCompare(b.due_date || '')), 'Alles bezahlt. 🎉')}</div>`;
};

function invTable(list, empty) {
  if (!list.length) return `<p class="muted">${empty}</p>`;
  return `<div class="tablewrap"><table>
    <thead><tr><th>Nummer</th><th>Kunde</th><th>Datum</th><th>Fällig</th><th class="num">Netto</th><th class="num">Brutto</th><th class="num">Offen</th><th>Status</th></tr></thead>
    <tbody>${list.map(i => `<tr class="click" data-act="inv-open" data-id="${i.id}">
      <td style="white-space:nowrap"><strong>${esc(i.number || 'Entwurf')}</strong>${i.legacy ? ' <span class="muted">· nacherfasst</span>' : ''}</td>
      <td>${esc(custName(i.customer_snapshot || customers.find(k => k.id === i.customer_id)))}</td>
      <td>${dmy(i.issue_date || i.created_at)}</td>
      <td>${i.kind === 'storno' ? '—' : dmy(i.due_date)}</td>
      <td class="num">${eur(i.net_total)}</td>
      <td class="num">${eur(i.gross_total)}</td>
      <td class="num">${i.status === 'issued' && i.kind === 'invoice' ? eur(i.open_total) : '—'}</td>
      <td>${badge(i)}</td></tr>`).join('')}</tbody></table></div>`;
}

// ══════════════════════════════════════════════════════════
// RECHNUNGEN — Liste
// ══════════════════════════════════════════════════════════
let invFilter = 'all';
VIEWS.invoices = async () => {
  const inv = await loadInvoices();
  const f = {
    all: () => true,
    open: i => ['Offen', 'Teilbezahlt', 'Überfällig'].includes(payState(i)[0]),
    overdue: i => payState(i)[0] === 'Überfällig',
    paid: i => payState(i)[0] === 'Bezahlt',
    draft: i => i.status === 'draft',
  };
  const labels = { all: 'Alle', open: 'Offen', overdue: 'Überfällig', paid: 'Bezahlt', draft: 'Entwürfe' };
  $('#view').innerHTML = `
    <div class="head"><div><h1>Rechnungen</h1></div>
      <div class="row">
        <button class="btn btn--ghost" data-act="inv-from-order">Aus Shop-Bestellung</button>
        <button class="btn btn--ghost" data-act="export">Export (CSV)</button>
        <button class="btn" data-act="inv-new">Neue Rechnung</button>
      </div></div>
    <div class="row" style="margin-bottom:14px">${Object.keys(f).map(k =>
      `<button class="btn btn--sm ${invFilter === k ? '' : 'btn--ghost'}" data-act="inv-filter" data-f="${k}">${labels[k]}</button>`).join('')}</div>
    <div class="card">${invTable(inv.filter(f[invFilter]), 'Keine Rechnungen in dieser Ansicht.')}</div>
    <label class="drop" for="old-file"><strong>Frühere Rechnung hierher ziehen</strong>
      <span class="muted">PDF einer Rechnung, die du schon erstellt hast. Kunde, Daten und Positionen werden übernommen. Oder klicken und Datei auswählen.</span>
      <input type="file" id="old-file" accept="application/pdf,.pdf" hidden></label>`;
};

// ══════════════════════════════════════════════════════════
// RECHNUNG — Entwurf bearbeiten
// ══════════════════════════════════════════════════════════
const blankItem = () => ({ description: '', quantity: 1, unit: 'Stk.', unit_price: 0, tax_rate: 20, price_is_gross: false });

async function openInvoice(id) {
  await loadCustomers();
  if (!id) {
    current = { id: null, status: 'draft', kind: 'invoice', brand: startMarke, customer_id: '', delivery_date: today(), due_date: '', tax_note: '', notes: '', items: [blankItem()], gross: false };
    return renderDraft();
  }
  const inv = ok(await db.from('fin_invoice_overview').select('*').eq('id', id).single());
  inv.items = ok(await db.from('fin_invoice_items').select('*').eq('invoice_id', id).order('pos'));
  inv.payments = ok(await db.from('fin_payments').select('*').eq('invoice_id', id).order('paid_on'));
  inv.gross = inv.items.length ? inv.items.every(i => i.price_is_gross) : false;
  // Logo der Rechnung; eine Stornorechnung trägt das Logo der Rechnung, die sie storniert
  inv.brand = 'made2meant';
  inv.gesendet = null;
  if (inv.status !== 'draft') { const g = await db.from('fin_audit').select('at, new_row').eq('table_name', 'fin_invoices').eq('row_id', id).eq('action', 'MAIL').order('id', { ascending: false }).limit(1); inv.gesendet = (g.data || [])[0] || null; }
  if (hatMarke) { const m = await db.from('fin_invoices').select('brand').eq('id', inv.cancels_id || id).maybeSingle(); if (m.data && MARKEN[m.data.brand]) inv.brand = m.data.brand; }
  current = inv;
  $$('.side__nav a').forEach(a => a.classList.toggle('active', a.dataset.tab === 'invoices'));
  return inv.status === 'draft' ? renderDraft() : renderIssued();
}

function renderDraft() {
  const c = current;
  $('#view').innerHTML = `
    <div class="head"><div><h1>${c.id ? 'Entwurf bearbeiten' : 'Neue Rechnung'}</h1>
      <p class="muted">Die Rechnungsnummer wird erst beim Ausstellen vergeben.</p></div>
      <div class="row"><button class="btn btn--ghost" data-act="tab" data-tab="invoices">Zurück</button></div></div>
    ${c.alt ? `<p class="note">Übernommen aus ${esc(c.alt.file)}${c.alt.number ? ' (Rechnung ' + esc(c.alt.number) + ')' : ''}. Bitte kurz prüfen. Mit „Als frühere Rechnung eintragen“ behält sie ihre alte Nummer. Mit „Rechnung ausstellen“ wird daraus eine neue Rechnung mit neuer Nummer.</p>` : ''}
    <div class="card">
      <div class="grid">
        <div class="wide"><label for="f-cust">Kunde</label>
          <div class="row" style="flex-wrap:nowrap"><select id="f-cust"><option value="">— bitte wählen —</option>${customers.map(k =>
            `<option value="${k.id}" ${k.id === c.customer_id ? 'selected' : ''}>${esc(custName(k))}${k.type === 'firma' ? ' (Firma)' : ''}</option>`).join('')}</select>
          <button class="btn btn--ghost" data-act="cust-new" data-then="draft" style="white-space:nowrap">+ Neuer Kunde</button></div></div>
        <div><label for="f-deliv">Liefer-/Leistungsdatum</label><input type="date" id="f-deliv" value="${esc(c.delivery_date || '')}"></div>
        <div><label for="f-due">Zahlbar bis</label><input type="date" id="f-due" value="${esc(c.due_date || '')}">
          <span class="muted">Leer = Zahlungsziel des Kunden (sonst ${Number(cfg.terms_days) || 14} Tage)</span></div>
        ${hatMarke ? `<div><label for="f-marke">Logo auf der Rechnung</label><select id="f-marke">${Object.keys(MARKEN).map(m =>
          `<option value="${m}" ${m === (MARKEN[c.brand] ? c.brand : 'made2meant') ? 'selected' : ''}>${MARKEN[m].name}</option>`).join('')}</select>
          <span class="muted">Firmendaten und Bank bleiben gleich.</span></div>` : ''}
      </div>
    </div>
    <div class="card">
      <div class="head" style="margin-bottom:10px"><h2>Positionen</h2>
        <label style="font-weight:600"><input type="checkbox" id="f-gross" ${c.gross ? 'checked' : ''}> Preise sind brutto (inkl. USt)</label></div>
      <div class="tablewrap"><table class="items">
        <thead><tr><th style="min-width:220px">Beschreibung</th><th style="width:80px">Menge</th><th style="width:80px">Einheit</th>
          <th style="width:110px">Einzelpreis</th><th style="width:90px">USt</th><th class="num">Netto</th><th class="num">Brutto</th><th></th></tr></thead>
        <tbody id="items"></tbody></table></div>
      <div class="row" style="margin-top:10px"><button class="btn btn--ghost btn--sm" data-act="item-add">+ Position</button></div>
      <div class="totals" id="totals"></div>
    </div>
    <div class="card">
      <div class="grid">
        <div class="wide" id="taxnote-wrap"><label for="f-taxnote">Grund für 0 % Umsatzsteuer</label>
          <select id="f-taxnote"><option value="">— bitte wählen —</option>${TAX_NOTES.map(t =>
            `<option ${c.tax_note === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>
          <span class="muted">Steht auf der Rechnung. Bei Lieferungen an Firmen im EU-Ausland muss auch die UID des Kunden eingetragen sein.</span></div>
        <div class="wide"><label for="f-notes">Text auf der Rechnung (optional)</label><textarea id="f-notes" rows="2">${esc(c.notes || '')}</textarea></div>
      </div>
    </div>
    <p id="draft-err" class="err"></p>
    <div class="row">
      <button class="btn btn--ghost" data-act="draft-preview">Vorschau</button>
      <button class="btn btn--ghost" data-act="draft-save">Entwurf speichern</button>
      <button class="btn" data-act="draft-issue">Rechnung ausstellen</button>
      <button class="btn btn--ghost" data-act="draft-legacy" title="Für Rechnungen, die schon außerhalb dieses Programms ausgestellt wurden">Als frühere Rechnung eintragen</button>
      ${c.id ? '<button class="btn btn--danger" data-act="draft-delete" style="margin-left:auto">Entwurf löschen</button>' : ''}
    </div>`;
  renderItems();
}

function renderItems() {
  $('#items').innerHTML = current.items.map((it, i) => {
    const l = calcLine({ ...it, price_is_gross: current.gross });
    return `<tr data-i="${i}">
      <td><input data-k="description" value="${esc(it.description)}" placeholder="z. B. Strickdecke mit Namen"></td>
      <td><input data-k="quantity" type="number" step="any" value="${esc(it.quantity)}"></td>
      <td><input data-k="unit" value="${esc(it.unit || '')}"></td>
      <td><input data-k="unit_price" type="number" step="0.01" value="${esc(it.unit_price)}"></td>
      <td><select data-k="tax_rate">${[20, 13, 10, 0].map(r => `<option value="${r}" ${Number(it.tax_rate) === r ? 'selected' : ''}>${r} %</option>`).join('')}</select></td>
      <td class="num" data-o="net">${eur(l.net)}</td><td class="num" data-o="gross">${eur(l.gross)}</td>
      <td><button class="btn btn--ghost btn--sm" data-act="item-del" data-i="${i}" title="Position entfernen" aria-label="Position entfernen">✕</button></td></tr>`;
  }).join('');
  renderTotals();
}
function renderTotals() {
  const lines = current.items.map(it => calcLine({ ...it, price_is_gross: current.gross }));
  const s = k => r2(lines.reduce((a, l) => a + l[k], 0));
  $$('#items tr').forEach((tr, i) => { $('[data-o=net]', tr).textContent = eur(lines[i].net); $('[data-o=gross]', tr).textContent = eur(lines[i].gross); });
  $('#totals').innerHTML = `<div><span>Netto</span><span>${eur(s('net'))}</span></div>
    <div><span>Umsatzsteuer</span><span>${eur(s('tax'))}</span></div>
    <div class="sum"><span>Brutto</span><span>${eur(s('gross'))}</span></div>`;
  $('#taxnote-wrap').hidden = !current.items.some(it => Number(it.tax_rate) === 0);
}
function readDraft() {
  current.customer_id = $('#f-cust').value;
  if ($('#f-marke')) current.brand = $('#f-marke').value;
  current.delivery_date = $('#f-deliv').value;
  current.due_date = $('#f-due').value;
  current.tax_note = current.items.some(it => Number(it.tax_rate) === 0) ? $('#f-taxnote').value : '';
  current.notes = $('#f-notes').value.trim();
}

async function saveDraft() {
  readDraft();
  const c = current;
  const items = c.items.filter(it => it.description.trim());
  if (!c.customer_id) throw new Error('Bitte einen Kunden auswählen.');
  if (!items.length) throw new Error('Bitte mindestens eine Position mit Beschreibung eintragen.');
  const row = { customer_id: c.customer_id, delivery_date: c.delivery_date || null, due_date: c.due_date || null,
    tax_note: c.tax_note || null, notes: c.notes || null, order_id: c.order_id || null };
  if (hatMarke) row.brand = MARKEN[c.brand] ? c.brand : 'made2meant';
  if (c.id) ok(await db.from('fin_invoices').update(row).eq('id', c.id));
  else c.id = ok(await db.from('fin_invoices').insert(row).select('id').single()).id;
  ok(await db.from('fin_invoice_items').delete().eq('invoice_id', c.id));
  ok(await db.from('fin_invoice_items').insert(items.map((it, i) => ({
    invoice_id: c.id, pos: i + 1, description: it.description.trim(), quantity: Number(it.quantity) || 0, unit: it.unit || null,
    unit_price: Number(it.unit_price) || 0, tax_rate: Number(it.tax_rate) || 0, price_is_gross: !!c.gross }))));
  return c.id;
}

// ══════════════════════════════════════════════════════════
// RECHNUNG — ausgestellt (nur lesen, zahlen, stornieren, drucken)
// ══════════════════════════════════════════════════════════
function renderIssued() {
  const c = current, k = c.customer_snapshot || {};
  const isInv = c.kind === 'invoice';
  $('#view').innerHTML = `
    <div class="head"><div><h1>${isInv ? 'Rechnung' : 'Stornorechnung'} ${esc(c.number)}</h1>
      <p>${badge(c)} <span class="muted">ausgestellt am ${dmy(c.issue_date)}${isInv ? ' · zahlbar bis ' + dmy(c.due_date) : ''}${c.legacy ? '' : ' · Logo: ' + marke(c).name}</span></p></div>
      <div class="row">
        <button class="btn btn--ghost" data-act="tab" data-tab="invoices">Zurück</button>
        ${c.legacy ? '' : '<button class="btn btn--ghost" data-act="inv-preview">Vorschau</button><button class="btn btn--ghost" data-act="inv-mail">Per E-Mail senden</button><button class="btn" data-act="inv-print">Drucken / PDF</button>'}
      </div></div>
    ${c.gesendet ? `<p class="note">Zuletzt per E-Mail gesendet am ${new Date(c.gesendet.at).toLocaleString('de-AT', { dateStyle: 'short', timeStyle: 'short' })} an ${esc((c.gesendet.new_row || {}).to || '')}.</p>` : ''}
    ${c.legacy ? '<p class="note">Diese Rechnung wurde schon früher außerhalb dieses Programms ausgestellt und hier nur nachträglich eingetragen. Gültig ist das Original, deshalb gibt es hier keinen Ausdruck.</p>' : ''}
    <div class="card"><div class="grid">
      <div><div class="muted">Kunde</div><strong>${esc(custName(k))}</strong><br>${esc(k.street || '')}<br>${esc([k.zip, k.city].filter(Boolean).join(' '))}<br>${esc(k.country || '')}
        ${k.uid_number ? '<br>UID: ' + esc(k.uid_number) : ''}</div>
      <div><div class="muted">Liefer-/Leistungsdatum</div>${dmy(c.delivery_date)}
        ${c.notes ? `<div class="muted" style="margin-top:8px">Text</div>${esc(c.notes)}` : ''}
        ${c.tax_note ? `<div class="muted" style="margin-top:8px">Steuerhinweis</div>${esc(c.tax_note)}` : ''}</div>
    </div></div>
    <div class="card"><div class="tablewrap"><table>
      <thead><tr><th>Pos.</th><th>Beschreibung</th><th class="num">Menge</th><th class="num">USt</th><th class="num">Netto</th><th class="num">Brutto</th></tr></thead>
      <tbody>${c.items.map(it => `<tr><td>${it.pos}</td><td>${esc(it.description)}</td><td class="num">${num(it.quantity)} ${esc(it.unit || '')}</td>
        <td class="num">${num(it.tax_rate)} %</td><td class="num">${eur(it.line_net)}</td><td class="num">${eur(it.line_gross)}</td></tr>`).join('')}</tbody></table></div>
      <div class="totals"><div><span>Netto</span><span>${eur(c.net_total)}</span></div><div><span>Umsatzsteuer</span><span>${eur(c.tax_total)}</span></div>
        <div class="sum"><span>Brutto</span><span>${eur(c.gross_total)}</span></div></div></div>
    ${isInv ? `<div class="card"><div class="head" style="margin-bottom:8px"><h2>Zahlungen</h2>
        ${c.status === 'issued' ? '<button class="btn btn--sm" data-act="pay-new">Zahlung erfassen</button>' : ''}</div>
      ${c.payments.length ? `<table><thead><tr><th>Datum</th><th>Art</th><th>Referenz</th><th class="num">Betrag</th><th></th></tr></thead><tbody>
        ${c.payments.map(p => `<tr><td>${dmy(p.paid_on)}</td><td>${esc(METHODS[p.method] || p.method)}</td><td>${esc(p.reference || '')}</td><td class="num">${eur(p.amount)}</td>
          <td class="num"><button class="btn btn--ghost btn--sm" data-act="pay-del" data-id="${p.id}">Entfernen</button></td></tr>`).join('')}</tbody></table>`
        : '<p class="muted">Noch keine Zahlung erfasst.</p>'}
      <div class="totals" style="margin-top:10px"><div><span>Bezahlt</span><span>${eur(c.paid_total)}</span></div>
        <div class="sum"><span>Offen</span><span>${eur(c.open_total)}</span></div></div></div>` : ''}
    ${isInv && c.status === 'issued' ? `<div class="row"><button class="btn btn--danger" data-act="inv-cancel">Rechnung stornieren</button>
      <span class="muted">Ausgestellte Rechnungen können nicht geändert werden. Ein Storno erzeugt eine Stornorechnung mit eigener Nummer.</span></div>` : ''}`;
}

// ── Druckansicht (immer gleiches Layout, Daten aus der eingefrorenen Rechnung) ──
function invoiceHtml(c) {
  const geld = n => new Intl.NumberFormat('de-AT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(n) || 0) + '\u00a0€';
  const k = c.customer_snapshot || {}, s = c.seller_snapshot || cfg;
  const isInv = c.kind === 'invoice', titel = isInv ? 'Rechnung' : 'Stornorechnung';
  const rates = {};
  c.items.forEach(it => { const r = Number(it.tax_rate); rates[r] = (rates[r] || 0) + Number(it.line_tax); });
  const tage = c.due_date && c.issue_date ? Math.round((new Date(c.due_date) - new Date(c.issue_date)) / 864e5) : 0;
  const ort = [s.zip, s.city].filter(Boolean).join(' ');
  const zeile = (l, v) => v ? `<tr><td>${l}</td><td>${esc(v)}</td></tr>` : '';
  const menge = it => num(it.quantity) + (it.unit && !/^stk\.?$/i.test(it.unit) ? ' ' + esc(it.unit) : '');
  return `<div class="inv">
    <div class="inv__kopf"><div><img class="inv__logo--${c.brand === 'tinkertraum' ? 'tinkertraum' : 'made2meant'}" src="${marke(c).logo}" alt="${esc(marke(c).name)}"><p>Made personal. Meant forever.</p></div><strong>${titel.toUpperCase()}</strong></div>
    <p class="inv__sender">${esc([s.name, s.street, ort].filter(Boolean).join(' · '))}</p>
    <div class="inv__top">
      <div class="inv__an"><strong>${esc(custName(k))}</strong><br>
        ${k.company && (k.first_name || k.last_name) ? 'z. H. ' + esc([k.first_name, k.last_name].filter(Boolean).join(' ')) + '<br>' : ''}
        ${esc(k.street || '')}<br>${esc([k.zip, k.city].filter(Boolean).join(' '))}<br>${esc(k.country || '')}</div>
      <table class="inv__meta">
        ${zeile(isInv ? 'Rechnungsnummer' : 'Stornorechnung Nr.', c.number)}
        ${zeile('Rechnungsdatum', dmy(c.issue_date))}
        ${zeile('Leistungsdatum', dmy(c.delivery_date))}
        ${zeile('Kunden-UID', k.uid_number)}
      </table>
    </div>
    <div class="inv__balken">${titel} ${esc(c.number)}</div>
    <p class="inv__gruss">Sehr geehrte Damen und Herren,<br>${isInv ? 'vielen Dank für Ihren Auftrag und Ihr Vertrauen.<br>Wir berechnen Ihnen folgende Leistungen:' : 'hiermit stornieren wir folgende Leistungen:'}</p>
    <table class="pos"><thead><tr><th>Pos.</th><th>Beschreibung</th><th class="num">Menge</th><th class="num">Einzelpreis<small>netto</small></th><th class="num">Gesamtpreis<small>netto</small></th></tr></thead>
      <tbody>${c.items.map(it => `<tr><td>${it.pos}</td><td>${esc(it.description)}</td><td class="num">${menge(it)}</td>
        <td class="num">${geld(Number(it.quantity) ? Number(it.line_net) / Number(it.quantity) : 0)}</td><td class="num">${geld(it.line_net)}</td></tr>`).join('')}</tbody></table>
    <div class="inv__sum"><div><span>Gesamtbetrag netto</span><span>${geld(c.net_total)}</span></div>
      ${Object.keys(rates).sort((a, b) => b - a).map(r => `<div><span>Umsatzsteuer ${num(r)} %</span><span>${geld(rates[r])}</span></div>`).join('')}
      <div class="sum"><span>Gesamtbetrag brutto</span><span>${geld(c.gross_total)}</span></div></div>
    <div class="inv__text">
      ${c.tax_note ? `<p>${esc(c.tax_note)}</p>` : ''}
      ${c.notes ? `<p>${esc(c.notes)}</p>` : ''}
      ${isInv ? `<p>${tage > 0 ? `Zahlbar innerhalb von ${tage} Tagen ohne Abzug bis zum ${dmy(c.due_date)}.` : 'Zahlbar sofort ohne Abzug.'}</p>
        ${s.iban ? `<p>Kontoinhaber: ${esc(s.holder || s.name || '')}</p><p class="inv__iban">IBAN: ${esc(s.iban)}${s.bic ? ' · BIC: ' + esc(s.bic) : ''}</p><p class="inv__klein">Verwendungszweck: ${esc(c.number)}</p>` : ''}` : ''}
      ${s.footer ? `<p>${esc(s.footer)}</p>` : ''}
      <p class="inv__ende">Mit freundlichen Grüßen<br>Ihr ${marke(c).team}-Team</p>
    </div>
    <div class="inv__foot">
      <div>${[s.name, s.street, [ort, s.country].filter(Boolean).join(', '), s.web].filter(Boolean).map(esc).join('<br>')}</div>
      <div>${[s.uid && 'UID: ' + s.uid, s.fn && 'Firmenbuchnummer: ' + s.fn, s.court && 'Firmenbuchgericht: ' + s.court, s.seat && 'Sitz: ' + s.seat].filter(Boolean).map(esc).join('<br>')}</div>
    </div>
  </div>`;
}
// ── Vorschau am Bildschirm: gleiche Ansicht wie der Ausdruck ──
// Aus dem Entwurf (auch ungespeichert) die Zahlen so rechnen, wie sie beim Ausstellen entstehen.
function draftAsInvoice() {
  readDraft();
  const c = current, k = customers.find(x => x.id === c.customer_id) || {};
  const items = c.items.filter(it => String(it.description || '').trim()).map((it, i) => {
    const l = calcLine({ ...it, price_is_gross: c.gross });
    return { ...it, pos: i + 1, line_net: l.net, line_tax: l.tax, line_gross: l.gross };
  });
  const s = f => r2(items.reduce((a, it) => a + it[f], 0));
  const ziel = k.terms_days ?? (cfg.terms_days !== undefined && cfg.terms_days !== null && cfg.terms_days !== '' ? Number(cfg.terms_days) : 14);
  const faellig = new Date(today() + 'T12:00:00'); faellig.setDate(faellig.getDate() + (Number(ziel) || 0));
  return { kind: 'invoice', number: 'ENTWURF', issue_date: today(), delivery_date: c.delivery_date || today(), due_date: c.due_date || iso(faellig),
    brand: c.brand, customer_snapshot: k, seller_snapshot: cfg, items, tax_note: c.tax_note, notes: c.notes,
    net_total: s('line_net'), tax_total: s('line_tax'), gross_total: s('line_gross') };
}
function previewInvoice(inv, isDraft) {
  const d = $('#dlg');
  $('#dlg-body').innerHTML = `
    <div class="head" style="margin-bottom:10px"><h2>Vorschau</h2>
      <div class="row">${isDraft || inv.legacy ? '' : '<button type="button" class="btn" data-act="preview-print">Drucken / PDF</button>'}
        <button type="button" class="btn btn--ghost" data-act="dlg-close">Schließen</button></div></div>
    ${isDraft ? `<p class="note">So sieht die Rechnung aus, wenn du sie heute ausstellst. Nummer und Rechnungsdatum werden erst beim Ausstellen vergeben${inv.customer_snapshot.id ? '' : '. Es ist noch kein Kunde gewählt'}${inv.items.length ? '' : '. Es gibt noch keine Position mit Beschreibung'}.</p>` : ''}
    <div class="sheetwrap"><div class="sheet">${invoiceHtml(inv)}</div></div>`;
  d.classList.add('dlg--wide');
  d.addEventListener('close', () => d.classList.remove('dlg--wide'), { once: true });
  d.showModal();
  $('.sheetwrap', d).scrollTop = 0;
}
async function printInvoice() {
  $('#print-area').innerHTML = invoiceHtml(current);
  const logo = $('#print-area img');
  if (logo && !logo.complete) await new Promise(r => { logo.onload = logo.onerror = r; });
  const old = document.title; document.title = current.number;
  window.print(); document.title = old;
}

// ── Rechnung per E-Mail an den Kunden senden (Server-Funktion send-invoice, PDF im Anhang) ──
let mailPdf = null;   // { name, data (base64), hinweis }
function mailDialog() {
  const c = current, k = c.customer_snapshot || {}, isInv = c.kind === 'invoice', m = marke(c);
  const an = String(k.email || (customers.find(x => x.id === c.customer_id) || {}).email || '').trim();
  const betreff = (isInv ? 'Rechnung ' : 'Stornorechnung ') + c.number + ' · ' + m.name;
  const text = ['Guten Tag,', '',
    isInv ? `im Anhang finden Sie unsere Rechnung ${c.number} vom ${dmy(c.issue_date)} über ${eur(c.gross_total)}.`
          : `im Anhang finden Sie die Stornorechnung ${c.number} vom ${dmy(c.issue_date)}.`,
    isInv && c.due_date && Number(c.open_total) > 0 ? `Bitte überweisen Sie den Betrag bis zum ${dmy(c.due_date)}.` : '', '',
    isInv ? 'Vielen Dank für Ihren Auftrag.' : '', isInv ? '' : null, 'Mit freundlichen Grüßen', `Ihr ${m.team}-Team`]
    .filter((z, i, a) => z !== null && (z || a[i - 1])).join('\n');
  mailPdf = null;
  dialog(`<h2>${isInv ? 'Rechnung' : 'Stornorechnung'} ${esc(c.number)} per E-Mail senden</h2>
    <form>
      <label for="m-to">An</label><input id="m-to" name="to" type="email" required maxlength="200" value="${esc(an)}">
      ${an ? '' : '<span class="muted">Bei diesem Kunden ist noch keine E-Mail-Adresse eingetragen.</span>'}
      <label for="m-subject" style="margin-top:10px">Betreff</label><input id="m-subject" name="subject" required maxlength="200" value="${esc(betreff)}">
      <label for="m-text" style="margin-top:10px">Text</label><textarea id="m-text" name="text" rows="9" required maxlength="4000">${esc(text)}</textarea>
      <label class="drop" id="mail-drop" for="mail-file"><strong>PDF der Rechnung hierher ziehen</strong>oder klicken und auswählen
        <input type="file" id="mail-file" accept="application/pdf,.pdf" hidden></label>
      <p class="muted" id="mail-pdf" style="margin-top:6px">Noch kein PDF gewählt. Das PDF bekommst du über „PDF erstellen“ und dann „Als PDF speichern“.</p>
      <label style="font-weight:600;margin-top:10px"><input type="checkbox" name="copy" checked style="width:auto"> Kopie an uns${cfg.email ? ' (' + esc(cfg.email) + ')' : ''}</label>
      <p class="muted">Absender ist ${esc(m.name)}, das Logo steht oben in der Mail. Antworten des Kunden kommen an ${esc(cfg.email || 'unsere Firmenadresse')}.</p>
      <p class="err"></p>
      <div class="row"><button class="btn" id="mail-send">Jetzt senden</button>
        <button type="button" class="btn btn--ghost" data-act="inv-print">PDF erstellen</button>
        <button type="button" class="btn btn--ghost" data-act="dlg-close">Abbrechen</button></div>
    </form>`, async v => {
    if (!mailPdf) throw new Error('Bitte zuerst das PDF der Rechnung hineinziehen.');
    const knopf = $('#mail-send'); knopf.disabled = true; knopf.textContent = 'Wird gesendet …';
    try {
      const r = await db.functions.invoke('send-invoice', { body: { invoice_id: c.id, to: v.to.trim(), subject: v.subject.trim(), text: v.text, copy: !!v.copy, pdf: mailPdf.data } });
      if (r.error) {
        let t = r.error.message;
        try { const j = await r.error.context.json(); t = [j.error, j.detail].filter(Boolean).join(' ') || t; } catch (_) {}
        throw new Error(t);
      }
    } finally { knopf.disabled = false; knopf.textContent = 'Jetzt senden'; }
    toast('Gesendet an ' + v.to.trim() + '.');
    openInvoice(c.id).catch(fail);
  });
}
// PDF für den Anhang übernehmen. Die Nummer im PDF wird mit der geöffneten Rechnung verglichen, damit nicht die falsche Rechnung hinausgeht.
async function mailFile(file) {
  const info = $('#mail-pdf'); if (!file || !info) return;
  const zeig = (t, fehler) => { info.textContent = t; info.className = fehler ? 'err' : 'muted'; };
  mailPdf = null;
  if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') return zeig('Bitte eine PDF-Datei verwenden.', true);
  if (file.size > 6 * 1024 * 1024) return zeig('Das PDF ist zu groß (höchstens 6 MB).', true);
  zeig('PDF wird geprüft …');
  let nummer = '';
  try { nummer = (await window.M2MRechnungLesen(file)).number || ''; } catch (_) {}
  if (nummer && nummer !== current.number) return zeig(`In diesem PDF steht die Nummer ${nummer}. Geöffnet ist ${current.number}. Bitte das richtige PDF wählen.`, true);
  const data = await new Promise((gut, schlecht) => { const r = new FileReader(); r.onload = () => gut(String(r.result).split(',')[1] || ''); r.onerror = () => schlecht(new Error('Die Datei konnte nicht gelesen werden.')); r.readAsDataURL(file); });
  mailPdf = { name: file.name, data };
  zeig(`${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB) wird angehängt.` + (nummer ? ' Nummer stimmt.' : ' Die Nummer im PDF konnte nicht geprüft werden, bitte selbst kurz kontrollieren.'));
}

// ── Frühere Rechnung (PDF) hineinziehen und als Entwurf übernehmen ──
async function importOld(file) {
  if (!file) return;
  if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') throw new Error('Bitte eine PDF-Datei verwenden.');
  toast('Rechnung wird gelesen …');
  const d = await window.M2MRechnungLesen(file);
  await loadCustomers();
  const k = d.customer, gleich = (a, b) => a && b && String(a).replace(/\s/g, '').toLowerCase() === String(b).replace(/\s/g, '').toLowerCase();
  const da = customers.find(c => gleich(c.uid_number, k.uid_number)) || customers.find(c => gleich(c.company, k.company));
  const summe = r2(d.items.reduce((a, it) => a + calcLine(it).gross, 0));
  const fehlt = [!d.number && 'Rechnungsnummer', !d.issue_date && 'Rechnungsdatum', !k.company && !da && 'Kunde', !d.items.length && 'Positionen'].filter(Boolean);
  dialog(`<h2>Frühere Rechnung übernehmen</h2>
    <p class="muted">${esc(file.name)}</p>
    <table><tbody>
      <tr><td>Rechnungsnummer</td><td><strong>${esc(d.number || '—')}</strong></td></tr>
      <tr><td>Rechnungsdatum</td><td>${dmy(d.issue_date)}</td></tr>
      <tr><td>Leistungsdatum</td><td>${dmy(d.delivery_date)}</td></tr>
      <tr><td>Zahlbar bis</td><td>${dmy(d.due_date)}</td></tr>
      <tr><td>Kunde</td><td>${da ? esc(custName(da)) + ' <span class="muted">· schon angelegt</span>' : k.company ? `${esc(k.company)}<br>${esc(k.street || '')}<br>${esc([k.zip, k.city].filter(Boolean).join(' '))}${k.uid_number ? '<br>UID: ' + esc(k.uid_number) : ''}<br><span class="muted">wird neu angelegt</span>` : '—'}</td></tr>
      <tr><td>Positionen</td><td>${d.items.length ? d.items.map(it => `${num(it.quantity)} × ${esc(it.description)} · ${eur(it.unit_price)}`).join('<br>') : '—'}</td></tr>
      <tr><td>Brutto</td><td>${eur(summe)}${d.gross && Math.abs(d.gross - summe) > .009 ? ` <span class="err">auf der Rechnung steht ${eur(d.gross)}</span>` : ''}</td></tr>
    </tbody></table>
    ${fehlt.length ? `<p class="note" style="margin-top:12px">Nicht erkannt: ${fehlt.join(', ')}. Das kannst du im nächsten Schritt von Hand eintragen.</p>` : ''}
    <form>${dlgButtons('Übernehmen')}</form>`, async () => {
    let id = da && da.id;
    if (!id && k.company) {
      id = ok(await db.from('fin_customers').insert({ type: 'firma', company: k.company, first_name: k.first_name || null, last_name: k.last_name || null,
        street: k.street || null, zip: k.zip || null, city: k.city || null, country: k.country || null, uid_number: k.uid_number || null }).select('id').single()).id;
      await loadCustomers();
    }
    current = { id: null, status: 'draft', kind: 'invoice', brand: startMarke, customer_id: id || '', delivery_date: d.delivery_date || d.issue_date || today(), due_date: d.due_date || '',
      tax_note: '', notes: '', items: d.items.length ? d.items : [blankItem()], gross: false, alt: { number: d.number, issue_date: d.issue_date, file: file.name } };
    $$('.side__nav a').forEach(a => a.classList.toggle('active', a.dataset.tab === 'invoices'));
    renderDraft();
  });
}
// Dateien nie versehentlich im Browser öffnen; auf der Ablagefläche übernehmen
['dragover', 'drop'].forEach(n => document.addEventListener(n, e => {
  if (!e.dataTransfer || ![...e.dataTransfer.types].includes('Files')) return;
  e.preventDefault();
  const zone = e.target.closest && e.target.closest('.drop');
  $$('.drop').forEach(z => z.classList.toggle('drop--an', n === 'dragover' && z === zone));
  if (n === 'drop' && zone) (zone.id === 'mail-drop' ? mailFile : importOld)(e.dataTransfer.files[0]).catch(fail);
}));
document.addEventListener('change', e => {
  if (e.target.id === 'old-file' && e.target.files[0]) importOld(e.target.files[0]).catch(fail);
  if (e.target.id === 'mail-file' && e.target.files[0]) mailFile(e.target.files[0]).catch(fail);
});

// ══════════════════════════════════════════════════════════
// DIALOGE
// ══════════════════════════════════════════════════════════
function dialog(html, onSubmit) {
  $('#dlg-body').innerHTML = html;
  const d = $('#dlg'), form = $('form', d);
  if (form) form.addEventListener('submit', async e => {
    e.preventDefault();
    try { await onSubmit(Object.fromEntries(new FormData(form))); d.close(); } catch (err) { $('.err', form).textContent = err.message; }
  });
  d.showModal();
}
const dlgButtons = label => `<p class="err"></p><div class="row"><button class="btn">${label}</button><button type="button" class="btn btn--ghost" data-act="dlg-close">Abbrechen</button></div>`;

function customerDialog(c, then) {
  c = c || { type: 'firma', country: 'Österreich' };
  const f = (k, l, extra = '') => `<div><label for="c-${k}">${l}</label><input id="c-${k}" name="${k}" value="${esc(c[k] ?? '')}" ${extra}></div>`;
  dialog(`<h2>${c.id ? 'Kunde bearbeiten' : 'Neuer Kunde'}</h2><form><div class="grid">
    <div><label for="c-type">Art</label><select id="c-type" name="type"><option value="firma" ${c.type === 'firma' ? 'selected' : ''}>Firma</option><option value="privat" ${c.type === 'privat' ? 'selected' : ''}>Privat</option></select></div>
    ${f('company', 'Firmenname')}${f('first_name', 'Vorname')}${f('last_name', 'Nachname')}
    ${f('email', 'E-Mail', 'type="email"')}${f('phone', 'Telefon')}
    <div class="wide"><label for="c-street">Straße und Hausnummer</label><input id="c-street" name="street" value="${esc(c.street ?? '')}"></div>
    ${f('zip', 'PLZ')}${f('city', 'Ort')}${f('country', 'Land')}
    ${f('uid_number', 'UID-Nummer (Firmen)')}${f('terms_days', 'Zahlungsziel in Tagen', 'type="number" min="0" placeholder="' + (Number(cfg.terms_days) || 14) + '"')}
    <div class="wide"><label for="c-notes">Interne Notiz</label><textarea id="c-notes" name="notes" rows="2">${esc(c.notes ?? '')}</textarea></div>
    </div>${dlgButtons('Speichern')}</form>`, async v => {
    Object.keys(v).forEach(k => { v[k] = v[k].trim() || null; });
    v.terms_days = v.terms_days === null ? null : Number(v.terms_days);
    if (!v.company && !v.last_name) throw new Error('Bitte Firmenname oder Nachname eintragen.');
    let id = c.id;
    if (id) ok(await db.from('fin_customers').update(v).eq('id', id));
    else id = ok(await db.from('fin_customers').insert(v).select('id').single()).id;
    toast('Kunde gespeichert.');
    if (then === 'draft') { readDraft(); await loadCustomers(); current.customer_id = id; renderDraft(); }
    else showTab('customers');
  });
}

function paymentDialog() {
  dialog(`<h2>Zahlung erfassen</h2><form><div class="grid">
    <div><label for="p-date">Datum</label><input id="p-date" type="date" name="paid_on" value="${today()}" required></div>
    <div><label for="p-amount">Betrag (€)</label><input id="p-amount" type="number" step="0.01" name="amount" value="${Number(current.open_total).toFixed(2)}" required></div>
    <div><label for="p-method">Art</label><select id="p-method" name="method">${Object.entries(METHODS).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></div>
    <div><label for="p-ref">Referenz (optional)</label><input id="p-ref" name="reference"></div>
    </div><p class="muted">Rückzahlungen mit Minus-Betrag eintragen.</p>${dlgButtons('Zahlung buchen')}</form>`, async v => {
    const amount = Number(v.amount);
    if (!amount) throw new Error('Bitte einen Betrag eintragen.');
    ok(await db.from('fin_payments').insert({ invoice_id: current.id, paid_on: v.paid_on, amount, method: v.method, reference: v.reference.trim() || null }));
    toast('Zahlung gebucht.'); openInvoice(current.id);
  });
}

function legacyDialog() {
  dialog(`<h2>Frühere Rechnung eintragen</h2>
    <p class="note">Nur für Rechnungen, die du schon außerhalb dieses Programms ausgestellt hast. Trage Nummer und Datum genau so ein, wie sie auf der Rechnung stehen. Danach kann der Eintrag nicht mehr geändert werden, und neue Rechnungen zählen hinter der höchsten Nummer weiter.</p>
    <form><div class="grid">
    <div><label for="l-num">Rechnungsnummer</label><input id="l-num" name="number" placeholder="${esc(numberExample(1))}" value="${esc(current.alt && current.alt.number || '')}" maxlength="40" required></div>
    <div><label for="l-date">Rechnungsdatum</label><input id="l-date" type="date" name="issue_date" value="${esc(current.alt && current.alt.issue_date || '')}" max="${today()}" required></div>
    </div>${dlgButtons('Eintragen')}</form>`, async v => {
    const inv = ok(await db.rpc('fin_record_legacy_invoice', { p_id: current.id, p_number: v.number.trim(), p_issue_date: v.issue_date }));
    toast('Rechnung ' + inv.number + ' eingetragen.'); openInvoice(inv.id);
  });
}

function cancelDialog() {
  dialog(`<h2>Rechnung ${esc(current.number)} stornieren</h2>
    <p class="note">Das kann nicht rückgängig gemacht werden. Es entsteht eine Stornorechnung mit eigener Nummer über ${eur(-current.gross_total)}.</p>
    <form><label for="s-reason">Grund (steht auf der Stornorechnung)</label><input id="s-reason" name="reason" required>
    ${dlgButtons('Jetzt stornieren')}</form>`, async v => {
    const st = ok(await db.rpc('fin_cancel_invoice', { p_id: current.id, p_reason: v.reason }));
    toast('Storniert. Stornorechnung ' + st.number + ' erstellt.'); openInvoice(st.id);
  });
}

// Rechnung aus einer Shop-Bestellung vorbereiten (Preise im Shop sind brutto)
async function orderDialog() {
  const [orders, used] = await Promise.all([
    db.from('orders').select('id, created_at, first_name, last_name, email, total, status').order('created_at', { ascending: false }).limit(60).then(ok),
    db.from('fin_invoices').select('order_id').not('order_id', 'is', null).in('status', ['draft', 'issued']).eq('kind', 'invoice').then(ok),
  ]);
  const taken = new Set(used.map(u => u.order_id));
  const free = orders.filter(o => !taken.has(o.id) && o.status !== 'cancelled');
  dialog(`<h2>Rechnung aus Shop-Bestellung</h2>
    ${free.length ? `<div class="tablewrap"><table><thead><tr><th>Datum</th><th>Kunde</th><th class="num">Gesamt</th><th>Status</th></tr></thead><tbody>
      ${free.map(o => `<tr class="click" data-act="order-pick" data-id="${o.id}"><td>${dmy(o.created_at)}</td><td>${esc(o.first_name || '')} ${esc(o.last_name || '')}<br><span class="muted">${esc(o.email || '')}</span></td>
        <td class="num">${eur(o.total)}</td><td>${esc(o.status)}</td></tr>`).join('')}</tbody></table></div>`
      : '<p class="muted">Keine Bestellung ohne Rechnung gefunden.</p>'}
    <div class="row" style="margin-top:14px"><button type="button" class="btn btn--ghost" data-act="dlg-close">Schließen</button></div>`);
}
async function draftFromOrder(orderId) {
  const o = ok(await db.from('orders').select('*, order_items(*)').eq('id', orderId).single());
  await loadCustomers();
  let cust = customers.find(k => k.email && o.email && k.email.toLowerCase() === o.email.toLowerCase());
  if (!cust) cust = ok(await db.from('fin_customers').insert({ type: 'privat', first_name: o.first_name, last_name: o.last_name, email: o.email,
    street: o.address, zip: o.zip, city: o.city, country: o.country || 'Österreich', user_id: o.user_id || null }).select('*').single());
  const items = (o.order_items || []).map(it => ({ description: it.name, quantity: it.quantity, unit: 'Stk.', unit_price: Number(it.price), tax_rate: 20 }));
  if (Number(o.shipping) > 0) items.push({ description: 'Versand', quantity: 1, unit: '', unit_price: Number(o.shipping), tax_rate: 20 });
  if (Number(o.discount_amount) > 0) items.push({ description: 'Rabatt' + (o.discount_code ? ' (' + o.discount_code + ')' : ''), quantity: 1, unit: '', unit_price: -Number(o.discount_amount), tax_rate: 20 });
  await loadCustomers();
  current = { id: null, status: 'draft', kind: 'invoice', brand: 'tinkertraum', customer_id: cust.id, order_id: o.id, delivery_date: String(o.created_at).slice(0, 10),
    due_date: '', tax_note: '', notes: 'Shop-Bestellung ' + (o.order_number || '#' + String(o.id).slice(0, 8).toUpperCase()), items, gross: true };
  $('#dlg').close();
  $$('.side__nav a').forEach(a => a.classList.toggle('active', a.dataset.tab === 'invoices'));
  renderDraft();
  toast('Entwurf vorbereitet. Bitte prüfen und dann ausstellen.');
}

// ══════════════════════════════════════════════════════════
// KUNDEN
// ══════════════════════════════════════════════════════════
VIEWS.customers = async () => {
  const [list, inv] = await Promise.all([loadCustomers(), loadInvoices()]);
  const open = {}, total = {};
  inv.filter(i => i.kind === 'invoice' && i.status === 'issued').forEach(i => {
    open[i.customer_id] = (open[i.customer_id] || 0) + Number(i.open_total);
    total[i.customer_id] = (total[i.customer_id] || 0) + Number(i.gross_total);
  });
  $('#view').innerHTML = `
    <div class="head"><h1>Kunden</h1><button class="btn" data-act="cust-new">Neuer Kunde</button></div>
    <div class="card">${list.length ? `<div class="tablewrap"><table>
      <thead><tr><th>Name</th><th>Art</th><th>Ort</th><th>UID</th><th class="num">Umsatz brutto</th><th class="num">Offen</th><th></th></tr></thead>
      <tbody>${list.map(c => `<tr><td><strong>${esc(custName(c))}</strong><br><span class="muted">${esc(c.email || '')}</span></td>
        <td>${c.type === 'firma' ? 'Firma' : 'Privat'}</td><td>${esc([c.zip, c.city].filter(Boolean).join(' '))}</td><td>${esc(c.uid_number || '')}</td>
        <td class="num">${eur(total[c.id] || 0)}</td><td class="num">${eur(open[c.id] || 0)}</td>
        <td class="num" style="white-space:nowrap"><button class="btn btn--ghost btn--sm" data-act="cust-edit" data-id="${c.id}">Bearbeiten</button>
          <button class="btn btn--danger btn--sm" data-act="cust-del" data-id="${c.id}">Löschen</button></td></tr>`).join('')}</tbody></table></div>`
      : '<p class="muted">Noch keine Kunden angelegt.</p>'}</div>`;
};

// Kunde löschen: nur möglich, solange keine Rechnung an ihm hängt.
// Ausgestellte Rechnungen müssen aufbewahrt werden, deshalb bleibt ihr Kunde bestehen.
async function deleteCustomer(id) {
  const c = customers.find(k => k.id === id); if (!c) return;
  const inv = ok(await db.from('fin_invoices').select('id, status').eq('customer_id', id));
  const fest = inv.filter(i => i.status !== 'draft').length, entw = inv.length - fest;
  if (fest) return alert(custName(c) + ' kann nicht gelöscht werden.\n\nZu diesem Kunden gibt es ' + fest + ' ausgestellte Rechnung(en). Die müssen aufbewahrt werden und brauchen ihren Kunden.');
  if (entw) return alert(custName(c) + ' hat noch ' + entw + ' Rechnungs-Entwurf/Entwürfe.\n\nBitte zuerst den Entwurf löschen (Rechnungen → Entwürfe), dann den Kunden.');
  if (!confirm('Kunde „' + custName(c) + '“ endgültig löschen?\n\nDas kann nicht rückgängig gemacht werden.')) return;
  const weg = ok(await db.from('fin_customers').delete().eq('id', id).select('id'));
  if (!weg.length) throw new Error('Der Kunde konnte nicht gelöscht werden.');
  toast('Kunde gelöscht.'); return showTab('customers');
}

// ══════════════════════════════════════════════════════════
// KONTOABGLEICH — Kontoauszug aus George hochladen
// ══════════════════════════════════════════════════════════
let bankRows = [];
VIEWS.bank = async () => {
  $('#view').innerHTML = `
    <div class="head"><div><h1>Kontoabgleich</h1><p class="muted">Kontoauszug aus George hochladen, Zahlungen werden den Rechnungen zugeordnet.</p></div></div>
    <div class="card">
      <p>In George: Konto öffnen → Umsätze → <strong>Exportieren</strong> → Format <strong>CSV</strong> (oder JSON) wählen und die Datei hier auswählen.</p>
      <input type="file" id="bank-file" accept=".csv,.json,.txt">
      <p class="muted" style="margin-top:8px">Die Datei wird nur in deinem Browser gelesen. Gespeichert werden ausschließlich Eingänge, die du einer Rechnung zuordnest.</p>
    </div>
    <div id="bank-result"></div>`;
  $('#bank-file').addEventListener('change', e => e.target.files[0] && importBank(e.target.files[0]).catch(fail));
};

async function readText(file) {
  const b = new Uint8Array(await file.arrayBuffer());
  let enc = 'utf-8';
  if (b[0] === 0xFF && b[1] === 0xFE) enc = 'utf-16le';
  else if (b[0] === 0xFE && b[1] === 0xFF) enc = 'utf-16be';
  else if (b.length > 3 && b[1] === 0 && b[3] === 0) enc = 'utf-16le';
  return new TextDecoder(enc).decode(b).replace(/^﻿/, '');
}
function parseCsv(text) {
  const first = text.split(/\r?\n/, 1)[0];
  const delim = [';', '\t', ','].map(d => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === delim) { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (ch !== '\r') cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim()));
}
function parseAmount(s) {
  s = String(s).replace(/[^\d,.\-+]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  return Number(s);
}
function parseDate(s) {
  s = String(s || '').trim();
  let m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/); if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[0] : null;
}
function parseBank(text) {
  const t = text.trim();
  if (t[0] === '[' || t[0] === '{') {
    let j = JSON.parse(t); if (!Array.isArray(j)) j = j.transactions || j.collection || j.data || [];
    return j.map(o => ({
      date: parseDate(o.booking || o.bookingDate || o.valuation || o.date),
      amount: typeof o.amount === 'object' && o.amount ? Number(o.amount.value) / Math.pow(10, Number(o.amount.precision) || 0) : parseAmount(o.amount),
      name: o.partnerName || o.partner?.name || '',
      iban: o.partnerAccount?.iban || o.partnerIban || '',
      ref: [o.reference, o.referenceNumber, o.title, o.subtitle, o.note, o.receiverReference, o.senderReference].filter(Boolean).join(' '),
    }));
  }
  const rows = parseCsv(text), head = rows.shift().map(h => h.trim().toLowerCase());
  const col = re => head.findIndex(h => re.test(h));
  const cDate = col(/buchungsdatum|buchungstag|booking|^datum|valuta/), cAmt = col(/^betrag|amount/);
  const cName = col(/partnername|partner name|auftraggeber|empfänger|^name/), cIban = col(/iban/);
  const cRef = head.map((h, i) => /referenz|verwendungszweck|buchungs-?info|buchungstext|reference|^text|notiz/.test(h) ? i : -1).filter(i => i >= 0);
  if (cDate < 0 || cAmt < 0) throw new Error('Die Spalten „Buchungsdatum“ und „Betrag“ wurden in der Datei nicht gefunden.');
  return rows.map(r => ({ date: parseDate(r[cDate]), amount: parseAmount(r[cAmt]), name: cName >= 0 ? r[cName] : '', iban: cIban >= 0 ? r[cIban] : '',
    ref: cRef.map(i => r[i]).filter(Boolean).join(' ') }));
}
async function sha(s) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
}
const flat = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

async function importBank(file) {
  const all = parseBank(await readText(file)).filter(t => t.date && t.amount > 0);
  for (const t of all) t.hash = await sha([t.date, t.amount.toFixed(2), t.iban, t.ref].join('|'));
  const open = (await loadInvoices()).filter(i => i.status === 'issued' && i.kind === 'invoice' && Number(i.open_total) > 0.004);
  const known = all.length ? new Set(ok(await db.from('fin_bank_tx').select('hash').in('hash', all.map(t => t.hash))).map(x => x.hash)) : new Set();

  bankRows = all.map(t => {
    const text = flat(t.ref);
    const byNum = open.filter(i => text.includes(flat(i.number)));
    const byAmt = open.filter(i => Math.abs(Number(i.open_total) - t.amount) < 0.005);
    let inv = null, why = '', sure = false;
    if (byNum.length === 1) { inv = byNum[0]; sure = Math.abs(Number(inv.open_total) - t.amount) < 0.005; why = sure ? 'Nummer und Betrag passen' : 'Nummer passt, Betrag weicht ab'; }
    else if (byAmt.length === 1) { inv = byAmt[0]; why = 'Nur der Betrag passt'; }
    return { ...t, invoice_id: inv?.id || '', why, checked: sure, done: known.has(t.hash) };
  });

  const opts = sel => `<option value="">— nicht zuordnen —</option>` + open.map(i =>
    `<option value="${i.id}" ${i.id === sel ? 'selected' : ''}>${esc(i.number)} · ${esc(custName(i.customer_snapshot))} · offen ${eur(i.open_total)}</option>`).join('');
  $('#bank-result').innerHTML = `<div class="card"><h2>${bankRows.length} Eingänge in der Datei</h2>
    ${bankRows.length ? `<div class="tablewrap"><table>
      <thead><tr><th></th><th>Datum</th><th>Von</th><th>Verwendungszweck</th><th class="num">Betrag</th><th>Rechnung</th></tr></thead>
      <tbody>${bankRows.map((t, i) => `<tr>
        <td>${t.done ? '' : `<input type="checkbox" data-bank="${i}" ${t.checked ? 'checked' : ''} aria-label="Übernehmen">`}</td>
        <td>${dmy(t.date)}</td><td>${esc(t.name)}</td><td style="max-width:260px">${esc(t.ref)}</td><td class="num">${eur(t.amount)}</td>
        <td>${t.done ? '<span class="badge badge--grey">schon gebucht</span>' : `<select data-bank-inv="${i}">${opts(t.invoice_id)}</select><span class="muted">${esc(t.why)}</span>`}</td></tr>`).join('')}</tbody></table></div>
      <div class="row" style="margin-top:14px"><button class="btn" data-act="bank-book">Angehakte Zahlungen buchen</button></div>`
      : '<p class="muted">Keine Zahlungseingänge gefunden.</p>'}</div>`;
}
async function bookBank() {
  const picks = bankRows.map((t, i) => ({ t, on: $(`[data-bank="${i}"]`)?.checked, inv: $(`[data-bank-inv="${i}"]`)?.value })).filter(p => p.on && p.inv);
  if (!picks.length) return toast('Nichts angehakt oder keine Rechnung gewählt.');
  for (const { t, inv } of picks) {
    const tx = ok(await db.from('fin_bank_tx').insert({ hash: t.hash, booking_date: t.date, amount: t.amount, partner_name: t.name || null,
      partner_iban: t.iban || null, reference: t.ref || null }).select('id').single());
    ok(await db.from('fin_payments').insert({ invoice_id: inv, paid_on: t.date, amount: t.amount, method: 'ueberweisung', reference: (t.ref || '').slice(0, 200) || null, bank_tx_id: tx.id }));
  }
  toast(picks.length + ' Zahlung(en) gebucht.');
  showTab('overview');
}

// ══════════════════════════════════════════════════════════
// EXPORT für die Steuerberatung
// ══════════════════════════════════════════════════════════
async function exportCsv() {
  const inv = (await loadInvoices()).filter(i => i.status !== 'draft').sort((a, b) => (a.number || '').localeCompare(b.number || ''));
  const n = v => String(Number(v).toFixed(2)).replace('.', ',');
  const rows = [['Nummer', 'Art', 'Rechnungsdatum', 'Leistungsdatum', 'Fällig', 'Kunde', 'UID Kunde', 'Land', 'Netto', 'USt', 'Brutto', 'Bezahlt', 'Offen', 'Status', 'Storno zu / durch']]
    .concat(inv.map(i => { const k = i.customer_snapshot || {}; const ref = inv.find(x => x.id === (i.cancels_id || i.cancelled_by_id));
      return [i.number, i.kind === 'storno' ? 'Storno' : 'Rechnung', i.issue_date, i.delivery_date, i.due_date || '', custName(k), k.uid_number || '', k.country || '',
        n(i.net_total), n(i.tax_total), n(i.gross_total), n(i.paid_total), n(i.open_total), payState(i)[0], ref?.number || '']; }));
  const csv = '﻿' + rows.map(r => r.map(c => '"' + String(c ?? '').replace(/"/g, '""') + '"').join(';')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = 'rechnungen-' + today() + '.csv'; a.click(); URL.revokeObjectURL(a.href);
}

// ══════════════════════════════════════════════════════════
// PROTOKOLL
// ══════════════════════════════════════════════════════════
VIEWS.audit = async () => {
  const rows = ok(await db.from('fin_audit').select('*').order('id', { ascending: false }).limit(200));
  const what = r => { const x = r.new_row || r.old_row || {};
    if (r.action === 'MAIL') return (x.number || '') + ' an ' + (x.to || '');
    if (r.table_name === 'fin_invoices') return x.number || 'Entwurf';
    if (r.table_name === 'fin_customers') return custName(x);
    if (r.table_name === 'fin_payments') return eur(x.amount);
    if (r.table_name === 'fin_invoice_items') return x.description || '';
    return ''; };
  $('#view').innerHTML = `<div class="head"><div><h1>Protokoll</h1><p class="muted">Die letzten 200 Änderungen. Das Protokoll kann niemand ändern oder löschen.</p></div></div>
    <div class="card">${rows.length ? `<div class="tablewrap"><table><thead><tr><th>Wann</th><th>Wer</th><th>Was</th><th>Aktion</th><th>Details</th></tr></thead>
      <tbody>${rows.map(r => `<tr><td style="white-space:nowrap">${new Date(r.at).toLocaleString('de-AT')}</td><td>${esc(r.user_email || 'System')}</td>
        <td>${esc(TABLES[r.table_name] || r.table_name)}</td><td>${esc(ACTIONS[r.action] || r.action)}</td><td>${esc(what(r))}</td></tr>`).join('')}</tbody></table></div>`
      : '<p class="muted">Noch keine Einträge.</p>'}</div>`;
};

// ══════════════════════════════════════════════════════════
// EINSTELLUNGEN
// ══════════════════════════════════════════════════════════
VIEWS.settings = async () => {
  const f = (k, l, extra = '') => `<div><label for="s-${k}">${l}</label><input id="s-${k}" name="${k}" value="${esc(cfg[k] ?? '')}" ${extra}></div>`;
  $('#view').innerHTML = `<div class="head"><div><h1>Einstellungen</h1><p class="muted">Diese Angaben stehen auf jeder neuen Rechnung. Bereits ausgestellte Rechnungen ändern sich nicht.</p></div></div>
    <form id="settings-form">
      <div class="card"><h2>Firmendaten</h2><div class="grid">
        ${f('name', 'Firmenname')}${f('street', 'Straße')}${f('zip', 'PLZ')}${f('city', 'Ort')}${f('country', 'Land')}
        ${f('uid', 'UID-Nummer')}${f('fn', 'Firmenbuchnummer')}${f('court', 'Firmenbuchgericht')}${f('seat', 'Sitz der Firma')}${f('email', 'E-Mail')}${f('phone', 'Telefon')}${f('web', 'Website')}</div></div>
      <div class="card"><h2>Bankverbindung auf der Rechnung</h2><div class="grid">${f('holder', 'Kontoinhaber')}${f('bank', 'Bank')}${f('iban', 'IBAN')}${f('bic', 'BIC')}</div></div>
      <div class="card"><h2>Rechnungen</h2><div class="grid">
        ${f('prefix', 'Vorsilbe der Rechnungsnummer')}
        <div><label for="s-with_year">Jahr in der Nummer</label><select id="s-with_year" name="with_year"><option value="1" ${cfg.with_year === false ? '' : 'selected'}>Ja, z. B. RE-2026-0001 (zählt jedes Jahr neu)</option><option value="0" ${cfg.with_year === false ? 'selected' : ''}>Nein, durchgehend zählen</option></select></div>
        <div><label for="s-digits">Stellen der laufenden Nummer</label><input id="s-digits" name="digits" type="number" min="1" max="8" value="${Number(cfg.digits) || 4}"></div>
        ${f('start_seq', 'Erste Nummer', 'type="number" min="1"')}${f('terms_days', 'Zahlungsziel in Tagen', 'type="number" min="0"')}
        <div class="wide"><label for="s-footer">Schlusstext</label><input id="s-footer" name="footer" value="${esc(cfg.footer ?? '')}"></div></div>
        <p class="muted" style="margin-top:10px">So sehen die Nummern aus: ${esc(numberExample(1))}, ${esc(numberExample(2))} … Die „Erste Nummer“ gilt nur, solange noch keine Rechnung ausgestellt oder als frühere Rechnung eingetragen wurde. Danach zählt das Programm von selbst weiter.</p></div>
      <div class="row"><button class="btn">Speichern</button></div>
    </form>`;
  $('#settings-form').addEventListener('submit', async e => {
    e.preventDefault();
    try {
      const v = Object.fromEntries(new FormData(e.target)); Object.keys(v).forEach(k => { v[k] = v[k].trim(); });
      v.start_seq = Math.max(1, Number(v.start_seq) || 1); v.with_year = v.with_year !== '0'; v.digits = Math.min(8, Math.max(1, Number(v.digits) || 4)); v.terms_days = Math.max(0, Number(v.terms_days) || 0);
      ok(await db.from('fin_settings').update({ value: v, updated_at: new Date().toISOString() }).eq('id', 1));
      cfg = v; toast('Gespeichert.'); showTab('settings');
    } catch (err) { fail(err); }
  });
};

// ══════════════════════════════════════════════════════════
// SICHERHEIT — Authenticator-Geräte
// ══════════════════════════════════════════════════════════
VIEWS.security = async () => {
  const list = ((await db.auth.mfa.listFactors()).data?.totp || []).filter(f => f.status === 'verified');
  $('#view').innerHTML = `<div class="head"><div><h1>Sicherheit</h1><p class="muted">Angemeldet als ${esc(me.email)}</p></div></div>
    <div class="card"><h2>Authenticator-Geräte</h2>
      <p class="note">Richte am besten ein <strong>zweites Gerät</strong> ein (z. B. ein zweites Handy oder einen Passwort-Manager). Geht das einzige Gerät verloren, kommst du nicht mehr in den Finanzbereich.</p>
      <table><thead><tr><th>Name</th><th>Eingerichtet</th><th></th></tr></thead><tbody>${list.map(f => `<tr><td>${esc(f.friendly_name || 'Authenticator')}</td><td>${dmy(f.created_at)}</td>
        <td class="num">${list.length > 1 ? `<button class="btn btn--danger btn--sm" data-act="mfa-del" data-id="${f.id}">Entfernen</button>` : '<span class="muted">einziges Gerät</span>'}</td></tr>`).join('')}</tbody></table>
      <div class="row" style="margin-top:14px"><button class="btn btn--ghost" data-act="mfa-add">Weiteres Gerät hinzufügen</button></div></div>
    <div class="card"><h2>So ist dieser Bereich geschützt</h2><ul>
      <li>Zugang nur für eingetragene Admins mit Passwort <strong>und</strong> Code vom Handy. Das prüft die Datenbank bei jedem einzelnen Zugriff.</li>
      <li>Ausgestellte Rechnungen können nicht geändert oder gelöscht werden, nur storniert.</li>
      <li>Jede Änderung steht im Protokoll.</li>
      <li>Nach 15 Minuten ohne Eingabe wirst du automatisch abgemeldet.</li></ul></div>`;
};
async function addFactor() {
  const all = (await db.auth.mfa.listFactors()).data?.all || [];
  for (const f of all.filter(f => f.status !== 'verified')) await db.auth.mfa.unenroll({ factorId: f.id });
  const en = ok(await db.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Gerät ' + new Date().toLocaleString('de-AT') }));
  dialog(`<h2>Weiteres Gerät hinzufügen</h2><p class="muted">QR-Code mit der Authenticator-App auf dem neuen Gerät scannen.</p>
    <img alt="QR-Code" src="${esc(en.totp.qr_code)}" style="display:block;width:190px;height:190px;margin:8px auto">
    <form><label for="m-code">Code aus der App</label><input id="m-code" name="code" inputmode="numeric" maxlength="6" required>${dlgButtons('Hinzufügen')}</form>`, async v => {
    const res = await db.auth.mfa.challengeAndVerify({ factorId: en.id, code: v.code.trim() });
    if (res.error) throw new Error('Der Code stimmt nicht.');
    toast('Gerät hinzugefügt.'); showTab('security');
  });
}

// ══════════════════════════════════════════════════════════
// KLICKS UND EINGABEN (zentral, damit keine Skripte im HTML nötig sind)
// ══════════════════════════════════════════════════════════
const ACT = {
  tab: el => showTab(el.dataset.tab),
  logout,
  'dlg-close': () => $('#dlg').close(),
  'inv-new': () => openInvoice(null),
  'inv-open': el => openInvoice(el.dataset.id),
  'inv-filter': el => { invFilter = el.dataset.f; return showTab('invoices'); },
  'inv-from-order': orderDialog,
  'order-pick': el => draftFromOrder(el.dataset.id),
  'inv-print': printInvoice,
  'inv-mail': mailDialog,
  'inv-cancel': cancelDialog,
  export: exportCsv,
  'item-add': () => { current.items.push(blankItem()); renderItems(); },
  'item-del': el => { current.items.splice(Number(el.dataset.i), 1); if (!current.items.length) current.items.push(blankItem()); renderItems(); },
  'draft-save': async () => { const id = await saveDraft(); toast('Entwurf gespeichert.'); return openInvoice(id); },
  'draft-issue': async () => {
    const id = await saveDraft();
    if (!confirm('Rechnung jetzt ausstellen?\n\nSie bekommt eine fortlaufende Nummer und kann danach nicht mehr geändert werden.')) return openInvoice(id);
    const inv = ok(await db.rpc('fin_issue_invoice', { p_id: id }));
    toast('Rechnung ' + inv.number + ' ausgestellt.'); return openInvoice(id);
  },
  'draft-legacy': async () => { current.id = await saveDraft(); legacyDialog(); },
  'draft-delete': async () => {
    if (!confirm('Diesen Entwurf wirklich löschen?')) return;
    ok(await db.from('fin_invoices').delete().eq('id', current.id)); toast('Entwurf gelöscht.'); return showTab('invoices');
  },
  'pay-new': paymentDialog,
  'pay-del': async el => {
    if (!confirm('Diese Zahlung entfernen? Das wird im Protokoll festgehalten.')) return;
    ok(await db.from('fin_payments').delete().eq('id', el.dataset.id)); return openInvoice(current.id);
  },
  'cust-new': el => customerDialog(null, el.dataset.then),
  'cust-edit': el => customerDialog(customers.find(c => c.id === el.dataset.id)),
  'cust-del': el => deleteCustomer(el.dataset.id),
  'draft-preview': () => previewInvoice(draftAsInvoice(), true),
  'inv-preview': () => previewInvoice(current, false),
  'preview-print': async () => { $('#dlg').close(); await printInvoice(); },
  'bank-book': bookBank,
  'mfa-add': addFactor,
  'mfa-del': async el => {
    if (!confirm('Dieses Gerät entfernen?')) return;
    const res = await db.auth.mfa.unenroll({ factorId: el.dataset.id });
    if (res.error) throw new Error(res.error.message);
    return showTab('security');
  },
};
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]');
  if (!el || !ACT[el.dataset.act]) return;
  e.preventDefault();
  try { await ACT[el.dataset.act](el); }
  catch (err) { const box = $('#draft-err'); if (box && el.dataset.act.startsWith('draft-')) box.textContent = err.message; else fail(err); }
});
// Eingaben in den Positionen direkt übernehmen
document.addEventListener('input', e => {
  const tr = e.target.closest('#items tr');
  if (tr && e.target.dataset.k) { current.items[Number(tr.dataset.i)][e.target.dataset.k] = e.target.value; renderTotals(); }
  if (e.target.id === 'f-gross') { current.gross = e.target.checked; renderTotals(); }
});

gate().catch(e => gateBody(`<p class="err">${esc(e.message)}</p>`));
