import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { posterRun, widestWord, POSTERS, PALETTES, SCENES, BAR } from '../assets/js/posters.js';
import { SECTIONS } from '../assets/js/reviews.js';
import { contrast } from '../assets/js/lift.js';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const resorts = JSON.parse(read('data/resorts.json')).resorts;
const guides = JSON.parse(read('data/reviews.json')).guides;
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

test('posters next to each other never share a color', () => {
  POSTERS.slice(1).forEach(([id, , , , palette], i) => assert.notEqual(palette, POSTERS[i][4], id));
});

test('the fonts it uses are here, with their licenses', () => {
  const urls = [...read('assets/styles.css').matchAll(/url\((fonts\/[^)]+)\)/g)].map(m => m[1]);
  assert.equal(urls.length, 4);
  for (const url of [...urls, 'fonts/LICENSE-Barlow.txt', 'fonts/LICENSE-Josefin-Sans.txt']) assert.ok(existsSync(new URL(`../assets/${url}`, import.meta.url)), url);
});
