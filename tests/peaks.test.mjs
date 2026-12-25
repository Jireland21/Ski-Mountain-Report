import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { drawnHeight, fullReview, lineUp, peaksHTML, sign, vertical } from '../assets/js/peaks.js';
import { LEVELS, SECTIONS } from '../assets/js/reviews.js';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const { resorts } = JSON.parse(read('data/resorts.json'));
const { guides } = JSON.parse(read('data/reviews.json'));
const guide = value => ({ stats: [['Trails', '20'], ['Vertical', value]] });
const range = resorts.map(r => ({ id: r.id, short: r.name, feet: vertical(guides[r.id])?.feet, vertical: vertical(guides[r.id])?.text, drive: '1 hr' }));
const page = extra => peaksHTML({ peaks: range, id: 'sugarloaf', order: 'near', level: '', tallest: 2820, arrows: { left: '<', right: '>' }, ...extra });

test('every guide says how tall its mountain is, and is drawn from that', () => {
  for (const r of resorts) {
    const v = vertical(guides[r.id]);
    assert.ok(v?.feet >= 50 && v.feet <= 3000, `${r.id}: ${v?.feet}`);
    assert.match(v.text, /^[\d,]+(–[\d,]+)? ft$/, r.id);
  }
});

test('vertical reads the first height, halves a range, and copes with none', () => {
  assert.deepEqual(vertical(guide('1,750 ft (Attitash), 1,450 ft (Bear Peak)')), { feet: 1750, text: '1,750 ft' });
  assert.deepEqual(vertical(guide('About 850–1,000 ft (sources differ)')), { feet: 925, text: '850–1,000 ft' });
  assert.equal(vertical(guide('Not listed')), null);
  assert.equal(vertical({ stats: [['Trails', '20']] }), null);
  assert.equal(vertical(undefined), null);
});

test('mountains are to scale, and the smallest hill can still be seen', () => {
  assert.equal(drawnHeight(2820, 2820), 230);
  assert.equal(drawnHeight(1410, 2820), 115);
  assert.equal(drawnHeight(100, 2820), 12);
  assert.equal(drawnHeight(undefined, 2820), 12);
});

test('the range is nearest first as it comes in, or tallest first with ties kept', () => {
  const list = [{ id: 'a', feet: 300 }, { id: 'b', feet: 900 }, { id: 'c', feet: 300 }, { id: 'd' }];
  const ids = order => lineUp(list, order).map(p => p.id).join('');
  assert.equal(ids('near'), 'abcd');
  assert.equal(ids('tall'), 'bacd');
  assert.equal(list.map(p => p.id).join(''), 'abcd'); // the list itself isn't touched
});

test('the tab has one button per mountain, with one of them picked', () => {
  const html = page();
  assert.doesNotMatch(html, /undefined|NaN|null|\[object/);
  for (const r of resorts) assert.equal(html.split(`data-peak="${r.id}"`).length, 2, r.id);
  assert.equal(html.match(/class="peak"[^>]*aria-pressed="true"/g).length, 1);
  assert.match(html, /data-peak="sugarloaf" aria-pressed="true"/);
  assert.match(html, /1,000 ft/);
  assert.match(html, /2,000 ft/);
  assert.equal(page().match(/<path class="rock"[^>]*>/)[0], html.match(/<path class="rock"[^>]*>/)[0]); // the same outline every time
});

test('smaller mountains stand in front of bigger ones', () => {
  const z = id => Number(page().match(new RegExp(`data-peak="${id}"[^>]*z-index:(\\d+)`))[1]);
  assert.ok(z('pinnacle') > z('lost-valley') && z('lost-valley') > z('sunday-river') && z('sunday-river') > z('sugarloaf'));
});

test('the order and the level picked are marked, each level with its trail sign', () => {
  const html = page({ order: 'tall', level: 'advanced' });
  assert.match(html, /data-peakorder="tall" aria-pressed="true"/);
  assert.match(html, /data-peakorder="near" aria-pressed="false"/);
  assert.match(html, /data-level="advanced" aria-pressed="true"/);
  for (const l of LEVELS) assert.ok(html.includes(`data-level="${l}"`) && html.includes(sign(l)), l);
});

test('with no mountains left it says so, and names are made safe', () => {
  const none = page({ peaks: [], empty: 'Nothing here.' });
  assert.match(none, /Nothing here\./);
  assert.doesNotMatch(none, /peaks-row|peak-guide/);
  const odd = page({ peaks: [{ id: 'x', short: '<b>Tom & Co</b>', feet: null, vertical: undefined, drive: '' }], id: 'x' });
  assert.match(odd, /&lt;b&gt;Tom &amp; Co&lt;\/b&gt;/);
  assert.doesNotMatch(odd, /undefined|NaN|null|peak-ft/);
});

test('the full review on the page leaves nothing out, for every mountain', () => {
  const safe = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  for (const r of resorts) {
    const g = guides[r.id];
    const html = fullReview(g);
    assert.doesNotMatch(html, /undefined|NaN|null|\[object/, r.id);
    assert.doesNotMatch(html, /★|☆|\d(\.\d)?\s*(\/\s*5\b|out of 5|stars?\b)/i, r.id);
    const words = [
      g.reviews.verdict, ...g.reviews.liked, ...g.reviews.disliked, g.reviews.basis.replace(/^based on /i, ''),
      ...SECTIONS.flatMap(([id]) => [g.sections[id].verdict, ...g.sections[id].points]),
      ...g.stats.flat(), ...g.sources.flatMap(s => [s.name, s.url, s.note || '']), g.unread || '', g.mix?.from || '',
      ...[...Object.values(g.kit), ...Object.values(g.amenities)].map(([, detail]) => detail),
    ];
    for (const w of words) assert.ok(html.includes(safe(w)), `${r.id} leaves out: ${w}`);
  }
  assert.doesNotMatch(fullReview(guides.sugarloaf), /<details[^>]* open/);
  assert.match(fullReview(guides.sugarloaf, { open: true }), /<details[^>]* open/);
});
