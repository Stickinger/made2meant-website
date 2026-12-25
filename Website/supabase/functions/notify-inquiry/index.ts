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
//   * sind Anhänge (Logo, Vorschaubild der Firmen-Website) nur als PNG, JPG oder WebP erlaubt,
//     höchstens 2 Stück und zusammen höchstens 6 MB; der Dateianfang wird geprüft.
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

// Anhänge prüfen. Gibt die Liste für Resend zurück oder einen Fehlertext.
const MAX_ANHAENGE = 2, MAX_BASE64 = 8_200_000   // rund 6 MB Dateien
function anhaenge(v: unknown): { filename: string; content: string }[] | string {
  if (v == null) return []
  if (!Array.isArray(v) || v.length > MAX_ANHAENGE) return 'Zu viele Anhänge.'
  const aus: { filename: string; content: string }[] = []
  let gesamt = 0
  for (const a of v) {
    const data = String(a?.data ?? '')
    gesamt += data.length
    if (!data || gesamt > MAX_BASE64) return 'Der Anhang ist zu groß (höchstens 6 MB).'
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return 'Der Anhang ist ungültig.'
    let kopf: Uint8Array
    try { kopf = Uint8Array.from(atob(data.slice(0, 24)), (c) => c.charCodeAt(0)) } catch { return 'Der Anhang ist ungültig.' }
    const png = kopf[0] === 0x89 && kopf[1] === 0x50 && kopf[2] === 0x4e && kopf[3] === 0x47
    const jpg = kopf[0] === 0xff && kopf[1] === 0xd8 && kopf[2] === 0xff
    const webp = kopf[0] === 0x52 && kopf[1] === 0x49 && kopf[2] === 0x46 && kopf[3] === 0x46 && kopf[8] === 0x57 && kopf[9] === 0x45 && kopf[10] === 0x42 && kopf[11] === 0x50
    if (!png && !jpg && !webp) return 'Als Anhang sind nur PNG, JPG oder WebP erlaubt.'
    const endung = png ? 'png' : jpg ? 'jpg' : 'webp'
    const stamm = String(a?.name ?? '').replace(/\.[A-Za-z0-9]{1,5}$/, '').replace(/[^A-Za-z0-9äöüÄÖÜß _-]+/g, '_').trim().slice(0, 60) || 'anhang'
    aus.push({ filename: `${stamm}.${endung}`, content: data })
  }
  return aus
}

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

    const dateien = anhaenge(b.attachments)
    if (typeof dateien === 'string') return json({ error: dateien }, 400)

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
        ...(dateien.length ? { attachments: dateien } : {}),
        html: `
          <div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#2B120E">
            <p style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#CB6843;margin:0 0 6px">Sonstige Anfragen</p>
            <h2 style="margin:0 0 14px;color:#2B120E">${esc(topic)}</h2>
            <table style="font-size:14px;border-collapse:collapse">
              ${row('Name', name)}${row('Firma', company)}${row('E-Mail', email)}${row('Telefon', phone)}
              ${row('Stückzahl', quantity)}${row('Wunschtermin', dateDe)}
            </table>
            <div style="margin:18px 0 0;padding:14px 16px;background:#F2EDDC;border-radius:10px;font-size:14px;line-height:1.6;white-space:pre-wrap">${esc(message)}</div>
            ${dateien.length ? `<p style="margin:14px 0 0;font-size:13px">Im Anhang: ${dateien.map((d) => esc(d.filename)).join(', ')}</p>` : ''}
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
