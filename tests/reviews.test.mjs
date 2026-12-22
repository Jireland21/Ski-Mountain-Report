import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { guideProblems, matchesLevel, nextSort, resolveSort, sortMountains, LEVELS } from '../assets/js/reviews.js';

const resorts = JSON.parse(readFileSync(new URL('../data/resorts.json', import.meta.url))).resorts;
const data = JSON.parse(readFileSync(new URL('../data/reviews.json', import.meta.url)));
const ids = new Set(resorts.map(r => r.id));

test('reviews.json: every guide is complete and belongs to a listed mountain', () => {
  assert.match(data.updated, /^\d{4}-\d{2}-\d{2}$/);
  const guides = Object.entries(data.guides);
  assert.ok(guides.length > 0);
  const problems = guides.flatMap(([id, g]) => guideProblems(id, g, ids));
  assert.deepEqual(problems, []);
});

test('reviews.json: every level filter has at least one mountain', () => {
  for (const level of LEVELS) assert.ok(Object.values(data.guides).some(g => matchesLevel(g, level)), level);
});

test('guideProblems catches a broken guide', () => {
  const g = structuredClone(Object.values(data.guides)[0]);
  g.bestFor = ['expert'];
  g.ability.beginner = 5;
  g.sections.lifts = { verdict: 'Too short', points: [] };
  g.reviews.liked = [];
  g.sources = [{ name: 'x', url: 'not a link' }];
  g.summary = 'They said "' + 'a'.repeat(70) + '" about it, which is a long quote.';
  g.status = { label: 'x' };
  const problems = guideProblems('lost-valley', g, ids).join('\n');
  for (const bit of ['bestFor', 'ability', 'sections.lifts', 'reviews.liked', 'sources', 'quoted passage', 'status']) assert.match(problems, new RegExp(bit.replace('.', '\\.')));
  assert.equal(matchesLevel(g, ''), true);
});

test('comparison table: a column goes ascending, descending, then default', () => {
  const up = nextSort(null, 'beginner');
  assert.deepEqual(up, { key: 'beginner', dir: 'asc' });
  const down = nextSort(up, 'beginner');
  assert.deepEqual(down, { key: 'beginner', dir: 'desc' });
  assert.equal(nextSort(down, 'beginner'), null);
  assert.deepEqual(nextSort(down, 'name'), { key: 'name', dir: 'asc' }); // another column starts over
});

test('comparison table: sorts by name or rating, and ties keep the default order', () => {
  const list = [{ id: 'c', name: 'Cedar' }, { id: 'a', name: 'Aspen' }, { id: 'b', name: 'Birch' }];
  const guides = { a: { ability: { beginner: 1 } }, b: { ability: { beginner: 3 } }, c: { ability: { beginner: 1 } } };
  const order = sort => sortMountains(list, guides, sort).map(r => r.id).join('');
  assert.equal(order(null), 'cab');
  assert.equal(order({ key: 'name', dir: 'asc' }), 'abc');
  assert.equal(order({ key: 'name', dir: 'desc' }), 'cba');
  assert.equal(order({ key: 'beginner', dir: 'asc' }), 'cab');
  assert.equal(order({ key: 'beginner', dir: 'desc' }), 'bca');
  assert.equal(list.map(r => r.id).join(''), 'cab'); // the list itself isn't changed
});

test('comparison table: ability follows the Best for level, and best overall adds up all three', () => {
  assert.deepEqual(resolveSort({ key: 'ability', dir: 'asc' }, 'advanced'), { key: 'advanced', dir: 'asc' });
  assert.deepEqual(resolveSort({ key: 'ability', dir: 'desc' }, ''), { key: 'overall', dir: 'desc' });
  assert.deepEqual(resolveSort({ key: 'name', dir: 'asc' }, 'advanced'), { key: 'name', dir: 'asc' });
  assert.equal(resolveSort(null, 'advanced'), null);
  const list = [{ id: 'near' }, { id: 'steep' }, { id: 'all' }, { id: 'tie' }];
  const ability = (beginner, intermediate, advanced) => ({ ability: { beginner, intermediate, advanced } });
  const guides = { near: ability(3, 1, 0), steep: ability(1, 3, 3), all: ability(3, 3, 3), tie: ability(3, 3, 1) };
  const order = sort => sortMountains(list, guides, sort).map(r => r.id).join(' ');
  assert.equal(order({ key: 'overall', dir: 'desc' }), 'all steep tie near');
  assert.equal(order({ key: 'overall', dir: 'asc' }), 'near steep tie all');
});
