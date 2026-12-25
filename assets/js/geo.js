// Starting-point lookup and drive times. Free services only, no API keys:
//  - ZIP codes: api.zippopotam.us
//  - Addresses / towns: OpenStreetMap Nominatim
//  - Drive time & distance: OSRM public routing server (no live traffic)

const METERS_PER_MILE = 1609.344;

async function getJSON(url, signal) {
  const r = await fetch(url, { headers: { Accept: 'application/json' }, signal });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

/** Resolve a ZIP code, town or address to { lat, lon, label }. */
export async function geocode(query) {
  const q = query.trim();
  if (!q) throw new Error('Enter a ZIP code, town or address');
  const zip = /^\d{5}$/.exec(q);
  if (zip) {
    try {
      const d = await getJSON(`https://api.zippopotam.us/us/${q}`);
      const p = d.places?.[0];
      if (p?.['place name'] && p['state abbreviation'] && d['post code'] === q &&
          Number.isFinite(parseFloat(p.latitude)) && Number.isFinite(parseFloat(p.longitude))) return { lat: +p.latitude, lon: +p.longitude, label: `${p['place name']}, ${p['state abbreviation']} ${q}` };
    } catch { /* fall through to Nominatim */ }
  }
  const params = new URLSearchParams({ format: 'jsonv2', limit: '1', countrycodes: 'us', addressdetails: '1' });
  if (zip) { params.set('postalcode', q); } else { params.set('q', q); }
  const res = await getJSON(`https://nominatim.openstreetmap.org/search?${params}`);
  if (!res.length) throw new Error(`Couldn't find "${q}"`);
  const r = res[0];
  const a = r.address || {};
  const town = a.city || a.town || a.village || a.hamlet || a.municipality;
  const house = q.match(/^(\d+[A-Za-z]?)\s+/);
  if (!town || !a.state || (zip && a.postcode !== q) ||
      (house && (!a.road || house[1] !== a.house_number)) ||
      !Number.isFinite(parseFloat(r.lat)) || !Number.isFinite(parseFloat(r.lon))) {
    throw new Error('Incomplete location match');
  }
  return { lat: +r.lat, lon: +r.lon, label: shortLabel(r) || q };
}

function shortLabel(r) {
  const a = r.address || {};
  const town = a.city || a.town || a.village || a.hamlet || a.municipality || a.county;
  const state = stateAbbr(a.state);
  const road = a.road ? `${a.house_number ? a.house_number + ' ' : ''}${a.road}, ` : '';
  if (town && state) return `${road}${town}, ${state}${a.postcode ? ' ' + a.postcode : ''}`;
  return r.display_name?.split(',').slice(0, 3).join(',');
}

const STATES = { Maine: 'ME', 'New Hampshire': 'NH', Vermont: 'VT', Massachusetts: 'MA', 'Rhode Island': 'RI', Connecticut: 'CT', 'New York': 'NY' };
function stateAbbr(s) { return STATES[s] || s; }

/**
 * The town, state and ZIP at a spot, like "Auburn, ME 04210", or null when nothing is known about it.
 * `towns` (the [label, zip, lat, lon] rows of data/towns.json) supplies a ZIP the lookup leaves out for a town it lists,
 * and its nearest town stands in, as "Near …", when the lookup can't be reached.
 */
export async function reverseGeocode(lat, lon, towns = []) {
  const near = towns.map(([label, zip, la, lo]) => ({ label, zip, miles: haversineMiles({ lat, lon }, { lat: la, lon: lo }) }))
    .filter(t => t.miles <= 25).sort((a, b) => a.miles - b.miles);
  try {
    const params = new URLSearchParams({ format: 'jsonv2', lat: String(lat), lon: String(lon), zoom: '18', addressdetails: '1' });
    const { address: a = {} } = await getJSON(`https://nominatim.openstreetmap.org/reverse?${params}`, AbortSignal.timeout?.(8000));
    const town = a.city || a.town || a.village || a.hamlet || a.municipality || a.county;
    const state = /^US-(\w\w)$/.exec(a['ISO3166-2-lvl4'] || '')?.[1] || stateAbbr(a.state);
    if (town && state) {
      const place = `${town}, ${state}`;
      const zip = /^\d{5}/.exec(a.postcode || '')?.[0] || near.find(t => t.label === `${place} ${t.zip}`)?.zip;
      return zip ? `${place} ${zip}` : place;
    }
  } catch { /* use the nearest town below */ }
  return near.length ? `Near ${near[0].label}` : null;
}

/** Straight-line distance in miles. */
export function haversineMiles(a, b) {
  const R = 3958.8;
  const toRad = d => d * Math.PI / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Rough fallback when routing is unavailable: road factor 1.3, 45 mph average. */
export function estimateDrive(origin, dest) {
  const miles = haversineMiles(origin, dest) * 1.3;
  return { miles: Math.round(miles * 10) / 10, minutes: Math.round(miles / 45 * 60), approx: true };
}

/**
 * Rough straight-line radius, in miles, of a maximum drive (`max` minutes or road miles), for drawing on a map.
 * It scales `max` by the typical ratio of straight-line distance to drive for the resorts near that drive,
 * so it bends to the roads around the starting point but is still only an outline. It always reaches a little past the
 * farthest resort within `max`, so none of those sits outside it.
 */
export function rangeRadiusMiles(origin, resorts, drives, unit, max) {
  if (!origin || max == null) return null;
  const pts = resorts.map(r => {
    const d = drives[r.id];
    const v = d && (unit === 'miles' ? d.miles : d.minutes);
    const miles = haversineMiles(origin, r);
    return v > 0 ? { v, miles, ratio: miles / v } : null;
  }).filter(Boolean);
  const near = pts.filter(p => p.v >= max * 0.5 && p.v <= max * 1.5);
  const use = (near.length >= 3 ? near : pts).map(p => p.ratio).sort((a, b) => a - b);
  if (!use.length) return null;
  const mid = use.length >> 1;
  const median = use.length % 2 ? use[mid] : (use[mid - 1] + use[mid]) / 2;
  const farthest = Math.max(0, ...pts.filter(p => p.v <= max).map(p => p.miles));
  return Math.max(max * median, farthest * 1.03);
}

const DRIVE_CACHE_MS = 7 * 24 * 3600 * 1000;

// OSRM assumes slower roads than people drive. Google Maps, in light traffic, took 0.83 of its time on average for the
// drives from Auburn, ME to every resort (Dec 22, 2026), and the two agreed within about 4% once scaled.
const PACE = 0.83;

/**
 * Drive time and distance from `origin` to every resort in one OSRM table request.
 * A resort whose shortest road closes for the winter has a `winterRoad`: a point every winter route passes,
 * plus the minutes and miles from there to the base. OSRM doesn't know about winter closures.
 * Returns { [resortId]: { minutes, miles, approx } }.
 */
export async function driveTimes(origin, resorts) {
  const key = `drive:v2:${origin.lat.toFixed(4)},${origin.lon.toFixed(4)}:${resorts.map(r => r.id).join(',')}`;
  try {
    const cached = JSON.parse(localStorage.getItem(key) || 'null');
    if (cached && Date.now() - cached.at < DRIVE_CACHE_MS) return cached.result;
  } catch { /* ignore */ }

  const coords = [`${origin.lon},${origin.lat}`, ...resorts.map(r => r.winterRoad || r).map(p => `${p.lon},${p.lat}`)].join(';');
  const url = `https://router.project-osrm.org/table/v1/driving/${coords}?sources=0&annotations=duration,distance`;
  const result = {};
  try {
    const d = await getJSON(url);
    if (d.code !== 'Ok') throw new Error(d.code);
    resorts.forEach((r, i) => {
      const sec = d.durations?.[0]?.[i + 1];
      const m = d.distances?.[0]?.[i + 1];
      const rest = r.winterRoad || { minutes: 0, miles: 0 };
      result[r.id] = sec == null ? estimateDrive(origin, r)
        : { minutes: Math.round(sec / 60 * PACE + rest.minutes), miles: Math.round((m / METERS_PER_MILE + rest.miles) * 10) / 10, approx: false };
    });
    try { localStorage.setItem(key, JSON.stringify({ at: Date.now(), result })); } catch { /* full */ }
  } catch {
    resorts.forEach(r => { result[r.id] = estimateDrive(origin, r); });
  }
  return result;
}

export function directionsUrl(origin, resort) {
  return `https://www.google.com/maps/dir/?api=1&origin=${origin.lat},${origin.lon}&destination=${encodeURIComponent(resort.name + ', ' + resort.town)}`;
}
