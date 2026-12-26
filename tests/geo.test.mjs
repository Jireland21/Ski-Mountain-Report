import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { driveTimes, estimateDrive, haversineMiles, rangeRadiusMiles, reverseGeocode } from '../assets/js/geo.js';

const origin = { lat: 44, lon: -70 };
// Points due north of the start, 10 to 100 straight-line miles away.
const resorts = [10, 25, 40, 55, 70, 85, 100].map((mi, k) => ({ id: `r${k}`, lat: origin.lat + mi / 69.05, lon: origin.lon }));

test('range radius scales the max drive by the straight-line share of nearby drives', () => {
  for (const r of resorts) assert.ok(Math.abs(haversineMiles(origin, r) - Number(r.id.slice(1)) * 15 - 10) < 0.5);
  // Every drive is 2 minutes per straight-line mile, so 60 minutes reaches about 30 miles.
  const drives = Object.fromEntries(resorts.map(r => [r.id, { minutes: haversineMiles(origin, r) * 2, miles: haversineMiles(origin, r) * 1.25 }]));
  assert.ok(Math.abs(rangeRadiusMiles(origin, resorts, drives, 'minutes', 60) - 30) < 0.1);
  assert.ok(Math.abs(rangeRadiusMiles(origin, resorts, drives, 'miles', 50) - 40) < 0.1);
});

test('range radius uses the drives near the max when there are enough', () => {
  // Short drives are slow (town roads), long ones fast (highway): the 120-minute ring follows the long ones.
  const drives = Object.fromEntries(resorts.map(r => {
    const mi = haversineMiles(origin, r);
    return [r.id, { minutes: mi <= 40 ? mi * 3 : mi * 1.5, miles: mi * 1.3 }];
  }));
  assert.ok(Math.abs(rangeRadiusMiles(origin, resorts, drives, 'minutes', 120) - 80) < 0.1);
});

test('the range ring takes in every resort within the max drive', () => {
  const { resorts } = JSON.parse(readFileSync(new URL('../data/resorts.json', import.meta.url)));
  for (const start of [{ lat: 43.6615, lon: -70.2553 }, { lat: 44.8242, lon: -68.7918 }, { lat: 42.36, lon: -71.06 }]) { // Portland, Bangor and Boston
    // Some roads run straighter and faster than others: up to a third either way.
    const drives = Object.fromEntries(resorts.map((r, k) => {
      const { minutes, miles } = estimateDrive(start, r);
      const bend = 0.7 + 0.6 * ((k * 0.618) % 1);
      return [r.id, { minutes: minutes * bend, miles: miles * bend }];
    }));
    for (const unit of ['minutes', 'miles']) {
      for (let max = 5; max <= 400; max += 5) {
        const ring = rangeRadiusMiles(start, resorts, drives, unit, max);
        for (const r of resorts) if (drives[r.id][unit] <= max) assert.ok(haversineMiles(start, r) < ring, `${r.id} is outside the ${max} ${unit} ring`);
      }
    }
  }
});

test('no range ring without a max, a start or any drives', () => {
  assert.equal(rangeRadiusMiles(origin, resorts, {}, 'minutes', null), null);
  assert.equal(rangeRadiusMiles(null, resorts, {}, 'minutes', 60), null);
  assert.equal(rangeRadiusMiles(origin, resorts, {}, 'minutes', 60), null);
});

test('drive times use Google\'s pace, and the winter road where the shortest one closes', async () => {
  const { resorts } = JSON.parse(readFileSync(new URL('../data/resorts.json', import.meta.url)));
  const two = ['waterville-valley', 'loon'].map(id => resorts.find(r => r.id === id));
  const real = globalThis.fetch;
  let url;
  globalThis.fetch = async u => { url = u; return { ok: true, json: async () => ({ code: 'Ok', durations: [[0, 6000, 6000]], distances: [[0, 160934.4, 160934.4]] }) }; };
  try {
    const d = await driveTimes({ lat: 44, lon: -70 }, two);
    assert.ok(url.includes('-71.637,43.86;') && !url.includes(String(two[0].lon)), 'routes to the winter road, not the pin');
    assert.deepEqual(d.loon, { minutes: 83, miles: 100, approx: false });
    assert.deepEqual(d['waterville-valley'], { minutes: 101, miles: 111.6, approx: false });
  } finally { globalThis.fetch = real; }
});

test('a location is named by its town, state and ZIP', async () => {
  const towns = JSON.parse(readFileSync(new URL('../data/towns.json', import.meta.url)));
  const real = globalThis.fetch;
  const name = (address, lat = 44.8242, lon = -68.7918) => {
    globalThis.fetch = async () => { if (!address) throw new Error('offline'); return { ok: true, json: async () => ({ address }) }; };
    return reverseGeocode(lat, lon, towns);
  };
  const maine = { state: 'Maine', 'ISO3166-2-lvl4': 'US-ME' };
  try {
    assert.equal(await name({ road: 'Main Street', house_number: '1', city: 'Bangor', ...maine, postcode: '04401' }), 'Bangor, ME 04401'); // no street
    assert.equal(await name({ city: 'Bangor', ...maine, postcode: '04401-1234' }), 'Bangor, ME 04401');
    assert.equal(await name({ city: 'Bangor', ...maine }), 'Bangor, ME 04401'); // the ZIP comes from the town list
    assert.equal(await name({ hamlet: 'Lincoln Plantation', ...maine }, 44.93, -71.05), 'Lincoln Plantation, ME'); // not listed: no guess
    assert.equal(await name({ city: 'Orlando', state: 'Florida', 'ISO3166-2-lvl4': 'US-FL', postcode: '32801' }, 28.54, -81.38), 'Orlando, FL 32801');
    assert.equal(await name({ city: 'Sherbrooke', state: 'Québec', 'ISO3166-2-lvl4': 'CA-QC', postcode: 'J1H 5C7' }, 45.4, -71.89), 'Sherbrooke, Québec');
    assert.equal(await name(null), 'Near Bangor, ME 04401'); // lookup down
    assert.equal(await name(null, 28.54, -81.38), null); // lookup down and nowhere near the town list
  } finally { globalThis.fetch = real; }
});

test('no starting point is built in: every visitor brings their own', () => {
  const data = JSON.parse(readFileSync(new URL('../data/resorts.json', import.meta.url)));
  assert.ok(!('defaultOrigin' in data));
  for (const r of data.resorts) assert.ok(!Object.keys(r).some(k => /^drive/i.test(k)), `${r.id} has a saved drive`);
});
