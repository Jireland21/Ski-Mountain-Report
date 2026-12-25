import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as S from '../assets/js/schedule.js';

const data = JSON.parse(readFileSync(new URL('../data/resorts.json', import.meta.url), 'utf8'));
// A frozen copy of data/prices.json. The daily job rewrites the live file (prices move and past dates
// drop off), so tests that expect a certain price must not read it: a failed test stops the site update.
const STORE_PRICES = JSON.parse(readFileSync(new URL('fixtures/prices.json', import.meta.url), 'utf8'));
const R = id => data.resorts.find(r => r.id === id);
const OPEN = { status: '1', operatingStatus: '', trailsOpen: 10, trailsTotal: 40 };
const PRESEASON = { status: '6', operatingStatus: 'Opening Soon for Snow Sports', trailsOpen: null, trailsTotal: 44 };
const TODAY = '2026-12-21';

function at(id, date, cond = OPEN, opts = { mainer: true }) {
  const r = R(id);
  const day = S.resolveDay(r, date, cond, TODAY);
  const deals = S.dealsFor(r, date, day);
  return { day, deals, cheapest: S.cheapestFor(day, deals, opts) };
}

test('every resort has the fields the site needs', () => {
  for (const r of data.resorts) {
    for (const k of ['id', 'name', 'town', 'lat', 'lon', 'links', 'tickets', 'schedule', 'season', 'lastChecked']) assert.ok(r[k] !== undefined, `${r.id} missing ${k}`);
    assert.ok(r.links.report && r.links.tickets, `${r.id} needs report and ticket links`);
    for (const rule of r.schedule) for (const s of rule.dates || []) assert.match(s, /^\d{4}-\d{2}-\d{2}(\.\.\d{4}-\d{2}-\d{2})?$/, `${r.id} bad date spec ${s}`);
  }
});

test('trail maps: https links, and an archive copy says how old it is', () => {
  const archive = /skimap\.org|newenglandskihistory\.com/;
  for (const { id, links } of data.resorts) {
    if (!links.map) { assert.ok(!links.mapNote, `${id} has a map note but no map`); continue; }
    assert.match(links.map, /^https:\/\/\S+$/, `${id} map link`);
    assert.equal(archive.test(links.map), /\b20\d\d/.test(links.mapNote || ''), `${id}: only archive maps need a dated note`);
    if (!links.mapPdf) continue;
    assert.match(links.mapPdf.url, /^https:\/\/\S+\.pdf$/, `${id} PDF map link`);
    assert.ok(links.mapPdf.mb > 0, `${id} PDF size`);
    assert.ok(!links.mapNote, `${id}: the PDF line takes the note's place`);
  }
  assert.deepEqual(data.resorts.filter(r => !r.links.map).map(r => r.id).sort(), ['mt-eustis', 'mt-prospect', 'quoggy-jo']);
});

test('Christmas week 2026: opening days and closures the mountains posted', () => {
  assert.equal(at('mt-abram', '2026-12-25', PRESEASON).day.status, 'before-season');
  assert.equal(at('mt-abram', '2026-12-28', PRESEASON).day.status, 'open');
  const pleasant = at('pleasant-mountain', '2026-12-26', PRESEASON).day;
  assert.equal(pleasant.status, 'open');
  assert.equal(pleasant.sessions.find(s => s.name === 'Night').end, '20:00');
  assert.equal(at('pleasant-mountain', '2026-12-28', PRESEASON).day.sessions.find(s => s.name === 'Night').end, '21:00');
  for (const id of ['attitash', 'wildcat']) {
    assert.deepEqual(['2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26'].map(d => at(id, d).day.status), ['open', 'closed', 'closed', 'open'], id);
  }
});

test('date helpers', () => {
  assert.equal(S.dayOfWeek('2026-12-21'), 1); // Monday
  assert.equal(S.addDays('2026-12-31', 1), '2027-01-01');
  assert.ok(S.matchesSpec('2027-01-05', '2027-01-04..2027-03-08'));
  assert.ok(!S.matchesSpec('2027-03-09', '2027-01-04..2027-03-08'));
  assert.equal(S.fmtTime('15:30'), '3:30 PM');
  assert.equal(S.fmtPrice(19.6), '$19.60');
});

test('calendar weeks start on Monday and blank the days outside the range', () => {
  const mon = S.calendarWeeks('2026-12-21', 14); // Monday
  assert.equal(mon.length, 2);
  assert.deepEqual(mon[0], S.dateRange('2026-12-21', 7));
  assert.equal(mon[1][6], '2027-01-03');
  const wed = S.calendarWeeks('2026-12-23', 14); // Wednesday
  assert.equal(wed.length, 3);
  assert.deepEqual(wed[0].slice(0, 3), [null, null, '2026-12-23']);
  assert.deepEqual(wed[2], ['2027-01-04', '2027-01-05', null, null, null, null, null]);
  assert.equal(wed.flat().filter(Boolean).length, 14);
  const sun = S.calendarWeeks('2026-12-27', 1); // Sunday
  assert.deepEqual(sun, [[null, null, null, null, null, null, '2026-12-27']]);
});

test('Lost Valley: early season, Christmas closure, weeknights, MLK, end of season', () => {
  let x = at('lost-valley', '2026-12-21');
  assert.equal(x.day.status, 'open');
  assert.equal(x.cheapest.price, 30);

  assert.equal(at('lost-valley', '2026-12-25').day.status, 'closed');

  x = at('lost-valley', '2027-01-04'); // Monday, L.L.Bean night
  assert.equal(x.day.sessions[0].start, '15:00');
  assert.ok(S.hasNight(x.day));
  assert.equal(x.cheapest.price, 25);
  assert.equal(x.cheapest.kind, 'deal');

  x = at('lost-valley', '2027-01-18'); // MLK Monday: special hours, L.L.Bean excluded
  assert.equal(x.day.sessions[0].end, '20:00');
  assert.ok(!x.deals.some(d => d.id === 'lv-llbean'));

  assert.equal(at('lost-valley', '2027-03-29').day.status, 'after-season');
});

test('Black Mountain: called off Dec 26, then L.L.Bean Thursdays and vacation week', () => {
  // The feed's "Plan to Open 12/27" isn't the mountain's word, so it stays "Not open yet" until the feed says open
  const day = at('black-mountain', '2026-12-28', { status: '5', operatingStatus: 'Plan to Open 12/27', reportDate: '2026-12-25' }).day;
  assert.deepEqual([day.status, day.label, day.opening], ['tbd', 'Not open yet', null]);
  let x = at('black-mountain', '2027-01-07'); // Thursday
  assert.equal(x.cheapest.price, 35);
  assert.ok(x.deals.some(d => d.id === 'bm-llbean'));
  x = at('black-mountain', '2027-02-18'); // Thursday of February vacation
  assert.equal(x.cheapest.price, 70);
  assert.ok(!x.deals.some(d => d.id === 'bm-llbean'));
  assert.equal(at('black-mountain', '2027-01-05').day.status, 'closed'); // Tuesday
});

test('opening labels: soon within 7 days of the last data pull, otherwise not open yet', () => {
  const label = (id, date, today, pulled, cond = PRESEASON) => {
    const d = S.resolveDay(R(id), date, cond, today, pulled);
    return [d.label, S.openingText(d)];
  };
  // Camden's best estimate is Jan 9: it turns to "Opening soon" once the data is from Jan 2 or later
  assert.deepEqual(label('camden-snow-bowl', '2027-01-01', '2027-01-01', '2027-01-01'), ['Not open yet', 'Jan 9, not confirmed']);
  assert.deepEqual(label('camden-snow-bowl', '2027-01-02', '2027-01-02', '2027-01-02'), ['Opening soon', 'Jan 9, not confirmed']);
  // The window counts from the pull, not from today
  assert.deepEqual(label('camden-snow-bowl', '2027-01-03', '2027-01-03', '2027-01-01'), ['Not open yet', 'Jan 9, not confirmed']);
  assert.ok(S.unconfirmed(S.resolveDay(R('camden-snow-bowl'), '2027-01-10', PRESEASON, '2027-01-02')));
  assert.ok(!S.unconfirmed(S.resolveDay(R('camden-snow-bowl'), '2027-01-10', OPEN, '2027-01-09')));
  // Christmas 2026
  const xmas = '2026-12-25';
  assert.deepEqual(label('pleasant-mountain', xmas, xmas, xmas), ['Opening soon', 'Dec 26']);
  assert.deepEqual(label('cranmore', xmas, xmas, xmas, { status: '2', operatingStatus: 'Reopen 12/26' }), ['Opening soon', 'Dec 26']);
  for (const id of ['mt-abram', 'big-rock']) assert.deepEqual(label(id, xmas, xmas, xmas), ['Opening soon', 'Dec 26, not confirmed'], id);
  for (const id of ['abenaki', 'hermon-mountain', 'kanc', 'titcomb', 'quoggy-jo', 'lonesome-pine', 'mt-jefferson']) assert.deepEqual(label(id, xmas, xmas, xmas), ['Not open yet', ''], id);
  for (const id of ['eaton-mountain', 'mt-prospect']) {
    const d = S.resolveDay(R(id), '2027-01-16', undefined, xmas);
    assert.deepEqual([d.status, d.label], ['after-season', 'Closed for the season'], id);
  }
});

test('the snow report feed can push an opening back, and an opening day waits for the feed to confirm', () => {
  const feed = (operatingStatus, reportDate, status = '5') => ({ status, operatingStatus, reportDate });
  assert.equal(S.feedDate(feed('Plan to Open 01/09', '2026-12-25')), '2027-01-09');
  assert.equal(S.feedDate(feed('Reopen 12/26', '2026-12-25', '2')), '2026-12-26');
  assert.equal(S.feedDate(feed('Plan to Open 12/28', '2027-01-02')), '2026-12-28');
  assert.equal(S.feedDate(feed('Reopen TBA', '2026-12-25', '2')), null);
  const day = (id, date, cond, today) => S.resolveDay(R(id), date, cond, today);
  // A newer report with a later day wins; an older one doesn't
  const later = day('pleasant-mountain', '2026-12-28', feed('Plan to Open 12/30', '2026-12-26'), '2026-12-26');
  assert.deepEqual([later.label, S.openingText(later)], ['Opening soon', 'Dec 30, not confirmed']);
  assert.equal(day('pleasant-mountain', '2026-12-28', feed('Plan to Open 12/30', '2026-12-20'), '2026-12-26').status, 'open');
  // Opening morning: hours show, marked unconfirmed until the feed says it's open
  const plan = feed('Plan to Open 12/26', '2026-12-25');
  assert.ok(S.unconfirmed(day('pleasant-mountain', '2026-12-26', plan, '2026-12-26')));
  assert.ok(!S.unconfirmed(day('pleasant-mountain', '2026-12-26', OPEN, '2026-12-26')));
  // The day after a missed opening
  assert.equal(day('pleasant-mountain', '2026-12-27', plan, '2026-12-27').label, 'Not open yet');
  assert.ok(S.unconfirmed(day('pleasant-mountain', '2026-12-28', plan, '2026-12-27')));
});

test('Mt. Abram: resident Thursday deal; open daily in the holiday week', () => {
  assert.equal(at('mt-abram', '2027-01-07').cheapest.price, 19.6);
  assert.equal(at('mt-abram', '2027-01-07', OPEN, { mainer: false }).cheapest.price, 45);
  assert.equal(at('mt-abram', '2027-01-05').day.status, 'closed'); // Tuesday
  assert.ok(!at('mt-abram', '2026-12-28').day.sessions[0].tentative); // Monday in the holiday week, confirmed by the mountain
});

test('Sunday River twilight only on listed dates', () => {
  assert.ok(S.hasNight(at('sunday-river', '2027-01-08').day)); // Friday
  assert.ok(!S.hasNight(at('sunday-river', '2027-01-07').day)); // Thursday
  assert.equal(at('sunday-river', '2027-01-07').cheapest.from, true);
});

test('dynamic-price resorts show "varies" on weekends and holidays instead of guessing', () => {
  assert.equal(at('sunday-river', '2027-01-07').cheapest.price, 69); // midweek official "from" price
  assert.ok(at('sunday-river', '2027-01-07').cheapest.from);
  for (const [id, date] of [['sunday-river', '2026-12-28'], ['sunday-river', '2027-01-09'], ['saddleback', '2026-12-29'], ['saddleback', '2027-01-09'], ['pleasant-mountain', '2027-01-09']]) {
    const day = at(id, date).day;
    assert.equal(S.cheapestFor(day, [], { fullDay: true }), null, `${id} ${date} should have no guessed price`);
    assert.ok(S.priceVaries(day), `${id} ${date} should say the price varies`);
  }
  assert.equal(S.priceVaries(at('saddleback', '2027-01-09').day).cap, 140); // under the window price
  assert.equal(S.priceVaries(at('sunday-river', '2027-01-07').day), null);
  // No estimated (unverified) prices remain at the three date-priced resorts
  for (const r of data.resorts.filter(x => ['sunday-river', 'saddleback', 'pleasant-mountain'].includes(x.id))) {
    for (const rule of r.schedule) for (const sess of rule.sessions || []) assert.ok(!sess.est, `${r.id} ${rule.label}`);
  }
});

test('store prices by date replace the "from"/"varies" prices and keep the "from" label', () => {
  const prices = structuredClone(STORE_PRICES);
  const resorts = S.attachPrices(structuredClone(data.resorts), prices);
  const day = (id, date) => S.resolveDay(resorts.find(r => r.id === id), date, OPEN, '2026-12-21');
  const sr = S.cheapestFor(day('sunday-river', '2026-12-26'), [], { fullDay: true });
  assert.equal(S.cheapestFor(day('sunday-river', '2026-12-26'), []).price, 54); // the twilight-only ticket
  assert.equal(sr.price, 148);
  assert.ok(sr.from && !sr.est);
  assert.equal(S.priceVaries(day('sunday-river', '2026-12-26')), null);
  assert.equal(S.cheapestFor(day('sunday-river', '2027-03-30'), []).price, 49);
  assert.equal(S.cheapestFor(day('saddleback', '2027-01-16'), []).price, 120);
  assert.equal(S.cheapestFor(day('saddleback', '2027-01-12'), []).price, 63); // cheapest tier still on sale
  // Pleasant: weekday day $62 vs night $37, so the night ticket is cheapest
  const pm = S.cheapestFor(day('pleasant-mountain', '2027-01-12'), []);
  assert.equal(pm.price, 37);
  assert.equal(pm.label, 'Night');
});

test('live price file: every priced date is a real date with a positive price', () => {
  const live = JSON.parse(readFileSync(new URL('../data/prices.json', import.meta.url), 'utf8'));
  for (const [id, r] of Object.entries(live.resorts)) {
    assert.ok(R(id), `${id} is not a resort`);
    for (const m of Object.values(r.sessions)) for (const [d, p] of Object.entries(m)) {
      assert.match(d, /^\d{4}-\d{2}-\d{2}$/);
      assert.ok(p > 0);
    }
  }
});

test('beginner tickets: complete, sourced, and priced for the date', () => {
  const withTicket = data.resorts.filter(r => r.tickets.beginner);
  assert.equal(withTicket.length, 18);
  for (const { id, tickets: { beginner: b } } of withTicket) {
    for (const k of ['name', 'covers', 'source', 'checked']) assert.ok(b[k], `${id} beginner ticket needs ${k}`);
    assert.match(b.source, /^https:\/\//);
    assert.ok(b.price > 0 || (b.price === null && /isn't posted/.test(b.note)), `${id} beginner price`);
  }
  for (const r of data.resorts.filter(x => x.tickets.learn)) assert.match(r.tickets.learn.text, /\$\d/, r.id);

  const resorts = S.attachPrices(structuredClone(data.resorts), STORE_PRICES);
  const beg = (id, date) => {
    const r = resorts.find(x => x.id === id);
    return S.beginnerFor(r, date, S.resolveDay(r, date, OPEN, TODAY));
  };
  // Store calendars: midweek, weekend and holiday prices
  assert.equal(beg('sunday-river', '2027-01-06').price, 54);
  assert.equal(beg('sunday-river', '2027-01-09').price, 64);
  assert.equal(beg('sunday-river', '2026-12-28').price, 64);
  assert.equal(beg('loon', '2027-01-06').price, 62);
  assert.equal(beg('loon', '2027-01-09').price, 72);
  assert.equal(beg('pleasant-mountain', '2027-01-09').price, 15);
  assert.equal(beg('sunday-river', '2027-04-10')?.price ?? null, null); // past the store's last beginner date
  // Posted midweek/weekend and off-peak/peak prices
  assert.equal(beg('cranmore', '2027-01-06').price, 34);
  assert.equal(beg('cranmore', '2027-01-09').price, 54);
  assert.equal(beg('cranmore', '2026-12-30').price, 54);
  assert.equal(beg('cannon', '2027-01-06').price, 59);
  assert.equal(beg('cannon', '2027-01-18').price, 64);
  // Closed, no beginner ticket, and a ticket whose price isn't posted
  assert.equal(beg('king-pine', '2026-12-25'), null);
  assert.equal(beg('attitash', '2027-01-06'), null);
  assert.equal(beg('waterville-valley', '2027-01-06').price, null);
  // Without the store's calendar, the lowest price is only a "from" price
  const r = R('loon');
  const plain = S.beginnerFor({ ...r, datePrices: undefined }, '2027-01-09', S.resolveDay(r, '2027-01-09', OPEN, TODAY));
  assert.deepEqual([plain.price, plain.from], [45, true]);
});

test('price switch: beginner ticket when it is cheaper, otherwise the full-day price and why', () => {
  const full = { price: 45, label: 'Day' };
  const carpet = { price: 10, label: 'Carpet' };
  assert.equal(S.priceForMode(full, carpet, 'full').opt, full);
  assert.deepEqual(S.priceForMode(full, carpet, 'beginner'), { opt: carpet, kind: 'beginner' });
  assert.deepEqual(S.priceForMode(null, carpet, 'beginner'), { opt: carpet, kind: 'beginner' }); // full-day price not posted
  assert.deepEqual(S.priceForMode(full, null, 'beginner'), { opt: full, kind: 'full', why: 'none' });
  assert.deepEqual(S.priceForMode(full, { price: null }, 'beginner'), { opt: full, kind: 'full', why: 'unposted' });
  assert.deepEqual(S.priceForMode(full, { price: 59 }, 'beginner'), { opt: full, kind: 'full', why: 'cheaper' });
});

test('group 1 additions: King Pine, Cranmore, Camden, Titcomb, and TBD hills', () => {
  // King Pine: peak midweek $57; $20 Tuesday night from Jan 5 (not holiday weeks); closed Christmas
  assert.equal(at('king-pine', '2027-01-07').cheapest.price, 33); // twilight is the cheapest ticket
  assert.equal(at('king-pine', '2027-01-12').cheapest.price, 20);
  assert.ok(!at('king-pine', '2027-02-16').day.sessions.some(s => s.name === 'Tuesday night'));
  assert.equal(at('king-pine', '2026-12-25').day.status, 'closed');
  assert.equal(at('king-pine', '2027-03-29').day.status, 'after-season');
  // Cranmore: reopens Dec 26; twilight Wed/Sat Jan 4–Mar 13 only; Sunday Deal Day
  assert.equal(at('cranmore', '2026-12-24').day.status, 'before-season');
  assert.ok(S.hasNight(at('cranmore', '2027-01-06').day));
  assert.ok(!S.hasNight(at('cranmore', '2027-03-17').day));
  assert.equal(at('cranmore', '2027-01-10').cheapest.price, 59);
  // Camden: closed Mon/Tue except vacation weeks; online 10% off
  assert.equal(at('camden-snow-bowl', '2027-01-11').day.status, 'closed');
  assert.equal(at('camden-snow-bowl', '2027-01-18').day.status, 'open'); // MLK Day
  assert.equal(at('camden-snow-bowl', '2027-01-13').cheapest.price, 34.2);
  // Titcomb: closed Mondays, $35 half day Tue–Thu
  assert.equal(at('titcomb', '2027-01-11').day.status, 'closed');
  assert.equal(at('titcomb', '2027-01-12').cheapest.price, 35);
  // Hills not in the feed that haven't announced a season stay "Not open yet", even with no feed record
  for (const id of ['spruce-mountain', 'powderhouse-hill']) {
    assert.equal(S.resolveDay(R(id), '2027-01-09', undefined, '2026-12-21').status, 'tbd');
  }
});

test('group 2 additions: store prices by date, Vail closing dates, Hermon and Baker', () => {
  const prices = structuredClone(STORE_PRICES);
  const resorts = S.attachPrices(structuredClone(data.resorts), prices);
  const day = (id, date, cond = OPEN) => S.resolveDay(resorts.find(r => r.id === id), date, cond, TODAY);
  const price = (id, date) => S.cheapestFor(day(id, date), [])?.price;
  // Online store prices for each date
  assert.equal(price('attitash', '2027-01-05'), 119);
  assert.equal(price('attitash', '2027-01-09'), 149);
  assert.equal(price('wildcat', '2027-01-26'), 79);
  assert.equal(price('black-mountain-nh', '2027-01-05'), 49);
  assert.equal(price('black-mountain-nh', '2026-12-26'), 119);
  assert.equal(price('sugarloaf', '2027-03-02'), 57);
  // Vail stores stop selling after the planned last day
  assert.equal(day('attitash', '2027-04-05').status, 'after-season');
  assert.equal(day('wildcat', '2027-04-11').status, 'open');
  assert.equal(day('wildcat', '2027-04-12').status, 'after-season');
  // Sugarloaf Maine & Canada Day: Wednesdays from January, not Presidents' week
  assert.ok(at('sugarloaf', '2027-01-13').deals.some(d => d.id === 'sl-maine-canada'));
  assert.ok(!at('sugarloaf', '2027-02-17').deals.some(d => d.id === 'sl-maine-canada'));
  assert.ok(!at('sugarloaf', '2026-12-23').deals.some(d => d.id === 'sl-maine-canada'));
  // Hermon has no feed and no confirmed opening; Baker waits for the feed to say open
  assert.equal(S.resolveDay(R('hermon-mountain'), '2027-01-09', undefined, TODAY).status, 'tbd');
  assert.equal(at('baker-mountain', '2027-01-09', PRESEASON).day.status, 'tbd');
  const baker = at('baker-mountain', '2027-01-09').day; // once open: Saturday day + some nights
  assert.equal(baker.status, 'open');
  assert.ok(S.hasNight(baker));
  assert.equal(at('baker-mountain', '2027-01-12').day.status, 'closed');
});

test('group 3 additions: store prices, McIntyre and Waterville calendars, Gunstock nights', () => {
  const prices = structuredClone(STORE_PRICES);
  const resorts = S.attachPrices(structuredClone(data.resorts), prices);
  const day = (id, date) => S.resolveDay(resorts.find(r => r.id === id), date, OPEN, TODAY);
  const cheapest = (id, date) => S.cheapestFor(day(id, date), [])?.price;
  // Store prices by date (Loon and Saddleback read the cheapest tier still on sale)
  assert.equal(cheapest('loon', '2027-01-12'), 91);
  assert.equal(cheapest('bretton-woods', '2027-01-12'), 129);
  assert.equal(cheapest('bretton-woods', '2027-01-16'), 169);
  assert.equal(cheapest('cannon', '2027-01-12'), 104);
  assert.equal(cheapest('cannon', '2027-01-16'), 119);
  assert.equal(cheapest('waterville-valley', '2027-01-05'), 92);
  // Waterville: night skiing Fridays and Saturdays from mid-January, $25 night-only
  assert.ok(S.hasNight(day('waterville-valley', '2027-01-22')));
  assert.ok(!S.hasNight(day('waterville-valley', '2027-01-08')));
  assert.equal(S.hoursText(day('waterville-valley', '2026-12-26')), '8 AM–3:30 PM'); // hours page and report; the store says 4 PM
  assert.ok(S.hasNight(day('waterville-valley', '2027-01-21'))); // Thursday college night
  assert.ok(!S.hasNight(day('waterville-valley', '2027-01-14')));
  assert.ok(day('waterville-valley', '2027-01-16').sessions.find(s => s.night).tentative);
  assert.equal(cheapest('waterville-valley', '2027-01-22'), 25);
  assert.equal(day('waterville-valley', '2027-04-11').status, 'after-season');
  // McIntyre: reopens Dec 26 after the storm, One Great Rate on Saturdays, half day is cheapest midweek
  assert.equal(day('mcintyre', '2026-12-25').status, 'before-season');
  assert.equal(day('mcintyre', '2026-12-26').status, 'open');
  assert.ok(S.unconfirmed(day('mcintyre', '2026-12-28')));
  assert.equal(S.hoursText(day('mcintyre', '2027-01-04')), '10 AM–8 PM'); // Mondays run later
  assert.equal(cheapest('mcintyre', '2027-01-13'), 40);
  assert.ok(day('mcintyre', '2027-01-16').sessions.some(s => s.name === 'One Great Rate'));
  assert.ok(!S.hasNight(day('mcintyre', '2027-01-12'))); // Tuesday 10–6
  assert.equal(day('mcintyre', '2027-03-23').status, 'closed');
  // Gunstock: night-only tickets Tue–Sat; one night session on holiday weeknights, at the holiday price
  assert.equal(cheapest('gunstock', '2027-01-12'), 52);
  const hol = day('gunstock', '2026-12-29').sessions.filter(s => s.night);
  assert.equal(hol.length, 1);
  assert.equal(hol[0].price, 69);
  assert.ok(!S.hasNight(day('gunstock', '2027-01-11')));
  assert.equal(day('gunstock', '2026-12-22').status, 'before-season');
});

test('group 4 additions: Big Moose, Mt. Jefferson, Big Rock, Quoggy Jo, Lonesome Pine', () => {
  const day = (id, date, cond = OPEN) => S.resolveDay(R(id), date, cond, TODAY);
  const cheapest = (id, date) => S.cheapestFor(day(id, date), [])?.price;
  // Big Moose: Wed, Sat and Sun only, $45 online
  assert.equal(cheapest('big-moose', '2027-01-13'), 45);
  assert.equal(day('big-moose', '2027-01-12').status, 'closed');
  // Big Rock: opens Dec 26; Wed–Fri 2–8 PM night skiing; 9–4 every day in vacation weeks
  assert.equal(day('big-rock', '2026-12-23').status, 'before-season');
  assert.ok(S.hasNight(day('big-rock', '2027-01-13')));
  assert.equal(cheapest('big-rock', '2027-01-13'), 45);
  assert.equal(cheapest('big-rock', '2027-01-16'), 45); // half day
  assert.equal(day('big-rock', '2027-01-12').status, 'closed');
  assert.equal(day('big-rock', '2027-02-16').sessions[0].start, '09:00');
  assert.ok(!S.hasNight(day('big-rock', '2027-02-17')));
  // Not open yet while there's no feed and no posted date
  for (const id of ['mt-jefferson', 'quoggy-jo']) assert.equal(S.resolveDay(R(id), '2027-01-16', undefined, TODAY).status, 'tbd', id);
  // Lonesome Pine: TBD until it's confirmed open; then closed Christmas, short Christmas Eve, Saturday evening ticket
  assert.equal(S.resolveDay(R('lonesome-pine'), '2027-01-16', undefined, TODAY).status, 'tbd');
  const lp = structuredClone(R('lonesome-pine'));
  delete lp.season.openingTbd;
  const lpDay = date => S.resolveDay(lp, date, undefined, TODAY);
  assert.equal(lpDay('2026-12-23').status, 'open');
  assert.equal(lpDay('2026-12-25').status, 'closed');
  assert.equal(lpDay('2026-12-24').sessions[0].end, '14:00');
  assert.equal(S.cheapestFor(lpDay('2027-01-16'), []).price, 30);
  assert.equal(lpDay('2027-01-14').status, 'closed'); // Thursday
});

test('small community hills show Not open yet, with their posted hours once open', () => {
  const ids = ['abenaki', 'mt-eustis', 'kanc', 'red-hill', 'pinnacle'];
  for (const id of ids) assert.equal(S.resolveDay(R(id), '2027-01-16', undefined, TODAY).status, 'tbd', id);
  const open = (id, date) => { const r = structuredClone(R(id)); delete r.season.openingTbd; return S.resolveDay(r, date, undefined, TODAY); };
  // Abenaki: non-resident $20 weekday evenings, $30 weekends and holidays; New Year's Eve closes at 5
  assert.equal(S.cheapestFor(open('abenaki', '2027-01-13'), [], { fullDay: true }).price, 20);
  assert.ok(S.hasNight(open('abenaki', '2027-01-13')));
  assert.equal(S.cheapestFor(open('abenaki', '2027-01-16'), [], { fullDay: true }).price, 30);
  assert.equal(open('abenaki', '2026-12-31').sessions[0].end, '17:00');
  assert.equal(open('abenaki', '2027-01-18').status, 'open'); // MLK Monday
  assert.equal(open('abenaki', '2027-01-12').status, 'closed');
  // Mt. Eustis: Wed–Fri nights and Saturday morning
  assert.ok(S.hasNight(open('mt-eustis', '2027-01-14')));
  assert.equal(open('mt-eustis', '2027-01-16').sessions[0].end, '14:00');
  // Red Hill sells no tickets, so it has no price to rank on
  assert.equal(S.cheapestFor(open('red-hill', '2027-01-16'), []), null);
});

test('full-day price: tickets that start at opening; partial deals and later sessions are left out', () => {
  const full = (id, date, r = R(id)) => {
    const day = S.resolveDay(r, date, OPEN, TODAY);
    return { full: S.cheapestFor(day, S.dealsFor(r, date, day), { fullDay: true }), any: S.cheapestFor(day, S.dealsFor(r, date, day)) };
  };
  // King Pine Tuesday: $57 day ticket, though $20 Twilight Tuesdays is cheaper
  assert.equal(full('king-pine', '2027-01-12').full.price, 57);
  assert.equal(full('king-pine', '2027-01-12').any.price, 20);
  // Pleasant Mountain Monday: Monday Night Madness is a night deal, not a full day
  assert.equal(full('pleasant-mountain', '2027-01-11').any.price, 26);
  assert.notEqual(full('pleasant-mountain', '2027-01-11').full?.price, 26);
  // Gunstock: the all-day ticket, not the night-only one
  assert.equal(full('gunstock', '2027-01-12').full.price, 99);
  // Night-only days: the night ticket is the full day (Lost Valley's L.L.Bean deal covers all of 3–8 PM)
  assert.equal(full('lost-valley', '2027-01-11').full.price, 25);
  assert.equal(full('big-rock', '2027-01-13').full.price, 45);
  // Weekend: Big Rock's $45 half day doesn't count; the $60 day ticket does
  assert.equal(full('big-rock', '2027-01-16').full.price, 60);
  assert.equal(full('big-rock', '2027-01-16').any.price, 45);
  // Unposted start times count as opening time
  const hermon = structuredClone(R('hermon-mountain'));
  delete hermon.season.openingTbd;
  assert.equal(full('hermon-mountain', '2027-01-09', hermon).full.label, 'Day');
  assert.deepEqual(S.fullDaySessions(S.resolveDay(R('mcintyre'), '2027-01-16', OPEN, TODAY)).map(s => s.name), ['Day']);
  // Every deal marked partial is one the site would otherwise count as a cheaper full day
  for (const r of data.resorts) for (const d of r.deals) if (d.partial) assert.ok(d.price != null, `${d.id} partial but unpriced`);
});

test('sessions with hours the resort has not posted read as open–close', () => {
  assert.equal(S.fmtSpan(null, null), 'open–close');
  assert.equal(S.fmtSpan('16:00', null), '4 PM–close');
  const r = structuredClone(R('hermon-mountain'));
  delete r.season.openingTbd;
  const d = S.resolveDay(r, '2027-01-09', undefined, TODAY);
  assert.equal(d.status, 'open');
  assert.equal(d.sessions[0].name, 'Day'); // unknown start sorts first
  assert.equal(S.hoursText(d), 'open–close · night 4 PM–close');
});

test('a resort that reports a temporary closure shows closed today but open later', () => {
  const cond = { status: '2', operatingStatus: 'Reopen 12/26', trailsOpen: 0, trailsTotal: 60 };
  assert.equal(S.resolveDay(R('sunday-river'), '2026-12-21', cond, '2026-12-21').status, 'closed');
  assert.equal(S.resolveDay(R('sunday-river'), '2026-12-28', cond, '2026-12-21').status, 'open');
  // Closed until the day it names, and open on that day even if the feed hasn't caught up
  assert.equal(S.resolveDay(R('sunday-river'), '2026-12-23', cond, '2026-12-21').label, 'Closed until Dec 26');
  assert.equal(S.resolveDay(R('sunday-river'), '2026-12-26', cond, '2026-12-26').status, 'open');
  assert.equal(S.resolveDay(R('cranmore'), '2026-12-26', cond, '2026-12-26').status, 'open');
  // With no day named, only today is closed; a mountain that has already opened never goes back to "Opening soon"
  const tba = { ...cond, operatingStatus: 'Reopen TBA' };
  assert.equal(S.resolveDay(R('sunday-river'), '2026-12-21', tba, '2026-12-21').label, 'Closed today');
  assert.equal(S.resolveDay(R('big-moose'), '2026-12-28', { ...cond, operatingStatus: 'Reopen 12/29', reportDate: '2026-12-26' }, '2026-12-26').label, 'Closed until Dec 29');
});

test("a mountain's own reopening day is used until a newer report says otherwise", () => {
  const r = { ...R('cranmore'), season: { opening: '2026-12-26', checked: '2026-12-25', closing: null } };
  const tba = reportDate => ({ status: '2', operatingStatus: 'Reopen TBA', trailsOpen: 0, trailsTotal: 60, reportDate });
  assert.equal(S.resolveDay(r, '2026-12-25', tba('2026-12-25'), '2026-12-25').label, 'Opening soon');
  // On the day itself, yesterday's "Reopen TBA" doesn't overrule the mountain: hours show, not confirmed
  const day = S.resolveDay(r, '2026-12-26', tba('2026-12-25'), '2026-12-26');
  assert.equal(day.status, 'open');
  assert.ok(S.unconfirmed(day));
  // A report from that morning that still gives no day does
  assert.equal(S.resolveDay(r, '2026-12-26', tba('2026-12-26'), '2026-12-26').label, 'Closed today');
  // And the usual open report clears the doubt
  assert.ok(!S.unconfirmed(S.resolveDay(r, '2026-12-26', { ...OPEN, reportDate: '2026-12-26' }, '2026-12-26')));
});

test('running hours: overlapping and back-to-back sessions close when the last one does', () => {
  const at = (h, m = 0) => h * 60 + m;
  const day = (...spans) => ({ sessions: spans.map(([start, end]) => ({ start, end })) });
  const overlap = day(['09:00', '16:00'], ['12:30', '16:00'], ['15:00', '18:00']);
  assert.equal(S.runningHours(overlap, at(10)).end, '18:00');
  assert.equal(S.runningHours(overlap, at(15, 30)).end, '18:00');
  assert.equal(S.runningHours(overlap, at(18)), null);
  assert.equal(S.runningHours(day(['09:00', '16:00'], ['16:00', '20:00']), at(15, 59)).end, '20:00');
  // A real break between day and night skiing is still a break
  const gap = day(['17:00', '21:00'], ['09:00', '16:00']);
  assert.equal(S.runningHours(gap, at(15, 30)).end, '16:00');
  assert.equal(S.runningHours(gap, at(16, 30)), null);
  assert.equal(S.runningHours(gap, at(17)).end, '21:00');
  assert.equal(S.runningHours(gap, at(8)), null);
  assert.equal(S.runningHours(day([null, null]), at(12)), null);
});

test('Pleasant Mountain deals: Monday Night Madness, no Sunday PM on holiday Sundays', () => {
  assert.equal(at('pleasant-mountain', '2027-01-11').cheapest.price, 26);
  assert.ok(at('pleasant-mountain', '2027-01-10').deals.some(d => d.id === 'pm-sunday-pm'));
  assert.ok(!at('pleasant-mountain', '2027-01-17').deals.some(d => d.id === 'pm-sunday-pm'));
  assert.ok(!S.hasNight(at('pleasant-mountain', '2027-01-10').day)); // regular Sunday, no night
});

test('ranking puts cheaper first when everything else is equal, and respects weights', () => {
  const mk = (id, price, ratio) => ({
    resort: { id }, ratio, deals: [], drive: { minutes: 30 },
    day: { status: 'open', sessions: [{ name: 'Day', start: '09:00', end: '16:00' }] },
    cheapest: { price },
  });
  let ranked = S.rankCandidates([mk('a', 80, 0.5), mk('b', 40, 0.5)]);
  assert.deepEqual(ranked.map(c => c.resort.id), ['b', 'a']);
  ranked = S.rankCandidates([mk('a', 80, 1), mk('b', 40, 0)], { price: 0, trails: 5, extras: 0 });
  assert.deepEqual(ranked.map(c => c.resort.id), ['a', 'b']);
});

test('a favorite past the drive limit is ranked without moving the others', () => {
  const mk = (id, price, ratio, far = false) => ({
    resort: { id }, ratio, far, deals: [], drive: { minutes: 30 }, cheapest: { price },
    day: { status: 'open', sessions: [{ name: 'Day', start: '09:00', end: '16:00' }] },
  });
  const near = [mk('a', 100, 0.9), mk('b', 80, 0.5), mk('c', 60, 0.1)];
  const order = xs => S.rankCandidates(xs).map(c => c.resort.id);
  const scores = xs => Object.fromEntries(S.rankCandidates(xs).filter(c => !c.far).map(c => [c.resort.id, c.score]));
  assert.deepEqual(order([...near, mk('cheap', 20, 0.5, true)])[0], 'cheap');
  assert.deepEqual(order([...near, mk('dear', 200, 0.5, true)]).at(-1), 'dear');
  for (const price of [20, 70, 200]) assert.deepEqual(scores([...near, mk('far', price, 0.5, true)]), scores(near));
  assert.deepEqual(order([mk('x', 90, 0.5, true), mk('y', 50, 0.5, true)]), ['y', 'x']); // none in range
  assert.deepEqual(order([mk('x', 90, 0.5, true), mk('only', 50, 0.5)]), ['only', 'x']);
});

test('season state from conditions', () => {
  assert.equal(S.seasonState({ status: '5', operatingStatus: 'Plan to Open 12/26' }).preSeason, true);
  assert.equal(S.seasonState({ status: '1', trailsOpen: 3 }).open, true);
  assert.equal(S.seasonState({ status: '4', operatingStatus: 'Closed for Season' }).closedForSeason, true);
});

test('daily price refresh: every store matches a resort session, and each resort keeps its own check date', async () => {
  const { STORES } = await import('../scripts/update-prices.mjs');
  for (const [id, store] of Object.entries(STORES)) {
    const r = R(id);
    assert.ok(r, `${id} is not a resort`);
    const names = new Set(r.schedule.flatMap(rule => (rule.sessions || []).map(s => s.name)));
    if (r.tickets.beginner?.dated) names.add('Beginner');
    for (const name of Object.keys(store.sessions)) assert.ok(names.has(name), `${id} has no "${name}" session`);
    assert.equal('Beginner' in store.sessions, !!r.tickets.beginner?.dated, `${id} beginner price reader`);
  }
  const prices = { checked: '2026-12-25', resorts: { attitash: { checked: '2026-12-21', source: 'x', sessions: { Day: { '2027-01-05': 119 } } } } };
  const resorts = S.attachPrices(structuredClone(data.resorts), prices);
  const day = S.resolveDay(resorts.find(r => r.id === 'attitash'), '2027-01-05', OPEN, TODAY);
  assert.match(day.sessions[0].priceNote, /as of Dec 21/);
});

test('Dec 24–26 storm: closed, shortened and unconfirmed days', () => {
  const day = (id, date) => S.resolveDay(R(id), date, OPEN, TODAY);
  for (const id of ['gunstock', 'waterville-valley', 'attitash', 'wildcat', 'cannon', 'saddleback', 'king-pine', 'lost-valley']) assert.equal(day(id, '2026-12-24').status, 'closed', id);
  for (const id of ['gunstock', 'waterville-valley', 'attitash', 'wildcat', 'cannon', 'saddleback', 'king-pine', 'lost-valley']) assert.equal(day(id, '2026-12-25').status, 'closed', id);
  assert.equal(S.hoursText(day('bretton-woods', '2026-12-24')), '9 AM–3 PM');
  assert.equal(S.hoursText(day('gunstock', '2026-12-26')), '9 AM–4 PM');
  assert.ok(!S.hasNight(day('gunstock', '2026-12-23')) && !S.hasNight(day('gunstock', '2026-12-26')));
  for (const [id, date] of [['attitash', '2026-12-26'], ['wildcat', '2026-12-26'], ['big-moose', '2026-12-27'], ['big-moose', '2026-12-28']]) assert.ok(S.unconfirmed(day(id, date)), id);
  assert.ok(!S.unconfirmed(day('attitash', '2026-12-27')));
  assert.equal(day('big-moose', '2026-12-26').status, 'closed');
  assert.equal(day('big-moose', '2026-12-29').status, 'open');
});

test('unconfirmed days rank below every confirmed one', () => {
  const c = (id, price, tentative) => ({ resort: { id }, day: { status: 'open', sessions: [{ name: 'Day', start: '09:00', end: '16:00', price, tentative }] }, cheapest: { price }, ratio: 0.5, deals: [], drive: { minutes: 30 } });
  assert.deepEqual(S.rankCandidates([c('maybe', 10, true), c('sure', 100, false), c('other', 60, false)]).map(x => x.resort.id), ['other', 'sure', 'maybe']);
});

test('a day that starts at 2 PM or later is a night or afternoon ticket, not a full day', () => {
  const late = (id, date) => { const r = structuredClone(R(id)); delete r.season.openingTbd; return S.lateDay(S.resolveDay(r, date, OPEN, TODAY)); };
  assert.deepEqual(late('lost-valley', '2027-01-04'), { kind: 'Night', span: '3 PM–8 PM' });
  assert.deepEqual(late('titcomb', '2027-01-05'), { kind: 'Afternoon', span: '3 PM–6 PM' });
  assert.equal(late('lost-valley', '2027-01-09'), null);
  assert.equal(late('hermon-mountain', '2027-01-09'), null); // start not posted
  assert.equal(S.lateDay({ status: 'closed', sessions: [] }), null);
});

test('usual hours for hills with no opening day', () => {
  assert.deepEqual(S.usualHours(R('abenaki')), { text: 'Wed–Fri 4 PM–7 PM · Sat 11 AM–7 PM · Sun 11 AM–6 PM', last: false });
  assert.deepEqual(S.usualHours(R('spruce-mountain')), { text: 'Wed 5 PM–8 PM · Fri 5 PM–8 PM · Sat 10 AM–8 PM · Sun 11 AM–6 PM', last: true });
  assert.equal(S.usualHours(R('baker-mountain')).text, 'Sat & Sun 11 AM–4 PM');
  assert.equal(S.usualHours(R('mt-prospect')), null); // times never posted
  assert.equal(S.usualHours(R('eaton-mountain')), null);
});

test('lowest online price comes from the store and drops past dates', () => {
  const r = { tickets: { online: { price: 85 } }, datePrices: { sessions: { Day: { '2026-12-20': 20, '2026-12-26': 79, '2027-01-10': 59 } } } };
  assert.equal(S.onlineFrom(r, '2026-12-23'), 59);
  assert.equal(S.onlineFrom(r, '2027-02-01'), 85);
  assert.equal(S.onlineFrom({ tickets: { online: { price: null } } }), null);
});

test('mountain totals replace the feed totals, not its open counts', () => {
  const c = S.attachTotals({ a: { trailsOpen: 3, trailsTotal: 44, liftsOpen: 1, liftsTotal: 5 } }, [{ id: 'a', totals: { trails: 42 } }, { id: 'b', totals: { lifts: 2 } }]);
  assert.deepEqual(c, { a: { trailsOpen: 3, trailsTotal: 42, liftsOpen: 1, liftsTotal: 5 } });
});

test('dated notices, ended offers and blackout Thursdays', () => {
  for (const r of data.resorts) for (const n of r.notices || []) {
    assert.ok(n.text && /^https:\/\//.test(n.url) && n.dates.length, `${r.id} notice`);
  }
  assert.equal(S.noticesFor(R('mt-abram'), '2026-12-26').length, 2); // limited terrain, and the flooded road
  assert.equal(S.noticesFor(R('mt-abram'), '2027-01-10').length, 0);
  assert.ok(S.dealEnded({ dates: ['2026-12-22..2026-12-25'] }, '2026-12-26'));
  assert.ok(!S.dealEnded({ dates: ['2026-12-22..2026-12-25'] }, '2026-12-25'));
  assert.ok(!S.dealEnded({}, '2030-01-01'));
  assert.ok(!at('saddleback', '2026-12-31').deals.some(d => d.id === 'sb-maine-thu'));
  assert.ok(at('saddleback', '2027-01-07').deals.some(d => d.id === 'sb-maine-thu'));
  // Pleasant Mountain: Jan 3 and Feb 21 are ordinary Sundays, with no night skiing
  assert.ok(!S.hasNight(at('pleasant-mountain', '2027-01-03').day) && !S.hasNight(at('pleasant-mountain', '2027-02-21').day));
  assert.ok(S.hasNight(at('pleasant-mountain', '2026-12-27').day));
});
