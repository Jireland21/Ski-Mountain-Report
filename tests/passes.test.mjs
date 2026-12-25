import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { passesFor, linkingPasses, linkedTo, passNotes } from '../assets/js/passes.js';

const read = f => JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url)));
const data = read('passes');
const ids = read('resorts').resorts.map(r => r.id);

test('every pass covers at least two known mountains and names its sources', () => {
  assert.match(data.checked, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(new Set(data.passes.map(p => p.id)).size, data.passes.length);
  for (const p of data.passes) {
    const members = Object.keys(p.members);
    assert.ok(members.length >= 2, `${p.id} links nothing`);
    for (const id of members) assert.ok(ids.includes(id), `${p.id}: unknown mountain ${id}`);
    assert.ok(p.name && p.short && p.about, `${p.id} is missing its text`);
    assert.ok(p.sources.length, `${p.id} has no source`);
    for (const url of [p.url, ...p.sources]) assert.equal(new URL(url).protocol, 'https:');
  }
});

test('links go both ways and never point back at the same mountain', () => {
  for (const id of ids) {
    const links = linkedTo(data, id);
    assert.ok(!links.has(id));
    for (const [other, passes] of links) {
      assert.deepEqual(linkedTo(data, other).get(id).map(p => p.id), passes.map(p => p.id));
    }
  }
});

test('mountains are linked by the passes they share', () => {
  const linked = id => [...linkedTo(data, id).keys()].sort();
  assert.deepEqual(linked('attitash'), ['wildcat']);
  assert.deepEqual(linked('pleasant-mountain'), ['loon', 'sugarloaf', 'sunday-river']);
  assert.deepEqual(linkedTo(data, 'cannon').get('waterville-valley').map(p => p.id), ['white-mountain', 'indy']);
  assert.deepEqual(linkedTo(data, 'lost-valley').get('mcintyre').map(p => p.id), ['indy', 'freedom']);
  assert.equal(linkedTo(data, 'lost-valley').size, 11);
});

test('a student pass is listed at its mountains but links none of them', () => {
  assert.deepEqual(passesFor(data, 'gunstock').map(p => p.id), ['nh-college']);
  assert.deepEqual(linkingPasses(data, 'gunstock'), []);
  assert.equal(linkedTo(data, 'gunstock').size, 0);
  for (const id of ['cannon', 'cranmore', 'waterville-valley']) {
    assert.ok(passesFor(data, id).some(p => p.id === 'nh-college'));
    assert.ok(!linkedTo(data, id).has('gunstock'));
  }
});

test('a mountain with no shared pass has no links', () => {
  assert.equal(passesFor(data, 'titcomb').length, 0);
  assert.equal(linkedTo(data, 'titcomb').size, 0);
  assert.equal(linkedTo(null, 'cannon').size, 0); // the file didn't load
});

test('notes say where a pass works differently', () => {
  const shared = linkedTo(data, 'loon').get('cranmore');
  assert.match(passNotes(shared, 'cranmore').join(), /2 days/);
  assert.deepEqual(passNotes(passesFor(data, 'loon'), 'loon'), []);
});
