import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeGrid, describeEvent, parseValidTime } from '../assets/js/weather.js';
import { toRecord } from '../scripts/update-conditions.mjs';

// Monday Dec 21 2026, 10:00 AM Eastern = 15:00 UTC
const NOW = Date.parse('2026-12-21T15:00:00Z');

const grid = {
  updateTime: '2026-12-21T14:00:00+00:00',
  elevation: { value: 300 },
  temperature: { values: [{ validTime: '2026-12-21T14:00:00+00:00/PT2H', value: -5 }] },
  maxTemperature: { values: [
    { validTime: '2026-12-21T12:00:00+00:00/PT13H', value: -2 },
    { validTime: '2026-12-22T12:00:00+00:00/PT13H', value: 1 },
  ] },
  minTemperature: { values: [
    { validTime: '2026-12-22T00:00:00+00:00/PT14H', value: -10 },
    { validTime: '2026-12-23T00:00:00+00:00/PT14H', value: -8 },
  ] },
  // Tue 7 AM - 1 PM Eastern: 25.4 mm + 50.8 mm of snow = 3 in
  snowfallAmount: { values: [
    { validTime: '2026-12-22T12:00:00+00:00/PT3H', value: 25.4 },
    { validTime: '2026-12-22T15:00:00+00:00/PT3H', value: 50.8 },
  ] },
  quantitativePrecipitation: { values: [
    { validTime: '2026-12-22T12:00:00+00:00/PT6H', value: 7 },
    // Thu 7 AM - 1 PM Eastern rain, 12.7 mm = 0.5 in
    { validTime: '2026-12-24T12:00:00+00:00/PT6H', value: 12.7 },
  ] },
  probabilityOfPrecipitation: { values: [{ validTime: '2026-12-22T12:00:00+00:00/PT6H', value: 80 }] },
  weather: { values: [] },
};

test('parses ISO intervals', () => {
  const { start, end } = parseValidTime('2026-12-21T12:00:00+00:00/P1DT6H');
  assert.equal((end - start) / 3600000, 30);
});

test('summarizes temps and precipitation events', () => {
  const s = summarizeGrid(grid, NOW);
  assert.equal(s.nowF, 23);
  assert.equal(s.elevationFt, 984);
  assert.deepEqual(s.daily[0], { date: '2026-12-21', hi: 28, lo: 14 });
  assert.equal(s.events.length, 2);
  const [snow, rain] = s.events;
  assert.equal(snow.kind, 'snow');
  assert.equal(snow.snowIn, 3);
  assert.equal(snow.maxPop, 80);
  const d = describeEvent(snow, s.today, NOW);
  assert.equal(d.text, 'Snow expected Tue 7 AM – 1 PM');
  assert.equal(d.amount, 'about 3 in');
  assert.equal(rain.kind, 'rain');
  assert.equal(rain.rainIn, 0.5);
});

test('conditions feed record mapping', () => {
  const rec = toRecord({ resortName: 'X', resortStatus: '1', reportDateTime: '2026-12-21 06:39:00', openDownHillTrails: '14', maxOpenDownHillTrails: '74', avgBaseDepthMin: '', snowComments: '17 - 19" past 4 days' });
  assert.equal(rec.reportDate, '2026-12-21');
  assert.equal(rec.reportTime, '06:39');
  assert.equal(rec.trailsOpen, 14);
  assert.equal(rec.trailsTotal, 74);
  assert.equal(rec.baseMin, null);
});
