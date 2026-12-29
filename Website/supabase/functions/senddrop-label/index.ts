// ============================================================
// Tinkertraum — Senddrop Versandlabel erstellen
// Deploy:  supabase functions deploy senddrop-label
//          (OHNE --no-verify-jwt, damit nur eingeloggte Nutzer aufrufen können)
// Secret:  supabase secrets set SENDDROP_API_TOKEN=xxxxxxxx
//
// Ablauf laut Senddrop-API (https://api.senddrop.com/swagger-ui/index.html):
//   1) POST /api/v1/shipments            → legt Sendung UND Label in einem Schritt an
//                                          (Antwort: id, carrierTrackingId, trackingLink, labelPdfBase64)
//   2) POST /api/v1/shipments/{id}/label → nur nötig, wenn die Sendung noch kein Label hat
//   3) GET  /api/v1/shipments/{id}/label → Label als Base64-PDF (auch zum späteren Drucken)
//
// Aufrufarten (Feld "mode"):
//   (leer)   Label erstellen. carrierType leer = automatisch: Österreich → POST_AT, sonst GLS.
//   "pdf"    Label einer Bestellung, die schon eines hat, nochmal als PDF holen (kostet nichts).
//   auto:true  kommt vom Stripe-Webhook nach der Zahlung: macht nichts, wenn schon ein Label da ist.
//
// Nur Admins (Tabelle admins) oder der eigene Stripe-Webhook (Service-Schlüssel) dürfen die Funktion auslösen.
//
// DATENSCHUTZ: E-Mail und Telefon gehen nur an den Paketdienst, wenn der
// Kunde an der Kasse eingewilligt hat (orders.shipping_notify_consent).
// Sonst nur Name + Lieferadresse.
// ============================================================
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0'

const SD_BASE = 'https://api.senddrop.com'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
function json(obj: unknown, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
}
// Senddrop erwartet den Ländercode (AT, DE …), nicht den ausgeschriebenen Namen
function countryCode(c: unknown) {
  const v = String(c || '').trim()
  if (/^[A-Za-z]{2}$/.test(v)) return v.toUpperCase()
  const map: Record<string, string> = { 'österreich': 'AT', 'oesterreich': 'AT', 'austria': 'AT', 'deutschland': 'DE', 'germany': 'DE', 'schweiz': 'CH', 'switzerland': 'CH', 'italien': 'IT', 'italy': 'IT' }
  return map[v.toLowerCase()] || 'AT'
}

const SENDER = { companyName: 'Made2Meant GmbH', street: 'Franz-Broschek-Platz', houseNumber: '5a', postalCode: '2514', city: 'Möllersdorf', country: 'AT' }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const { order_id, carrierType: wantedCarrier, weightGrams, phone, diagnose, mode, auto } = await req.json()
    if (!diagnose && !order_id) return json({ error: 'order_id ist nötig' }, 400)

    const url = Deno.env.get('SUPABASE_URL')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const service = createClient(url, serviceKey)

    // ── Berechtigung: Admin – oder interner Aufruf des Stripe-Webhooks mit dem Service-Schlüssel ──
    const authHeader = req.headers.get('Authorization') || ''
    const internal = authHeader === 'Bearer ' + serviceKey
    if (!internal) {
      const caller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authHeader } } })
      const { data: { user } } = await caller.auth.getUser()
      if (!user) return json({ error: 'Nicht eingeloggt' }, 401)
      const { data: adminRow } = await service.from('admins').select('user_id').eq('user_id', user.id).maybeSingle()
      if (!adminRow) return json({ error: 'Keine Admin-Berechtigung' }, 403)
    }

    const token = Deno.env.get('SENDDROP_API_TOKEN')
    if (!token) return json({ error: 'SENDDROP_API_TOKEN ist nicht gesetzt (Secret in Supabase hinterlegen).' }, 500)
    const sdHeaders = { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json', 'Accept': 'application/json' }
    const sdGet = async (p: string) => {
      const r = await fetch(SD_BASE + p, { headers: sdHeaders })
      const t = await r.text()
      let body: any = t.slice(0, 1500)
      try { body = JSON.parse(t) } catch (_) { /* Text lassen */ }
      return { ok: r.ok, status: r.status, body }
    }
    // Label als Base64-PDF holen (kostet nichts)
    const labelPdf = async (id: string): Promise<string | null> => {
      try { const r = await sdGet(`/api/v1/shipments/${id}/label?labelFileFormat=PDF`); return (r.ok && r.body?.labelPdfBase64) || null } catch (_) { return null }
    }

    // ── Diagnose (nur lesend, legt KEINE Sendung an) ──
    if (diagnose) {
      return json({
        carriersAvailable: await sdGet('/api/v1/organization/carriers/available'),
        brands: await sdGet('/api/v1/organization/brands'),
      })
    }

    // ── Bestellung laden ──
    const { data: order, error } = await service.from('orders').select('*').eq('id', order_id).single()
    if (error || !order) return json({ error: 'Bestellung nicht gefunden' }, 404)

    // ── Nur das PDF eines vorhandenen Labels (zum Drucken) ──
    if (mode === 'pdf') {
      if (!order.senddrop_shipment_id) return json({ error: 'Für diese Bestellung gibt es noch kein Label.' }, 400)
      const pdfBase64 = await labelPdf(order.senddrop_shipment_id)
      if (!pdfBase64) return json({ error: 'Das Label konnte nicht geladen werden – bitte direkt in Senddrop öffnen.' }, 502)
      return json({ ok: true, shipmentId: order.senddrop_shipment_id, tracking: order.tracking_number, trackingLink: order.tracking_link, pdfBase64 })
    }

    // Automatik (nach der Zahlung): nie ein zweites Label anlegen
    if (auto && order.senddrop_shipment_id) return json({ ok: true, skipped: 'Label gibt es schon', shipmentId: order.senddrop_shipment_id })

    // ── Versanddienst: gewählt – oder automatisch nach Land (Österreich → Post, sonst GLS) ──
    const country = countryCode(order.country)
    let carrierType = String(wantedCarrier || '').trim()
    if (!carrierType) {
      if (country === 'AT') carrierType = 'POST_AT'
      else {
        carrierType = 'GLS_AT'
        try {   // den GLS-Dienst nehmen, der im Senddrop-Konto wirklich freigeschaltet ist
          const av = await sdGet('/api/v1/organization/carriers/available')
          const types: string[] = (Array.isArray(av.body) ? av.body : []).map((c: any) => String(c?.carrierType || ''))
          const pick = ['GLS_AT', 'GLS_AT_SMALL', 'GLS_DE', 'GLS_DE_SMALL'].find(t => types.includes(t))
          if (pick) carrierType = pick
          else if (types.length) return json({ error: 'Im Senddrop-Konto ist kein GLS-Versand (Zustellung) freigeschaltet.', detail: 'Freigeschaltet: ' + types.join(', ') }, 400)
        } catch (_) { /* dann mit GLS_AT versuchen */ }
      }
    }

    // Straße & Hausnummer trennen (Bestellung speichert beides in einem Feld)
    const addr = String(order.address || '').trim()
    const m = addr.match(/^(.*?)[\s,]+(\d+\s*[a-zA-Z]?(?:[\/-]\d+\w*)?)$/)
    const street = m ? m[1].trim() : addr
    const houseNumber = m ? m[2].replace(/\s+/g, '') : ''

    const weight = Number(weightGrams) > 0 ? Math.round(Number(weightGrams)) : 500
    const mayNotify = order.shipping_notify_consent === true

    // 1) Sendung + Label anlegen.
    // idempotencyKey: derselbe Auftrag (z.B. Doppelklick, wiederholtes Stripe-Event) erzeugt bei Senddrop kein zweites Label.
    // Hat die Bestellung schon ein Label und der Admin will bewusst ein neues, zählt die alte Sendungs-ID mit.
    const createRes = await fetch(SD_BASE + '/api/v1/shipments?includeLabelPdf=true&labelFileFormat=PDF', {
      method: 'POST', headers: sdHeaders,
      body: JSON.stringify({
        carrierType,
        idempotencyKey: `${order.id}:${carrierType}:${order.senddrop_shipment_id || 'erstes'}`,
        // Senddrop erwartet totalWeight in KILOGRAMM (Admin gibt Gramm ein)
        totalWeight: Math.round(weight) / 1000,
        recipientName: [order.first_name, order.last_name].filter(Boolean).join(' ') || undefined,
        recipientEmail: mayNotify ? (order.email || undefined) : undefined,
        recipientPhoneNumber: mayNotify ? ((phone && String(phone).trim()) || undefined) : undefined,
        reference: order.order_number || '#' + String(order.id).slice(0, 8).toUpperCase(),
        recipientAddress: {
          firstName: order.first_name || undefined,
          lastName: order.last_name || undefined,
          street: street || undefined,
          houseNumber: houseNumber || undefined,
          postalCode: order.zip || undefined,
          city: order.city || undefined,
          country,
        },
        senderAddress: SENDER,
      }),
    })
    const createText = await createRes.text()
    if (!createRes.ok) return json({ error: 'Senddrop: Sendung anlegen fehlgeschlagen', status: createRes.status, detail: createText.slice(0, 700) }, 502)
    let shipment: any
    try { shipment = JSON.parse(createText) } catch { return json({ error: 'Senddrop: unerwartete Antwort beim Anlegen', detail: createText.slice(0, 300) }, 502) }
    const shipmentId = shipment?.id
    if (!shipmentId) return json({ error: 'Senddrop: keine Sendungs-ID erhalten', detail: JSON.stringify(shipment).slice(0, 300) }, 502)

    // Sofort in der Bestellung merken – ab hier existiert die Sendung, auch wenn ein späterer Schritt scheitert
    let tracking: string | null = shipment?.carrierTrackingId ?? null, trackingLink: string | null = shipment?.trackingLink ?? null
    const save = () => service.from('orders').update({
      senddrop_shipment_id: shipmentId, tracking_number: tracking, tracking_link: trackingLink,
      shipping_carrier: carrierType, label_created_at: new Date().toISOString(),
    }).eq('id', order_id)
    await save()

    // 2) Label nur dann eigens anfordern, wenn die Sendung noch keines hat.
    //    „already_has_label“ ist kein Fehler: Das Label wurde schon in Schritt 1 erstellt.
    let pdfBase64: string | null = shipment?.labelPdfBase64 || null
    if (!shipment?.hasLabel && !pdfBase64 && !tracking) {
      const labelRes = await fetch(`${SD_BASE}/api/v1/shipments/${shipmentId}/label?includeLabelPdf=true&labelFileFormat=PDF`, { method: 'POST', headers: sdHeaders })
      const t = await labelRes.text()
      if (!labelRes.ok && !/already_has_label/i.test(t)) {
        return json({ error: 'Senddrop: Die Sendung wurde angelegt, aber das Label konnte nicht erstellt werden', status: labelRes.status, detail: t.slice(0, 700), shipmentId }, 502)
      }
      try { const l = JSON.parse(t); pdfBase64 = l?.labelPdfBase64 || pdfBase64; tracking = l?.carrierTrackingId ?? tracking } catch (_) { /* ok */ }
    }

    // 3) Tracking und PDF nachladen, falls sie noch fehlen
    if (!tracking || !trackingLink) {
      try { const det = await sdGet(`/api/v1/shipments/${shipmentId}`); if (det.ok) { tracking = det.body?.carrierTrackingId ?? tracking; trackingLink = det.body?.trackingLink ?? trackingLink; pdfBase64 = pdfBase64 || det.body?.labelPdfBase64 || null } } catch (_) { /* optional */ }
      await save()
    }
    if (!pdfBase64 && !auto) pdfBase64 = await labelPdf(shipmentId)

    return json({
      ok: true, shipmentId, carrierType, tracking, trackingLink, pdfBase64: auto ? null : pdfBase64,
      ...(mayNotify ? {} : { notice: 'Ohne Einwilligung des Kunden wurden E-Mail/Telefon nicht an den Paketdienst übermittelt.' }),
    })
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500)
  }
})
