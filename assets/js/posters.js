// The full review: a run of ski posters, one per subject, that scrolls from the summit to the sources.
// It opens from "See full mountain review" in a mountain's details. The Guides tab has its own layout.
// Pure string output with no DOM access, so it can be tested in Node.

import { LEVELS, LEVEL_NAME, RATING, KIT, AMENITIES, LEAN } from './reviews.js?v=each1';
import { formatShort } from './schedule.js?v=each1';

export const BAR = '#0c2030'; // the bars above and below the posters

// Each poster has its own colors: bg and fg for its words, and the rest for its picture.
export const PALETTES = {
  blue: { bg: '#12395b', fg: '#ffffff', art: { sky: '#8fcbe8', ray: '#a6d7ee', sun: '#fff1cf', far: '#5b98bd', farShade: '#457fa4', near: '#2a74a8', nearShade: '#1d5c8a', tree: '#0a2739', jacket: '#d6331f', snowShade: '#d3e6f0', dark: '#0f2536', wood: '#7a4a2b' } },
  red: { bg: '#a32a1c', fg: '#ffffff', art: { sky: '#f0ac7c', ray: '#f5bf97', sun: '#fff6e3', far: '#c46a48', farShade: '#ad5938', near: '#2f5f7f', nearShade: '#234b67', tree: '#1c3644', jacket: '#a32a1c', snowShade: '#f0ddd0', dark: '#2a1a1a', wood: '#6b3d22' } },
  green: { bg: '#175242', fg: '#ffffff', art: { sky: '#bfe0cf', ray: '#cfe9dc', sun: '#fff1cf', far: '#7fb59d', farShade: '#669f87', near: '#3d9176', nearShade: '#2d7a62', tree: '#0a3026', jacket: '#d6531f', snowShade: '#d8e9e1', dark: '#10291f', wood: '#6b4325' } },
  light: { bg: '#dcecf6', fg: '#0f2a40', art: { sky: '#4c9bcd', ray: '#62a9d6', sun: '#ffe2ad', far: '#a5cfe8', farShade: '#8abbd9', near: '#26689a', nearShade: '#1c5480', tree: '#0a2235', jacket: '#d6331f', snowShade: '#cfe3ee', dark: '#0f2536', wood: '#7a4a2b' } },
  night: { bg: '#10283a', fg: '#ffffff', art: { sky: '#286389', ray: '#326f96', sun: '#f3e3bd', far: '#6b9fbf', farShade: '#578bab', near: '#6f9db8', nearShade: '#5a88a3', tree: '#0b1f2d', jacket: '#d6531f', snowShade: '#cddde8', dark: '#0b1c29', wood: '#8a5632', woodShade: '#6d4125', window: '#ffd58a' } },
};

// The posters, top to bottom: id, heading, the short name on its button, picture and palette.
export const POSTERS = [
  ['start', '', 'Start', 'peak', 'blue'],
  ['facts', 'The facts', 'Facts', 'flag', 'light'],
  ['trails', 'The trails', 'Trails', 'trails', 'green'],
  ['lifts', 'The lifts', 'Lifts', 'lift', 'red'],
  ['ability', 'Who it suits', 'Levels', 'signs', 'light'],
  ['beginners', 'First timers', 'First timers', 'carpet', 'blue'],
  ['riders', 'Skis or board', 'Skis or board', 'boards', 'green'],
  ['amenities', 'At the lodge', 'Lodge', 'lodge', 'night'],
  ['reviews', 'What skiers say', 'Reviews', 'talk', 'red'],
  ['sources', 'The sources', 'Sources', 'map', 'light'],
];

// ---------------------------------------------------------------- pictures
// Small flat scenes in a 400 x 300 box, with 50 more of sky above. Each is cropped to fill its space.
const svg = body => `<svg viewBox="0 -50 400 350" preserveAspectRatio="xMidYMid slice">${body}</svg>`;
const pine = (x, y, s, c) => `<path transform="translate(${x} ${y}) scale(${s})" fill="${c}" d="M0-30 9-14H5l9 14H7l8 13H3v8h-6v-8h-12l8-13h-7l9-14h-4Z"/>`;
const peak = (x, y, w, h, base, shade, snow) => `<path fill="${base}" d="M${x - w} ${y + h} ${x} ${y} ${x + w} ${y + h}Z"/><path fill="${shade}" d="M${x - w} ${y + h} ${x} ${y} ${x - w * .12} ${y + h * .4} ${x - w * .02} ${y + h * .62} ${x - w * .25} ${y + h}Z"/><path fill="${snow}" d="M${x} ${y} ${x + w * .34} ${y + h * .34} ${x + w * .2} ${y + h * .3} ${x + w * .1} ${y + h * .42} ${x - w * .02} ${y + h * .3} ${x - w * .14} ${y + h * .4} ${x - w * .3} ${y + h * .3}Z"/>`;
// A skier seen from the side, sliding right along a slope: knees bent, hands forward.
const skier = (x, y, s, rot, j) => { const js = '#a92414', p = '#17324a', d = '#0d1f2e'; return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})" fill="none" stroke-linecap="round" stroke-linejoin="round">
 <path stroke="${d}" stroke-width="1.5" d="M21-32.5-13-9"/><path stroke="${d}" stroke-width="2.6" d="M-29-.8H25Q30.5-1 33-5"/>
 <path fill="${d}" d="M-3.5-2q-.8-6 .8-10l8.2 1.5q-.5 4 5.5 6l.4 2.5Z"/>
 <path stroke="${p}" stroke-width="7" d="M1.5-12 9.5-22"/><path stroke="${p}" stroke-width="9" d="M8.5-22.5-6-29"/>
 <path fill="${j}" d="M-12-30.5Q-9-39 2-48.5q6.5-3 9.5 3Q8-36-.5-25q-7.5 1.5-11.5-5.5Z"/><path fill="${js}" d="M-12-30.5Q-9-39 2-48.5l1.5-.7Q-2-40-5-24.3q-4.5-1.5-7-6.2Z"/>
 <path stroke="${js}" stroke-width="5.8" d="M6-43.5 8.5-34.5 18-33"/><circle cx="20.5" cy="-32.6" r="3.2" fill="${d}"/>
 <path fill="${d}" d="M5-50.5l7.5 2.5 1.5-4-6-3Z"/><circle cx="12.5" cy="-56.5" r="6.6" fill="${p}"/><path fill="#fff" d="M13.5-60h5.6q1.5 3 .3 6h-5.9q-1.5-3 0-6Z"/><path fill="#e8912d" d="M15-58.8h3.7q.7 1.8.2 3.6H15q-.9-1.8 0-3.6Z"/></g>`; };
const chair = (x, y, s, seat, dark, people = '') => `<g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke-linecap="round" stroke-linejoin="round"><path stroke="${dark}" stroke-width="3.5" d="M0 0v30M-30 34h60M-30 34v30M30 34v30"/>${people}<path stroke="${seat}" stroke-width="8" d="M-31 64h62"/><path stroke="${dark}" stroke-width="3" d="M-26 68v14h52V68"/></g>`;
const rider = (x, c, dark) => `<circle cx="${x}" cy="33" r="6.5" fill="${dark}" stroke="none"/><path stroke="${c}" stroke-width="13" d="M${x} 46v11"/><path stroke="${dark}" stroke-width="6" d="M${x} 64h4v14"/><path stroke="${dark}" stroke-width="3" d="M${x - 5} 82h20"/>`;

export const SCENES = {
  peak: c => svg(`<rect y="-50" width="400" height="350" fill="${c.sky}"/>${Array.from({ length: 13 }, (_, i) => `<path fill="${c.ray}" d="M300 68 ${300 + 520 * Math.cos(i * .4833)} ${68 + 520 * Math.sin(i * .4833)} ${300 + 520 * Math.cos(i * .4833 + .24)} ${68 + 520 * Math.sin(i * .4833 + .24)}Z"/>`).join('')}<circle cx="300" cy="68" r="40" fill="${c.sun}"/>
    ${peak(70, 118, 170, 190, c.far, c.farShade, '#fff')}${peak(210, 62, 210, 250, c.near, c.nearShade, '#fff')}<path fill="#fff" d="M0 206Q130 196 230 240T400 274V300H0Z"/><path fill="${c.snowShade}" d="M0 250Q150 236 270 268T400 286V300H0Z"/><path fill="none" stroke="${c.snowShade}" stroke-width="4" d="M0 212Q110 202 178 224"/>${pine(30, 222, 1.8, c.tree)}${pine(70, 220, 1.2, c.tree)}${pine(372, 282, 1.6, c.tree)}${pine(338, 286, 1.1, c.tree)}${skier(196, 227, 1.2, 17.5, c.jacket)}`),

  flag: c => svg(`<rect y="-50" width="400" height="350" fill="${c.sky}"/><circle cx="90" cy="84" r="34" fill="${c.sun}"/>${peak(330, 130, 160, 180, c.far, c.farShade, '#fff')}${peak(190, 84, 230, 230, c.near, c.nearShade, '#fff')}<path stroke="${c.tree}" stroke-width="5" stroke-linecap="round" d="M190 90V34"/><path fill="${c.jacket}" d="M192 34q18-9 32 0t30 0v26q-16 9-30 0t-32 0Z"/>${pine(46, 268, 2, c.tree)}${pine(92, 280, 1.4, c.tree)}${pine(350, 272, 1.8, c.tree)}${pine(312, 284, 1.2, c.tree)}<path fill="#fff" d="M0 284Q200 260 400 286V300H0Z"/>`),

  trails: c => svg(`<rect y="-50" width="400" height="350" fill="${c.sky}"/><path fill="${c.near}" d="M-20 300 150 46Q190 16 232 50L430 300Z"/><path fill="${c.nearShade}" d="M-20 300 150 46Q172 28 192 32L130 180 90 300Z"/><g fill="none" stroke="#fff" stroke-linecap="round"><path stroke-width="13" d="M196 44Q150 110 196 160T150 300"/><path stroke-width="9" d="M200 60Q250 120 236 170T290 300"/><path stroke-width="7" d="M214 70Q296 140 310 200T372 300"/><path stroke-width="7" d="M180 78Q120 150 100 210T40 300"/></g>${[[139, 99], [212, 127], [106, 143], [161, 147], [258, 150], [135, 176], [85, 190], [278, 197], [181, 200], [119, 221], [148, 223], [343, 231], [60, 245], [295, 246]].map(([x, y]) => pine(x, y, .78, c.tree)).join('')}`),

  lift: c => svg(`<rect y="-50" width="400" height="350" fill="${c.sky}"/><circle cx="70" cy="70" r="32" fill="${c.sun}"/>${peak(330, 120, 200, 200, c.far, c.farShade, '#fff')}<path fill="#fff" d="M0 262Q200 220 400 190V300H0Z"/>${pine(30, 274, 1.5, c.tree)}${pine(368, 226, 1.4, c.tree)}<g stroke="${c.dark}" stroke-linecap="round"><path stroke-width="10" d="M306 236 300 48"/><path stroke-width="8" d="M276 52 326 42"/><path stroke-width="3" fill="none" d="M-10 122Q150 96 280 48L410 14"/></g>${chair(118, 100, 1.55, c.jacket, c.dark, rider(-13, c.near, c.dark) + rider(11, '#fff', c.dark))}${chair(362, 27, .8, c.jacket, c.dark)}`),

  signs: c => svg(`<rect y="-50" width="400" height="350" fill="${c.sky}"/>${peak(30, 178, 170, 120, c.far, c.farShade, '#fff')}${peak(238, 164, 190, 130, c.near, c.nearShade, '#fff')}<path fill="#fff" d="M0 250Q200 222 400 252V300H0Z"/><g stroke="${c.wood}" stroke-width="11"><path d="M92 268V150M200 262V126M308 268V150"/></g><g stroke="#fff" stroke-width="6"><circle cx="92" cy="126" r="41" fill="#1c7a45"/><path fill="#1658a5" d="M160 62h80v80h-80Z"/><path fill="#111" d="M308 74 360 126 308 178 256 126Z"/></g>${pine(24, 270, 1.5, c.tree)}${pine(146, 278, 1.1, c.tree)}${pine(376, 272, 1.6, c.tree)}`),

  carpet: c => svg(`<rect y="-50" width="400" height="350" fill="${c.sky}"/><circle cx="324" cy="72" r="34" fill="${c.sun}"/>${peak(90, 120, 200, 180, c.far, c.farShade, '#fff')}<path fill="#fff" d="M0 250 400 168V300H0Z"/><path fill="${c.snowShade}" d="M0 300 400 236V300Z"/><path stroke="${c.dark}" stroke-width="15" stroke-linecap="round" d="M34 252 366 184"/><path stroke="${c.jacket}" stroke-width="4" stroke-dasharray="3 13" d="M34 252 366 184"/>${[[112, 232, 1.05, c.jacket], [204, 213, .86, c.near], [288, 196, 1.05, c.jacket]].map(([x, y, s, k]) => `<g transform="translate(${x} ${y}) scale(${s})"><path stroke="${c.dark}" stroke-width="4" stroke-linecap="round" d="M-20 0 20-8"/><path stroke="${c.dark}" stroke-width="13" stroke-linecap="round" d="M0-8v-12"/><path stroke="${k}" stroke-width="23" stroke-linecap="round" d="M0-30v-12"/><circle cy="-66" r="13" fill="${c.dark}"/><path stroke="#fff" stroke-width="6" stroke-linecap="round" d="M4-66h7"/></g>`).join('')}${pine(382, 176, 1.3, c.tree)}`),

  boards: c => svg(`<rect y="-50" width="400" height="350" fill="${c.sky}"/>${peak(200, 74, 250, 230, c.near, c.nearShade, '#fff')}<g transform="rotate(-7 130 160)"><path fill="${c.jacket}" d="M106 268V60q0-26 13-26t13 26v208Z"/><path fill="${c.dark}" d="M138 268V60q0-26 13-26t13 26v208Z"/><path fill="#fff" d="M108 150h22v34h-22zM140 150h22v34h-22z"/></g><g transform="rotate(8 270 160)"><rect x="236" y="38" width="70" height="250" rx="35" fill="${c.tree}"/><path fill="${c.sun}" d="M236 128h70v26h-70zM236 188h70v26h-70z"/><circle cx="271" cy="82" r="15" fill="#fff"/></g><path fill="#fff" d="M0 244Q100 222 200 246T400 236V300H0Z"/><path fill="${c.snowShade}" d="M0 274Q140 252 260 272T400 264V300H0Z"/>`),

  lodge: c => svg(`<rect y="-50" width="400" height="350" fill="${c.sky}"/><circle cx="332" cy="58" r="25" fill="${c.sun}"/>${[[40, 40], [92, 74], [150, 30], [226, 52], [276, 24], [380, 110], [20, 120]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.4" fill="#fff"/>`).join('')}${peak(374, 152, 120, 130, c.far, c.farShade, '#fff')}${peak(26, 158, 120, 130, c.far, c.farShade, '#fff')}<path fill="${c.wood}" d="M86 156h228v104H86Z"/><path fill="${c.woodShade}" d="M86 156h70v104H86Z"/><path fill="${c.dark}" d="M66 164 200 68 334 164 316 178 200 96 84 178Z"/><path fill="#fff" d="M66 164 200 68 334 164 326 160 200 80 74 160Z"/><path fill="${c.wood}" d="M200 96 288 158H112Z"/><g fill="${c.window}"><path d="M112 184h40v38h-40zM248 184h40v38h-40zM180 118h40v30h-40z"/></g><path fill="${c.dark}" d="M178 190h44v70h-44z"/><path stroke="${c.dark}" stroke-width="4" d="M132 184v38M268 184v38M200 118v30"/><path fill="#fff" d="M-900 262Q-400 236 0 252Q200 238 400 256Q900 236 1400 262V301H-900Z"/>${pine(48, 262, 2, c.tree)}${pine(352, 264, 2.2, c.tree)}${pine(18, 274, 1.3, c.tree)}`),

  talk: c => svg(`<rect y="-50" width="400" height="350" fill="${c.sky}"/>${peak(60, 172, 180, 140, c.far, c.farShade, '#fff')}${peak(366, 196, 170, 110, c.far, c.farShade, '#fff')}<path fill="${c.jacket}" d="M42 40h166q16 0 16 16v66q0 16-16 16h-92l-30 28v-28H42q-16 0-16-16V56q0-16 16-16Z"/><path fill="#fff" d="M196 92h154q16 0 16 16v62q0 16-16 16h-32v28l-30-28h-92q-16 0-16-16v-62q0-16 16-16Z"/><g fill="none" stroke-width="7" stroke-linecap="round"><path stroke="#fff" d="M54 70h136M54 90h102M54 110h118"/><path stroke="${c.near}" d="M208 122h128M208 142h92M208 162h112"/></g><path fill="#fff" d="M0 256Q200 232 400 258V300H0Z"/>${pine(28, 268, 1.5, c.tree)}${pine(376, 268, 1.7, c.tree)}`),

  map: c => svg(`<rect y="-50" width="400" height="350" fill="${c.sky}"/>${peak(200, 70, 260, 240, c.near, c.nearShade, c.far)}<path fill="#fff" d="M50 130 130 104 210 134 290 104 356 130V262L290 238 210 266 130 238 50 262Z"/><path fill="${c.snowShade}" d="M130 104 210 134V266L130 238ZM290 104 356 130V262L290 238Z"/><path fill="none" stroke="${c.jacket}" stroke-width="6" stroke-linecap="round" stroke-dasharray="2 13" d="M80 226Q120 150 172 190T270 160 326 170"/><circle cx="80" cy="226" r="9" fill="${c.dark}"/><path stroke="${c.jacket}" stroke-width="8" stroke-linecap="round" d="M316 160l20 20M336 160l-20 20"/>`),
};

// ---------------------------------------------------------------- words
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const MARK = {
  beginner: '<circle cx="10" cy="10" r="8" fill="#1c7a45"/>',
  intermediate: '<rect x="2.5" y="2.5" width="15" height="15" fill="#1658a5"/>',
  advanced: '<path fill="#111" d="M10 0 20 10 10 20 0 10Z"/>',
};
const mark = l => `<svg class="run-mark" viewBox="0 0 20 20" aria-hidden="true">${MARK[l]}</svg>`;
const list = items => `<ul class="run-list">${items.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
const lead = text => `<p class="run-lead">${esc(text)}</p>`;
const small = text => `<p class="run-small">${esc(text)}</p>`;

const checklist = (kinds, has) => `<ul class="run-kit">${kinds.map(([key, label]) => {
  const [yes, detail] = has[key];
  return `<li><b>${label}</b><em>${yes === true ? 'Yes' : yes === false ? 'No' : 'Not confirmed'}</em>${detail ? `<span>${esc(detail)}</span>` : ''}</li>`;
}).join('')}</ul>`;

const mixOf = mix => (mix ? `<div class="run-mix" role="img" aria-label="Terrain: ${LEVELS.map(l => `${mix[l]}% ${LEVEL_NAME[l].toLowerCase()}`).join(', ')}">
    ${LEVELS.map(l => (mix[l] ? `<span class="${l}" style="flex:${mix[l]}"></span>` : '')).join('')}</div>
  <p class="run-key">${LEVELS.map(l => `<span>${mark(l)}${mix[l]}% ${LEVEL_NAME[l].toLowerCase()}</span>`).join('')}</p>
  ${small(`Terrain mix from ${mix.from}`)}` : '');

const BODY = {
  start: (g, r) => `<p class="run-town">${esc(r.town)}</p>
    ${g.status ? `<p class="run-status"><b>${esc(g.status.label)}.</b> ${esc(g.status.note)}</p>` : ''}
    ${lead(g.summary)}
    ${g.short ? small('A short review, since few people have written about this hill online.') : ''}
    <ul class="run-best"><li>Best for</li>${LEVELS.filter(l => g.bestFor.includes(l)).map(l => `<li>${mark(l)}${LEVEL_NAME[l]}</li>`).join('')}</ul>`,
  facts: g => `<dl class="run-facts">${g.stats.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>${mixOf(g.mix)}`,
  ability: g => `<ul class="run-suits">${LEVELS.map(l => `<li>${mark(l)}${LEVEL_NAME[l]}<b>${RATING[g.ability[l]]}</b></li>`).join('')}</ul>`,
  beginners: g => checklist(KIT, g.kit),
  riders: g => `<p class="run-lean">${LEAN[g.lean]}</p>`,
  amenities: g => checklist(AMENITIES, g.amenities),
  reviews: g => `${lead(g.reviews.verdict)}
    <div class="run-two"><div><h3>They liked</h3>${list(g.reviews.liked)}</div><div><h3>They didn't</h3>${list(g.reviews.disliked)}</div></div>
    ${small(`Based on ${g.reviews.basis.replace(/^based on /i, '')}`)}`,
  sources: g => `${small(`Researched ${formatShort(g.researched)}, ${g.researched.slice(0, 4)}. Everything is in our own words, so check the mountain's own site for current prices and hours.`)}
    <ul class="run-sources">${g.sources.map(s => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>${s.note ? `<span>${esc(s.note)}</span>` : ''}</li>`).join('')}</ul>
    ${g.unread ? small(`Couldn't read: ${g.unread}`) : ''}`,
};

// The rolling edge between a picture and the words under it, on a phone. A line in the words' color keeps the two apart.
const hill = ({ bg, fg }, i) => { const d = `M-9 ${i % 2 ? '8Q120 46 230 22T409 16' : '22Q110-6 220 20T409 10'}V60H-9Z`; return `<svg class="poster-hill" viewBox="0 0 400 40" preserveAspectRatio="none" aria-hidden="true"><path fill="${bg}" stroke="${fg}" stroke-width="4" d="${d}"/></svg>`; };

const BACK = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg>';

// Letter widths in the heading font's capitals, in hundredths of the type size.
const WIDTHS = { A: 70, B: 65, C: 70, D: 77, E: 67, F: 60, G: 76, H: 81, I: 33, J: 40, K: 70, L: 64, M: 95, N: 85, O: 85, P: 64, Q: 89, R: 69, S: 58, T: 59, U: 76, V: 74, W: 102, X: 72, Y: 72, Z: 72, '(': 41, ')': 41, '.': 17, '-': 31 };
/** How wide a name's longest word is, as a multiple of its type size. */
export const widestWord = name => Math.max(...name.toUpperCase().split(' ').map(w => [...w].reduce((sum, c) => sum + (WIDTHS[c] ?? 100), 0))) / 100;

/** The whole screen for a mountain and its review: the bar with the back button, the posters, and the buttons that jump to one. */
export function posterRun(r, g) {
  const poster = ([id, heading, , picture, palette], i) => {
    const { bg, fg, art } = PALETTES[palette];
    const s = g.sections[id];
    return `<section class="poster${fg === '#ffffff' ? ' dark' : ''}" data-poster="${id}" style="--bg:${bg};--fg:${fg}">
      <div class="poster-art" aria-hidden="true">${SCENES[picture](art)}</div>${hill({ bg, fg }, i)}
      <div class="poster-text">
        ${i ? `<h2>${heading}</h2>` : `<h1 id="review-title" tabindex="-1" style="--longest:${widestWord(r.name)}">${esc(r.name)}</h1>`}
        ${s ? lead(s.verdict) : ''}${BODY[id]?.(g, r) || ''}${s ? list(s.points) : ''}
      </div></section>`;
  };
  return `<div class="run-bar"><button type="button" class="run-back" data-close="review" aria-label="Back to ${esc(r.name)}'s details">${BACK}Back</button><span class="run-now" aria-hidden="true">Full review</span></div>
    <div class="run-scroll">${POSTERS.map(poster).join('')}</div>
    <nav class="run-nav" aria-label="Review subjects">${POSTERS.map(([id, , name]) => `<button type="button" data-go="${id}">${name}</button>`).join('')}</nav>`;
}
