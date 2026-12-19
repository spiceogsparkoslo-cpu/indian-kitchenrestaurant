// Google reviews + photos via the official Places API (New). Results are cached for 6 hours per language
// to keep API costs low. Google's terms require showing author attribution and a link to Google – the frontend does.
const env = require('../config/env');

const API = 'https://places.googleapis.com/v1';
const TTL = env.google.cacheHours * 60 * 60 * 1000;
const cache = new Map();          // lang -> { at, data }
let placeId = env.google.placeId;

const configured = () => Boolean(env.google.placesKey);
const headers = (mask) => ({ 'X-Goog-Api-Key': env.google.placesKey, 'X-Goog-FieldMask': mask, 'Content-Type': 'application/json' });

async function api(url, opts) {
  const r = await fetch(url, opts);
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Google Places ${r.status}: ${body.error?.message || 'error'}`);
  return body;
}

/** Find the Place ID from the restaurant name + coordinates (once). */
async function resolvePlaceId() {
  if (placeId) return placeId;
  const r = await api(`${API}/places:searchText`, {
    method: 'POST', headers: headers('places.id,places.displayName'),
    body: JSON.stringify({ textQuery: env.google.placeQuery, locationBias: { circle: { center: { latitude: env.restaurant.lat, longitude: env.restaurant.lng }, radius: 500 } } }),
  });
  placeId = r.places?.[0]?.id;
  if (!placeId) throw new Error('Google Places: restaurant not found – set GOOGLE_PLACE_ID');
  console.log(`Google Place ID: ${placeId} (${r.places[0].displayName?.text}) – add GOOGLE_PLACE_ID=${placeId} to .env`);
  return placeId;
}

async function photoUri(name) {
  const r = await api(`${API}/${name}/media?maxWidthPx=1200&skipHttpRedirect=true`, { headers: { 'X-Goog-Api-Key': env.google.placesKey } });
  return r.photoUri; // public googleusercontent URL – the API key is never sent to the browser
}

async function load(lang) {
  const id = await resolvePlaceId();
  const p = await api(`${API}/places/${id}?languageCode=${lang}`, { headers: headers('id,displayName,rating,userRatingCount,reviews,photos,googleMapsUri') });
  const photos = (await Promise.all((p.photos || []).slice(0, 10).map(async (ph) => {
    try {
      const a = ph.authorAttributions?.[0] || {};
      return { url: await photoUri(ph.name), author: a.displayName || 'Google', authorUrl: a.uri || '' };
    } catch { return null; }
  }))).filter(Boolean);
  return {
    configured: true,
    name: p.displayName?.text,
    rating: p.rating ?? null,
    total: p.userRatingCount ?? 0,
    mapsUrl: p.googleMapsUri || env.restaurant.googleMapsUrl,
    writeReviewUrl: `https://search.google.com/local/writereview?placeid=${id}`,
    reviews: (p.reviews || []).map((r) => ({
      author: r.authorAttribution?.displayName || 'Google-bruker',
      authorUrl: r.authorAttribution?.uri || '',
      photo: r.authorAttribution?.photoUri || '',
      rating: r.rating,
      text: r.text?.text || r.originalText?.text || '',
      time: r.relativePublishTimeDescription || '',
      publishTime: r.publishTime || '',
    })),
    photos,
  };
}

async function reviews(lang) {
  const l = lang === 'en' ? 'en' : 'no';
  if (!configured()) return { configured: false, mapsUrl: env.restaurant.googleMapsUrl, reviews: [], photos: [] };
  const hit = cache.get(l);
  if (hit && Date.now() - hit.at < TTL) return hit.data;
  try {
    const data = await load(l);
    cache.set(l, { at: Date.now(), data });
    return data;
  } catch (e) {
    console.error(e.message);
    if (hit) return hit.data; // serve stale data if Google is temporarily unavailable
    return { configured: false, error: true, mapsUrl: env.restaurant.googleMapsUrl, reviews: [], photos: [] };
  }
}

module.exports = { configured, reviews };
