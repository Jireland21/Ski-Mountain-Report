import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { postcard, hashId, PALETTES } from '../assets/js/art.js';

const resorts = JSON.parse(readFileSync(new URL('../data/resorts.json', import.meta.url))).resorts;

test('postcard: same mountain, same picture; gradient ids never repeat', () => {
  const a = postcard('sunday-river');
  const b = postcard('sunday-river');
  const strip = s => s.replace(/pc\d+/g, 'pc');
  assert.equal(strip(a), strip(b));
  const id = s => /id="(pc\d+)s"/.exec(s)[1];
  assert.notEqual(id(a), id(b));
  assert.match(a, /^<svg class="postcard" viewBox="0 0 600 210"/);
  assert.ok(a.trim().endsWith('</svg>'));
});

test('postcard: wide banners draw more trees, and the markup is plain numbers', () => {
  const count = s => (s.match(/<use /g) || []).length;
  assert.equal(count(postcard('lost-valley')), 40);
  assert.equal(count(postcard('lost-valley', { wide: true })), 110);
  assert.doesNotMatch(postcard('lost-valley', { wide: true }), /NaN|undefined|Infinity/);
});

test('postcard: every palette gets used across the mountains', () => {
  const used = new Set(resorts.map(r => hashId(r.id) % PALETTES.length));
  assert.equal(used.size, PALETTES.length);
});
