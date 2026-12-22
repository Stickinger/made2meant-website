// ============================================================
// Tinkertraum — Google-Bewertungen für die Startseite
// Deploy:  supabase functions deploy google-reviews --no-verify-jwt
// Secrets: GOOGLE_PLACES_API_KEY  (Pflicht – Google Cloud, „Places API (New)")
//          GOOGLE_PLACE_ID        (optional – sonst wird das Profil über die
//                                  Suche „Made2Meant GmbH Traiskirchen" gefunden)
//
// Liefert: { ok, rating, count, url, fetched_at, reviews:[{name, rating, text, time}] }
// Google wird höchstens einmal alle 24 Stunden gefragt; dazwischen kommt die
// Antwort aus dem Zwischenspeicher (Tabelle settings, Schlüssel „google_reviews").
// Fällt Google aus, kommt der letzte gespeicherte Stand. Ohne Schlüssel kommt
// { ok:false } – die Startseite zeigt dann einfach die fest eingetragenen Bewertungen.
// ============================================================
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0'

const CACHE_KEY = 'google_reviews'
const MAX_AGE_MS = 24 * 60 * 60 * 1000
const SEARCH_TEXT = 'Made2Meant GmbH Traiskirchen'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
}
function json(obj: unknown, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' },
  })
}

async function findPlaceId(apiKey: string): Promise<string | null> {
  const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': apiKey, 'X-Goog-FieldMask': 'places.id' },
    body: JSON.stringify({ textQuery: SEARCH_TEXT, languageCode: 'de' }),
  })
  if (!res.ok) throw new Error('Suche: ' + res.status + ' ' + (await res.text()).slice(0, 300))
  const d = await res.json()
  return d?.places?.[0]?.id || null
}

async function fetchFromGoogle(apiKey: string, placeId: string) {
  const res = await fetch('https://places.googleapis.com/v1/places/' + encodeURIComponent(placeId) + '?languageCode=de', {
    headers: { 'X-Goog-Api-Key': apiKey, 'X-Goog-FieldMask': 'rating,userRatingCount,googleMapsUri,reviews' },
  })
  if (!res.ok) throw new Error('Details: ' + res.status + ' ' + (await res.text()).slice(0, 300))
  const d = await res.json()
  // deno-lint-ignore no-explicit-any
  const reviews = (d.reviews || []).map((r: any) => ({
    name: String(r?.authorAttribution?.displayName || '').trim(),
    rating: Number(r?.rating) || 0,
    text: String(r?.originalText?.text || r?.text?.text || '').trim(),
    time: r?.publishTime || null,
  }))
  return {
    place_id: placeId,
    rating: Number(d.rating) || 0,
    count: Number(d.userRatingCount) || 0,
    url: d.googleMapsUri || null,
    reviews,
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: row } = await admin.from('settings').select('value').eq('key', CACHE_KEY).maybeSingle()
    // deno-lint-ignore no-explicit-any
    const cached: any = row?.value || null
    const fresh = cached?.fetched_at && Date.now() - new Date(cached.fetched_at).getTime() < MAX_AGE_MS
    if (fresh) return json({ ok: true, ...cached, place_id: undefined })

    const apiKey = Deno.env.get('GOOGLE_PLACES_API_KEY')
    if (!apiKey) return cached ? json({ ok: true, ...cached, place_id: undefined }) : json({ ok: false, reason: 'no_key' })

    try {
      const placeId = Deno.env.get('GOOGLE_PLACE_ID') || cached?.place_id || (await findPlaceId(apiKey))
      if (!placeId) throw new Error('Profil nicht gefunden')
      const data = { ...(await fetchFromGoogle(apiKey, placeId)), fetched_at: new Date().toISOString() }
      if (!data.count) throw new Error('Keine Bewertungen geliefert')
      await admin.from('settings').upsert({ key: CACHE_KEY, value: data }, { onConflict: 'key' })
      return json({ ok: true, ...data, place_id: undefined })
    } catch (e) {
      console.error('google-reviews:', (e as Error).message)
      return cached ? json({ ok: true, ...cached, place_id: undefined, stale: true }) : json({ ok: false, reason: 'google_error' })
    }
  } catch (e) {
    console.error('google-reviews:', (e as Error).message)
    return json({ ok: false, reason: 'error' })
  }
})
