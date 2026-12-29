// ============================================================
// Tinkertraum — „Problem melden / Reklamation" aus dem Kundenkonto
//   1) Prüfen: eingeloggt und die Bestellung gehört dieser Person
//   2) Meldung in Tabelle order_complaints speichern (falls die Tabelle existiert)
//   3) E-Mail an den Shop – Antworten geht direkt an die Kundin / den Kunden
//   4) Kurze Eingangsbestätigung an die Kundin / den Kunden
//
// Deploy:  supabase functions deploy notify-complaint
//          (MIT Prüfung der Anmeldung – also OHNE --no-verify-jwt)
// Secrets: RESEND_API_KEY, ORDER_FROM_EMAIL, optional REPLY_TO_EMAIL, SITE_URL
//          (dieselben wie notify-order)
// Tabelle: order_complaints – siehe account-orders.sql. Fehlt sie, geht die
//          E-Mail trotzdem raus; es wird dann nur nichts gespeichert.
// Empfänger: Einstellung „order_notification_emails" (wie bei Bestellungen),
//          sonst REPLY_TO_EMAIL bzw. office@made2meant.com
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
function esc(s: unknown) {
  return String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string))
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
    const url = Deno.env.get('SUPABASE_URL')!
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const site = (Deno.env.get('SITE_URL') || 'https://tinkertraum.com').replace(/\/$/, '')

    // 1) Wer fragt an?
    const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '')
    const { data: { user } } = await admin.auth.getUser(token)
    if (!user) return json({ error: 'Bitte melde dich an.' }, 401)

    const b = await req.json()
    const order_id = String(b.order_id || '').trim()
    const subject = String(b.subject || '').trim().slice(0, 150)
    const message = String(b.message || '').trim().slice(0, 4000)
    if (!order_id || !message) return json({ error: 'Bitte beschreib dein Anliegen.' }, 400)

    const { data: order } = await admin.from('orders').select('*').eq('id', order_id).eq('user_id', user.id).maybeSingle()
    if (!order) return json({ error: 'Bestellung nicht gefunden.' }, 404)

    // 2) Speichern (wenn die Tabelle da ist)
    const { error: insErr } = await admin.from('order_complaints').insert({ order_id, user_id: user.id, subject, message })
    const saved = !insErr
    if (insErr) console.error('notify-complaint: nicht gespeichert:', insErr.message)

    const ref = order.order_number || '#' + order_id.slice(0, 8).toUpperCase()
    const name = [order.first_name, order.last_name].filter(Boolean).join(' ') || '—'
    const custEmail = String(order.email || user.email || '')
    const when = new Date().toLocaleString('de-AT', { timeZone: 'Europe/Vienna', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    const row = (k: string, v: string) => `<tr><td style="padding:3px 14px 3px 0;color:#8a8580;vertical-align:top">${k}</td><td style="padding:3px 0">${v}</td></tr>`
    const details = `
      <table style="font-size:14px;border-collapse:collapse">
        ${row('Bestellung', `<b>${ref}</b>`)}
        ${row('Kund:in', esc(name))}
        ${row('E-Mail', esc(custEmail))}
        ${order.status ? row('Status', esc(order.status)) : ''}
        ${row('Gemeldet am', when)}
        ${subject ? row('Betreff', `<b>${esc(subject)}</b>`) : ''}
      </table>
      <div style="margin:16px 0 0;padding:14px 16px;background:#F2EDDC;border-radius:12px;font-size:15px;line-height:1.6;white-space:pre-wrap">${esc(message)}</div>`

    // 3) E-Mail an den Shop
    const { data: setting } = await admin.from('settings').select('value').eq('key', 'order_notification_emails').maybeSingle()
    const recipients: string[] = Array.isArray(setting?.value) && setting!.value.length
      ? setting!.value
      : [Deno.env.get('REPLY_TO_EMAIL') || 'office@made2meant.com']
    const shopMail = await sendMail({
      to: recipients,
      ...(custEmail ? { reply_to: custEmail } : {}),
      subject: `Problem gemeldet ${ref}${subject ? ' – ' + subject : ''}`,
      html: `
        <div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#1c1c1c">
          <h2 style="color:#2B120E;margin:0 0 12px">Problem gemeldet zu Bestellung ${ref}</h2>
          ${details}
          <p style="font-size:13px;color:#7a6d64;margin:16px 0 0">Auf diese E-Mail antworten = Antwort geht direkt an die Kundin / den Kunden.${saved ? '' : ' Hinweis: Die Meldung wurde nicht in der Datenbank gespeichert (Tabelle fehlt).'}</p>
          <p style="margin:18px 0 0"><a href="${site}/admin" style="background:#2B120E;color:#F2EDDC;padding:10px 18px;border-radius:999px;text-decoration:none;font-size:14px">Zum Admin</a></p>
        </div>`,
    })
    if (!shopMail.ok) console.error('notify-complaint: Shop-Mail:', shopMail.detail)

    // Weder gespeichert noch gemailt → der Kundin ehrlich sagen, dass es nicht angekommen ist
    if (!saved && !shopMail.ok) return json({ error: 'Deine Nachricht konnte gerade nicht übermittelt werden. Bitte schreib uns an support@made2meant.com.' }, 500)

    // 4) Eingangsbestätigung an die Kundin / den Kunden
    let customer = 'keine Adresse'
    if (custEmail) {
      const custMail = await sendMail({
        to: [custEmail],
        subject: `Wir haben deine Nachricht zu Bestellung ${ref} erhalten`,
        html: `
          <div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#1c1c1c">
            <h1 style="font-size:22px;margin:0 0 10px;color:#2B120E">Danke für deine Nachricht.</h1>
            <p style="font-size:15px;line-height:1.6;color:#4a4540;margin:0 0 16px">Hallo ${esc(order.first_name || '')}, wir haben dein Anliegen zu Bestellung ${ref} erhalten und melden uns so schnell wie möglich bei dir.</p>
            <div style="padding:14px 16px;background:#F2EDDC;border-radius:12px;font-size:14px;line-height:1.6;white-space:pre-wrap">${subject ? '<b>' + esc(subject) + '</b>\n' : ''}${esc(message)}</div>
            <p style="margin:24px 0 0;font-size:11px;color:#a9a49c;line-height:1.6">Made2Meant GmbH · Franz-Broschek-Platz 5a · 2514 Möllersdorf · Österreich</p>
          </div>`,
      })
      customer = custMail.ok ? 'gesendet' : 'nicht gesendet: ' + custMail.detail
    }

    return json({ ok: true, saved, shop: shopMail.ok ? 'gesendet' : 'nicht gesendet', customer })
  } catch (e) {
    console.error('notify-complaint:', (e as Error)?.message || e)
    return json({ error: 'Etwas ist schiefgelaufen. Bitte schreib uns an support@made2meant.com.' }, 500)
  }
})
