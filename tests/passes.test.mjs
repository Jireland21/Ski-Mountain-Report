import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AGE_GROUPS, FAMILIES, MORE, ageRange, groupPasses, isExtra, othersOn, passesFor, pricesFor, saleOf, suits, whoPays } from '../assets/js/passes.js';

const read = f => JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url)));
const data = read('passes');
const resorts = read('resorts').resorts;
const ids = resorts.map(r => r.id);
const pass = id => data.passes.find(p => p.id === id);
const costs = (id, group) => pricesFor(pass(id), group).map(l => `${whoPays(l)} ${l.cost}`);
const headings = (id, group) => groupPasses(data, resorts.find(r => r.id === id), group).groups.map(g => g.title);

test('every pass is its own entry, with known mountains, clear prices and sources', () => {
  assert.match(data.checked, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(new Set(data.passes.map(p => p.id)).size, data.passes.length);
  for (const p of data.passes) {
    const members = Object.keys(p.members);
    assert.ok(members.length, `${p.id} works nowhere`);
    for (const id of members) assert.ok(ids.includes(id), `${p.id}: unknown mountain ${id}`);
    if (p.home) assert.ok(members.includes(p.home) && members.length > 1, `${p.id}: home`);
    if (p.family) assert.ok(FAMILIES.includes(p.family) && members.length > 1, `${p.id}: family`);
    assert.ok(p.name && p.about, `${p.id} is missing its text`);
    assert.ok([undefined, 'voucher', 'discount', 'uphill'].includes(p.kind), `${p.id}: unknown kind`);
    if (p.ends) assert.match(p.ends, /^\d{4}-\d{2}-\d{2}$/);
    for (const url of [p.url, ...p.sources]) assert.equal(new URL(url).protocol, 'https:');
    for (const l of p.prices || []) {
      assert.match(l.cost, /^((About )?\$\d{1,3}(,\d{3})*(\.\d\d)?|Free|Included)$/, `${p.id}: ${l.cost}`);
      assert.ok(whoPays(l), `${p.id}: a price that doesn't say who pays it`);
      for (const a of [l.ages, l.fits]) if (a) assert.ok(ageRange(a)?.[0] < ageRange(a)?.[1], `${p.id}: ages ${a}`);
    }
    const lines = (p.prices || []).map(whoPays);
    assert.equal(new Set(lines).size, lines.length, `${p.id} has two prices for the same person`);
    // The page must say why there's no price.
    if (!p.prices) assert.ok(p.off || p.kind === 'discount' || /price/i.test(p.about), `${p.id} has no price and doesn't say so`);
  }
});

test('passes with different names are listed separately, never inside each other', () => {
  const ne = data.passes.filter(p => p.family === 'New England Pass').map(p => p.name);
  for (const kind of ['Gold', 'Silver', 'Bronze', 'Afternoon', 'Nitro Unlimited', 'Nitro Limited', 'College Unlimited', 'College Limited']) assert.equal(ne.filter(n => n.includes(kind)).length, 1, kind);
  assert.deepEqual(costs('ne-gold'), ['Ages 6–18 $799', 'Ages 19–64 $1,689', 'Ages 65–79 $1,279']);
  assert.deepEqual(costs('ne-college-limited'), ['Full-time college student $399']);
  assert.deepEqual(costs('mcintyre'), ['Ages 3 and under Free', 'Ages 4–17 $489', 'Ages 18–25 $349', 'Ages 26–64 $519', 'Ages 65 and up $50']);
});

test('each pass links only its own mountains', () => {
  const others = (p, id) => [...othersOn(data, p, id).keys()].sort();
  assert.deepEqual(others('epic', 'attitash'), ['wildcat']);
  assert.deepEqual(others('ne-gold', 'loon'), ['pleasant-mountain', 'sugarloaf', 'sunday-river']);
  assert.deepEqual(others('ne-silver', 'loon'), ['sugarloaf', 'sunday-river']);
  assert.deepEqual(others('white-mountain', 'cannon'), ['bretton-woods', 'cranmore', 'waterville-valley']);
  assert.deepEqual(others('nh-college', 'gunstock'), ['cannon', 'cranmore', 'waterville-valley']);
  assert.equal(othersOn(data, 'indy', 'cannon').size, 11);
  assert.equal(othersOn(data, 'ski-maine', 'spruce-mountain').size, 16);
  assert.equal(othersOn(data, 'cannon-only', 'cannon').size, 0);
  assert.equal(othersOn(data, 'epic', 'cannon').size, 0);
  assert.equal(othersOn(null, 'indy', 'cannon').size, 0); // the file didn't load
  assert.equal(passesFor(data, 'mt-prospect').length, 0);
  assert.match(othersOn(data, 'ikon', 'loon').get('cranmore'), /2 days/);
  assert.match(othersOn(data, 'pm-unlimited', 'pleasant-mountain').get('loon'), /3 free days/);
});

test('passes sit under headings: the mountain first, then each family, then the rest', () => {
  assert.deepEqual(headings('pleasant-mountain'), ['Pleasant Mountain', 'New England Pass', MORE]);
  assert.deepEqual(headings('cannon'), ['Cannon Mountain', 'White Mountains passes', 'Indy Pass']);
  assert.deepEqual(headings('attitash'), ['Epic Pass']);
  for (const r of resorts) {
    const { groups, extras, hidden } = groupPasses(data, r);
    assert.equal(hidden, 0);
    assert.equal(groups.flatMap(g => g.passes).length + extras.length, passesFor(data, r.id).length, `${r.id} lost a pass`);
  }
  // Pleasant Mountain's own pass is under its name there, and under the last heading at Loon.
  const at = id => groupPasses(data, resorts.find(r => r.id === id)).groups.find(g => g.passes.some(p => p.id === 'pm-unlimited')).title;
  assert.equal(at('pleasant-mountain'), 'Pleasant Mountain');
  assert.equal(at('loon'), MORE);
});

test('ages read plainly', () => {
  assert.equal(whoPays({ ages: '0-5' }), 'Ages 5 and under');
  assert.equal(whoPays({ ages: '80+' }), 'Ages 80 and up');
  assert.equal(whoPays({ ages: '0+' }), 'All ages');
  assert.equal(whoPays({ ages: '30-64', who: 'Franklin County' }), 'Franklin County, ages 30–64');
  assert.equal(whoPays({ who: 'Family of 4' }), 'Family of 4');
  assert.equal(ageRange('adult'), null);
});

test('the age selector keeps the prices that suit each group', () => {
  assert.deepEqual(AGE_GROUPS.map(([, label]) => label), ['All', 'Children', 'Teen', 'Adult', 'Senior']);
  assert.deepEqual(costs('ne-gold', 'child'), ['Ages 6–18 $799']);
  assert.deepEqual(costs('ne-gold', 'teen'), ['Ages 6–18 $799']);
  assert.deepEqual(costs('ne-gold', 'adult'), ['Ages 19–64 $1,689']);
  assert.deepEqual(costs('ne-gold', 'senior'), ['Ages 65–79 $1,279']);
  assert.deepEqual(costs('gun-prime', 'adult'), ['Ages 18–29 $799', 'Ages 30–59 $1,079', 'Ages 60–69 $739']);
  assert.ok(!suits({ ages: '18-29' }, 'teen')); // one shared year isn't enough
  assert.ok(suits({ who: 'Full-time college student', fits: '17-64' }, 'teen'));
  assert.ok(suits({ who: 'Family of 4' }, 'all') && !suits({ who: 'Family of 4' }, 'adult'));
  // Every age on every pass is in at least one group, so nothing disappears from all of them.
  for (const p of data.passes) for (const l of p.prices || []) if (l.ages || l.fits) assert.ok(['child', 'teen', 'adult', 'senior'].some(g => suits(l, g)), `${p.id}: ${whoPays(l)}`);
  const kids = groupPasses(data, resorts.find(r => r.id === 'saddleback'), 'child');
  assert.ok(kids.hidden > 0 && kids.groups[0].passes.every(p => !p.prices || pricesFor(p, 'child').length));
});

test('sales that have ended are marked', () => {
  assert.equal(saleOf(pass('ne-college'), '2026-12-25'), '2027-01-04');
  assert.equal(saleOf(pass('ne-college'), '2027-01-04'), '2027-01-04');
  assert.equal(saleOf(pass('ne-college'), '2027-01-05'), 'off');
  assert.equal(saleOf(pass('ikon'), '2026-12-25'), 'off');
  assert.equal(saleOf(pass('ne-gold'), '2026-12-25'), '');
});

test('vouchers, discounts and uphill passes are kept apart from the passes that let you ski', () => {
  const extras = data.passes.filter(isExtra);
  assert.deepEqual(extras.filter(p => Object.keys(p.members).length > 1).map(p => p.id), ['ski-maine', 'saddleback-family', 'camden-discounts', 'black-mountain-discounts', 'uphill-new-england']);
  assert.ok(extras.filter(p => p.kind === 'uphill').every(p => /lifts/.test(p.about)));
  assert.equal(Object.keys(pass('ski-maine').members).length, 17);
});
