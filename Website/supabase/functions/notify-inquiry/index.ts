// ============================================================
// Tinkertraum — Sonstige Anfragen (Sonderwünsche, Firmenkunden)
//   Schickt die Anfrage aus dem Formular /anfrage.html per E-Mail an den Shop.
//   Antworten auf die Mail gehen direkt an die anfragende Person (reply_to).
//
// Deploy:  supabase functions deploy notify-inquiry --no-verify-jwt
// Secrets: RESEND_API_KEY, ORDER_FROM_EMAIL (dieselben wie notify-order)
//
// Sicherheit: Die Funktion ist öffentlich erreichbar. Deshalb
//   * geht Post NUR an die im Admin hinterlegten Shop-Adressen — nie an eine
//     Adresse aus dem Formular (sonst könnte man darüber fremde Leute anschreiben),
//   * sind alle Felder in der Länge begrenzt,
//   * werden Spam-Programme über ein verstecktes Feld und die Ausfüllzeit erkannt.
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
// Text säubern: kürzen, Zeilenumbrüche aus einzeiligen Feldern entfernen
const line = (v: unknown, max: number) => String(v ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max)

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Nicht erlaubt.' }, 405)
  try {
    const b = await req.json()

    // Spam: verstecktes Feld ausgefüllt oder Formular in unter 3 Sekunden abgeschickt
    // → so tun, als wäre alles in Ordnung, aber nichts senden.
    if (String(b.website || '').trim() || Number(b.elapsed) < 3000) return json({ ok: true })

    const name     = line(b.name, 120)
    const company  = line(b.company, 160)
    const email    = line(b.email, 200)
    const phone    = line(b.phone, 60)
    const topic    = line(b.topic, 80)
    const quantity = line(b.quantity, 60)
    const wishDate = /^\d{4}-\d{2}-\d{2}$/.test(String(b.wish_date || '')) ? String(b.wish_date) : ''
    const message  = String(b.message ?? '').trim().slice(0, 4000)

    if (!name || !topic || !message) return json({ error: 'Bitte Name, Thema und Nachricht angeben.' }, 400)
    if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/.test(email)) return json({ error: 'Bitte eine gültige E-Mail-Adresse angeben.' }, 400)

    const apiKey = Deno.env.get('RESEND_API_KEY')
    if (!apiKey) return json({ error: 'E-Mail-Versand ist nicht eingerichtet.' }, 500)

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: setting } = await admin.from('settings').select('value').eq('key', 'order_notification_emails').maybeSingle()
    const recipients: string[] = Array.isArray(setting?.value) && setting!.value.length
      ? setting!.value
      : [Deno.env.get('REPLY_TO_EMAIL') || 'office@made2meant.com']

    const row = (l: string, v: string) => v
      ? `<tr><td style="padding:4px 14px 4px 0;color:#8a8580;vertical-align:top;white-space:nowrap">${l}</td><td style="padding:4px 0">${esc(v)}</td></tr>` : ''
    const dateDe = wishDate ? wishDate.split('-').reverse().join('.') : ''

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: Deno.env.get('ORDER_FROM_EMAIL') || 'Tinkertraum <onboarding@resend.dev>',
        to: recipients,
        reply_to: email,
        subject: `Neue Anfrage: ${topic}${company ? ' – ' + company : ''}`,
        html: `
          <div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#2B120E">
            <p style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#CB6843;margin:0 0 6px">Sonstige Anfragen</p>
            <h2 style="margin:0 0 14px;color:#2B120E">${esc(topic)}</h2>
            <table style="font-size:14px;border-collapse:collapse">
              ${row('Name', name)}${row('Firma', company)}${row('E-Mail', email)}${row('Telefon', phone)}
              ${row('Stückzahl', quantity)}${row('Wunschtermin', dateDe)}
            </table>
            <div style="margin:18px 0 0;padding:14px 16px;background:#F2EDDC;border-radius:10px;font-size:14px;line-height:1.6;white-space:pre-wrap">${esc(message)}</div>
            <p style="margin:18px 0 0;font-size:12px;color:#8a8580">Einfach auf diese E-Mail antworten – die Antwort geht direkt an ${esc(email)}.</p>
          </div>`,
      }),
    })
    if (!res.ok) return json({ error: 'E-Mail konnte nicht gesendet werden.', detail: (await res.text()).slice(0, 200) }, 502)
    return json({ ok: true })
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500)
  }
})
