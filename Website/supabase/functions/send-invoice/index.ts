// ============================================================
// Finanzen — ausgestellte Rechnung per E-Mail an den Kunden senden
//   Aufruf aus /admin/finanzen.html (Knopf „Per E-Mail senden“).
//   Das PDF kommt aus dem Browser mit, hier wird nichts erzeugt.
//
// Deploy:  supabase functions deploy send-invoice        (JWT-Prüfung bleibt AN)
// Secrets: RESEND_API_KEY, ORDER_FROM_EMAIL, optional REPLY_TO_EMAIL, SITE_URL
//
// Sicherheit:
//   * Nur angemeldete Admins mit zweitem Faktor: Die Rechnung wird mit dem
//     Zugang der aufrufenden Person gelesen. Die Datenbank (is_admin_mfa)
//     gibt sie sonst gar nicht heraus, dann wird auch nichts gesendet.
//   * Nur ausgestellte Rechnungen und Stornorechnungen, keine Entwürfe.
//   * Anhang: genau ein PDF, höchstens 6 MB, der Dateianfang wird geprüft.
//   * Jeder Versand steht danach im Protokoll (fin_audit).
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
const line = (v: unknown, max: number) => String(v ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max)
const mailOk = (s: string) => /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/.test(s)

const MARKEN: Record<string, { name: string; logo: string; hoch: number }> = {
  made2meant:  { name: 'made2meant',  logo: '/assets/images/logo-terracotta.png',  hoch: 56 },
  tinkertraum: { name: 'Tinkertraum', logo: '/assets/images/logo-tinkertraum.png', hoch: 34 },
}
const MAX_BASE64 = 8_200_000   // rund 6 MB

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Nicht erlaubt.' }, 405)
  try {
    const auth = req.headers.get('Authorization') || ''
    if (!auth) return json({ error: 'Bitte neu anmelden.' }, 401)
    const b = await req.json()

    const id = String(b.invoice_id || '')
    if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: 'Rechnung fehlt.' }, 400)
    const to = line(b.to, 200)
    if (!mailOk(to)) return json({ error: 'Bitte eine gültige E-Mail-Adresse angeben.' }, 400)
    const subject = line(b.subject, 200)
    const text = String(b.text ?? '').replace(/\r\n/g, '\n').trim().slice(0, 4000)
    if (!subject || !text) return json({ error: 'Bitte Betreff und Text angeben.' }, 400)

    const pdf = String(b.pdf ?? '')
    if (!pdf) return json({ error: 'Das PDF der Rechnung fehlt.' }, 400)
    if (pdf.length > MAX_BASE64) return json({ error: 'Das PDF ist zu groß (höchstens 6 MB).' }, 400)
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(pdf)) return json({ error: 'Das PDF ist ungültig.' }, 400)
    let kopf = ''
    try { kopf = atob(pdf.slice(0, 8)) } catch { return json({ error: 'Das PDF ist ungültig.' }, 400) }
    if (!kopf.startsWith('%PDF-')) return json({ error: 'Als Anhang ist nur ein PDF erlaubt.' }, 400)

    // Mit dem Zugang der aufrufenden Person lesen: nur Admins mit zweitem Faktor bekommen eine Zeile
    const url = Deno.env.get('SUPABASE_URL')!
    const user = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } })
    const { data: inv, error: invErr } = await user.from('fin_invoices')
      .select('id, number, status, kind, brand, cancels_id').eq('id', id).maybeSingle()
    if (invErr || !inv) return json({ error: 'Keine Berechtigung oder Rechnung nicht gefunden.' }, 403)
    if (inv.status === 'draft' || !inv.number) return json({ error: 'Entwürfe können nicht versendet werden. Bitte die Rechnung zuerst ausstellen.' }, 400)

    // Eine Stornorechnung trägt die Marke der Rechnung, die sie storniert
    let brand = inv.brand
    if (inv.cancels_id) {
      const { data: orig } = await user.from('fin_invoices').select('brand').eq('id', inv.cancels_id).maybeSingle()
      if (orig?.brand) brand = orig.brand
    }
    const marke = MARKEN[brand] || MARKEN.made2meant

    const { data: set } = await user.from('fin_settings').select('value').eq('id', 1).maybeSingle()
    const firma = (set?.value || {}) as Record<string, string>
    const eigene = mailOk(String(firma.email || '')) ? String(firma.email) : (Deno.env.get('REPLY_TO_EMAIL') || 'office@made2meant.com')

    const apiKey = Deno.env.get('RESEND_API_KEY')
    if (!apiKey) return json({ error: 'E-Mail-Versand ist nicht eingerichtet.' }, 500)

    // Absender: dieselbe geprüfte Adresse wie bei den Shop-Mails, nur der Name wechselt mit der Marke
    const von = Deno.env.get('ORDER_FROM_EMAIL') || 'Tinkertraum <onboarding@resend.dev>'
    const adresse = (/<([^>]+)>/.exec(von)?.[1] || von).trim()
    const seite = (Deno.env.get('SITE_URL') || 'https://tinkertraum.com').replace(/\/$/, '')
    const datei = String(inv.number).replace(/[^A-Za-z0-9._-]+/g, '-')

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: `${marke.name} <${adresse}>`,
        to: [to],
        ...(b.copy ? { bcc: [eigene] } : {}),
        reply_to: eigene,
        subject,
        text,
        attachments: [{ filename: `${inv.kind === 'storno' ? 'Stornorechnung' : 'Rechnung'}-${datei}.pdf`, content: pdf }],
        html: `
          <div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#2B120E">
            <img src="${seite}${marke.logo}" alt="${esc(marke.name)}" height="${marke.hoch}" style="display:block;height:${marke.hoch}px;width:auto;margin:0 0 22px;border:0">
            <div style="font-size:15px;line-height:1.65;white-space:pre-wrap">${esc(text)}</div>
            <p style="margin:26px 0 0;padding-top:12px;border-top:1px solid #e6dfcf;font-size:12px;line-height:1.5;color:#8a8580">
              ${[firma.name, firma.street, [firma.zip, firma.city].filter(Boolean).join(' ')].filter(Boolean).map(esc).join(' · ')}</p>
          </div>`,
      }),
    })
    if (!res.ok) return json({ error: 'E-Mail konnte nicht gesendet werden.', detail: (await res.text()).slice(0, 200) }, 502)

    // Protokoll. Ein Fehler hier ändert nichts daran, dass die Mail draußen ist.
    try {
      const { data: wer } = await user.auth.getUser()
      const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
      await admin.from('fin_audit').insert({
        user_id: wer?.user?.id ?? null, user_email: wer?.user?.email ?? null,
        table_name: 'fin_invoices', row_id: inv.id, action: 'MAIL',
        new_row: { number: inv.number, to, subject, copy: !!b.copy },
      })
    } catch (_) { /* nur Protokoll */ }

    return json({ ok: true })
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500)
  }
})
