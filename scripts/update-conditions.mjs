#!/usr/bin/env node
// Pulls current conditions (trails/lifts open, totals, report date, surface, base)
// for every resort in data/resorts.json and writes data/conditions.json.
//
// Source: the SnoCountry snow-report feed, which the resorts themselves post to.
// Set SNOCOUNTRY_API_KEY to your own key if you have one; otherwise the public
// sample key is used (it allows 3 resorts per request, so we batch).
//
// If a resort can't be fetched, its previous record is kept and marked stale,
// so one bad request never blanks out the site.

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RESORTS = path.join(root, 'data', 'resorts.json');
const OUT = path.join(root, 'data', 'conditions.json');
const API = 'https://feeds.snocountry.net/conditions.php';
const KEY = process.env.SNOCOUNTRY_API_KEY || 'SnoCountry.example';
const BATCH = 3;

const num = v => (v === '' || v == null || Number.isNaN(Number(v)) ? null : Number(v));
const str = v => (v == null ? '' : String(v).trim());

export function toRecord(it) {
  const [date, time] = str(it.reportDateTime).split(' ');
  const newSnow = num(it.newSnowMax) ?? num(it.newSnowMin);
  return {
    name: str(it.resortName),
    status: str(it.resortStatus),
    operatingStatus: str(it.operatingStatus),
    reportDate: /^\d{4}-\d{2}-\d{2}$/.test(date || '') ? date : null,
    reportTime: time ? time.slice(0, 5) : null,
    trailsOpen: num(it.openDownHillTrails),
    trailsTotal: num(it.maxOpenDownHillTrails),
    liftsOpen: num(it.openDownHillLifts),
    liftsTotal: num(it.maxOpenDownHillLifts),
    percentOpen: num(it.openDownHillPercent),
    surface: str(it.primarySurfaceCondition),
    surface2: str(it.secondarySurfaceCondition),
    baseMin: num(it.avgBaseDepthMin),
    baseMax: num(it.avgBaseDepthMax),
    newSnowIn: newSnow,
    snowComments: str(it.snowComments),
    lastSnowDate: str(it.lastSnowFallDate),
    lastSnowIn: num(it.lastSnowFallAmount),
    seasonTotalIn: num(it.seasonTotal),
    weekdayHours: str(it.weekdayHours),
    weekendHours: str(it.weekendHours),
    nightTrails: num(it.nightSkiingTrails),
  };
}

async function fetchBatch(ids, attempt = 1) {
  const url = `${API}?apiKey=${encodeURIComponent(KEY)}&ids=${ids.join(',')}`;
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'ski-mountain-report (GitHub Actions)' }, signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = await res.json();
    if (body.error) throw new Error(body.error.message || 'feed error');
    return body.items || [];
  } catch (err) {
    if (attempt < 3) {
      await new Promise(r => setTimeout(r, 2000 * attempt));
      return fetchBatch(ids, attempt + 1);
    }
    throw err;
  }
}

async function main() {
  const { resorts } = JSON.parse(await readFile(RESORTS, 'utf8'));
  let previous = { resorts: {} };
  try { previous = JSON.parse(await readFile(OUT, 'utf8')); } catch { /* first run */ }

  const withFeed = resorts.filter(r => r.snocountryId);
  const byFeedId = new Map(withFeed.map(r => [r.snocountryId, r.id]));
  const out = {};
  const errors = [];
  const now = new Date().toISOString();

  for (let i = 0; i < withFeed.length; i += BATCH) {
    const ids = withFeed.slice(i, i + BATCH).map(r => r.snocountryId);
    try {
      const items = await fetchBatch(ids);
      for (const it of items) {
        const id = byFeedId.get(String(it.id));
        if (id) out[id] = { ...toRecord(it), fetchedAt: now };
      }
    } catch (err) {
      errors.push(`${ids.join(',')}: ${err.message}`);
    }
  }

  for (const r of resorts) {
    if (!out[r.id] && previous.resorts?.[r.id]) {
      out[r.id] = { ...previous.resorts[r.id], stale: true };
      errors.push(`${r.id}: kept previous record`);
    }
  }

  const fetched = Object.values(out).filter(r => !r.stale).length;
  const result = {
    updatedAt: fetched ? now : (previous.updatedAt || null),
    source: 'SnoCountry snow-report feed (feeds.snocountry.net)',
    resorts: out,
  };
  await writeFile(OUT, JSON.stringify(result, null, 2) + '\n');
  console.log(`Updated ${fetched}/${resorts.length} resorts.`);
  if (errors.length) console.warn('Problems:\n  ' + errors.join('\n  '));
  if (!fetched && withFeed.length) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(err => { console.error(err); process.exit(1); });
}
