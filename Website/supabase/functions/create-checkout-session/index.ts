// ============================================================
// Tinkertraum — Stripe Checkout Session erstellen
// Deploy:  supabase functions deploy create-checkout-session
// Secrets: supabase secrets set STRIPE_SECRET_KEY=sk_live_...
// (SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY werden automatisch gesetzt)
//
// SICHERHEIT: Die Preise werden serverseitig aus den echten Produktdaten
// nachgerechnet (Grundpreis + gewählte Stickstellen). Manipulierte Beträge
// aus dem Browser werden ignoriert.
//
// Mit { transfer: true } (Überweisung/Vorkasse) wird nur nachgerechnet
// und die Bestellung korrigiert — ohne Stripe-Session.
// ============================================================
import Stripe from 'https://esm.sh/stripe@16.9.0?target=denonext'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY') ?? '', { apiVersion: '2024-06-20' })

function json(obj: unknown, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const { order_id, success_url, cancel_url, transfer } = await req.json()
    if (!order_id) return json({ error: 'order_id fehlt' }, 400)

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: order, error } = await admin
      .from('orders').select('*, order_items(*)').eq('id', order_id).single()
    if (error || !order) return json({ error: 'Bestellung nicht gefunden' }, 404)
    if (order.status !== 'pending') return json({ error: 'Bestellung ist nicht offen' }, 400)

    // Echte Produktdaten laden (Preise + Stickstellen)
    const productIds = [...new Set((order.order_items || []).map((i: any) => i.product_id).filter(Boolean))]
    const productMap: Record<string, any> = {}
    if (productIds.length) {
      const { data: prods } = await admin.from('products').select('id, slug, name, price, positions, bundle_items, motifs, options').in('id', productIds)
      for (const p of prods || []) productMap[p.id] = p
    }

    // ── Lager & Preis je Farbe (Admin → „Farben & Fotos“): liegen in der Farbe-Option des Produkts
    //    options: [{ name: 'Farbe', values: [...], stock: { Farbe: n }, price: { Farbe: € } }]
    //    Lager nicht gesetzt = unbegrenzt, 0 = ausverkauft. Preis nicht gesetzt = Grundpreis.
    //    Identisch halten mit product.html (colorStock / basePrice); abgezogen wird in stripe-webhook.
    function colorOf(p: any, opts: any): { name: string, stock: number | null, price: number | null } | null {
      const co = (Array.isArray(p?.options) ? p.options : []).find((o: any) => /kappe|farbe/i.test(String(o?.name || '')))
      if (!co) return null
      const name = String((opts || {})[co.name] ?? '')
      if (!name) return null
      const st = co.stock ? co.stock[name] : undefined
      const pr = co.price ? Number(co.price[name]) : 0
      return {
        name,
        stock: (st === undefined || st === null || st === '') ? null : Math.max(0, Math.floor(Number(st) || 0)),
        price: pr > 0 ? pr : null,
      }
    }
    // Größen-Pflicht: Produkte mit mehreren Größen können nur mit einer gültigen Größe bestellt werden
    for (const i of (order.order_items || [])) {
      const p = i.product_id ? productMap[i.product_id] : null
      const so = (Array.isArray(p?.options) ? p.options : []).find((o: any) => /^(gr(ö|oe)(ß|ss)en?|size)$/i.test(String(o?.name || '').trim()) && (o.values || []).length > 1)
      if (so && !so.values.includes((i.options || {})[so.name])) {
        return json({ error: `Bei „${String(p.name || i.name)}“ fehlt die Größe. Bitte nimm das Produkt aus dem Warenkorb und lege es mit gewählter Größe neu hinein.` }, 409)
      }
    }

    // Reicht der Bestand? (Mengen derselben Farbe über alle Positionen zusammenzählen)
    const wanted: Record<string, { label: string, qty: number, stock: number }> = {}
    for (const i of (order.order_items || [])) {
      const p = i.product_id ? productMap[i.product_id] : null
      const c = p ? colorOf(p, i.options) : null
      if (!c || c.stock === null) continue
      const key = p.id + '|' + c.name
      if (!wanted[key]) wanted[key] = { label: String(p.name || i.name) + ' in ' + c.name, qty: 0, stock: c.stock }
      wanted[key].qty += Math.max(1, parseInt(i.quantity) || 1)
    }
    for (const w of Object.values(wanted)) {
      if (w.qty > w.stock) {
        return json({ error: w.stock === 0
          ? `${w.label} ist leider gerade ausverkauft. Bitte nimm es aus dem Warenkorb oder wähle eine andere Farbe.`
          : `${w.label} ist nur noch ${w.stock}× verfügbar. Bitte passe die Menge im Warenkorb an.` }, 409)
      }
    }

    // Bestickung: fixer Preis 9,90 € pro Stelle; Geschenk-Set-Staffel
    // (jede weitere Bestickung 2,00 € günstiger, Floor 3,90 €) — identisch zur Website.
    const STITCH_PRICE = 9.90
    // Zweite Textzeile (+5,90 €) – identisch halten mit product.html (LINE2_PRICE); Option-Wert: "Zeile 1: … | Zeile 2: …"
    const LINE2_PRICE = 5.90
    // Motiv-Katalog – identisch halten mit js/motif-catalog.js (Preisliste: klein +5,90 €, groß +9,90 €)
    const MOTIF_PRICES: Record<string, number> = { klein: 5.90, gross: 9.90 }
    const GROSS = ['M1', 'M2', 'M3', 'M5', 'M7', 'M8', 'M9', 'T1', 'T3', 'T4', 'T7', 'T9', 'T16', 'D2', 'D4', 'D6', 'D7', 'G1', 'G2',
      'M14', 'T24', 'D10', 'G3']
    const KLEIN = ['M4', 'M6', 'M10', 'M11', 'M12',
      'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8', 'C9', 'C10', 'C11', 'C12', 'C13', 'C14', 'C15', 'C16',
      'T2', 'T5', 'T6', 'T8', 'T11', 'T12', 'T13', 'T14', 'T15', 'T17', 'D1', 'D3', 'D5', 'D8', 'D9', 'B1', 'B2', 'B3', 'B4',
      'M13', 'C17', 'C18', 'C19', 'C20', 'T18', 'T19', 'T20', 'T21', 'T22', 'T23', 'T25', 'T26', 'T27', 'T28', 'T29', 'T30',
      'T31', 'T32', 'T33', 'T34', 'T35', 'T36', 'T37', 'D11',
      // neue Vorlage A1–A24 (die alten Nummern oben bleiben nur für ältere Warenkörbe gültig)
      'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'A10', 'A11', 'A12', 'A13', 'A14', 'A15', 'A16', 'A17', 'A18',
      'A19', 'A20', 'A21', 'A22', 'A23', 'A24']
    const MOTIF_CATALOG_SIZES: Record<string, string> = {}
    for (const c of GROSS) MOTIF_CATALOG_SIZES[c] = 'gross'
    for (const c of KLEIN) MOTIF_CATALOG_SIZES[c] = 'klein'
    // Motivpreise je Textil – identisch halten mit product.html (motifTier / MOTIF_TIER_PRICES):
    // nur große Motive (alle 9,90 €) bzw. nur kleine (alle 5,90 €); sonst Katalog (klein/groß).
    const MOTIF_TIER_PRICES: Record<string, number> = { klein: 5.90, gross: 9.90 }
    function motifTier(key: unknown): string | null {
      const k = String(key || '').toLowerCase()
      if (/kapuzenhandtuch|musselindecke|strickdecke|rucksack|kuscheltuch|schmusetuch/.test(k)) return 'gross'
      if (/musselintuch|l(ä|ae|a)tzchen/.test(k)) return 'klein'
      return null
    }
    // Seit Ende 2026 wählt der Kunde je Motiv klein oder groß – die Größe steht hinten im Namen: „A8 Otter (groß)".
    // Ohne Größenangabe (ältere Warenkörbe) gilt die frühere Regel (Textil bzw. Katalog).
    function labelSize(label: string): string | null {
      if (/\((gro(ß|ss)|large)\)\s*$/i.test(label)) return 'gross'
      if (/\((klein|small)\)\s*$/i.test(label)) return 'klein'
      return null
    }
    function catalogMotifPrice(code: string, tier: string | null): number {
      if (!(code in MOTIF_CATALOG_SIZES)) return 0
      return tier ? MOTIF_TIER_PRICES[tier] : MOTIF_PRICES[MOTIF_CATALOG_SIZES[code]]
    }
    // Stückpreis serverseitig nach DEN GLEICHEN Regeln wie die Website nachrechnen
    // (Grundpreis aus den Produktdaten + Bestickung nach Regel + Motive).
    function trueUnitPrice(item: any): number {
      const p = item.product_id ? productMap[item.product_id] : null
      if (!p) return Number(item.price) || 0 // kein Produktbezug → gespeicherten Preis nutzen
      const opts = item.options || {}
      const base = colorOf(p, opts)?.price ?? (Number(p.price) || 0)   // eigener Preis der Farbe, sonst Grundpreis
      // Ohne Bestickung → nur Grundpreis
      if (opts['Bestickung'] === 'Ohne Bestickung') return base
      // Anzahl gewählter Stickstellen = Positionen, deren Label als Option-Key vorkommt
      const nPos = (p.positions || []).filter(
        (pos: any) => Object.prototype.hasOwnProperty.call(opts, pos.label),
      ).length
      const isSet = Array.isArray(p.bundle_items) && p.bundle_items.filter((x: any) => x && x.name).length > 0
      let embroidery = 0
      for (let k = 1; k <= nPos; k++) embroidery += isSet ? Math.max(STITCH_PRICE - (k - 1) * 2, 3.90) : STITCH_PRICE
      for (const pos of (p.positions || [])) {
        if (Object.prototype.hasOwnProperty.call(opts, pos.label) && /^Zeile 1: .* \| Zeile 2: ./.test(String(opts[pos.label]))) embroidery += LINE2_PRICE
      }
      // Sets (mehrere Stickstellen): das Textil der Stickstelle bestimmt den Motivpreis, sonst das Produkt
      const multi = (p.positions || []).length > 1
      // Motive (aus product.motifs; options['Motive'] = "Label, Label")
      let motifAdd = 0
      const motifPrices: number[] = []
      const ownByLabel: Record<string, number> = {}
      for (const m of (p.motifs || [])) ownByLabel[String(m.label || '').trim()] = Number(m.price) || 0
      if (opts['Motive']) {
        const byLabel = ownByLabel
        for (const label of String(opts['Motive']).split(',').map((s) => s.trim()).filter(Boolean)) {
          if (label in byLabel) { motifPrices.push(byLabel[label]); continue }
          // Motiv-Katalog (js/motif-catalog.js): Label beginnt mit dem Code, z.B. "M7 Feuerdrache"
          const code = label.split(' ')[0]
          motifPrices.push(catalogMotifPrice(code, labelSize(label) || (multi ? null : motifTier(p.slug))))
        }
        motifAdd = motifPrices.reduce((s, x) => s + x, 0)
      }
      // Nur Motiv (ohne Text): die Stickerei (9,90 €) enthält das erste Motiv – das teuerste wird angerechnet.
      // Identisch halten mit product.html (motifOnly / NO_TEXT_LABEL).
      const selected = (p.positions || []).filter((pos: any) => Object.prototype.hasOwnProperty.call(opts, pos.label))
      const motifOnly = selected.length > 0 && motifPrices.length > 0 &&
        selected.every((pos: any) => String(opts[pos.label]) === 'Nur Motiv – ohne Text')
      if (motifOnly) motifAdd -= Math.max(...motifPrices)
      // Sets: jedes Textil hat eigene Motive – options['<Textil> – Motive'] (Textil = Stickstellen-Label ohne „Bestickung").
      // Identisch halten mit product.html (texName / handleAddToCart).
      const texName = (l: any) => String(l || '').replace(/\s*[-–]?\s*Bestickung\s*$/i, '').trim() || String(l || '')
      for (const pos of selected) {
        const list = opts[texName(pos.label) + ' – Motive']
        if (!list) continue
        const pr: number[] = []
        for (const label of String(list).split(',').map((s) => s.trim()).filter(Boolean)) {
          if (label in ownByLabel) { pr.push(ownByLabel[label]); continue }
          const code = label.split(' ')[0]
          pr.push(catalogMotifPrice(code, labelSize(label) || motifTier(multi ? texName(pos.label) : p.slug)))
        }
        let add = pr.reduce((s, x) => s + x, 0)
        if (pr.length && String(opts[pos.label]) === 'Nur Motiv – ohne Text') add -= Math.max(...pr)
        motifAdd += add
      }
      return base + embroidery + motifAdd
    }

    let subtotal = 0
    const itemFixes: { id: string, price: number, quantity: number }[] = []
    const line_items = (order.order_items || []).map((i: any) => {
      const unit = Math.round(trueUnitPrice(i) * 100) / 100
      const qty = Math.max(1, parseInt(i.quantity) || 1)
      subtotal += unit * qty
      if (unit !== Number(i.price) || qty !== i.quantity) itemFixes.push({ id: i.id, price: unit, quantity: qty })
      return {
        price_data: { currency: 'eur', product_data: { name: i.name }, unit_amount: Math.round(unit * 100) },
        quantity: qty,
      }
    })

    subtotal = Math.round(subtotal * 100) / 100

    // Versand serverseitig bestimmen (frei ab 59 € – gleiche Grenze wie FREE_SHIPPING_THRESHOLD in js/cart.js)
    const shipping = subtotal >= 59 ? 0 : 3.90
    if (shipping > 0) {
      line_items.push({
        price_data: { currency: 'eur', product_data: { name: 'Versand' }, unit_amount: Math.round(shipping * 100) },
        quantity: 1,
      })
    }

    // Rabattcode serverseitig prüfen und anwenden (Browser-Angaben werden ignoriert)
    // (gleiche DB-Funktion wie an der Kasse — gleiche Regeln, Groß/Klein egal)
    let discountAmount = 0
    let appliedCode: string | null = null
    if (order.discount_code) {
      const { data: dc } = await admin.rpc('validate_discount', { p_code: order.discount_code, p_subtotal: subtotal })
      if (dc?.valid) {
        discountAmount = Math.round((Number(dc.amount) || 0) * 100) / 100
        appliedCode = dc.code
      }
    }

    // Stückpreise in den Positionen korrigieren, damit Admin, Mail und
    // Danke-Seite dieselben Beträge zeigen, die tatsächlich berechnet werden
    for (const f of itemFixes) {
      await admin.from('order_items').update({ price: f.price, quantity: f.quantity }).eq('id', f.id)
    }

    const total = Math.round((Math.max(0, subtotal - discountAmount) + shipping) * 100) / 100
    // Bestellung auf die geprüften Beträge korrigieren
    await admin.from('orders')
      .update({ subtotal, shipping, discount_code: appliedCode, discount_amount: discountAmount, total })
      .eq('id', order_id)

    if (transfer) return json({ ok: true, subtotal, shipping, discount_amount: discountAmount, total })

    let discounts: { coupon: string }[] | undefined
    if (discountAmount > 0) {
      const coupon = await stripe.coupons.create({
        amount_off: Math.round(discountAmount * 100),
        currency: 'eur',
        duration: 'once',
        name: 'Rabatt ' + appliedCode,
      })
      discounts = [{ coupon: coupon.id }]
    }

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer_email: order.email || undefined,
      line_items,
      discounts,
      success_url,
      cancel_url,
      metadata: { order_id: String(order_id) },
      payment_intent_data: { metadata: { order_id: String(order_id) } },
    })

    return json({ url: session.url })
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500)
  }
})
