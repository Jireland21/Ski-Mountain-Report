import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { posterRun, widestWord, POSTERS, PALETTES, SCENES, BAR } from '../assets/js/posters.js';
import { SECTIONS } from '../assets/js/reviews.js';
import { contrast } from '../assets/js/lift.js';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const resorts = JSON.parse(read('data/resorts.json')).resorts;
const guides = JSON.parse(read('data/reviews.json')).guides;
// How different two colors look, from 0 (the same) to about 1 (black and white), in OKLab.
const lab = hex => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4));
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s];
};
const apart = (a, b) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]));
const esc = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

test('every mountain gets the whole review, one poster per subject', () => {
  for (const r of resorts) {
    const g = guides[r.id];
    const html = posterRun(r, g);
    assert.doesNotMatch(html, /undefined|NaN|null|\[object/, r.id);
    for (const [id] of POSTERS) {
      assert.equal(html.split(`data-poster="${id}"`).length, 2, `${r.id}: one ${id} poster`);
      assert.equal(html.split(`data-go="${id}"`).length, 2, `${r.id}: one ${id} button`);
    }
    const words = [
      r.name, r.town, g.summary, g.reviews.verdict, ...g.reviews.liked, ...g.reviews.disliked,
      ...SECTIONS.flatMap(([id]) => [g.sections[id].verdict, ...g.sections[id].points]),
      ...g.stats.flat(), ...g.sources.flatMap(s => [s.name, s.url]), ...(g.status ? [g.status.note] : []),
      ...[...Object.values(g.kit), ...Object.values(g.amenities)].map(([, detail]) => detail),
    ];
    for (const w of words) assert.ok(html.includes(esc(w)), `${r.id} leaves out: ${w}`);
  }
});

test('names are measured by their widest word, so they can be set to fit', () => {
  assert.equal(widestWord('Big Moose Mountain'), 5.88);
  assert.ok(widestWord('Waterville Valley') > widestWord('Quoggy Jo Ski Center'));
  for (const r of resorts) assert.ok(widestWord(r.name) > 2 && widestWord(r.name) < 9, `${r.name}: ${widestWord(r.name)}`);
});

test('the way back is a labeled button in the top bar', () => {
  const html = posterRun(resorts[0], guides[resorts[0].id]);
  assert.match(html, /^<div class="run-bar"><button type="button" class="run-back" data-close="review" aria-label="Back to /);
});

test('reviews stay star free', () => {
  for (const r of resorts) assert.doesNotMatch(posterRun(r, guides[r.id]), /★|☆|\d(\.\d)?\s*(\/\s*5\b|out of 5|stars?\b)/i, r.id);
});

test('every poster has a picture and colors, and its words are easy to read', () => {
  for (const [id, , , picture, palette] of POSTERS) {
    const { bg, fg, art } = PALETTES[palette];
    assert.ok(contrast(fg, bg) >= 7, `${id}: words on ${bg} are ${contrast(fg, bg).toFixed(2)}`);
    assert.doesNotMatch(SCENES[picture](art), /undefined|NaN/, `${id}: a color or number is missing from its picture`);
  }
  assert.ok(contrast('#ffffff', BAR) >= 7);
});

test('nothing in a picture blends in with what is behind it', () => {
  for (const [name, { bg, art: a }] of Object.entries(PALETTES)) {
    for (const [what, color, behind, least] of [
      ['sky beside the words', a.sky, bg, .2], ['mountains beside the words', a.near, bg, .2], ['far mountains on the sky', a.far, a.sky, .15],
      ['trees on the sky', a.tree, a.sky, .2], ['trees on the mountains', a.tree, a.near, .15], ['trees on the far mountains', a.tree, a.far, .2],
      name === 'green' ? ['the snowboard stripes', a.sun, a.tree, .5] : ['the sun', a.sun, a.sky, .11], // the green posters have no sun ['the skier', a.jacket, a.near, .2], ['snow on the sky', '#ffffff', a.sky, .12], ['dark shapes on the sky', a.dark, a.sky, .2],
    ]) assert.ok(apart(color, behind) >= least, `${name}: ${what}, ${apart(color, behind).toFixed(2)}`);
  }
  // A line in the words' color runs between each picture and its words.
  assert.equal(posterRun(resorts[0], guides[resorts[0].id]).match(/class="poster-hill"[^>]*><path fill="(#\w+)" stroke="(?!\1)#/g).length, POSTERS.length);
});

test('posters next to each other never share a color', () => {
  POSTERS.slice(1).forEach(([id, , , , palette], i) => assert.notEqual(palette, POSTERS[i][4], id));
});

test('the fonts it uses are here, with their licenses', () => {
  const urls = [...read('assets/styles.css').matchAll(/url\((fonts\/[^)]+)\)/g)].map(m => m[1]);
  assert.equal(urls.length, 4);
  for (const url of [...urls, 'fonts/LICENSE-Barlow.txt', 'fonts/LICENSE-Josefin-Sans.txt']) assert.ok(existsSync(new URL(`../assets/${url}`, import.meta.url)), url);
});
