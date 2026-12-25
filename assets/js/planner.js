// The Trip Planner: a season calendar. Each day shows its best match, and opens in place to plan that day.
// No DOM here, so it can be tested on its own: app.js gathers each day's trips and handles the taps.
import * as S from './schedule.js?v=each1';
import { LEVELS, LEVEL_NAME, RATING } from './reviews.js?v=each1';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------------------------------------------------------------- what counts
/** How much each thing counts toward a day's best match, 0 (off) to 5 (most), until a visitor changes it. */
export const WEIGHTS = { price: 5, drive: 2, level: 3, trails: 2, extras: 1 };
const WEIGHT_NAME = { price: 'Low price', drive: 'Short drive', level: 'Right difficulty', trails: 'Open trails', extras: 'Deals and night skiing' };
export const WEIGHT_WORD = ['Off', 'A little', 'Some', 'Medium', 'A lot', 'Most'];

/** Minutes for gear at each end of the day, shown as a placeholder until a visitor types their own. */
export const GEAR = { ready: 20, pack: 20 };
const MAX_GEAR = 180;
export const gearMinutes = (key, value) => {
  const n = Number.isFinite(value) ? Math.max(0, Math.min(MAX_GEAR, Math.round(value))) : null;
  return n === GEAR[key] ? null : n;
};

/** A visitor's saved planner choices, with anything missing or damaged put back to its default. */
export function cleanPlan(saved) {
  const p = saved && typeof saved === 'object' ? saved : {};
  const minutes = v => (Number.isInteger(v) && v >= 0 && v < 1440 ? v : null);
  const weight = k => (Number.isInteger(p.weights?.[k]) && p.weights[k] >= 0 && p.weights[k] <= 5 ? p.weights[k] : WEIGHTS[k]);
  return {
    level: LEVELS.includes(p.level) ? p.level : '',
    weights: Object.fromEntries(Object.keys(WEIGHTS).map(k => [k, weight(k)])),
    ready: gearMinutes('ready', p.ready),
    pack: gearMinutes('pack', p.pack),
    start: minutes(p.start), // when to start and stop skiing; null follows the first and last chair
    stop: minutes(p.stop),
  };
}

/**
 * The day's trips, best match first. A chosen level leaves out mountains rated Limited or Not suited for it.
 * Mountains whose opening isn't confirmed go last, and the closer one wins a tie.
 */
export function rankTrips(trips, { level, weights }) {
  const list = trips.filter(t => !level || (t.ability?.[level] ?? 0) > 1).map(t => ({ ...t }));
  const costs = list.filter(t => t.cost != null).map(t => t.cost);
  const low = Math.min(...costs);
  const high = Math.max(...costs);
  const w = { ...weights, level: level ? weights.level : 0 };
  const sum = Object.values(w).reduce((a, b) => a + b, 0) || 1;
  for (const t of list) {
    t.parts = {
      price: t.cost == null ? 0 : high === low ? 1 : (high - t.cost) / (high - low),
      drive: t.min == null ? 0 : Math.max(0, 1 - t.min / 240),
      level: level ? t.ability[level] / 3 : 0,
      trails: t.ratio ?? 0,
      extras: (t.night ? 0.5 : 0) + (t.deals.length ? 0.5 : 0),
    };
    t.score = Math.round(Object.keys(w).reduce((a, k) => a + w[k] * t.parts[k], 0) / sum * 100);
  }
  return list.sort((a, b) => a.unsure - b.unsure || b.score - a.score || (a.min ?? 1e9) - (b.min ?? 1e9));
}

// ---------------------------------------------------------------- times (minutes after midnight)
const toMinutes = hhmm => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

/** First chair, last chair, and the end of any night skiing. Null when the mountain hasn't posted its hours. */
export function liftHours(day) {
  const timed = day.sessions.filter(s => s.start && s.end);
  if (!timed.length) return null;
  const daytime = timed.filter(s => !s.night);
  const main = daytime.length ? daytime : timed;
  return {
    first: Math.min(...main.map(s => toMinutes(s.start))),
    last: Math.max(...main.map(s => toMinutes(s.end))),
    end: Math.max(...timed.map(s => toMinutes(s.end))),
  };
}

/** The whole day, from leaving home to getting back. Leaving rounds down and getting home rounds up, to 5 minutes. */
export function dayTimes({ hours: h, min }, plan) {
  const ready = plan.ready ?? GEAR.ready;
  const pack = plan.pack ?? GEAR.pack;
  const ski = Math.max(h.first, Math.min(plan.start ?? h.first, h.end - 60));
  const stop = Math.min(h.end, Math.max(plan.stop ?? h.last, ski + 60));
  return {
    ready, ski, stop, pack,
    leave: Math.floor((ski - ready - min) / 5) * 5,
    park: ski - ready,
    drive: stop + pack,
    home: Math.ceil((stop + pack + min) / 5) * 5,
  };
}

const wrap = n => (n + 1440) % 1440;
export const clock = n => `${Math.floor(wrap(n) / 60) % 12 || 12}:${String(wrap(n) % 60).padStart(2, '0')}`;
const ampm = n => `${clock(n)} ${wrap(n) < 720 ? 'AM' : 'PM'}`;
export const span = n => (n < 60 ? `${n} min` : `${Math.floor(n / 60)} hr${n % 60 ? ` ${n % 60} min` : ''}`);
const spanShort = n => span(n).replace(' hr', 'h').replace(' min', 'm');
const ordinal = n => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th'}`;
const rank = (n, word) => (n === 1 ? word : `${ordinal(n)} ${word}`);

/** Every month from today's to the end of the season, as YYYY-MM. */
export function monthsBetween(from, to) {
  const out = [];
  for (let [y, m] = from.split('-').map(Number); ; m === 12 ? (y++, m = 1) : m++) {
    const month = `${y}-${String(m).padStart(2, '0')}`;
    if (month > to.slice(0, 7)) return out;
    out.push(month);
  }
}

const dateText = (date, opts) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', ...opts });
const weekday = date => dateText(date, { weekday: 'long' });
const dayNumber = date => Number(date.slice(8));

// ---------------------------------------------------------------- pictures
const INK = '#17242e';
const pine = (x, y, s, c) => `<path transform="translate(${x} ${y}) scale(${s})" fill="${c}" d="M0-30 9-14H5l9 14H7l8 13H3v8h-6v-8h-12l8-13h-7l9-14h-4Z"/>`;
const cone = (x, y, w, c) => {
  const h = 150 - y;
  return `<path fill="${c}" d="M${x - w} 150 ${x} ${y} ${x + w} 150Z"/><path fill="#fff" d="M${x} ${y} ${x + w * .32} ${y + h * .32} ${x + w * .18} ${y + h * .27} ${x + w * .06} ${y + h * .4} ${x - w * .1} ${y + h * .28} ${x - w * .32} ${y + h * .32}Z"/>`;
};
const cabin = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path fill="#a32a1c" d="M0 22h72v34H0Z"/><path fill="${INK}" d="M-7 24 36-6l43 30Z"/><path fill="#fff" d="M-7 24 36-6l43 30-6-1L36 2-1 23Z"/><path fill="#ffe2ad" d="M10 30h14v12H10ZM48 30h14v12H48Z"/><path fill="${INK}" d="M30 34h12v22H30Z"/></g>`;
const chair = (x, y) => `<g fill="none" stroke-linecap="round" stroke-linejoin="round" transform="translate(${x} ${y})"><path stroke="${INK}" stroke-width="3.5" d="M0 0v24M-28 28h56M-28 28v28M28 28v28"/><circle cx="-12" cy="28" r="6" fill="${INK}"/><circle cx="12" cy="28" r="6" fill="${INK}"/><path stroke="#c7281c" stroke-width="13" d="M-12 40v8"/><path stroke="#0e3c80" stroke-width="13" d="M12 40v8"/><path stroke="#a32a1c" stroke-width="8" d="M-29 57h58"/></g>`;
// The middle 400 units always show. Each picture repeats far past them, so it fills any width without cropping.
const repeat = f => Array.from({ length: 12 }, (_, k) => f(-900 + k * 200, k)).join('');
const middle = x => x > 0 && x < 300;
const SNOW = '<path fill="#fff" d="M-1400 130Q-600 108 200 122T1800 118V170H-1400Z"/>';
const PICTURES = { // month: [sky, picture]
  '11': ['#a5c6d8', () => `<circle cx="70" cy="36" r="20" fill="#fff9e8"/>${repeat((x, k) => cone(x + 80, 54 + k * 31 % 34, 150, k % 2 ? '#7a5138' : '#8d6247'))}${SNOW}
    <g stroke="${INK}" stroke-width="6" stroke-linecap="round"><path d="M150 132V92M136 134l14-20 14 20"/></g><path fill="#c7281c" stroke="${INK}" stroke-width="3" d="m134 78 34-14 8 20-34 14Z"/>
    ${[[190, 62, 4], [204, 74, 5], [206, 54, 5], [222, 66, 6], [226, 46, 5], [240, 80, 6], [246, 58, 7], [262, 72, 7], [268, 92, 6], [284, 84, 8], [290, 62, 6], [306, 100, 8], [250, 100, 5]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/>`).join('')}
    ${repeat((x, k) => middle(x) ? '' : pine(x + 60, 134, k % 2 ? 1.6 : 1.2, '#12343a'))}${pine(50, 134, 1.7, '#12343a')}${pine(358, 134, 1.4, '#12343a')}`],
  '12': ['#1f4f70', () => `${repeat((x, k) => `<circle cx="${x + 30}" cy="${18 + k * 37 % 40}" r="2.2" fill="#fff"/><circle cx="${x + 130}" cy="${14 + k * 23 % 50}" r="2.2" fill="#fff"/>`)}<circle cx="318" cy="34" r="19" fill="#f3e8c8"/>${repeat((x, k) => middle(x) ? '' : cone(x + 60, 46 + k * 29 % 34, 120, '#6a9dbd'))}${SNOW}
    ${cabin(146, 42, 1.5)}${pine(104, 128, 1.8, '#0b1c29')}${pine(300, 128, 2.1, '#0b1c29')}${pine(66, 132, 1.2, '#0b1c29')}${repeat((x, k) => x > -100 && x < 400 ? '' : pine(x + 150, 132, k % 2 ? 1.8 : 1.3, '#0b1c29'))}`],
  '01': ['#8fcbe8', () => `<circle cx="76" cy="38" r="22" fill="#fff9e8"/>${repeat((x, k) => middle(x) ? '' : cone(x + 90, 50 + k * 31 % 36, 150, k % 2 ? '#2f74a3' : '#3a7ba6'))}${cone(330, 62, 130, '#3a7ba6')}${cone(200, 26, 190, '#2a6a99')}
    <path stroke="${INK}" stroke-width="3.5" stroke-linecap="round" d="M200 28V5"/><path fill="#c7281c" d="M201 5q9-5 17 0t16 0v13q-8 5-16 0t-17 0Z"/>${SNOW}${repeat((x, k) => pine(x + 40, 134, k % 2 ? 1.5 : 1.1, '#0c2f45') + pine(x + 72, 136, 1.9, '#0c2f45'))}`],
  '02': ['#f2ad82', () => `<circle cx="306" cy="42" r="24" fill="#fffaf0"/>${repeat((x, k) => cone(x + 40, 56 + k * 31 % 34, 160, k % 2 ? '#a85c40' : '#97492f'))}${SNOW}<path stroke="${INK}" stroke-width="3" d="M-1400 22H1800"/>
    ${repeat(x => `<path stroke="${INK}" stroke-width="7" stroke-linecap="round" d="M${x + 150} 130V20M${x + 134} 21h32"/>`)}${repeat(x => chair(x + 60, 22))}${repeat((x, k) => pine(x + 110, 134, k % 2 ? 1.5 : 1.1, '#2e1f1f'))}`],
  '03': ['#8fcbe8', () => `<circle cx="330" cy="34" r="20" fill="#fff9e8"/>${repeat((x, k) => middle(x) ? '' : cone(x + 90, 60 + k * 31 % 30, 150, '#3a7ba6'))}<path fill="#2a6a99" d="M-60 150 150 22Q200-2 250 22L460 150Z"/>
    <g fill="none" stroke="#fff" stroke-linecap="round"><path stroke-width="9" d="M196 20q-34 34 2 62t-20 60"/><path stroke-width="6" d="M206 24q50 34 44 62t60 60"/><path stroke-width="6" d="M184 28q-60 40-74 70t-50 40"/></g>
    ${[[160, 78], [226, 74], [128, 118], [222, 116], [296, 104], [92, 92], [330, 124], [262, 62]].map(([x, y]) => pine(x, y, .7, '#0c2f45')).join('')}<g transform="translate(0 13)">${SNOW}</g>`],
  '04': ['#a9d8c0', () => `${repeat((x, k) => cone(x + 100, 58 + k * 31 % 34, 160, k % 2 ? '#2d7a62' : '#3a8a70'))}${SNOW}<g stroke="#6b4325" stroke-width="8"><path d="M110 132V74M200 132V60M290 132V74"/></g>
    <g stroke="#fff" stroke-width="4.5"><circle cx="110" cy="50" r="27" fill="#17603c"/><path fill="#1f5fa8" d="M174 18h52v52h-52Z"/><path fill="${INK}" d="M290 14 326 50 290 86 254 50Z"/></g>
    ${repeat((x, k) => middle(x) ? '' : pine(x + 60, 134, k % 2 ? 1.6 : 1.2, '#10291f'))}${pine(52, 134, 1.4, '#10291f')}${pine(352, 134, 1.7, '#10291f')}`],
};

const SHAPE = {
  beginner: '<circle cx="8" cy="8" r="7" fill="#17603c"/>',
  intermediate: '<path fill="#1f5fa8" d="M1.5 1.5h13v13h-13Z"/>',
  advanced: `<path fill="${INK}" d="M8 0 16 8 8 16 0 8Z"/>`,
};
const mark = level => `<svg class="cal-mark" viewBox="-1 -1 18 18" aria-hidden="true">${SHAPE[level]}</svg>`;
const marks = t => (t.best.length ? `<span class="cal-marks" role="img" aria-label="Best for ${t.best.map(l => LEVEL_NAME[l].toLowerCase()).join(', ')}">${t.best.map(mark).join('')}</span>` : '');

// The day bar's badges.
const badge = art => `<svg viewBox="-26 -26 52 52" aria-hidden="true">${art}</svg>`;
const wheel = x => `<circle cx="${x}" cy="6" r="4.9" fill="${INK}" stroke="#fff" stroke-width="2"/>`;
const CAR = badge(`<path fill="${INK}" d="M-17 6V1q0-3.5 3.5-4l3.5-.6 4-6.4q1.2-2 3.2-2H5.5q2 0 3.2 2L12-3.6l1.5.2q4 .6 4 4.4V6Z"/><path fill="#fff" d="M-7-3.5-3.8-8.5H.2v5ZM3-8.500h2.800L9-3.500H3Z"/>${wheel(-9)}${wheel(9)}`);
const BADGES = [
  CAR,
  badge(`<g transform="translate(-2.5 0)"><path fill="${INK}" d="M-10-13H4l1.5 11 8 3.5q3.5 1.5 3.5 5v6H-12V6l2-4Z"/><path stroke="#fff" stroke-width="2" d="M-11-7.500H4M-11-2H5M-13 8.500h31"/></g>`),
  badge(`<g transform="translate(0 2)"><path fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round" d="M-18-13.900 18-17.600M0-15.500v7"/><path fill="${INK}" d="M-14-5q0-4 4-4h20q4 0 4 4V7q0 6-6 6H-8q-6 0-6-6Z"/><path fill="#fff" d="M-10.500-5h9v7.500h-9ZM1.500-5h9v7.500h-9Z"/></g>`),
  badge(`<path fill="${INK}" d="M-16-4q0-3 3-3h26q3 0 3 3V9q0 3-3 3h-26q-3 0-3-3Z"/><path fill="none" stroke="${INK}" stroke-width="2.6" d="M-6-7v-2q0-3 3-3h6q3 0 3 3v2"/><path stroke="#fff" stroke-width="2" d="M-8.500-7v19M8.500-7v19"/>`),
  `<span class="cal-back">${CAR}</span>`,
];

// ---------------------------------------------------------------- the calendar
// A day's color follows its best match's ticket price.
const priceBand = cost => (cost == null ? 'plain' : cost < 50 ? 'low' : cost < 75 ? 'mid' : 'high');
const KEY = '<span class="low">Under $50</span><span class="mid">$50 to $74</span><span class="high">$75 and up</span><span class="cal-key-deal"><i class="cal-deal"></i>Deal</span>';
const driveText = t => (t.min == null ? '' : `${t.approx ? '~' : ''}${span(t.min)}`);

function dayButton(date, view) {
  const top = view.day(date).list[0];
  const said = top ? `${esc(top.name)}, ${top.price || 'price not posted'}, ${driveText(top)} drive` : 'nothing fits';
  return `<button type="button" data-plan="day" data-v="${date}" class="${top ? priceBand(top.cost) : 'plain'}" aria-expanded="${date === view.date}" aria-label="${dateText(date, { weekday: 'long', month: 'long', day: 'numeric' })}: ${said}"><b>${dayNumber(date)}</b><span class="cal-price">${top ? top.price || 'Open' : 'None'}</span>${top ? `<span class="cal-who">${esc(top.short)}</span>` : ''}${top?.deals.length ? '<i class="cal-deal"></i>' : ''}</button>`;
}

/** The month's days. The open day's plan sits right under its week, and weeks already over are left out. */
export function gridHTML(view) {
  const first = `${view.month}-01`;
  const before = S.dayOfWeek(first);
  const count = new Date(Date.UTC(+view.month.slice(0, 4), +view.month.slice(5), 0)).getUTCDate();
  const cells = [
    ...Array(before).fill('<span></span>'),
    ...S.dateRange(first, count).map(d => (view.has(d) ? dayButton(d, view) : `<span class="cal-off">${dayNumber(d)}</span>`)),
  ];
  const skip = view.today.startsWith(view.month) ? Math.floor((before + dayNumber(view.today) - 1) / 7) * 7 : 0;
  if (view.date?.startsWith(view.month)) {
    const at = before + dayNumber(view.date) - 1;
    const end = Math.floor(at / 7) * 7 + 7;
    while (cells.length < end) cells.push('<span></span>');
    cells.splice(end, 0, `<div class="cal-day" style="--col:${at % 7}">${dayHTML(view)}</div>`);
  }
  return `<div class="cal-grid"><div class="cal-week" aria-hidden="true">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => `<span>${d}</span>`).join('')}</div>${cells.slice(skip).join('')}</div>`;
}

/**
 * The whole tab. While a day is open, "Make it fit you" steps aside.
 * view: { today, months, month, has(date), day(date), date (the open day, or null), plan, picked, all, why, tune, prices, limits, limit, limitText }
 * day(date) gives { open, list }: how many mountains are open that day, and the ranked trips that fit this visitor.
 */
export function plannerHTML(view) {
  const [sky, picture] = PICTURES[view.month.slice(5)];
  const k = view.months.indexOf(view.month);
  const turn = (month, label, sign) => `<button type="button" data-plan="month" data-v="${month || ''}" aria-label="${label}"${month ? '' : ' disabled'}>${sign}</button>`;
  return `<div class="cal">
    <section class="cal-wall">
      <div class="cal-pic" style="background:${sky}" aria-hidden="true"><svg viewBox="0 0 400 140" preserveAspectRatio="xMidYMax meet">${picture()}</svg></div>
      <div class="cal-wire" aria-hidden="true"></div>
      <div class="cal-month">${turn(view.months[k - 1], 'Month before', '‹')}<h1><span class="sr-only">Trip Planner: </span>${dateText(`${view.month}-01`, { month: 'long' })}<small>${view.month.slice(0, 4)}</small></h1>${turn(view.months[k + 1], 'Month after', '›')}</div>
      ${gridHTML(view)}
      <p class="cal-key">${KEY}</p>
    </section>
    ${view.date ? '' : fitHTML(view)}
  </div>`;
}

function fitHTML({ plan, prices, limits, limit, limitText, tune }) {
  const pressed = on => `aria-pressed="${on}"`;
  return `<section class="cal-fit"><h2>Make it fit you</h2>
    <h3 id="plan-hard">How hard should it be?</h3>
    <div class="cal-hard" role="group" aria-labelledby="plan-hard">${['', ...LEVELS].map(l => `<button type="button" data-plan="level" data-v="${l}" ${pressed(plan.level === l)}>${l ? `<i>${mark(l)}</i>${LEVEL_NAME[l]}` : 'Anything'}</button>`).join('')}</div>
    <label class="cal-slide"><span>How far will you drive?<b data-says="far">${limitText}</b></span><input type="range" id="plan-far" min="0" max="${limits.length - 1}" value="${limits.indexOf(limit)}" aria-valuetext="${limitText}"></label>
    <div class="cal-ticket"><h3 id="plan-ticket">Ticket</h3><div role="group" aria-labelledby="plan-ticket">${[['full', 'Full day'], ['beginner', 'Beginner']].map(([v, t]) => `<button type="button" data-prices="${v}" ${pressed(prices === v)}>${t}</button>`).join('')}</div></div>
    <details data-keep="tune"${tune ? ' open' : ''}><summary>What counts most</summary>
      ${Object.entries(plan.weights).map(([k, v]) => `<label class="cal-slide"><span>${WEIGHT_NAME[k]}<b data-says="${k}">${WEIGHT_WORD[v]}</b></span><input type="range" id="plan-w-${k}" data-weight="${k}" min="0" max="5" value="${v}" aria-valuetext="${WEIGHT_WORD[v]}"></label>`).join('')}
      ${plan.level ? '' : '<p>Right difficulty counts once you choose how hard it should be.</p>'}
      <p>For Maine resident prices or a link to share, open <button type="button" class="cal-link" data-open="options">Settings</button>.</p>
    </details></section>`;
}

// ---------------------------------------------------------------- one day's plan
function dayHTML(view) {
  const { date, plan } = view;
  const { open, list } = view.day(date);
  const t = list.find(x => x.id === view.picked) || list[0];
  const count = list.length === open ? `${open} mountain${open === 1 ? '' : 's'} open` : `${list.length} of ${open} open mountains fit`;
  const close = text => `<button type="button" data-plan="close">${text}</button>`;
  const head = `<div class="cal-head"><b>${dayNumber(date)}</b><div><h2>${weekday(date)}</h2><p>${count}</p></div>${close('Close')}</div>`;
  if (!t) {
    return `${head}<div class="cal-none">${open
      ? `<p><b>Nothing fits on ${weekday(date)}.</b> Try a longer drive or a different difficulty.</p><button type="button" class="cal-btn" data-plan="clear">Show every mountain</button>`
      : '<p><b>No mountains are scheduled to be open.</b></p>'}</div>`;
  }
  const place = list.indexOf(t);
  const picks = (view.all ? list : list.slice(0, 3)).map((x, j) => `<li><button type="button" data-plan="pick" data-v="${esc(x.id)}" aria-pressed="${x === t}"><i>${j + 1}</i><span><b>${esc(x.short)}</b>${driveText(x)}</span>${marks(x)}<strong>${x.price || 'Open'}</strong></button></li>`).join('');
  return `${head}
    <ol class="cal-picks">${picks}</ol>${list.length > 3 ? `<button type="button" class="cal-btn cal-more" data-plan="all">${view.all ? 'Show the top 3' : `Show all ${list.length}`}</button>` : ''}
    <h2 class="cal-name">${place ? `Number ${place + 1}` : 'Best match'}: ${esc(t.name)}</h2>${factsHTML(t)}${whyHTML(t, list, view)}
    <div class="cal-times">${timesHTML(t, plan)}</div>
    ${terrainHTML(t)}
    <div class="cal-go"><button type="button" class="cal-btn to-detail" data-r="${esc(t.id)}" data-d="${date}">Mountain details</button>${t.directions ? `<a class="cal-btn" href="${esc(t.directions)}" target="_blank" rel="noopener">Directions</a>` : ''}</div>
    <div class="cal-done">${close(`Close ${S.formatShort(date)}`)}</div>`;
}

function factsHTML(t) {
  const cost = t.cost != null ? `<b>${t.price}</b> ${t.ticket}` : t.price ? '<b>Price varies</b>' : '<b>Price not posted</b>';
  const facts = [cost, t.min == null ? '' : `${driveText(t)}, ${t.miles} mile${t.miles === 1 ? '' : 's'}`,
    t.best.length ? `${marks(t)} ${t.best.length === LEVELS.length ? 'Every level' : t.best.map(l => LEVEL_NAME[l]).join(' and ')}` : '',
    t.deals.length ? `Deal: ${esc(t.deals.join(', '))}` : '', t.unsure ? 'Opening not confirmed' : ''];
  return `<p class="cal-facts">${facts.filter(Boolean).map(f => `<span>${f}</span>`).join('')}</p>`;
}

function whyHTML(t, list, { plan, why }) {
  const place = key => 1 + list.filter(x => x[key] != null && x[key] < t[key]).length;
  const text = {
    price: t.cost == null ? 'No price posted' : `${t.price}, ${rank(place('cost'), 'lowest')}`,
    drive: t.min == null ? '' : `${driveText(t)}, ${rank(place('min'), 'closest')}`,
    level: plan.level ? `${RATING[t.ability[plan.level]]} for ${plan.level}s` : '',
    trails: t.trails == null || !t.trailsTotal ? 'Not reported yet' : `${t.trails} of ${t.trailsTotal} open now`,
    extras: t.deals.length && t.night ? 'A deal and night skiing' : t.deals.length ? 'A deal' : t.night ? 'Night skiing' : 'None that day',
  };
  return `<details class="cal-why" data-keep="why"${why ? ' open' : ''}><summary>Why this pick?</summary><dl>${Object.keys(WEIGHTS).filter(k => text[k]).map(k =>
    `<div><dt>${WEIGHT_NAME[k]}</dt><dd>${text[k]}</dd><i aria-hidden="true"><s style="width:${Math.max(3, Math.round(t.parts[k] * 100))}%"></s></i></div>`).join('')}</dl></details>`;
}

const option = (value, text, on) => `<option value="${value}"${on ? ' selected' : ''}>${text}</option>`;

/** The day bar and the visitor's own times. app.js swaps in fresh pieces as they type, so each piece is always there. */
export function timesHTML(t, plan) {
  if (!t.hours || t.min == null) return '<p class="cal-sum">Lift hours aren\'t posted for this day yet, so there are no times to plan around.</p>';
  const h = t.hours;
  const x = dayTimes(t, plan);
  const gear = (key, text) => `<div class="cal-own"><label for="plan-${key}">${text}</label><div class="cal-num"><button type="button" data-plan="bump" data-v="${key}" data-by="-5" aria-label="5 minutes less">−</button><input id="plan-${key}" data-gear="${key}" type="text" inputmode="numeric" maxlength="3" autocomplete="off" placeholder="${GEAR[key]}" value="${plan[key] ?? ''}"><span>min</span><button type="button" data-plan="bump" data-v="${key}" data-by="5" aria-label="5 minutes more">+</button></div></div>`;
  const chairs = (key, text, usual, usualText, now, choices, say = ampm) => {
    const list = choices.includes(now) || now === usual ? choices : [...choices, now].sort((a, b) => a - b);
    return `<div class="cal-own"><label for="plan-${key}">${text}</label><select id="plan-${key}" data-time="${key}">${option('', `${usualText}, ${ampm(usual)}`, now === usual)}${list.map(v => option(v, say(v), v === now)).join('')}</select></div>`;
  };
  const halves = (from, to) => { const out = []; for (let v = Math.ceil(from / 30) * 30; v <= to; v += 30) out.push(v); return out; };
  const starts = halves(h.first + 1, x.stop - 60);
  const stops = [...new Set([...halves(x.ski + 60, h.end), h.end])].filter(v => v !== h.last);
  const late = h.end > h.last;
  const own = [plan.ready, plan.pack, plan.start, plan.stop].some(v => v != null);
  const night = x.stop > h.last ? " You'd be there for night skiing, which may need its own ticket." : late ? ` Night skiing runs until ${ampm(h.end)}.` : '';
  return `${barHTML(t, x)}
    <p class="cal-sum">${span(x.home - x.leave)} door to door.${night}${t.approx ? ' Drive times are estimates.' : ''}</p>
    <div class="cal-owns" tabindex="-1">${gear('ready', 'Time to park and boot up')}${chairs('start', 'Start skiing at', h.first, 'First chair', x.ski, starts)}${chairs('stop', 'Stop skiing at', h.last, 'Last chair', x.stop, stops, v => ampm(v) + (late && v === h.end ? ', end of night skiing' : ''))}${gear('pack', 'Time to change and pack up')}</div>
    <button type="button" class="cal-btn cal-reset" data-plan="reset"${own ? '' : ' hidden'}>Reset my times</button>`;
}

// The whole day on one bar. Each part is as wide as it is long, but never too narrow for its words.
function barHTML(t, x) {
  const parts = [['Leave', x.leave, t.min], ['Park', x.park, x.ready], ['Ski', x.ski, x.stop - x.ski], ['Stop', x.stop, x.pack], ['Drive', x.drive, t.min]];
  const at = (word, time, cls = '') => `<span class="cal-at${cls}"><b>${clock(time)}</b>${word}</span>`;
  return `<div class="cal-bar" role="img" aria-label="Leave ${ampm(x.leave)}, park ${ampm(x.park)}, ski ${ampm(x.ski)} to ${ampm(x.stop)}, drive home ${ampm(x.drive)}, home ${ampm(x.home)}">${parts.map(([word, time, long], i) =>
    `<span class="cal-part" style="flex-grow:${Math.max(1, i === 2 ? long * 0.7 : long)}"><i>${BADGES[i]}</i><b>${spanShort(long)}</b>${at(word, time)}${i === 4 ? at('Home', x.home, ' end') : ''}</span>`).join('')}</div>`;
}

function terrainHTML(t) {
  if (!t.ability) return '';
  const mix = t.mix && LEVELS.filter(l => t.mix[l]);
  return `<div class="cal-terrain"><p>${LEVELS.map(l => `<span>${mark(l)} ${LEVEL_NAME[l]}: ${RATING[t.ability[l]].toLowerCase()}</span>`).join('')}</p>
    ${mix ? `<div class="cal-mix" role="img" aria-label="Trails: ${mix.map(l => `${t.mix[l]}% ${l}`).join(', ')}">${mix.map(l => `<i class="${l}" style="flex:${t.mix[l]}">${t.mix[l] > 11 ? `${t.mix[l]}%` : ''}</i>`).join('')}</div>` : ''}</div>`;
}
