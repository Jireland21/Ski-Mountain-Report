import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { passesFor, othersOn, isExtra } from '../assets/js/passes.js';

const read = f => JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url)));
const data = read('passes');
const ids = read('resorts').resorts.map(r => r.id);
const pass = id => data.passes.find(p => p.id === id);

test('every shared pass covers at least two known mountains and names its sources', () => {
  assert.match(data.checked, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(new Set(data.passes.map(p => p.id)).size, data.passes.length);
  for (const p of data.passes) {
    const members = Object.keys(p.members);
    assert.ok(members.length >= 2, `${p.id} links nothing`);
    for (const id of members) assert.ok(ids.includes(id), `${p.id}: unknown mountain ${id}`);
    assert.ok(p.name && p.about, `${p.id} is missing its text`);
    assert.ok([undefined, 'student', 'voucher', 'discount', 'uphill'].includes(p.kind), `${p.id}: unknown kind`);
    assert.ok(p.sources.length, `${p.id} has no source`);
    for (const url of [p.url, ...p.sources]) assert.equal(new URL(url).protocol, 'https:');
  }
});

test("every mountain's own season pass names a known mountain, a price if there is one, and a link", () => {
  for (const [id, p] of Object.entries(data.own)) {
    assert.ok(ids.includes(id), `unknown mountain ${id}`);
    assert.ok(p.name && p.about, `${id} is missing its text`);
    if (p.cost) assert.match(p.cost, /^(About )?\$[\d,.]+/, id);
    else assert.match(p.about, /price/, `${id} has no price and doesn't say so`);
    assert.equal(new URL(p.url).protocol, 'https:');
  }
});

test('each pass links only its own mountains', () => {
  const others = (p, id) => [...othersOn(data, p, id).keys()].sort();
  assert.deepEqual(others('epic', 'attitash'), ['wildcat']);
  assert.deepEqual(others('white-mountain', 'cannon'), ['bretton-woods', 'cranmore', 'waterville-valley']);
  assert.deepEqual(others('bold-beautiful', 'cannon'), ['bretton-woods']);
  assert.deepEqual(others('nh-college', 'gunstock'), ['cannon', 'cranmore', 'waterville-valley']);
  assert.equal(othersOn(data, 'indy', 'cannon').size, 11);
  assert.equal(othersOn(data, 'ski-maine', 'spruce-mountain').size, 16);
  for (const p of data.passes) for (const id of Object.keys(p.members)) assert.ok(!othersOn(data, p.id, id).has(id));
});

test('a mountain that is not on the pass, or has no passes, links nothing', () => {
  assert.equal(othersOn(data, 'epic', 'cannon').size, 0);
  assert.equal(passesFor(data, 'mt-prospect').length, 0);
  assert.equal(othersOn(null, 'indy', 'cannon').size, 0); // the file didn't load
});

test('notes say where a pass works differently', () => {
  assert.match(othersOn(data, 'ikon', 'loon').get('cranmore'), /2 days/);
  assert.equal(othersOn(data, 'ikon', 'cranmore').get('loon'), '');
});

test('vouchers, discounts and uphill passes are kept apart from the passes that let you ski', () => {
  assert.deepEqual(data.passes.filter(isExtra).map(p => p.id), ['ski-maine', 'saddleback-family', 'camden-discounts', 'black-mountain-discounts', 'uphill-new-england']);
  assert.ok(!isExtra(pass('nh-college')));
  assert.equal(Object.keys(pass('ski-maine').members).length, 17);
});
