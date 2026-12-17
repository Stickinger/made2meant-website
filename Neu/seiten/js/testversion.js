// Testversion (made2meant.at): nur ansehen. Der echte Shop benutzt dieselbe Datenbank, deshalb ist hier alles gesperrt,
// was etwas speichert, verschickt oder bezahlt. Lesen (Produkte, Preise, Bewertungen) bleibt erlaubt.
(function () {
  try { localStorage.setItem('m2m_notrack', '1'); } catch (_) {}
  const DB = 'xqeedhnajvftvcsjzfly.supabase.co', ERLAUBT = ['/rest/v1/rpc/validate_discount', '/functions/v1/google-reviews'];
  const TEXT = 'Das ist die Testversion. Hier wird nichts gespeichert oder verschickt.';
  let uhr;
  function melde() {
    if (!document.body) return;
    let el = document.getElementById('testmeldung');
    if (!el) { el = document.createElement('div'); el.id = 'testmeldung'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = TEXT; el.classList.add('da'); clearTimeout(uhr); uhr = setTimeout(() => el.classList.remove('da'), 5000);
  }
  const echt = window.fetch.bind(window);
  window.fetch = function (ziel, opt) {
    const art = String((opt && opt.method) || (ziel && ziel.method) || 'GET').toUpperCase();
    let u; try { u = new URL((ziel && ziel.url) || String(ziel), location.href); } catch (_) { return echt(ziel, opt); }
    if (u.hostname !== DB || art === 'GET' || art === 'HEAD' || art === 'OPTIONS' || ERLAUBT.includes(u.pathname)) return echt(ziel, opt);
    if (u.pathname === '/rest/v1/page_views') return Promise.resolve(new Response(null, { status: 204 }));
    melde();
    return Promise.resolve(new Response(JSON.stringify({ message: TEXT, msg: TEXT, error: TEXT }), { status: 403, headers: { 'Content-Type': 'application/json' } }));
  };
  navigator.sendBeacon = () => true;
  const st = document.createElement('style');
  st.textContent = '#teststreifen{position:fixed;inset:0 0 auto;height:26px;z-index:900;display:flex;gap:.6em;align-items:center;justify-content:center;background:#2B120E;color:#F2EDDC;font:700 12px/1 Nunito,system-ui,sans-serif;white-space:nowrap}'
    + '#teststreifen a{color:inherit;text-decoration:underline;text-underline-offset:2px}body{padding-top:26px}.navbar,.kopf{top:26px!important}'
    + '#testmeldung{position:fixed;left:50%;bottom:24px;transform:translate(-50%,20px);opacity:0;pointer-events:none;transition:.25s;z-index:20000;max-width:min(92vw,420px);background:#2B120E;color:#F2EDDC;padding:14px 18px;border-radius:6px;font:700 14px/1.4 Nunito,system-ui,sans-serif}#testmeldung.da{opacity:1;transform:translate(-50%,0)}';
  document.head.appendChild(st);
  document.addEventListener('DOMContentLoaded', () => {
    const d = document.createElement('div'); d.id = 'teststreifen';
    d.innerHTML = 'Testversion <a href="https://made2meant.com">Zum echten Shop</a>';
    document.body.prepend(d);
  });
})();
