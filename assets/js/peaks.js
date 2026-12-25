// The Guides tab: every mountain drawn to scale by its vertical drop, in one range to slide along.
// No DOM here, so it can be tested on its own: app.js handles the taps and the guide below the range.
import { LEVELS, LEVEL_NAME, KIT, AMENITIES, LEAN } from './reviews.js?v=each1';
import { formatShort } from './schedule.js?v=each1';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** The ways to line the mountains up. */
export const ORDERS = [['near', 'Nearest'], ['tall', 'Tallest']];

const SHAPE = { beginner: '<circle cx="8" cy="8" r="6"/>', intermediate: '<path d="M2.4 2.4h11.2v11.2H2.4Z"/>', advanced: '<path d="M8 .8 15.2 8 8 15.2.8 8Z"/>' };
/** A trail sign on its own white tile, so it shows on any color. */
export const sign = level => `<i class="sign ${level}" aria-hidden="true"><svg viewBox="0 0 16 16">${SHAPE[level]}</svg></i>`;

/**
 * A guide's vertical drop, from its own Vertical fact: how high to draw it, and how to say it.
 * Where sources differ it's drawn halfway and both ends are named: "850–1,000 ft". Null when the guide doesn't say.
 */
export function vertical(guide) {
  const m = /(\d[\d,]*)(?:–(\d[\d,]*))?\s*ft/.exec(guide?.stats?.find(([name]) => name === 'Vertical')?.[1] || '');
  if (!m) return null;
  const [low, high] = [m[1], m[2] || m[1]].map(n => Number(n.replace(/,/g, '')));
  return { feet: Math.round((low + high) / 2), text: `${m[1]}${m[2] ? `–${m[2]}` : ''} ft` };
}

/** The range from left to right. The list comes in nearest first, and that settles ties. */
export function lineUp(peaks, order) {
  return order === 'tall' ? [...peaks].sort((a, b) => (b.feet ?? 0) - (a.feet ?? 0)) : peaks;
}

// ---------------------------------------------------------------- the drawing
const TALL = 230; // pixels for the tallest mountain, before the page scales the range to the screen
const SHADES = ['#1f5174', '#2d6a90', '#174160'];
const n = v => Math.round(v * 10) / 10;

/** How high a mountain stands in the drawing. The smallest hills keep enough height to be seen. */
export const drawnHeight = (feet, tallest) => Math.max(12, n((feet || 0) / tallest * TALL));

// Each mountain keeps its own outline, whichever order it's in.
function outline(id, h) {
  let seed = [...id].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) >>> 0, 7) % 2147483646 + 1;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const shade = SHADES[Math.floor(rnd() * SHADES.length)];
  const half = 46 + h * .62;
  const left = -half * (.85 + rnd() * .3);
  const right = half * (.85 + rnd() * .3);
  const slope = [[left * .52, -h * (.44 + rnd() * .1)], [left * .26, -h * (.68 + rnd() * .06)], [0, -h], [right * .3, -h * (.66 + rnd() * .08)], [right * .6, -h * (.33 + rnd() * .1)]];
  const cap = h > 40 ? .3 : .42;
  const l = [left * .26 * cap / .3, -h * (1 - cap)];
  const r = [right * .3 * cap / .33, -h * (1 - cap)];
  const snow = [[0, -h], r, [r[0] * .5, r[1] - h * .05], [r[0] * .1, r[1] + h * .05], [l[0] * .45, l[1] - h * .04], l];
  const path = points => points.map(p => p.map(n).join(' ')).join(' ');
  return `<svg class="peak-art" viewBox="0 0 1 1" aria-hidden="true"><path class="rock" fill="${shade}" d="M${n(left)} 3 ${path(slope)} ${n(right)} 3Z"/>${h > 24 ? `<path fill="#fff" d="M${path(snow)}Z"/>` : ''}</svg>`;
}

function peakHTML(p, picked, tallest) {
  const h = drawnHeight(p.feet, tallest);
  // Smaller mountains stand in front, so a big neighbor never hides one.
  return `<button type="button" class="peak" data-peak="${esc(p.id)}" aria-pressed="${picked}" style="--h:${h}px;z-index:${5000 - Math.round(p.feet || 0)}">
      ${outline(p.id, h)}
      ${p.vertical ? `<b class="peak-ft">${esc(p.vertical)}<span class="sr-only"> vertical drop,</span></b>` : ''}
      <span class="peak-name">${esc(p.short)}${p.drive ? `<small>${esc(p.drive)}</small>` : ''}</span>
    </button>`;
}

const pick = (name, value, on, label) => `<button type="button" data-${name}="${value}" aria-pressed="${on}">${label}</button>`;

/**
 * The whole tab. `peaks` is the range in order, each { id, short, feet, vertical, drive }, and `id` the one picked.
 * `note` says what was left out, `guide` and `compare` are the HTML below the range.
 */
export function peaksHTML({ peaks, id, order, level, tallest, note = '', empty = '', guide = '', compare = '', arrows }) {
  const lines = [2000, 1000].filter(feet => feet < tallest).map(feet => [`--h:${drawnHeight(feet, tallest)}px`, `${feet.toLocaleString('en-US')} ft`]);
  return `<div class="peaks">
    <header>
      <h1>Guides</h1>
      <div class="peaks-order" role="group" aria-label="Order">${ORDERS.map(([v, t]) => pick('peakorder', v, order === v, t)).join('')}</div>
      <div class="peaks-levels" role="group" aria-label="Best for">${pick('level', '', !level, 'All')}${LEVELS.map(l => pick('level', l, level === l, sign(l) + LEVEL_NAME[l])).join('')}</div>
      ${peaks.length ? `<div class="peaks-slides">${[['-1', 'left'], ['1', 'right']].map(([by, side]) => `<button type="button" data-slide="${by}" aria-label="Slide ${side}">${arrows[side]}</button>`).join('')}</div>` : ''}
      ${note ? `<p class="peaks-note">${note}</p>` : ''}
    </header>
    ${peaks.length ? `<div class="peaks-view">
      <div class="peaks-lines" aria-hidden="true">${lines.map(([at]) => `<span style="${at}"></span>`).join('')}</div>
      <div class="peaks-row" role="group" aria-label="Mountains, drawn to scale by vertical drop">${peaks.map(p => peakHTML(p, p.id === id, tallest)).join('')}</div>
      <div class="peaks-scale" aria-hidden="true">${lines.map(([at, feet]) => `<b style="${at}">${feet}</b>`).join('')}</div>
    </div>
    <article class="peak-guide" id="peak-guide" aria-labelledby="peak-title">${guide}</article>
    ${compare}` : `<p class="peaks-empty">${empty}</p>`}
  </div>`;
}

// ---------------------------------------------------------------- the full review
const list = items => `<ul class="peak-points">${items.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
const small = text => `<p class="peak-small">${esc(text)}</p>`;
const checklist = (kinds, has) => `<ul class="peak-kit">${kinds.map(([key, label]) => {
  const [yes, detail] = has[key];
  return `<li><b>${label}</b><em${yes === true ? ' class="yes"' : ''}>${yes === true ? 'Yes' : yes === false ? 'No' : 'Not confirmed'}</em>${detail ? `<span>${esc(detail)}</span>` : ''}</li>`;
}).join('')}</ul>`;
const terrain = mix => (mix ? `<div class="peak-mix" aria-hidden="true">${LEVELS.map(l => (mix[l] ? `<i class="${l}" style="flex:${mix[l]}"></i>` : '')).join('')}</div>
      <p class="peak-key">${LEVELS.map(l => `<span>${sign(l)}${mix[l]}% ${LEVEL_NAME[l].toLowerCase()}</span>`).join('')}</p>
      ${small(`Terrain mix from ${mix.from}`)}` : '');

/** Everything in a mountain's guide past its summary and ratings, on the Guides page itself. It stays open from peak to peak. */
export function fullReview(g, { open = false, arrow = '' } = {}) {
  const part = (title, body) => `<section><h3>${title}</h3><div>${body}</div></section>`;
  const about = (id, extra = '') => `<p class="peak-verdict">${esc(g.sections[id].verdict)}</p>${extra}${list(g.sections[id].points)}`;
  return `<details class="peak-full"${open ? ' open' : ''}>
      <summary><span class="shut">See full mountain review</span><span class="opened">Hide full mountain review</span>${arrow}</summary>
      ${part('The facts', `<dl class="peak-facts">${g.stats.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>${terrain(g.mix)}`)}
      ${part('What skiers say', `<p class="peak-verdict">${esc(g.reviews.verdict)}</p>
        <div class="peak-two"><div><h4>They liked</h4>${list(g.reviews.liked)}</div><div><h4>They didn't</h4>${list(g.reviews.disliked)}</div></div>
        ${small(`Based on ${g.reviews.basis.replace(/^based on /i, '')}`)}`)}
      ${part('The trails', about('trails'))}
      ${part('The lifts', about('lifts'))}
      ${part('Skill level', about('ability'))}
      ${part('First timers', about('beginners', checklist(KIT, g.kit)))}
      ${part('Skis or board', about('riders', `<p class="peak-lean">${LEAN[g.lean]}</p>`))}
      ${part('At the lodge', about('amenities', checklist(AMENITIES, g.amenities)))}
      ${part('The sources', `${small(`Researched ${formatShort(g.researched)}, ${g.researched.slice(0, 4)}. Everything is in our own words, so check the mountain's own site for current prices and hours.`)}
        <ul class="peak-sources">${g.sources.map(s => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>${s.note ? `<span>${esc(s.note)}</span>` : ''}</li>`).join('')}</ul>
        ${g.unread ? small(`Couldn't read: ${g.unread}`) : ''}`)}
      <button type="button" class="btn" data-peaktop>Back to the peaks</button>
    </details>`;
}
