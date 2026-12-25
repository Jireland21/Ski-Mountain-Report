import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as PL from '../assets/js/planner.js';

const plan = extra => PL.cleanPlan(extra);
const trip = (id, extra = {}) => ({
  id, name: `${id} Mountain`, short: id, cost: 60, price: '$60', ticket: 'full-day ticket', min: 60, miles: 50, approx: false,
  hours: { first: 540, last: 960, end: 960 }, night: false, unsure: false, deals: [], ratio: 0.5, trails: 10, trailsTotal: 20,
  ability: { beginner: 3, intermediate: 2, advanced: 1 }, best: ['beginner'], mix: { beginner: 40, intermediate: 40, advanced: 20 }, directions: 'https://example.com/', ...extra,
});
const ids = list => list.map(t => t.id);

test('saved planner choices are cleaned, and anything damaged goes back to its default', () => {
  assert.deepEqual(plan(), { level: '', weights: PL.WEIGHTS, ready: null, pack: null, start: null, stop: null });
  for (const junk of [null, 5, 'x', [], { level: 'expert', weights: { price: 9, drive: '2' }, ready: 'soon', start: -5, stop: 5000 }]) assert.deepEqual(plan(junk), plan());
  assert.deepEqual(plan({ level: 'advanced', weights: { drive: 0 }, ready: 45, pack: 0, start: 600, stop: 900 }),
    { level: 'advanced', weights: { ...PL.WEIGHTS, drive: 0 }, ready: 45, pack: 0, start: 600, stop: 900 });
  assert.notEqual(plan().weights, PL.WEIGHTS); // a copy, so moving a slider never changes the defaults
});

test('gear time: 20 minutes is the default, and other times stay within three hours', () => {
  assert.deepEqual(PL.GEAR, { ready: 20, pack: 20 });
  assert.equal(PL.gearMinutes('ready', 20), null);
  assert.equal(PL.gearMinutes('ready', null), null);
  assert.equal(PL.gearMinutes('ready', NaN), null);
  assert.equal(PL.gearMinutes('pack', 0), 0);
  assert.equal(PL.gearMinutes('pack', -5), 0);
  assert.equal(PL.gearMinutes('pack', 999), 180);
});

test('trips are ranked by what counts, with the closer one first in a tie and unconfirmed openings last', () => {
  const trips = [trip('dear', { cost: 100, price: '$100' }), trip('cheap', { cost: 30, price: '$30' }), trip('near', { min: 10 }), trip('maybe', { cost: 30, unsure: true, min: 1 })];
  assert.deepEqual(ids(PL.rankTrips(trips, plan())), ['cheap', 'near', 'dear', 'maybe']);
  const driveOnly = plan({ weights: { price: 0, drive: 5, level: 0, trails: 0, extras: 0 } });
  assert.deepEqual(ids(PL.rankTrips(trips, driveOnly)), ['near', 'dear', 'cheap', 'maybe']);
  const nothing = plan({ weights: { price: 0, drive: 0, level: 0, trails: 0, extras: 0 } });
  assert.deepEqual(ids(PL.rankTrips(trips, nothing)), ['near', 'dear', 'cheap', 'maybe']);
  assert.equal(PL.rankTrips([trip('free', { cost: null, price: '' })], plan())[0].parts.price, 0); // no posted price earns no points
  assert.equal(trips[0].score, undefined); // the originals are left alone
});

test('choosing a difficulty leaves out mountains rated Limited or Not suited for it', () => {
  const trips = [trip('easy'), trip('steep', { ability: { beginner: 0, intermediate: 2, advanced: 3 } }), trip('unrated', { ability: undefined })];
  assert.deepEqual(ids(PL.rankTrips(trips, plan({ level: 'beginner' }))), ['easy']);
  assert.deepEqual(ids(PL.rankTrips(trips, plan({ level: 'advanced' }))), ['steep']);
  assert.equal(PL.rankTrips(trips, plan()).length, 3);
});

test('first and last chair come from the daytime sessions, and night skiing extends the day', () => {
  const s = (name, start, end, night = false) => ({ name, start, end, night });
  assert.deepEqual(PL.liftHours({ sessions: [s('Day', '09:00', '16:00'), s('Night', '16:00', '20:30', true)] }), { first: 540, last: 960, end: 1230 });
  assert.deepEqual(PL.liftHours({ sessions: [s('Day & night', '09:00', '20:00', true)] }), { first: 540, last: 1200, end: 1200 });
  assert.equal(PL.liftHours({ sessions: [s('Day', null, null)] }), null);
});

test('the day runs from leaving home to getting back, with the visitor\'s own times', () => {
  const t = trip('a', { min: 62, hours: { first: 540, last: 960, end: 1230 } });
  // First chair at 9:00, less 20 minutes and a 62-minute drive, is 7:38: leave at 7:35. Last chair at 4:00 and the same back is 5:22: home by 5:25.
  assert.deepEqual(PL.dayTimes(t, plan()), { ready: 20, ski: 540, stop: 960, pack: 20, leave: 455, park: 520, drive: 980, home: 1045 });
  const own = PL.dayTimes(t, plan({ ready: 45, pack: 0, start: 600, stop: 1230 }));
  assert.deepEqual([own.leave, own.park, own.ski, own.stop, own.drive, own.home], [490, 555, 600, 1230, 1230, 1295]);
  // Times saved for another mountain are fitted to this one's hours, with at least an hour of skiing.
  const late = PL.dayTimes(trip('b'), plan({ start: 1200, stop: 1230 }));
  assert.deepEqual([late.ski, late.stop], [900, 960]);
  const early = PL.dayTimes(trip('c'), plan({ start: 300, stop: 330 }));
  assert.deepEqual([early.ski, early.stop], [540, 600]);
});

test('clock times and lengths read plainly', () => {
  assert.deepEqual([0, 545, 720, 1445].map(PL.clock), ['12:00', '9:05', '12:00', '12:05']);
  assert.deepEqual([45, 60, 119].map(PL.span), ['45 min', '1 hr', '1 hr 59 min']);
});

test('the calendar covers every month from today to the end of the season', () => {
  assert.deepEqual(PL.monthsBetween('2026-11-14', '2027-04-30'), ['2026-11', '2026-12', '2027-01', '2027-02', '2027-03', '2027-04']);
  assert.deepEqual(PL.monthsBetween('2027-04-30', '2027-04-30'), ['2027-04']);
});

const view = extra => {
  const p = plan(extra?.plan);
  const trips = extra?.trips ?? [trip('a'), trip('b', { cost: 90, price: '$90' }), trip('c', { cost: 95, price: '$95', hours: null }), trip('d', { cost: null, price: 'Varies', deals: ['Two for one'] })];
  return {
    today: '2026-11-14', months: PL.monthsBetween('2026-11-14', '2027-04-30'), month: '2026-12', date: null, picked: '', all: false, why: true, tune: false,
    prices: 'full', limits: [30, 60, null], limit: null, limitText: 'Any distance', has: d => d >= '2026-11-14' && d <= '2027-04-20',
    day: () => ({ open: trips.length, list: PL.rankTrips(trips, p) }), ...extra, plan: p,
  };
};
const sound = html => assert.doesNotMatch(html, /undefined|NaN|null|\[object/);

test('every month draws, with its own picture and one button for each day of the season', () => {
  const pictures = new Set();
  for (const month of view().months) {
    const html = PL.plannerHTML(view({ month }));
    sound(html);
    pictures.add(html.match(/<svg viewBox="0 0 400 140".*?<\/svg>/s)[0]);
    const last = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).getUTCDate();
    const days = Array.from({ length: last }, (_, k) => `${month}-${String(k + 1).padStart(2, '0')}`).filter(view().has);
    assert.deepEqual([...html.matchAll(/data-plan="day" data-v="([^"]+)"/g)].map(m => m[1]), days);
  }
  assert.equal(pictures.size, 6);
  const now = PL.gridHTML(view({ month: '2026-11' })); // November 14, 2026 is a Saturday: the week before is left out
  assert.doesNotMatch(now, /cal-off">7</);
  assert.match(now, /cal-off">8</);
});

test('a day opens under its own week, and "Make it fit you" steps aside', () => {
  const html = PL.plannerHTML(view({ date: '2026-12-09' })); // a Wednesday
  sound(html);
  assert.ok(html.indexOf('data-v="2026-12-12"') < html.indexOf('class="cal-day"') && html.indexOf('class="cal-day"') < html.indexOf('data-v="2026-12-13"'));
  assert.match(html, /style="--col:3"/);
  assert.doesNotMatch(html, /Make it fit you/);
  assert.match(html, /Best match: a Mountain/);
  assert.match(html, /<details class="cal-why" data-keep="why" open>/);
  assert.match(html, /placeholder="20" value=""/);
  assert.match(html, /Show all 4/);
  assert.match(PL.plannerHTML(view()), /Make it fit you/);
});

test('a day copes with missing hours, prices and guides, and with nothing to show', () => {
  for (const picked of ['c', 'd']) sound(PL.plannerHTML(view({ date: '2026-12-31', picked, all: true })));
  assert.match(PL.plannerHTML(view({ date: '2026-12-31', picked: 'c' })), /Lift hours aren't posted/);
  sound(PL.plannerHTML(view({ date: '2026-12-31', trips: [trip('x', { ability: undefined, best: [], mix: undefined, trails: null, trailsTotal: null, ratio: null, directions: '' })] })));
  assert.match(PL.plannerHTML(view({ date: '2026-12-09', trips: [] })), /No mountains are scheduled to be open/);
  assert.match(PL.plannerHTML(view({ date: '2026-12-09', day: () => ({ open: 3, list: [] }) })), /Nothing fits on Wednesday/);
});

test('names from the data are escaped', () => {
  const html = PL.plannerHTML(view({ date: '2026-12-09', trips: [trip('x', { name: '<img src=x>', short: '"><b>', deals: ['<script>'] })] }));
  assert.doesNotMatch(html, /<img|<script|""><b>/);
});

test('the day bar gives each part its length and every stop its time', () => {
  const html = PL.timesHTML(trip('a', { min: 62 }), plan());
  assert.deepEqual([...html.matchAll(/<span class="cal-at[^>]*><b>([^<]+)<\/b>(\w+)/g)].map(m => `${m[2]} ${m[1]}`), ['Leave 7:35', 'Park 8:40', 'Ski 9:00', 'Stop 4:00', 'Drive 4:20', 'Home 5:25']);
  assert.match(html, /9 hr 50 min door to door/);
  assert.match(html, /data-plan="reset" hidden/);
  assert.doesNotMatch(PL.timesHTML(trip('a'), plan({ ready: 30 })), /data-plan="reset" hidden/);
});

test('every kind of lift session in the data gives sensible hours', () => {
  const seen = [];
  const walk = o => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o.sessions)) seen.push(o);
    Object.values(o).forEach(walk);
  };
  walk(JSON.parse(readFileSync(new URL('../data/resorts.json', import.meta.url))));
  assert.ok(seen.length > 100);
  for (const day of seen) {
    const h = PL.liftHours(day);
    if (h) assert.ok(h.first < h.last && h.last <= h.end, JSON.stringify(day.sessions));
  }
});
