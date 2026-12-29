// ============================================================
// WARENKORB — gespeichert im Browser (localStorage)
// Kein Server nötig, funktioniert sofort
// ============================================================

// Warenkorb aus dem Browser laden
// (kaputte/fremde Daten im Speicher dürfen die Seite nicht lahmlegen)
function getCart() {
  try {
    const cart = JSON.parse(localStorage.getItem('cart') || '[]');
    return Array.isArray(cart) ? cart : [];
  } catch (e) {
    return [];
  }
}

// Warenkorb speichern
function saveCart(cart) {
  localStorage.setItem('cart', JSON.stringify(cart));
  updateCartBadge();
}

// Eindeutiger Schlüssel pro Produkt+Variante (z.B. gleiche Decke,
// andere Schriftfarbe = eigene Warenkorb-Position)
function cartKey(productId, options) {
  const opts = options && Object.keys(options).length
    ? '|' + Object.keys(options).sort().map(k => k + ':' + options[k]).join(';')
    : '';
  return productId + opts;
}

// Ereignis an den Meta Pixel melden (z. B. 'AddToCart', 'Purchase').
// Gesendet wird nur mit Marketing-Einwilligung – das prüft js/consent.js.
function m2mPixel(event, params, opts) {
  try {
    (window.m2mPixelQ = window.m2mPixelQ || []).push([event, params || {}, opts || {}]);
    if (window.m2mPixelFlush) window.m2mPixelFlush();
  } catch (e) {}
}

// Produkt hinzufügen (options z.B. {Schriftfarbe:'Grün', Polsterfarbe:'Braun'})
function addToCart(product, options = {}) {
  // Größen-Pflicht: Gibt es das Produkt in mehreren Größen, kommt es NIE ohne gewählte Größe in den Warenkorb –
  // egal von welcher Seite aus. Ohne Größe geht es zur Produktseite, dort wird sie gewählt.
  const sizeOpt = (Array.isArray(product && product.options) ? product.options : [])
    .find(o => o && /^(gr(ö|oe)(ß|ss)en?|size)$/i.test(String(o.name || '').trim()) && (o.values || []).length > 1);
  if (sizeOpt && !sizeOpt.values.includes((options || {})[sizeOpt.name])) {
    showToast('Please choose a size first');
    if (product.slug && !new RegExp('[?&]slug=' + product.slug + '(&|$)').test(location.search)) location.href = '/en/product.html?slug=' + encodeURIComponent(product.slug);
    return false;
  }
  const cart = getCart();
  // Jede eigene Gestaltung ist eine eigene Zeile (auch bei gleichem Namen und gleicher Farbe),
  // damit mehrere Designs desselben Produkts nebeneinander im Warenkorb liegen können.
  const key = cartKey(product.id, options) + (product.design && product.uid ? '|#' + product.uid : '');
  const existing = cart.find(item => (item.key || item.id) === key);

  if (existing) {
    existing.quantity += 1;
  } else {
    const { options: _productOptions, ...rest } = product;
    cart.push({ ...rest, key, options, quantity: 1 });
  }

  saveCart(cart);
  if (window.m2mTrack) m2mTrack('cart', product.slug || product.name || product.id);
  // Produktfarbe mitzählen (Statistik im Admin → Produktfarben)
  try {
    const farbe = options && typeof options === 'object' && Object.entries(options).find(([k]) => /^(farbe|kappe)/i.test(k));
    if (farbe && window.m2mTrack) m2mTrack('farbe', 'cart:' + farbe[1], '|' + (product.slug || ''));
  } catch (_) {}
  m2mPixel('AddToCart', {
    content_ids: [String(product.id || product.slug)], content_name: product.name || '',
    content_type: 'product', value: Number(product.price) || 0, currency: 'EUR',
  });
  showToast('Added to basket!');
}

// Position entfernen (key = cartKey; alte Einträge ohne key matchen über id)
function removeFromCart(key) {
  const cart = getCart().filter(item => (item.key || item.id) !== key);
  saveCart(cart);
}

// Menge ändern
function updateQuantity(key, quantity) {
  const cart = getCart();
  const item = cart.find(item => (item.key || item.id) === key);
  if (item) {
    item.quantity = quantity;
    if (item.quantity <= 0) return removeFromCart(key);
  }
  saveCart(cart);
}

// Gesamtpreis berechnen
function getCartTotal() {
  return getCart().reduce((sum, item) => sum + (item.price * item.quantity), 0);
}

// Anzahl Artikel im Warenkorb
function getCartCount() {
  return getCart().reduce((sum, item) => sum + item.quantity, 0);
}

// Warenkorb leeren
function clearCart() {
  localStorage.removeItem('cart');
  localStorage.removeItem('discount_code');
  updateCartBadge();
}

// ── RABATTCODE (nur der Code wird gemerkt; der Betrag wird immer
//    frisch & serverseitig anhand der aktuellen Summe berechnet) ──
function getDiscountCode() { return localStorage.getItem('discount_code') || ''; }
function setDiscountCode(code) {
  if (code) localStorage.setItem('discount_code', String(code).toUpperCase());
  else localStorage.removeItem('discount_code');
}
function clearDiscount() { localStorage.removeItem('discount_code'); }

// Gespeicherten Code gegen die aktuelle Summe prüfen (per DB-Funktion).
// Gibt { code, amount } zurück oder { amount:0, error } wenn ungültig.
async function resolveDiscount(subtotal) {
  const code = getDiscountCode();
  if (!code) return { amount: 0 };
  try {
    const { data, error } = await db.rpc('validate_discount', { p_code: code, p_subtotal: subtotal });
    if (error || !data || !data.valid) {
      clearDiscount();
      return { amount: 0, error: (data && data.message) || 'Discount code is no longer valid.' };
    }
    return { code: data.code, amount: Number(data.amount) };
  } catch (e) {
    return { amount: 0 };
  }
}

// Rotes Zähler-Badge auf dem Warenkorb-Icon updaten
function updateCartBadge() {
  const badge = document.getElementById('cart-badge');
  if (badge) {
    const count = getCartCount();
    badge.textContent = count;
    badge.style.display = count > 0 ? 'inline' : 'none';
  }
  updateShippingBar();
}

// ── KOSTENLOSER VERSAND: Fortschritt in der Ankündigungsleiste ──
// Die Grenze steht hier und in der Server-Rechnung (create-checkout-session) – beide müssen gleich sein.
// cart.html und checkout.html lesen sie von hier. Die festen Texte „ab 59 €" auf den Seiten beim Ändern mit anpassen.
const FREE_SHIPPING_THRESHOLD = 59;

function updateShippingBar() {
  const bar = document.getElementById('shipping-bar');
  if (!bar) return; // Seite hat keine Ankündigungsleiste
  const label = bar.querySelector('.shipbar__label');
  const fill = bar.querySelector('.shipbar__fill');
  const total = getCartTotal();
  const pct = Math.max(0, Math.min(100, (total / FREE_SHIPPING_THRESHOLD) * 100));
  if (fill) fill.style.width = pct + '%';

  if (total <= 0) {
    bar.classList.remove('shipbar--active', 'shipbar--done');
    if (label) label.textContent = 'Free delivery from €' + FREE_SHIPPING_THRESHOLD;
  } else if (total >= FREE_SHIPPING_THRESHOLD) {
    bar.classList.add('shipbar--active', 'shipbar--done');
    if (label) label.textContent = 'You have free delivery!';
  } else {
    bar.classList.add('shipbar--active');
    bar.classList.remove('shipbar--done');
    const remaining = FREE_SHIPPING_THRESHOLD - total;
    if (label) label.textContent = '€' + remaining.toFixed(2) + ' to go until free delivery';
  }
}

// ── LIEFERDATUM: aus „5–7 Werktage" wird ein Datum ──
// Werktage = Montag bis Freitag ohne österreichische Feiertage (24.12. und 31.12. zählen wir vorsichtshalber auch nicht).
// Gezählt wird ab dem Tag nach der Bestellung. Bei anderer Lieferzeit nur DELIVERY_DAYS ändern
// (die Texte „5–7 Werktage" auf den Seiten dann auch).
const DELIVERY_DAYS = [5, 7];
function m2mEaster(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25),
    g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
    l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
    mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, mo - 1, da);
}
function m2mIsHoliday(d) {
  const key = (d.getMonth() + 1) + '-' + d.getDate();
  if (['1-1', '1-6', '5-1', '8-15', '10-26', '11-1', '12-8', '12-24', '12-25', '12-26', '12-31'].includes(key)) return true;
  const e = m2mEaster(d.getFullYear());
  return [1, 39, 50, 60].some(n => { const x = new Date(e); x.setDate(e.getDate() + n); return x.getMonth() === d.getMonth() && x.getDate() === d.getDate(); });
}
function m2mAddWorkdays(from, n) {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  while (n > 0) { d.setDate(d.getDate() + 1); const wd = d.getDay(); if (wd !== 0 && wd !== 6 && !m2mIsHoliday(d)) n--; }
  return d;
}
// Voraussichtliche Lieferung als Text, z. B. „Fr, 11.12. – Di, 15.12."
function deliveryWindowText(now) {
  const t = now || new Date(), WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const f = d => WD[d.getDay()] + ' ' + d.getDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()];
  return f(m2mAddWorkdays(t, DELIVERY_DAYS[0])) + ' – ' + f(m2mAddWorkdays(t, DELIVERY_DAYS[1]));
}
// Zahlarten, die die Kasse anbietet (gleicher Wortlaut wie in checkout.html)
const PAY_METHODS_TEXT = 'Card · Klarna · Apple Pay · Bank transfer';

// Kleine grüne Meldung unten rechts
function showToast(message) {
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.setAttribute('role', 'status');   // Screenreader lesen die Meldung vor
  toast.textContent = message;
  document.body.appendChild(toast);
  setTimeout(() => toast.classList.add('show'), 10);
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, 2500);
}
