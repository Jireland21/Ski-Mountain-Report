import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { guideProblems, matchesLevel, LEVELS } from '../assets/js/reviews.js';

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
