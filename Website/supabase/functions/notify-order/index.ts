// ============================================================
// Tinkertraum — Bestell-Mails
//   1) Benachrichtigung an den Shop (Empfänger: Admin → Einstellungen)
//   2) Bestellbestätigung an den Kunden
//
// Deploy:  supabase functions deploy notify-order --no-verify-jwt
// Secrets: RESEND_API_KEY=re_...
//          ORDER_FROM_EMAIL="Tinkertraum <bestellung@made2meant.com>"
//            (Absender — Domain muss bei Resend verifiziert sein, sonst
//             gehen Mails nur an die eigene Resend-Konto-Adresse)
//          optional REPLY_TO_EMAIL (Standard: office@made2meant.com)
//          optional SITE_URL      (Standard: https://tinkertraum.com)
// Vorher:  customer_notified-Spalte + bank_details (siehe SQL im Chat /
//          bestellmail-setup.sql)
//
// Wird aufgerufen:
//  - vom stripe-webhook, sobald eine Kartenzahlung bezahlt ist
//  - von der Kasse bei einer Überweisungs-/Vorkasse-Bestellung
//
// Sprache: Bestellungen von den englischen Seiten (/en/…) tragen in orders.notes
// den Zusatz „Sprache: Englisch“. Dann bekommt der Kunde die Bestätigung auf
// Englisch. Die Mail an den Shop bleibt immer deutsch.
//
// Jede Mail geht pro Bestellung nur einmal raus
// (orders.order_notified / orders.customer_notified).
// ============================================================
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
function json(obj: unknown, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
}
function euro(n: number) { return '€ ' + (Number(n) || 0).toFixed(2).replace('.', ',') }
function esc(s: unknown) {
  return String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string))
}

// ── Englische Anzeige für gespeicherte (deutsche) Bestell-Angaben ──
// Gleiche Wörter wie auf den englischen Shop-Seiten (Website/js/en-data.js).
const EN_NAMES: Record<string, string> = {
  'Bio-Musselindecke': 'Organic muslin blanket', 'Bio-Musselintuch': 'Organic muslin cloth',
  'Bio-Kapuzenhandtuch mit Hasenohren': 'Organic hooded towel with bunny ears', 'Strickdecke': 'Knitted blanket',
  'Bio-Kuschelgans': 'Organic cuddly goose', 'Baumwoll-Lätzchen': 'Cotton bib', 'Bio-Tier-Waschlappen': 'Organic animal washcloth',
  'Tierrucksack von Lapidou': 'Animal backpack by Lapidou', 'Kinderponcho': 'Children’s poncho', 'Kinderhaube': 'Children’s hat',
  'Badeset': 'Bath set', 'Kuschelset': 'Cuddle set', 'Waschlappen': 'Washcloth',
}
const EN_LABELS: Record<string, string> = {
  'Farbe': 'Colour', 'Garnfarbe': 'Thread colour', 'Schriftart': 'Font', 'Motive': 'Motifs', 'Motiv': 'Motif', 'Tier': 'Animal',
  'Bestickung': 'Embroidery', 'Stelle': 'Position', 'Set-Inhalt': 'Set contents', 'Design-Empfehlung': 'Design recommendation',
  'Front': 'Front', 'Name': 'Name', 'Frontbestickung': 'Front embroidery', 'Front Brusthöhe': 'Front, chest height',
  'Kapuze Vorne': 'Front of hood', 'Rückseite': 'Back', 'Rücken Hinten': 'Back', 'Parallel zur Ecke': 'Parallel to the corner',
  'Parallel zur Unterkante': 'Parallel to the bottom edge', 'Ecke horizanal': 'Corner, horizontal',
  'Kapuzenhandtuch Bestickung': 'Hooded towel embroidery', 'Lätzchen Bestickung': 'Bib embroidery',
  'Musselindecke Bestickung': 'Muslin blanket embroidery', 'Musselintuch Bestickung': 'Muslin cloth embroidery',
}
// Werte: nur hinter Farbe/Tier/Garnfarbe/Schriftart/Stelle/Bestickung – nie hinter dem gestickten Namen
const EN_VALUES: Record<string, string> = {
  'Altrosa': 'Dusty pink', 'altrosa': 'Dusty pink', 'Rosa': 'Rose', 'Pink': 'Pink', 'Blau': 'Blue', 'Blaugrau': 'Blue-grey',
  'Braun': 'Brown', 'Beige': 'Beige', 'Caramel': 'Caramel', 'Creme': 'Cream', 'Grau': 'Grey', 'Salbei': 'Sage', 'Sand': 'Sand',
  'Senfgelb': 'Mustard yellow', 'Taupe': 'Taupe', 'Weiß': 'White', 'Blütenmotiv': 'Blossom print', 'Blättermotiv': 'Leaf print',
  'Blaubeermotiv': 'Blueberry print', 'Blaubeere': 'Blueberry', 'Blume': 'Flower', 'Bär': 'Bear', 'Reh': 'Deer', 'Igel': 'Hedgehog',
  'Hase (Beige)': 'Bunny (beige)', 'Bär (Grau)': 'Bear (grey)',
  'Schwarz': 'Black', 'Orange': 'Orange', 'Bronze': 'Bronze', 'Rosé': 'Rosé', 'Dunkelgrün': 'Dark green', 'Dunkelblau': 'Dark blue',
  'Babyblau': 'Baby blue', 'Bordeauxrot': 'Bordeaux red', 'Hellrosa': 'Light pink', 'Pastelllila': 'Pastel lilac', 'Waldgrün': 'Forest green',
  'Schreibschrift': 'Script', 'Kinderschrift': 'Children’s handwriting', 'Klassisch': 'Classic',
  'Ohne Bestickung': 'Without embroidery', 'ohne': 'none', 'Nur Motiv – ohne Text': 'Motif only – no text',
  'Es wird hinten auf dem Rücken in Schulterhöhe gestickt': 'Embroidered on the back at shoulder height',
  'Es wird zwischen den Ohren beziehungsweise auf der Kapuzenfront gestickt': 'Embroidered between the ears, on the front of the hood',
  'Es wird horizontal zur unteren Ecke gestickt': 'Embroidered horizontally to the bottom corner',
  'Vor zwischen und über den Ohren des jeweiligen Rucksacks': 'On the front, between and above the ears of the backpack',
}
const EN_COUNTRIES: Record<string, string> = { 'AT': 'Austria', 'DE': 'Germany', 'CH': 'Switzerland', 'Österreich': 'Austria', 'Deutschland': 'Germany', 'Schweiz': 'Switzerland' }
// Beschriftung übersetzen: „Farbe“, „Waschlappen – Tier“, „Ecke horizanal – Stelle“ …
function enLabel(k: string) {
  return String(k).split(' – ').map((part) => EN_LABELS[part] || EN_NAMES[part] || part).join(' – ')
}
// Wert übersetzen – nur wenn die Beschriftung eine Auswahl ist (kein frei getippter Text)
function enValue(k: string, v: unknown) {
  const val = String(v ?? '')
  if (!/(^|– )(Farbe|Tier|Garnfarbe|Schriftart|Stelle|Bestickung)$/.test(k)) return val
  const num = /^(\d+ – )(.+)$/.exec(val)          // „1 – Schreibschrift“
  if (num) return num[1] + (EN_VALUES[num[2]] || num[2])
  return EN_VALUES[val] || val
}

async function sendMail(payload: Record<string, unknown>) {
  const apiKey = Deno.env.get('RESEND_API_KEY')
  if (!apiKey) return { ok: false, detail: 'RESEND_API_KEY nicht gesetzt' }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: Deno.env.get('ORDER_FROM_EMAIL') || 'Tinkertraum <onboarding@resend.dev>',
      reply_to: Deno.env.get('REPLY_TO_EMAIL') || 'office@made2meant.com',
      ...payload,
    }),
  })
  return { ok: res.ok, detail: res.ok ? '' : (await res.text()).slice(0, 300) }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const { order_id, force } = await req.json()
    if (!order_id) return json({ error: 'order_id fehlt' }, 400)

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const site = (Deno.env.get('SITE_URL') || 'https://tinkertraum.com').replace(/\/$/, '')

    const { data: order, error } = await admin
      .from('orders').select('*, order_items(*, products(image_url))').eq('id', order_id).single()
    if (error || !order) return json({ error: 'Bestellung nicht gefunden' }, 404)

    const shortId = order.order_number || '#' + String(order.id).slice(0, 8).toUpperCase()
    const isTransfer = (order.notes || '').includes('Überweisung')
    // Bestellung von den englischen Seiten → Kundenmail auf Englisch (die Mail an den Shop bleibt deutsch)
    const en = /Sprache: Englisch/.test(order.notes || '')
    const eur = (n: number, forCustomer: boolean) => (en && forCustomer) ? '€' + (Number(n) || 0).toFixed(2) : euro(n)
    const L = (forCustomer: boolean) => (en && forCustomer)
      ? { sub: 'Subtotal', disc: 'Discount', ship: 'Delivery', free: 'Free', total: 'Total' }
      : { sub: 'Zwischensumme', disc: 'Rabatt', ship: 'Versand', free: 'Kostenlos', total: 'Gesamt' }
    const payLabel = isTransfer ? 'Überweisung (Vorkasse)' : 'Karte (Stripe)'

    // ── Gemeinsame Bausteine ──
    // Angaben je Position: eine Zeile pro Angabe (statt alles hintereinander).
    // Der Kunde sieht die technischen Stick-Angaben (Anordnung/Koordinaten) nicht – die stehen nur in der Mail an uns.
    const TECH = /Design-(Koordinaten|Anordnung)$/
    const optEntries = (i: any, forCustomer: boolean) => {
      const all = Object.entries(i.options || {}) as [string, any][]
      const tech = all.filter(([k]) => TECH.test(k)), main = all.filter(([k]) => !TECH.test(k))
      // wichtigste Angaben zuerst
      const rank = (k: string) => /^(farbe|kappe)/i.test(k) ? 0 : /Garnfarbe$|Schriftart$|Motive$/.test(k) ? 2 : / – Stelle$/.test(k) ? 3 : /Set-Inhalt|Design-Empfehlung|Bestickung/.test(k) ? 4 : 1
      main.sort((a, b) => rank(a[0]) - rank(b[0]))
      return forCustomer ? main : [...main, ...tech]
    }
    const itemName = (i: any, tx: boolean) => tx ? String(i.name || '').replace(/^(.*?)( \(Personalisiert\))?$/, (_m: string, n: string, pz: string) => (EN_NAMES[n] || n) + (pz ? ' (personalised)' : '')) : i.name
    const itemRowsFor = (forCustomer: boolean) => (order.order_items || []).map((i: any) => {
      const ent = optEntries(i, forCustomer), tx = en && forCustomer
      const opts = ent.length
        ? '<table style="border-collapse:collapse;margin-top:4px;font-size:13px">' +
          ent.map(([k, v]) => `<tr><td style="padding:1px 10px 1px 0;color:#8a8580;vertical-align:top;white-space:nowrap">${esc(tx ? enLabel(k) : k)}</td><td style="padding:1px 0;vertical-align:top${TECH.test(k) ? ';color:#8a8580;font-size:12px' : ''}">${esc(tx ? enValue(k, v) : v)}</td></tr>`).join('') + '</table>'
        : ''
      const img = (i.products && i.products.image_url) || i.image_url || ''
      const thumb = img
        ? `<td style="padding:10px 12px 10px 0;border-bottom:1px solid #eee;width:52px;vertical-align:top"><img src="${esc(img)}" width="48" height="48" alt="" style="width:48px;height:48px;object-fit:cover;border-radius:8px;display:block;border:1px solid #eee"></td>`
        : `<td style="padding:0;border-bottom:1px solid #eee;width:0"></td>`
      return `<tr>
        ${thumb}
        <td style="padding:10px 0;border-bottom:1px solid #eee;vertical-align:top"><strong>${esc(itemName(i, tx))}</strong>${opts}</td>
        <td style="padding:10px 0;border-bottom:1px solid #eee;text-align:center;white-space:nowrap;vertical-align:top">${i.quantity}×</td>
        <td style="padding:10px 0;border-bottom:1px solid #eee;text-align:right;white-space:nowrap;vertical-align:top">${eur(i.price * i.quantity, forCustomer)}</td>
      </tr>`
    }).join('')
    const discountRowFor = (forCustomer: boolean) => order.discount_amount > 0
      ? `<tr><td colspan="3" style="padding:4px 0;color:#3F6B4C">${L(forCustomer).disc}${order.discount_code ? ' (' + esc(order.discount_code) + ')' : ''}</td><td style="padding:4px 0;text-align:right;color:#3F6B4C">− ${eur(order.discount_amount, forCustomer)}</td></tr>`
      : ''
    const summaryTableFor = (forCustomer: boolean) => `
      <table style="width:100%;border-collapse:collapse;font-size:14px">${itemRowsFor(forCustomer)}
        <tr><td colspan="3" style="padding:10px 0 2px">${L(forCustomer).sub}</td><td style="padding:10px 0 2px;text-align:right">${eur(order.subtotal, forCustomer)}</td></tr>
        ${discountRowFor(forCustomer)}
        <tr><td colspan="3" style="padding:2px 0">${L(forCustomer).ship}</td><td style="padding:2px 0;text-align:right">${order.shipping > 0 ? eur(order.shipping, forCustomer) : L(forCustomer).free}</td></tr>
        <tr><td colspan="3" style="padding:10px 0;font-weight:bold;border-top:2px solid #2B120E">${L(forCustomer).total}</td><td style="padding:10px 0;text-align:right;font-weight:bold;border-top:2px solid #2B120E">${eur(order.total, forCustomer)}</td></tr>
      </table>`
    const addressBlock = `
      ${esc(order.first_name || '')} ${esc(order.last_name || '')}<br>
      ${esc(order.address || '')}<br>
      ${esc(order.zip || '')} ${esc(order.city || '')}, ${esc(order.country || '')}`

    // Reine Text-Fassung (Mails mit Text + HTML landen seltener im Spam)
    const itemsTextFor = (forCustomer: boolean) => (order.order_items || []).map((i: any) => {
      const ent = optEntries(i, forCustomer), tx = en && forCustomer
      const opts = ent.length ? '\n' + ent.map(([k, v]) => `    ${tx ? enLabel(k) : k}: ${tx ? enValue(k, v) : v}`).join('\n') : ''
      return `- ${i.quantity}x ${itemName(i, tx)}: ${eur(i.price * i.quantity, forCustomer)}${opts}`
    }).join('\n')
    const totalsTextFor = (forCustomer: boolean) => [
      `${L(forCustomer).sub}: ${eur(order.subtotal, forCustomer)}`,
      order.discount_amount > 0 ? `${L(forCustomer).disc}: - ${eur(order.discount_amount, forCustomer)}` : '',
      `${L(forCustomer).ship}: ${order.shipping > 0 ? eur(order.shipping, forCustomer) : L(forCustomer).free.toLowerCase()}`,
      `${L(forCustomer).total}: ${eur(order.total, forCustomer)}`,
    ].filter(Boolean).join('\n')
    const totalsText = totalsTextFor(false)
    // Lieferadresse in der englischen Kundenmail: Land auf Englisch
    const countryEn = EN_COUNTRIES[order.country || ''] || order.country || ''
    const addressBlockEn = `
      ${esc(order.first_name || '')} ${esc(order.last_name || '')}<br>
      ${esc(order.address || '')}<br>
      ${esc(order.zip || '')} ${esc(order.city || '')}, ${esc(countryEn)}`
    const addressTextEn = `${order.first_name || ''} ${order.last_name || ''}\n${order.address || ''}\n${order.zip || ''} ${order.city || ''}, ${countryEn}`
    const addressText = `${order.first_name || ''} ${order.last_name || ''}\n${order.address || ''}\n${order.zip || ''} ${order.city || ''}, ${order.country || ''}`

    const result: Record<string, unknown> = {}

    // ── 1) Shop-Benachrichtigung ────────────────────────────
    if (order.order_notified && !force) {
      result.shop = 'bereits gesendet'
    } else {
      const { data: setting } = await admin.from('settings').select('value').eq('key', 'order_notification_emails').maybeSingle()
      const recipients: string[] = Array.isArray(setting?.value) ? setting!.value : []
      if (!recipients.length) {
        result.shop = 'keine Empfänger konfiguriert'
      } else {
        const mail = await sendMail({
          to: recipients,
          reply_to: order.email || undefined,
          subject: `Neue Bestellung ${shortId} - ${euro(order.total)}`,
          text: `Neue Bestellung ${shortId}\nZahlungsart: ${payLabel}\n\n${itemsTextFor(false)}\n\n${totalsText}\n\nKunde:\n${addressText}\n${order.email || ''}\n\nIm Admin ansehen: ${site}/admin`,
          html: `
            <div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#1c1c1c">
              <h2 style="color:#2B120E;margin:0 0 4px">Neue Bestellung ${shortId}</h2>
              <p style="color:#8a8580;margin:0 0 20px">Zahlungsart: ${esc(payLabel)}</p>
              ${summaryTableFor(false)}
              <h3 style="margin:24px 0 6px">Kunde</h3>
              <p style="margin:0;font-size:14px;line-height:1.6">${addressBlock}<br>${esc(order.email || '')}</p>
              <p style="margin:24px 0 0"><a href="${site}/admin" style="background:#2B120E;color:#F2EDDC;padding:10px 18px;border-radius:999px;text-decoration:none;font-size:14px">Im Admin ansehen</a></p>
            </div>`,
        })
        if (mail.ok) {
          await admin.from('orders').update({ order_notified: true }).eq('id', order.id)
          result.shop = 'gesendet'
        } else result.shop = 'Fehler: ' + mail.detail
      }
    }

    // ── 2) Bestellbestätigung an den Kunden ─────────────────
    // Kartenzahlung erst, wenn Stripe die Zahlung gemeldet hat (nicht mehr "pending")
    if (order.customer_notified && !force) {
      result.customer = 'bereits gesendet'
    } else if (!order.email) {
      result.customer = 'keine E-Mail-Adresse'
    } else if (!isTransfer && order.status === 'pending') {
      result.customer = 'Zahlung noch offen'
    } else if (en) {
      // ── Englische Bestellbestätigung (gleicher Aufbau wie die deutsche darunter) ──
      let payBlock = ''
      let payText = 'We have received your payment.'
      if (isTransfer) {
        const { data: bankSetting } = await admin.from('settings').select('value').eq('key', 'bank_details').maybeSingle()
        const b = (bankSetting?.value || {}) as Record<string, string>
        const row = (label: string, value: string) => value
          ? `<tr><td style="padding:4px 12px 4px 0;color:#8a8580">${label}</td><td style="padding:4px 0;font-weight:bold">${esc(value)}</td></tr>` : ''
        payBlock = `
          <div style="background:#F2EDDC;border-radius:16px;padding:18px 20px;margin:0 0 24px">
            <p style="margin:0 0 10px;font-weight:bold">Please transfer the amount to our account:</p>
            ${b.iban ? `<table style="font-size:14px;border-collapse:collapse">
              ${row('Recipient', b.empfaenger || 'Made2Meant GmbH')}
              ${row('IBAN', b.iban)}
              ${row('BIC', b.bic || '')}
              ${row('Bank', b.bank || '')}
              ${row('Amount', eur(order.total, true))}
              ${row('Payment reference', shortId)}
            </table>` : `<p style="margin:0;font-size:14px">Amount: <b>${eur(order.total, true)}</b> · Payment reference: <b>${shortId}</b>. We will send you our bank details shortly.</p>`}
            <p style="margin:12px 0 0;font-size:13px;color:#6b665f">As soon as we have received your payment, we will start on your order.</p>
          </div>`
        payText = (b.iban
          ? `Please transfer the amount to our account:\nRecipient: ${b.empfaenger || 'Made2Meant GmbH'}\nIBAN: ${b.iban}${b.bic ? '\nBIC: ' + b.bic : ''}\nAmount: ${eur(order.total, true)}\nPayment reference: ${shortId}`
          : `Amount: ${eur(order.total, true)}, payment reference: ${shortId}. We will send you our bank details shortly.`)
          + '\nAs soon as we have received your payment, we will start on your order.'
      } else {
        payBlock = `<p style="margin:0 0 24px;padding:12px 16px;background:#EAF1EA;border-radius:12px;color:#3F6B4C;font-size:14px">✓ We have received your payment.</p>`
      }

      const mail = await sendMail({
        to: [order.email],
        subject: `Your order ${shortId} at Tinkertraum`,
        text: `Thank you${order.first_name ? ', ' + order.first_name : ''}!\n\nWe have received your order ${shortId} and look forward to embroidering your favourite piece for you with care in Austria.\n\n${payText}\n\nYour order:\n${itemsTextFor(true)}\n\n${totalsTextFor(true)}\n\nDelivery address:\n${addressTextEn}\n\nQuestions about your order? Simply reply to this email.\n\nMade2Meant GmbH, Franz-Broschek-Platz 5a, 2514 Möllersdorf, Austria\n${site}/en/`,
        html: `
          <div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#1c1c1c">
            <p style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#7a6d64;margin:0 0 6px">Order confirmation</p>
            <h1 style="font-size:24px;margin:0 0 10px;color:#2B120E">Thank you${order.first_name ? ', ' + esc(order.first_name) : ''}!</h1>
            <p style="font-size:15px;line-height:1.6;color:#4a4540;margin:0 0 20px">
              We have received your order <b>${shortId}</b> and look forward to embroidering your favourite piece
              for you with care in Austria.
            </p>
            ${payBlock}
            ${summaryTableFor(true)}
            <h3 style="margin:26px 0 6px;font-size:15px">Delivery address</h3>
            <p style="margin:0;font-size:14px;line-height:1.6">${addressBlockEn}</p>
            ${order.tracking_link
              ? `<p style="margin:24px 0 0"><a href="${esc(order.tracking_link)}" style="background:#2B120E;color:#F2EDDC;padding:11px 20px;border-radius:999px;text-decoration:none;font-size:14px;display:inline-block">📦 Track your parcel</a></p>`
              : ''}
            <p style="margin:18px 0 0;font-size:14px;line-height:1.6">
              <a href="${site}/en/order-success.html?id=${order.id}" style="color:#8a5a3b">View order &amp; delivery status →</a>
            </p>
            <p style="margin:24px 0 0;font-size:14px;line-height:1.6;color:#4a4540">
              Questions about your order? Simply reply to this email.
            </p>
            <p style="margin:26px 0 0;font-size:11px;color:#a9a49c;line-height:1.6">
              Made2Meant GmbH · Franz-Broschek-Platz 5a · 2514 Möllersdorf · Austria<br>
              <a href="${site}/en/agb.html" style="color:#a9a49c;text-decoration:none">Terms</a> ·
              <a href="${site}/en/datenschutz.html" style="color:#a9a49c;text-decoration:none">Privacy</a> ·
              <a href="${site}/en/impressum.html" style="color:#a9a49c;text-decoration:none">Legal notice</a>
            </p>
          </div>`,
      })
      if (mail.ok) {
        await admin.from('orders').update({ customer_notified: true }).eq('id', order.id)
        result.customer = 'gesendet (englisch)'
      } else result.customer = 'Fehler: ' + mail.detail
    } else {
      let payBlock = ''
      let payText = 'Deine Zahlung ist bei uns eingegangen.'
      if (isTransfer) {
        const { data: bankSetting } = await admin.from('settings').select('value').eq('key', 'bank_details').maybeSingle()
        const b = (bankSetting?.value || {}) as Record<string, string>
        const row = (label: string, value: string) => value
          ? `<tr><td style="padding:4px 12px 4px 0;color:#8a8580">${label}</td><td style="padding:4px 0;font-weight:bold">${esc(value)}</td></tr>` : ''
        payBlock = `
          <div style="background:#F2EDDC;border-radius:16px;padding:18px 20px;margin:0 0 24px">
            <p style="margin:0 0 10px;font-weight:bold">Bitte überweise den Betrag auf unser Konto:</p>
            ${b.iban ? `<table style="font-size:14px;border-collapse:collapse">
              ${row('Empfänger', b.empfaenger || 'Made2Meant GmbH')}
              ${row('IBAN', b.iban)}
              ${row('BIC', b.bic || '')}
              ${row('Bank', b.bank || '')}
              ${row('Betrag', euro(order.total))}
              ${row('Verwendungszweck', shortId)}
            </table>` : `<p style="margin:0;font-size:14px">Betrag: <b>${euro(order.total)}</b> · Verwendungszweck: <b>${shortId}</b>. Unsere Bankdaten schicken wir dir in Kürze.</p>`}
            <p style="margin:12px 0 0;font-size:13px;color:#6b665f">Sobald die Zahlung bei uns ist, beginnen wir mit deiner Bestellung.</p>
          </div>`
        payText = (b.iban
          ? `Bitte überweise den Betrag auf unser Konto:\nEmpfänger: ${b.empfaenger || 'Made2Meant GmbH'}\nIBAN: ${b.iban}${b.bic ? '\nBIC: ' + b.bic : ''}\nBetrag: ${euro(order.total)}\nVerwendungszweck: ${shortId}`
          : `Betrag: ${euro(order.total)}, Verwendungszweck: ${shortId}. Unsere Bankdaten schicken wir dir in Kürze.`)
          + '\nSobald die Zahlung bei uns ist, beginnen wir mit deiner Bestellung.'
      } else {
        payBlock = `<p style="margin:0 0 24px;padding:12px 16px;background:#EAF1EA;border-radius:12px;color:#3F6B4C;font-size:14px">✓ Deine Zahlung ist bei uns eingegangen.</p>`
      }

      const mail = await sendMail({
        to: [order.email],
        subject: `Deine Bestellung ${shortId} bei Tinkertraum`,
        text: `Danke${order.first_name ? ', ' + order.first_name : ''}!\n\nWir haben deine Bestellung ${shortId} erhalten und freuen uns, dein Lieblingsstück mit Sorgfalt in Österreich für dich zu besticken.\n\n${payText}\n\nDeine Bestellung:\n${itemsTextFor(true)}\n\n${totalsText}\n\nLieferadresse:\n${addressText}\n\nFragen zu deiner Bestellung? Antworte einfach auf diese E-Mail.\n\nMade2Meant GmbH, Franz-Broschek-Platz 5a, 2514 Möllersdorf, Österreich\n${site}`,
        html: `
          <div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#1c1c1c">
            <p style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#7a6d64;margin:0 0 6px">Bestellbestätigung</p>
            <h1 style="font-size:24px;margin:0 0 10px;color:#2B120E">Danke${order.first_name ? ', ' + esc(order.first_name) : ''}!</h1>
            <p style="font-size:15px;line-height:1.6;color:#4a4540;margin:0 0 20px">
              Wir haben deine Bestellung <b>${shortId}</b> erhalten und freuen uns, dein Lieblingsstück
              mit Sorgfalt in Österreich für dich zu besticken.
            </p>
            ${payBlock}
            ${summaryTableFor(true)}
            <h3 style="margin:26px 0 6px;font-size:15px">Lieferadresse</h3>
            <p style="margin:0;font-size:14px;line-height:1.6">${addressBlock}</p>
            ${order.tracking_link
              ? `<p style="margin:24px 0 0"><a href="${esc(order.tracking_link)}" style="background:#2B120E;color:#F2EDDC;padding:11px 20px;border-radius:999px;text-decoration:none;font-size:14px;display:inline-block">📦 Sendung verfolgen</a></p>`
              : ''}
            <p style="margin:18px 0 0;font-size:14px;line-height:1.6">
              <a href="${site}/order-success.html?id=${order.id}" style="color:#8a5a3b">Bestellung &amp; Lieferstatus ansehen →</a>
            </p>
            <p style="margin:24px 0 0;font-size:14px;line-height:1.6;color:#4a4540">
              Fragen zu deiner Bestellung? Antworte einfach auf diese E-Mail.
            </p>
            <p style="margin:26px 0 0;font-size:11px;color:#a9a49c;line-height:1.6">
              Made2Meant GmbH · Franz-Broschek-Platz 5a · 2514 Möllersdorf · Österreich<br>
              <a href="${site}/agb.html" style="color:#a9a49c;text-decoration:none">AGB</a> ·
              <a href="${site}/datenschutz.html" style="color:#a9a49c;text-decoration:none">Datenschutz</a> ·
              <a href="${site}/impressum.html" style="color:#a9a49c;text-decoration:none">Impressum</a>
            </p>
          </div>`,
      })
      if (mail.ok) {
        await admin.from('orders').update({ customer_notified: true }).eq('id', order.id)
        result.customer = 'gesendet'
      } else result.customer = 'Fehler: ' + mail.detail
    }

    return json(result)
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500)
  }
})
