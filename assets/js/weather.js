// National Weather Service gridpoint forecast -> compact summary:
// current temp, daily highs/lows, and precipitation events with timing and amounts.
import { TZ } from './schedule.js';

const HOUR = 3600000;

/** Parse an ISO-8601 interval like "2026-12-21T12:00:00+00:00/PT6H" -> { start, end } in ms. */
export function parseValidTime(vt) {
  const [startStr, durStr] = vt.split('/');
  const start = Date.parse(startStr);
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/.exec(durStr || '');
  const ms = m ? ((+m[1] || 0) * 24 * HOUR + (+m[2] || 0) * HOUR + (+m[3] || 0) * 60000) : HOUR;
  return { start, end: start + ms };
}

const cToF = c => c * 9 / 5 + 32;
const mmToIn = mm => mm / 25.4;

function etParts(ms) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TZ, weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: 'numeric', hourCycle: 'h23',
  }).formatToParts(new Date(ms));
  const get = t => parts.find(p => p.type === t)?.value;
  return { date: `${get('year')}-${get('month')}-${get('day')}`, hour: Number(get('hour')), weekday: get('weekday') };
}

export function fmtWhen(ms, refDate) {
  const p = etParts(ms);
  const h12 = p.hour % 12 || 12;
  const ap = p.hour >= 12 ? 'PM' : 'AM';
  const time = p.hour === 0 ? 'midnight' : p.hour === 12 ? 'noon' : `${h12} ${ap}`;
  return refDate && refDate === p.date ? time : `${p.weekday} ${time}`;
}

/** Spread interval amounts evenly over hourly buckets starting at `t0`. */
function toHourly(values, t0, hours, convert = v => v) {
  const out = new Array(hours).fill(0);
  for (const { validTime, value } of values || []) {
    if (value == null) continue;
    const { start, end } = parseValidTime(validTime);
    const n = Math.max(1, Math.round((end - start) / HOUR));
    const per = convert(value) / n;
    for (let i = 0; i < n; i++) {
      const idx = Math.floor((start + i * HOUR - t0) / HOUR);
      if (idx >= 0 && idx < hours) out[idx] += per;
    }
  }
  return out;
}

function hourlyMax(values, t0, hours) {
  const out = new Array(hours).fill(0);
  for (const { validTime, value } of values || []) {
    if (value == null) continue;
    const { start, end } = parseValidTime(validTime);
    for (let t = start; t < end; t += HOUR) {
      const idx = Math.floor((t - t0) / HOUR);
      if (idx >= 0 && idx < hours) out[idx] = Math.max(out[idx], value);
    }
  }
  return out;
}

function hourlyWeatherTypes(values, t0, hours) {
  const out = Array.from({ length: hours }, () => new Set());
  for (const { validTime, value } of values || []) {
    const { start, end } = parseValidTime(validTime);
    for (const w of value || []) {
      if (!w.weather) continue;
      for (let t = start; t < end; t += HOUR) {
        const idx = Math.floor((t - t0) / HOUR);
        if (idx >= 0 && idx < hours) out[idx].add(w.weather);
      }
    }
  }
  return out;
}

export function amountText(inches, kind) {
  if (kind === 'snow') {
    if (inches < 0.5) return 'a coating';
    if (inches < 2) return `about ${Math.round(inches * 2) / 2} in`;
    return `about ${Math.round(inches)} in`;
  }
  if (inches < 0.05) return 'light';
  return `about ${inches.toFixed(inches < 1 ? 2 : 1)} in`;
}

/**
 * Summarize NWS gridpoint properties.
 * @param {object} p   response.properties from /gridpoints/{office}/{x},{y}
 * @param {number} now ms timestamp
 */
export function summarizeGrid(p, now = Date.now(), { days = 3, horizonHours = 120 } = {}) {
  const today = etParts(now).date;

  // Current temperature: the hourly value whose interval covers now.
  let nowF = null;
  for (const { validTime, value } of p.temperature?.values || []) {
    const { start, end } = parseValidTime(validTime);
    if (now >= start && now < end && value != null) { nowF = Math.round(cToF(value)); break; }
  }

  // Highs: daytime max intervals keyed by their ET start date. Lows: overnight min intervals starting in the evening.
  const hiByDate = {};
  for (const { validTime, value } of p.maxTemperature?.values || []) {
    if (value == null) continue;
    const { start } = parseValidTime(validTime);
    hiByDate[etParts(start).date] = Math.round(cToF(value));
  }
  const loByDate = {};
  for (const { validTime, value } of p.minTemperature?.values || []) {
    if (value == null) continue;
    const { start } = parseValidTime(validTime);
    const e = etParts(start);
    if (e.hour >= 15) loByDate[e.date] = Math.round(cToF(value));
  }
  const dailyDates = [...new Set([...Object.keys(hiByDate), ...Object.keys(loByDate)])].filter(d => d >= today).sort().slice(0, days);
  const daily = dailyDates.map(date => ({ date, hi: hiByDate[date] ?? null, lo: loByDate[date] ?? null }));

  // Precipitation events over the next `horizonHours` hours.
  const t0 = Math.floor(now / HOUR) * HOUR;
  const snow = toHourly(p.snowfallAmount?.values, t0, horizonHours, mmToIn);
  const qpf = toHourly(p.quantitativePrecipitation?.values, t0, horizonHours, mmToIn);
  const pop = hourlyMax(p.probabilityOfPrecipitation?.values, t0, horizonHours);
  const types = hourlyWeatherTypes(p.weather?.values, t0, horizonHours);

  const wet = i => snow[i] > 0.01 || qpf[i] > 0.004;
  const events = [];
  let i = 0;
  while (i < horizonHours) {
    if (!wet(i)) { i++; continue; }
    let j = i;
    let lastWet = i;
    while (j < horizonHours && j - lastWet <= 2) { if (wet(j)) lastWet = j; j++; }
    const s = i, e = lastWet; // inclusive hour indexes
    let snowIn = 0, rainIn = 0, maxPop = 0;
    const kinds = new Set();
    for (let k = s; k <= e; k++) {
      snowIn += snow[k];
      if (snow[k] <= 0.01) rainIn += qpf[k];
      maxPop = Math.max(maxPop, pop[k]);
      types[k].forEach(t => kinds.add(t));
    }
    if (snowIn >= 0.1 || rainIn >= 0.02) {
      let kind = 'rain';
      if (snowIn >= 0.1 && rainIn >= 0.05) kind = 'mix';
      else if (snowIn >= 0.1) kind = 'snow';
      else if (kinds.has('freezing_rain') || kinds.has('freezing_drizzle')) kind = 'freezing rain';
      events.push({
        kind,
        start: t0 + s * HOUR,
        end: t0 + (e + 1) * HOUR,
        hours: e - s + 1,
        snowIn: Math.round(snowIn * 10) / 10,
        rainIn: Math.round(rainIn * 100) / 100,
        maxPop: Math.round(maxPop),
      });
    }
    i = lastWet + 1;
  }

  return {
    updated: p.updateTime || null,
    elevationFt: p.elevation?.value != null ? Math.round(p.elevation.value * 3.28084) : null,
    nowF,
    today,
    daily,
    events,
  };
}

/** One-line description of a precipitation event, e.g. "Snow expected Mon 7 AM – Tue 1 AM · about 4 in". */
export function describeEvent(ev, today, now = Date.now()) {
  const ongoing = ev.start <= now;
  const startDate = etParts(ev.start).date;
  const endDate = etParts(ev.end - 1).date;
  const startTxt = ongoing ? 'now' : (startDate === today ? `today ${fmtWhen(ev.start, today)}` : fmtWhen(ev.start, null));
  const endTxt = (ongoing ? endDate === today : startDate === endDate)
    ? fmtWhen(ev.end, endDate)
    : (endDate === today ? `today ${fmtWhen(ev.end, today)}` : fmtWhen(ev.end, null));
  const label = { snow: 'Snow', rain: 'Rain', mix: 'Snow & rain', 'freezing rain': 'Freezing rain' }[ev.kind];
  let amount;
  if (ev.kind === 'snow') amount = amountText(ev.snowIn, 'snow');
  else if (ev.kind === 'mix') amount = `${amountText(ev.snowIn, 'snow')} snow + ${amountText(ev.rainIn, 'rain')} rain`;
  else amount = amountText(ev.rainIn, 'rain');
  const chance = ev.maxPop ? ` (${ev.maxPop}% chance)` : '';
  const text = ongoing ? `${label} now until ${endTxt}` : `${label} expected ${startTxt} – ${endTxt}`;
  return { label, text, amount, chance, durationHours: ev.hours };
}

// ---------- browser fetch with a short cache ----------
const CACHE_MS = 30 * 60 * 1000;

async function getJSON(url, tries = 2) {
  let lastErr;
  for (let t = 0; t < tries; t++) {
    try {
      const r = await fetch(url, { headers: { Accept: 'application/geo+json' } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) {
      lastErr = e;
      await new Promise(res => setTimeout(res, 800));
    }
  }
  throw lastErr;
}

export async function fetchWeather(resort) {
  let grid = resort.nws;
  const key = `wx:v1:${resort.id}`;
  try {
    const cached = JSON.parse(sessionStorage.getItem(key) || 'null');
    if (cached && Date.now() - cached.at < CACHE_MS) return cached.summary;
  } catch { /* ignore storage errors */ }

  if (!grid) {
    const pt = await getJSON(`https://api.weather.gov/points/${resort.lat.toFixed(4)},${resort.lon.toFixed(4)}`);
    grid = { office: pt.properties.gridId, x: pt.properties.gridX, y: pt.properties.gridY };
  }
  const data = await getJSON(`https://api.weather.gov/gridpoints/${grid.office}/${grid.x},${grid.y}`);
  const summary = summarizeGrid(data.properties, Date.now());
  summary.forecastUrl = `https://forecast.weather.gov/MapClick.php?lat=${resort.lat}&lon=${resort.lon}`;
  try { sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), summary })); } catch { /* full */ }
  return summary;
}
