// ============================================================
// Tinkertraum — Newsletter-Popup mit 10%-Willkommensgutschein
// Auf gewünschten Seiten einbinden:  <script src="/js/newsletter-popup.js"></script>
// Voraussetzung: /js/supabase.js (db) ist vorher geladen.
// Der Code WILLKOMMEN10 muss im Admin unter Rabattcodes angelegt sein.
// ============================================================
(function () {
  const WELCOME_PCT  = 10;
  const DONE_KEY     = 'nl_popup_done';   // gesetzt nach Schließen/Erfolg
  const DELAY_MS     = 60000;             // 1 Minute — gezählt ab dem ersten Seitenaufruf der Sitzung
  const START_KEY    = 'nl_popup_start';  // sessionStorage: Zeitpunkt des Besuchsbeginns

  // Nicht im Kauf-/Konto-Bereich stören
  const BLOCKED = ['/checkout', '/cart', '/account', '/login', '/register', '/order-success', '/thanks_for_your_order', '/admin', '/newsletter'];
  const path = location.pathname.toLowerCase();
  if (BLOCKED.some(p => path.includes(p))) return;

  // Schon erledigt? (dauerhaft nicht mehr zeigen)
  try { if (localStorage.getItem(DONE_KEY)) return; } catch (e) {}

  function markDone() { try { localStorage.setItem(DONE_KEY, '1'); } catch (e) {} }

  // ── Styles ────────────────────────────────────────────────
  const css = `
  .nlp-overlay { position: fixed; inset: 0; z-index: 9999; display: flex; align-items: center; justify-content: center;
    padding: 20px; background: rgba(28,28,28,0.55); opacity: 0; transition: opacity .35s ease, visibility .35s;
    visibility: hidden; pointer-events: none; }   /* bis zum Öffnen: unsichtbar UND nicht klickbar */
  .nlp-overlay.nlp-show { opacity: 1; visibility: visible; pointer-events: auto; }
  .nlp-card { position: relative; width: 100%; max-width: 430px; background: var(--color-surface, #FBF9F6);
    border-radius: var(--radius-lg, 16px); box-shadow: 0 24px 70px rgba(28,28,28,.28); padding: 40px 34px 30px;
    text-align: center; transform: translateY(14px) scale(.98); transition: transform .35s ease; overflow: hidden; }
  .nlp-overlay.nlp-show .nlp-card { transform: none; }
  .nlp-card::before { content: ""; position: absolute; top: 0; left: 0; right: 0; height: 6px;
    background: var(--color-primary, #CB6843); }
  .nlp-close { position: absolute; top: 12px; right: 14px; width: 32px; height: 32px; border: none; cursor: pointer;
    background: transparent; color: var(--color-muted, #8a8580); font-size: 22px; line-height: 1; border-radius: 50%; }
  .nlp-close:hover { background: rgba(0,0,0,.05); color: var(--color-text, #1c1c1c); }
  .nlp-eyebrow { font-size: .72rem; font-weight: 700; letter-spacing: .18em; text-transform: uppercase;
    color: var(--color-primary, #CB6843); margin-bottom: 10px; }
  .nlp-title { font-family: var(--font-head, 'Fraunces', Georgia, serif); font-size: 1.9rem; line-height: 1.1;
    color: var(--color-text, #1c1c1c); margin: 0 0 12px; }
  .nlp-title b { color: var(--color-primary, #CB6843); }
  .nlp-text { font-size: .95rem; line-height: 1.6; color: var(--color-muted, #6b665f); margin: 0 auto 22px; max-width: 320px; }
  .nlp-form { display: flex; flex-direction: column; gap: 10px; }
  .nlp-input { width: 100%; padding: 13px 14px; font-size: 1rem; border: 1.5px solid var(--color-border, #E6DFD5);
    border-radius: var(--radius, 8px); background: var(--color-bg, #fff); color: var(--color-text, #1c1c1c); box-sizing: border-box; }
  .nlp-input:focus { outline: none; border-color: var(--color-primary, #CB6843); }
  .nlp-btn { width: 100%; padding: 13px 16px; font-size: 1rem; font-weight: 700; cursor: pointer; border: none;
    border-radius: var(--radius, 8px); background: var(--color-primary, #CB6843); color: #fff; transition: filter .2s ease; }
  .nlp-btn:hover { filter: brightness(1.06); }
  .nlp-btn:disabled { opacity: .6; cursor: default; }
  .nlp-msg { font-size: .82rem; min-height: 1.1em; margin-top: 4px; }
  .nlp-decline { margin-top: 10px; padding: 6px 8px; background: none; border: none; cursor: pointer; font-size: .8rem;
    color: var(--color-muted, #8a8580); text-decoration: underline; }
  .nlp-decline:hover { color: var(--color-text, #1c1c1c); }
  .nlp-fine { font-size: .72rem; color: var(--color-muted, #8a8580); margin-top: 16px; }
  .nlp-codebox { display: flex; align-items: center; justify-content: space-between; gap: 10px;
    border: 1.5px dashed var(--color-primary, #CB6843); border-radius: var(--radius, 8px);
    padding: 12px 14px; margin: 6px 0 4px; background: rgba(203,104,67,.06); }
  .nlp-code { font-family: var(--font-head, serif); font-size: 1.35rem; font-weight: 700; letter-spacing: .08em;
    color: var(--color-primary, #CB6843); }
  .nlp-copy { border: none; cursor: pointer; background: var(--color-primary, #CB6843); color: #fff;
    padding: 8px 12px; border-radius: 6px; font-size: .8rem; font-weight: 700; white-space: nowrap; }
  @media (prefers-reduced-motion: reduce) {
    .nlp-overlay, .nlp-card { transition: none; } .nlp-card { transform: none; }
  }`;

  // ── DOM aufbauen ──────────────────────────────────────────
  function build() {
    const style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);

    const overlay = document.createElement('div');
    overlay.className = 'nlp-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Newsletter-Anmeldung mit 10% Gutschein');
    overlay.innerHTML = `
      <div class="nlp-card">
        <button class="nlp-close" aria-label="Schließen">&times;</button>
        <div class="nlp-body">
          <div class="nlp-eyebrow">Willkommensgeschenk</div>
          <h2 class="nlp-title"><b>10%</b> auf deine<br>erste Bestellung</h2>
          <p class="nlp-text">Melde dich für unseren Newsletter an und erhalte deinen Gutscheincode – dazu Neuheiten und kleine Aufmerksamkeiten.</p>
          <form class="nlp-form" novalidate>
            <input class="nlp-input" type="email" placeholder="deine@email.com" aria-label="E-Mail-Adresse" required>
            <button class="nlp-btn" type="submit">Code sichern</button>
            <div class="nlp-msg" aria-live="polite"></div>
          </form>
          <button class="nlp-decline" type="button">Nein danke</button>
          <div class="nlp-fine">Du bekommst eine E-Mail zur Bestätigung. Abmeldung jederzeit möglich. Mehr in der <a href="/datenschutz.html#newsletter" style="color:inherit">Datenschutzerklärung</a>.</div>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    return overlay;
  }

  const overlay = build();
  const card    = overlay.querySelector('.nlp-card');
  const body    = overlay.querySelector('.nlp-body');
  const form    = overlay.querySelector('.nlp-form');
  const input   = overlay.querySelector('.nlp-input');
  const msg     = overlay.querySelector('.nlp-msg');

  function open() {
    requestAnimationFrame(() => overlay.classList.add('nlp-show'));
    setTimeout(() => { try { input.focus(); } catch (e) {} }, 380);
  }
  function close() {
    markDone();
    overlay.classList.remove('nlp-show');
    setTimeout(() => overlay.remove(), 350);
    document.removeEventListener('keydown', onKey);
  }
  function onKey(e) { if (e.key === 'Escape') close(); }

  overlay.querySelector('.nlp-close').addEventListener('click', close);
  overlay.querySelector('.nlp-decline').addEventListener('click', close);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  document.addEventListener('keydown', onKey);

  // ── Anmeldung ─────────────────────────────────────────────
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = input.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      msg.style.color = 'var(--color-primary, #CB6843)';
      msg.textContent = 'Bitte gib eine gültige E-Mail-Adresse ein.';
      return;
    }
    const btn = form.querySelector('.nlp-btn');
    btn.disabled = true; msg.style.color = 'var(--color-muted, #8a8580)'; msg.textContent = 'Einen Moment…';

    // Double-Opt-in: die Funktion trägt unbestätigt ein und schickt die
    // Bestätigungsmail. Den Code gibt es erst nach dem Klick auf den Link
    // (Seite /newsletter.html) — deshalb hier KEIN Code und kein Fallback.
    try {
      const { data, error } = await db.functions.invoke('newsletter-welcome', { body: { action: 'subscribe', email } });
      if (error || (data && data.error)) throw error || new Error(data.error);
      showSuccess(email, data && data.already);
    } catch (err) {
      btn.disabled = false;
      msg.style.color = 'var(--color-primary, #CB6843)';
      msg.textContent = 'Das hat nicht geklappt — bitte später erneut versuchen.';
    }
  });

  function showSuccess(email, already) {
    markDone(); // Erfolg: nicht mehr nerven
    const safe = String(email).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    body.innerHTML = already ? `
      <div class="nlp-eyebrow">Willkommen zurück 🤍</div>
      <h2 class="nlp-title">Du bist schon dabei</h2>
      <p class="nlp-text">Diese E-Mail-Adresse ist bereits für unseren Newsletter angemeldet.</p>
      <button class="nlp-btn" type="button" style="margin-top:6px;">Weiter shoppen</button>` : `
      <div class="nlp-eyebrow">Fast geschafft 🤍</div>
      <h2 class="nlp-title">Bitte bestätige deine E-Mail</h2>
      <p class="nlp-text">Wir haben dir eine E-Mail an <b>${safe}</b> geschickt. Klicke dort auf „Anmeldung bestätigen“ – danach bekommst du deinen ${WELCOME_PCT}%-Gutschein.</p>
      <button class="nlp-btn" type="button" style="margin-top:6px;">Weiter shoppen</button>
      <div class="nlp-fine">Keine Mail da? Schau auch im Spam-Ordner nach.</div>`;
    body.querySelector('.nlp-btn').addEventListener('click', close);
  }

  // ── Anzeigen ──────────────────────────────────────────────
  if (typeof db === 'undefined') return; // ohne Supabase kein Popup

  // Timer läuft über Seitenwechsel hinweg weiter (sonst käme das Popup beim Stöbern nie)
  let start = Date.now();
  try {
    const s = Number(sessionStorage.getItem(START_KEY));
    if (s > 0) start = s; else sessionStorage.setItem(START_KEY, String(start));
  } catch (e) {}

  // Nicht gleichzeitig mit dem Cookie-Banner öffnen — dann kurz später erneut versuchen
  function openWhenFree() {
    // erst nach dem vollständigen Laden prüfen — sonst existiert das Cookie-Banner (consent.js, defer) evtl. noch gar nicht
    if (document.readyState !== 'complete') {
      window.addEventListener('load', () => setTimeout(openWhenFree, 1000), { once: true });
      return;
    }
    const ck = document.querySelector('.ck-box');
    if (ck && getComputedStyle(ck).display !== 'none') { setTimeout(openWhenFree, 5000); return; }
    // Nicht stören, solange das Gestaltungs-Fenster auf der Produktseite offen ist
    if (document.body.classList.contains('bld-open') || document.getElementById('more-ov') || document.getElementById('rvw') || document.querySelector('.gal:not([hidden])')) { setTimeout(openWhenFree, 8000); return; }
    open();
  }
  setTimeout(openWhenFree, Math.max(0, DELAY_MS - (Date.now() - start)));
})();
