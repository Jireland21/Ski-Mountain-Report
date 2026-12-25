import test from 'node:test';
import assert from 'node:assert/strict';
import { SCHEMES, nextScheme, schemeColors, contrast, spread } from '../assets/js/lift.js';

// How different two colors look (OKLab distance): 0 is the same, about 0.1 is easy to confuse.
const lab = hex => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const apart = (a, b) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]));
const MAP = { forest: '#aed1a0', land: '#f2efe9', water: '#aad3df' }; // OpenStreetMap's main colors

test('there are 20 color schemes, each with its own name', () => {
  assert.equal(SCHEMES.length, 20);
  assert.equal(new Set(SCHEMES.map(s => s.name)).size, 20);
});

test('text is near-black or white, and easy to read on every color behind it', () => {
  for (const s of SCHEMES) {
    const c = schemeColors(s);
    for (const [text, behind] of [['on-bg', 'bg'], ['on-bg', 'glow'], ['on-pass', 'pass'], ['on-pin', 'pin'], ['ink', 'tint']]) {
      assert.ok(['#17171c', '#ffffff'].includes(c[text]), `${s.name}: ${text} is a color`);
      assert.ok(contrast(c[text], c[behind]) >= 4.5, `${s.name}: text on ${behind} is ${contrast(c[text], c[behind]).toFixed(2)}`);
    }
  }
});

test('nothing blends in with what is behind it', () => {
  for (const s of SCHEMES) {
    const c = schemeColors(s);
    assert.ok(contrast(c.pass, c.bg) >= 3, `${s.name}: the pass on the page`);
    assert.ok(apart(c.strap, c.bg) >= 0.2 && apart(c.strap, c.pass) >= 0.2, `${s.name}: the strap`);
    for (const [name, color] of Object.entries(MAP)) assert.ok(apart(c.pin, color) >= 0.2, `${s.name}: pins on the map's ${name}`);
    assert.ok(apart(c.pin, '#ffffff') >= 0.25, `${s.name}: the stub numbers' color on white`);
    assert.ok(contrast('#ffffff', c.bg) >= 3 || c.edge === c.ink, `${s.name}: white tickets need an outline`);
  }
});

test('a new pass never repeats the last scheme', () => {
  for (const { name } of SCHEMES) for (const r of [0, 0.3, 0.999]) assert.notEqual(nextScheme(name, () => r).name, name);
  const seen = new Set();
  for (let k = 0; k < SCHEMES.length; k++) seen.add(nextScheme('', () => k / SCHEMES.length).name);
  assert.equal(seen.size, 20); // every scheme can come up
});

test('crowded map pins are nudged apart, and the rest stay put', () => {
  assert.deepEqual(spread([[0, 0], [100, 0]], 30), [[0, 0], [0, 0]]);
  const points = [[10, 10], [10, 10], [18, 12], [25, 30], [200, 200]];
  const at = spread(points, 26).map(([dx, dy], i) => [points[i][0] + dx, points[i][1] + dy]);
  for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) assert.ok(Math.hypot(at[i][0] - at[j][0], at[i][1] - at[j][1]) > 24);
  assert.deepEqual(at[4], [200, 200]);
});
