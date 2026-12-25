import * as S from './schedule.js';
import { fetchWeather, describeEvent } from './weather.js';
import { geocode, reverseGeocode, driveTimes, directionsUrl, estimateDrive, rangeRadiusMiles } from './geo.js';
import { postcard } from './art.js';
import * as RV from './reviews.js';
import * as PS from './passes.js';

const PLAN_DAYS = 14;
const PREFS_KEY = 'smr:prefs:v1';
const FAVS_KEY = 'smr:favs:v1'; // favorites stay on this device: never in share links
const TOP_N = 3;
const TABS = ['mountains', 'planner', 'reviews', 'deals'];
const PRICE_MODES = ['full', 'beginner'];
const DEFAULT_WEIGHTS = { price: 5, trails: 3, extras: 1 };
// Mountains whose season hasn't started (or has ended) fold away at the bottom of the list.
const NOT_OPEN_YET = new Set(['tbd', 'before-season']);
const NOT_IN_SEASON = new Set([...NOT_OPEN_YET, 'after-season']);
const METERS_PER_MILE = 1609.344;

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isDesktop = () => matchMedia('(min-width: 900px)').matches;

// ---------------------------------------------------------------- icons (24px line icons)
const ICONS = {
  pin: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z M12 12.3a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2Z',
  gauge: 'M4.6 17a8.5 8.5 0 1 1 14.8 0 M12 13.5l4.2-4.2 M12 14.8a1.3 1.3 0 1 0 0-2.6 1.3 1.3 0 0 0 0 2.6Z',
  calendar: 'M4 6h16v14H4Z M4 10.5h16 M8.5 3.5v4 M15.5 3.5v4',
  search: 'M10.5 18a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15Z M16 16l4.5 4.5',
  target: 'M12 19a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z M12 2.5v3 M12 18.5v3 M2.5 12h3 M18.5 12h3 M12 13.6a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2Z',
  car: 'M4 16.5v-3.4L6.3 8h11.4l2.3 5.1v3.4Z M4 16.5V19h3v-2.5 M17 16.5V19h3v-2.5 M7.5 13.2h1.2 M15.3 13.2h1.2',
  ticket: 'M3 7h18v3.2a1.8 1.8 0 0 0 0 3.6V17H3v-3.2a1.8 1.8 0 0 0 0-3.6Z M14.5 7v2 M14.5 11v2 M14.5 15v2',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M12 7.5V12l3 2',
  chev: 'M9.5 6l6 6-6 6',
  back: 'M14.5 6l-6 6 6 6',
  sort: 'M7.5 4.5v15 M4 8l3.5-3.5L11 8 M16.5 19.5v-15 M13 16l3.5 3.5L20 16',
  sliders: 'M4 7.5h9 M17 7.5h3 M4 16.5h3 M11 16.5h9 M15 5.5v4 M9 14.5v4',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M12 11v5.5 M12 7.8v.2',
  file: 'M6 3.5h8l4.5 4.5v12.5H6Z M14 3.5V8h4.5 M9 12.5h6 M9 16h6',
  map: 'M9 4.5 3.5 6.5v13l5.5-2 6 2 5.5-2v-13l-5.5 2Z M9 4.5v13 M15 6.5v13',
  tag: 'M3.5 12.3V4.5h7.8l9.2 9.2-7.8 7.8Z M8 9h.01',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1 M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  external: 'M14 4h6v6 M20 4l-9 9 M18 14v6H4V6h6',
  moon: 'M19.5 14.5A8 8 0 1 1 9.5 4.5a6.3 6.3 0 0 0 10 10Z',
  close: 'M6 6l12 12 M18 6 6 18',
  chain: 'M9.3 14.7l5.4-5.4 M10.6 6.9l2.3-2.3a4.6 4.6 0 0 1 6.5 6.5l-2.3 2.3 M13.4 17.1l-2.3 2.3a4.6 4.6 0 0 1-6.5-6.5l2.3-2.3',
  star: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9Z',
  report: 'M8.5 4h7v3h-7Z M8.5 5.5H5.5V21h13V5.5h-3 M8.5 11.5h7 M8.5 15.5h5',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M3 12h18 M12 3c2.4 2.5 3.6 5.5 3.6 9s-1.2 6.5-3.6 9c-2.4-2.5-3.6-5.5-3.6-9S9.6 5.5 12 3Z',
  chat: 'M4.5 5h15v10.5h-8.2L7 19.5v-4H4.5Z M8 9h8 M8 12h5',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  minus: 'M6 12h12',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M9.6 9.3a2.5 2.5 0 1 1 3.4 2.4c-.7.3-1 .8-1 1.5v.6 M12 16.8v.2',
  thumbUp: 'M7.5 10.5v9H4.5v-9Z M7.5 10.5l3.6-6.3a1.8 1.8 0 0 1 3.3 1.3l-.7 3.5h5a1.6 1.6 0 0 1 1.6 1.9l-1.4 7.3a1.6 1.6 0 0 1-1.6 1.3H7.5',
  thumbDown: 'M7.5 13.5v-9H4.5v9Z M7.5 13.5l3.6 6.3a1.8 1.8 0 0 0 3.3-1.3l-.7-3.5h5a1.6 1.6 0 0 0 1.6-1.9l-1.4-7.3a1.6 1.6 0 0 0-1.6-1.3H7.5',
  lift: 'M3 6l18-3 M12 4.5V10 M7.5 10h9v6.5h-9Z M7.5 13.5h9',
  mug: 'M5 8h11v8.5a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3Z M16 10h1.5a2.5 2.5 0 0 1 0 5H16 M8 4.5v1.5 M11.5 4.5v1.5',
  trail: 'M14 3.5c-4 3-6 5-6 7.5 0 3 5 3 5 6 0 1.5-1 2.8-3 3.5',
  board: 'M8.5 3.8l11.7 11.7a2.8 2.8 0 0 1-4 4L4.5 7.8a2.8 2.8 0 0 1 4-4Z M9 11.5l3-3 M12.5 15l3-3',
  people: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z M3.5 19.5c.5-3 2.6-5 5.5-5s5 2 5.5 5 M16 11a2.5 2.5 0 1 0 0-5 M17.5 14.6c1.8.5 2.8 2.3 3 4.9',
  sprout: 'M12 20v-8 M12 12c0-3.5-2.5-6-6.5-6 0 3.5 2.5 6 6.5 6Z M12 14.5c0-3 2.3-5.5 6.5-5.5 0 3-2.3 5.5-6.5 5.5Z',
  book: 'M4.5 5.5c2.5-1 5-1 7.5.5v13c-2.5-1.5-5-1.5-7.5-.5Z M19.5 5.5c-2.5-1-5-1-7.5.5v13c2.5-1.5 5-1.5 7.5-.5Z',
};
const FILLED = {
  mountain: 'M2 19.5 9.3 7.6l3.8 5.6 2.6-3.6 6.3 9.9Z',
  starFill: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9Z',
};

function icon(name, cls = '') {
  const svg = FILLED[name]
    ? `<svg viewBox="0 0 24 24" fill="currentColor"><path d="${FILLED[name]}"/></svg>`
    : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${ICONS[name]}"/></svg>`;
  return `<i class="ic${cls ? ' ' + cls : ''}" aria-hidden="true">${svg}</i>`;
}

const state = {
  data: null,
  resorts: [],
  cond: {},
  condMeta: null,
  pulled: '', // the date (Eastern) the conditions were last pulled; "Opening soon" counts from it
  origin: null,
  drives: {},
  drivesLive: false,
  unit: 'minutes',
  max: null,
  mainer: true,
  tab: 'mountains',
  sort: 'best',
  prices: 'full', // which ticket the prices and ranking use: 'full' (adult full day) or 'beginner'
  weights: { ...DEFAULT_WEIGHTS },
  today: S.todayET(),
  date: S.todayET(), // the ski date the list, map and planner show
  weather: {},
  folds: { soon: true, notYet: false, over: false, outside: false },
  paneId: null, // the mountain open in the desktop detail pane
  picking: false, // waiting for a map tap to set the starting point
  favs: [], // favorite mountain ids, in the order they were starred
  reviews: null, // review guides by resort id, once data/reviews.json has loaded
  reviewsMeta: null,
  level: '', // Reviews filter: '', 'beginner', 'intermediate' or 'advanced'
  guideId: null, // the review guide open now (desktop pane or phone sheet)
  compareSort: null, // comparison table: null (nearest first) or { key: 'name', a level, 'ability' or 'overall', dir: 'asc' or 'desc' }
  folds2: { outside: false, soon: false }, // folds in the Reviews list
  mapOpen: '', // the mountain whose trail map menu is open
  passes: null, // data/passes.json: which mountains share a season pass
  link: '', // the mountain whose linked mountains are highlighted
};

// ---------------------------------------------------------------- prefs & URL
const tabFrom = t => (t === 'today' || t === 'map' ? 'mountains' : TABS.includes(t) ? t : null);

function loadPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
    for (const k of ['unit', 'max', 'mainer', 'sort']) if (p[k] !== undefined) state[k] = p[k];
    if (PRICE_MODES.includes(p.prices)) state.prices = p.prices;
    if (RV.LEVELS.includes(p.level)) state.level = p.level;
    if (tabFrom(p.tab)) state.tab = tabFrom(p.tab);
    if (p.weights) state.weights = { ...state.weights, ...p.weights };
    if (p.origin?.lat) state.origin = p.origin;
  } catch { /* ignore */ }
  const q = new URLSearchParams(location.search);
  if (q.get('unit') === 'miles' || q.get('unit') === 'minutes') state.unit = q.get('unit');
  if (q.has('max')) state.max = q.get('max') === 'any' ? null : Number(q.get('max')) || null;
  if (tabFrom(q.get('tab'))) state.tab = tabFrom(q.get('tab'));
  if (PRICE_MODES.includes(q.get('prices'))) state.prices = q.get('prices');
  if (q.has('resident')) state.mainer = q.get('resident') !== '0';
  if (inWindow(q.get('date'))) state.date = q.get('date');
  if (/^[a-z0-9-]+$/.test(q.get('guide') || '')) state.guideId = q.get('guide');
  return q.get('from');
}

function savePrefs() {
  const { unit, max, mainer, sort, prices, tab, weights, origin, level } = state;
  try { localStorage.setItem(PREFS_KEY, JSON.stringify({ unit, max, mainer, sort, prices, tab, weights, origin, level })); } catch { /* ignore */ }
  syncURL();
}

function shareURL() {
  const q = new URLSearchParams();
  const def = state.data?.defaultOrigin;
  if (state.origin && (!def || state.origin.query !== def.query)) q.set('from', state.origin.query || `${state.origin.lat.toFixed(4)},${state.origin.lon.toFixed(4)}`);
  if (state.unit !== 'minutes') q.set('unit', state.unit);
  if (state.max != null) q.set('max', String(state.max));
  if (state.tab !== 'mountains') q.set('tab', state.tab);
  if (state.date !== state.today) q.set('date', state.date);
  if (state.prices !== 'full') q.set('prices', state.prices);
  if (!state.mainer) q.set('resident', '0');
  if (state.guideId && (state.tab === 'reviews' || $('#guide')?.open)) q.set('guide', state.guideId);
  const qs = q.toString();
  return `${location.origin}${location.pathname}${qs ? '?' + qs : ''}`;
}

function syncURL() {
  try { history.replaceState(history.state, '', shareURL()); } catch { /* file:// etc. */ }
}

function inWindow(date) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date || '') && date >= state.today && date <= S.addDays(state.today, PLAN_DAYS - 1);
}

// ---------------------------------------------------------------- derived data
const byId = id => state.resorts.find(r => r.id === id);

function info(r, date) {
  const cond = state.cond[r.id];
  const day = S.resolveDay(r, date, cond, state.today, state.pulled);
  const allDeals = S.dealsFor(r, date, day);
  // Packages (lodging, multi-day packs) are listed but don't count as a day's lift-ticket deal.
  const deals = allDeals.filter(d => d.type !== 'package' && S.dealEligible(d, { mainer: state.mainer }));
  const cheapest = S.cheapestFor(day, allDeals, { mainer: state.mainer });
  const fullDay = S.cheapestFor(day, allDeals, { mainer: state.mainer, fullDay: true });
  const beginner = S.beginnerFor(r, date, day);
  // Ranking, sorting, the planner and the map use the full-day or the beginner ticket, whichever the toggle
  // picks; details show both, plus cheaper partial-day tickets.
  const shown = S.priceForMode(fullDay, beginner, state.prices);
  return { day, allDeals, deals, cheapest, fullDay, beginner, shown, varies: S.priceVaries(day), night: S.hasNight(day) };
}

function driveOf(r) { return state.drives[r.id] || null; }

function inRange(r) {
  if (state.max == null) return true;
  const d = driveOf(r);
  if (!d) return true;
  return (state.unit === 'minutes' ? d.minutes : d.miles) <= state.max;
}

const rankCache = new Map();
function rankFor(date) {
  const key = `${date}|${state.prices}|${state.mainer}|${state.max}|${state.unit}|${JSON.stringify(state.weights)}|${state.drivesLive}`;
  if (rankCache.has(key)) return rankCache.get(key);
  const candidates = state.resorts.filter(inRange).map(resort => {
    const i = info(resort, date);
    return { resort, day: i.day, cheapest: i.shown.opt, deals: i.deals, ratio: S.trailRatio(state.cond[resort.id]), drive: driveOf(resort) };
  });
  const ranked = S.rankCandidates(candidates, state.weights);
  rankCache.set(key, ranked);
  return ranked;
}

function nextOpen(r, fromDate, maxDays = 30) {
  for (let i = 1; i <= maxDays; i++) {
    const d = S.addDays(fromDate, i);
    if (S.resolveDay(r, d, state.cond[r.id], state.today, state.pulled).status === 'open') return d;
  }
  return null;
}

function upcomingDeals(r, fromDate, days = 21, limit = 2) {
  // Skip deals already running on fromDate: the details list those above.
  const seen = new Set(S.dealsFor(r, fromDate, S.resolveDay(r, fromDate, state.cond[r.id], state.today, state.pulled)).map(d => d.id));
  const out = [];
  for (let i = 1; i <= days && out.length < limit; i++) {
    const date = S.addDays(fromDate, i);
    const day = S.resolveDay(r, date, state.cond[r.id], state.today, state.pulled);
    for (const d of S.dealsFor(r, date, day)) {
      if (seen.has(d.id) || !S.dealEligible(d, { mainer: state.mainer })) continue;
      seen.add(d.id);
      out.push({ deal: d, date });
      if (out.length >= limit) break;
    }
  }
  return out;
}

// ---------------------------------------------------------------- formatting helpers
function priceText(opt) {
  if (!opt) return '—';
  return `${opt.from ? 'from ' : ''}${opt.est ? '~' : ''}${S.fmtPrice(opt.price)}`;
}

// Compact price for rows, day cards and map labels: "$94+" means "from $94", "~$30" an estimate.
function cellPrice(opt) {
  return `${opt.est ? '~' : ''}${S.fmtPrice(opt.price)}${opt.from ? '+' : ''}`;
}

// The price for a row, label or day card (full day or beginner, as toggled), or a stand-in when there isn't one.
function shortPrice(i) {
  if (i.day.status !== 'open') return '';
  if (i.shown.opt) return S.unconfirmed(i.day) ? `${S.fmtPrice(i.shown.opt.price)}?` : cellPrice(i.shown.opt);
  return i.varies ? 'Varies' : '';
}

// What the price covers. With beginner prices on, a full-day price says why it's there.
const NO_BEGINNER = { none: 'no beginner ticket', unposted: 'beginner price not posted', cheaper: 'cheaper than beginner' };
// Beginner prices are on, but this mountain can only show its full-day price (drawn in gray).
const noBeginnerPrice = i => i.shown.why === 'none' || i.shown.why === 'unposted';
function priceKind(i) {
  return i.shown.kind === 'beginner' ? 'beginner' : S.lateDay(i.day)?.span || 'full day';
}
function priceKindHTML(i, cls) {
  const why = NO_BEGINNER[i.shown.why];
  return `<span class="${cls}">${priceKind(i)}</span>${why ? `<span class="${cls} why">${why}</span>` : ''}`;
}

// The switch between adult full-day and beginner-only ticket prices (Mountains and Planner).
function priceSegHTML() {
  return `<div class="price-seg" role="group" aria-label="Ticket prices to show">
    ${[['full', 'Adult full day'], ['beginner', 'Budget (beginner)']].map(([v, t]) =>
      `<button type="button" data-prices="${v}" aria-pressed="${state.prices === v}">${t}</button>`).join('')}</div>`;
}

// A half-day, twilight or night ticket (or deal) that costs less than the full-day ticket.
function cheaperPartial(i) {
  return i.cheapest && (!i.fullDay || i.cheapest.price < i.fullDay.price) ? i.cheapest : null;
}

// The full-day price, then any cheaper partial-day ticket.
function fullDayHTML(i) {
  const opt = i.fullDay;
  const main = opt
    ? `<span class="price">${priceText(opt)}</span> <span class="note">${esc(opt.label)}${opt.kind === 'ticket' && opt.note ? ' · ' + esc(opt.note) : ''}</span>`
    : i.varies ? `<span class="price">${variesText(i.varies)}</span> <span class="note">${esc(variesNote(i.varies))}</span>`
      : i.cheapest ? '<span class="note">Full-day price not posted</span>' : '<span class="note">No ticket price posted</span>';
  const p = cheaperPartial(i);
  return main + (p ? `<div class="note">or ${priceText(p)} ${esc(p.label)}</div>` : '');
}

// The resort prices this date but doesn't publish it: say so rather than guess.
function variesText(v) {
  return v?.cap ? `Varies (under ${S.fmtPrice(v.cap)})` : 'Varies';
}

function variesNote(v) {
  const parts = ['Priced by date and not published'];
  if (v.floor != null) parts.push(`lowest online price is ${S.fmtPrice(v.floor)}, usually midweek bought early`);
  return `${parts.join('; ')}. Check Tickets for this date.`;
}

// The beginner-only ticket and first-timer package lines in a mountain's details.
function beginnerHTML(r, i) {
  const b = r.tickets.beginner;
  const learn = r.tickets.learn;
  const src = url => `<a href="${esc(url)}" target="_blank" rel="noopener">Source ↗</a>`;
  const price = i.beginner ? i.beginner : b && { price: b.price, from: !!(b.dated || b.prices), est: false };
  const ticket = b
    ? `${price.price != null ? `<b>${priceText(price)}</b> · ` : ''}${esc(b.name)}
        <div class="note">Covers ${esc(b.covers)}, not the whole mountain.${b.note ? ` ${esc(b.note)}.` : ''}${b.price != null && price.price == null ? ' Not on sale online for this date.' : ''} Checked ${S.formatShort(b.checked)}. ${src(b.source)}</div>`
    : '<span class="note">No beginner-only ticket listed</span>';
  return `<dt>Beginner</dt><dd>${ticket}</dd>
    ${learn ? `<dt>First-timer</dt><dd class="note">${esc(learn.text)}. ${src(learn.url)}</dd>` : ''}`;
}

function driveFull(r) {
  const d = driveOf(r);
  if (!d) return '';
  const a = d.approx ? '~' : '';
  return `${a}${d.minutes} min · ${a}${Math.round(d.miles)} mi`;
}

// Drive in the unit the filter uses: "45 min" or "32 mi".
function driveShort(r) {
  const d = driveOf(r);
  if (!d) return '';
  return `${d.approx ? '~' : ''}${state.unit === 'miles' ? `${Math.round(d.miles)} mi` : `${d.minutes} min`}`;
}

function shortName(name) {
  return name
    .replace(/^Black Mountain of Maine$/, 'Black Mtn ME')
    .replace(/^Black Mountain \(Jackson\)$/, 'Black Mtn NH')
    .replace(/\s+(Ski Area|Ski Center|Ski Club|Ski Hill|Ski Tow|Recreation Area|Trails|Mountain)$/, '')
    .replace(/^Waterville Valley$/, 'Waterville')
    .replace(/^Mount\b/, 'Mt.');
}

const placeName = label => String(label || '').replace(/\s+\d{5}$/, '');

function dayTag(date) {
  if (date === state.today) return 'Today';
  if (date === S.addDays(state.today, 1)) return 'Tomorrow';
  return '';
}

function whereText() {
  const from = esc(state.origin?.label || '…');
  return state.max == null ? `From ${from} · any distance` : `Within ${state.max} ${state.unit === 'minutes' ? 'min' : 'mi'} of ${from}`;
}

function reportWhen(c) {
  if (!c?.reportDate) return null;
  const time = c.reportTime ? S.fmtTime(c.reportTime) : '';
  if (c.reportDate === state.today) return { text: `today${time ? ' ' + time : ''}`, stale: false };
  if (c.reportDate === S.addDays(state.today, -1)) return { text: `yesterday${time ? ' ' + time : ''}`, stale: false };
  return { text: S.formatDay(c.reportDate), stale: true };
}

function toMin(hhmm) { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; }

function statusChip(r, day, date) {
  if (day.status === 'open') {
    if (S.unconfirmed(day)) return '<span class="chip tbd">Not confirmed</span>';
    if (date === state.today) {
      const nowM = S.minutesNowET();
      const start = day.sessions.map(s => s.start).sort()[0];
      const end = day.sessions.map(s => s.end).sort().at(-1);
      if (!start || !end || day.sessions.some(s => !s.start || !s.end)) return `<span class="chip open">Open today</span>`;
      if (nowM < toMin(start)) return `<span class="chip soon">Opens ${S.fmtTime(start)}</span>`;
      if (nowM >= toMin(end)) return `<span class="chip closed">Closed for today</span>`;
      return `<span class="chip open">Open until ${S.fmtTime(end)}</span>`;
    }
    return `<span class="chip open">Open</span>`;
  }
  if (NOT_OPEN_YET.has(day.status)) {
    const when = S.openingText(day);
    return `<span class="chip ${day.soon ? 'opening' : 'tbd'}">${esc(day.label)}</span>${when ? ` <span class="chip-when">${esc(when)}</span>` : ''}`;
  }
  if (day.status === 'after-season') return `<span class="chip closed">${esc(day.label)}</span>`;
  return `<span class="chip closed">${date === state.today ? 'Closed today' : esc(day.label || 'Closed')}</span>`;
}

// "$104–$134" when the price depends on the kind of day (midweek or weekend), else one price.
function priceRange(p) {
  return `${p.est ? '~' : ''}${p.low != null && p.low < p.price ? `${S.fmtPrice(p.low)}–${S.fmtPrice(p.price)}` : S.fmtPrice(p.price)}`;
}

function dealClass(d) {
  return { llbean: 'bean', night: 'night', free: 'free', info: 'info' }[d.type] || '';
}

function dealItem(d, extra = '') {
  const ineligible = !S.dealEligible(d, { mainer: state.mainer });
  const req = d.requires === 'maine-resident' ? '<span class="req">Maine residents only</span>' : '';
  const price = d.price != null ? ` · ${S.fmtPrice(d.price)}` : '';
  return `<li class="deal-item ${dealClass(d)} ${ineligible ? 'dim' : ''}">${extra}<b>${esc(d.title)}${price}</b>${esc(d.summary)} ${req}
    ${d.url ? `<a href="${esc(d.url)}" target="_blank" rel="noopener">Details ↗</a>` : ''}</li>`;
}

function emptyRange() {
  return '<p class="empty">No mountains within your drive range. Raise the max drive above.</p>';
}

// ---------------------------------------------------------------- overlays & the back button
// Each open sheet (and the desktop detail pane) gets a history entry, so the phone's back button closes it.
const navStack = [];

function navOpen(kind) {
  if (navStack.includes(kind)) return;
  navStack.push(kind);
  try { history.pushState({ nav: navStack.length }, '', location.href); } catch { /* ignore */ }
}

function navClose(kind) {
  if (navStack.at(-1) === kind) { history.back(); return; }
  const k = navStack.indexOf(kind);
  if (k >= 0) navStack.splice(k, 1);
  hideOverlay(kind);
}

function hideOverlay(kind) {
  if (kind === 'pane') { hidePane(); return; }
  if (kind === 'link') { hideLinks(); return; }
  if (kind === 'guide') guideClosed();
  const dlg = $(`#${kind}`);
  if (dlg?.open) { dlg.dataset.quiet = '1'; dlg.close(); }
}

function showSheet(id) {
  const dlg = $(`#${id}`);
  if (!dlg.open) {
    if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
    navOpen(id);
  }
  dlg.scrollTop = 0;
}

function sheetHead(id, title) {
  return `<div class="sheet-head"><h2 class="serif" id="${id}">${title}</h2>
    <button type="button" class="icon-btn" data-close="${id.replace('-title', '')}" aria-label="Close">${icon('close')}</button></div>`;
}

// ---------------------------------------------------------------- favorites (saved on this device only)
function loadFavs() {
  try {
    const ids = JSON.parse(localStorage.getItem(FAVS_KEY) || '[]');
    if (Array.isArray(ids)) state.favs = ids.filter(id => typeof id === 'string');
  } catch { /* ignore */ }
}

const isFav = id => state.favs.includes(id);

function toggleFav(id) {
  const focused = document.activeElement?.closest?.('[data-fav]');
  state.favs = isFav(id) ? state.favs.filter(f => f !== id) : [...state.favs, id];
  try { localStorage.setItem(FAVS_KEY, JSON.stringify(state.favs)); } catch { /* ignore */ }
  if (state.tab === 'mountains') { renderFavBar(); renderList(); }
  $$(`.fav-toggle[data-fav="${CSS.escape(id)}"]`).forEach(b => { b.outerHTML = favToggleHTML(id); });
  // Re-rendering replaced the button that was pressed; keep keyboard focus on its replacement.
  if (focused) {
    const where = focused.classList.contains('fav-toggle') ? `#${focused.closest('#pane-detail, #guide-pane, dialog')?.id || 'detail'} .fav-toggle` : '#list-pane .fav-btn';
    $(`${where}[data-fav="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
  }
}

function favBtnHTML(r) {
  const on = isFav(r.id);
  return `<button type="button" class="fav-btn" data-fav="${esc(r.id)}" aria-pressed="${on}"
    aria-label="${on ? 'Remove' : 'Add'} ${esc(r.name)} ${on ? 'from' : 'to'} favorites" title="${on ? 'Remove from favorites' : 'Add to favorites'}">${icon(on ? 'starFill' : 'star')}</button>`;
}

// ---------------------------------------------------------------- linked mountains: the ones sharing a season pass
// The chain button, for mountains that share a pass with another one here.
function linkBtnHTML(r, cls = 'link-btn') {
  const n = PS.linkedTo(state.passes, r.id).size;
  if (!n) return '';
  const on = state.link === r.id;
  // In the list it switches the links on and off. In a mountain's details it always opens them in the list.
  const label = on && cls === 'link-btn' ? 'Close shared passes' : 'Show mountains sharing a season pass';
  const pressed = cls === 'link-btn' ? ` aria-pressed="${on}"` : '';
  return `<button type="button" class="${cls}" data-link="${esc(r.id)}"${pressed} title="${label} · ${n} other mountain${n === 1 ? '' : 's'}"
    aria-label="${label} · ${esc(r.name)}">${icon('chain')}${cls === 'link-btn' ? (on ? 'Close' : 'Passes') : ''}</button>`;
}

let beforeLinks = null; // where the page and the map were, to go back to afterwards
const listScroller = () => (isDesktop() ? $('#list-pane') : document.scrollingElement);

function pressLink(id, inList) {
  if (inList && state.link === id) { navClose('link'); return; }
  if (!state.link) {
    const map = mapUI.map;
    beforeLinks = { top: inList ? listScroller().scrollTop : 0, view: map && { center: map.getCenter(), zoom: map.getZoom(), key: mapUI.fittedFor } };
  }
  state.link = id;
  // Open details or guides would cover the list and map. Close them and let the links take over their history entry.
  const depth = navStack.length;
  const overlays = navStack.filter(k => k !== 'link');
  if (!depth) navOpen('link');
  else {
    navStack.splice(0, depth, 'link');
    if (depth > 1) { navStack.push('spare'); history.go(1 - depth); } // one popstate, which drops the spare
  }
  overlays.forEach(hideOverlay);
  if (state.tab === 'mountains') renderMountains(); else showTab('mountains');
  $('#list-pane').scrollTop = 0;
  if (!isDesktop()) $('#map-toggle').scrollIntoView();
  $('#link-title')?.focus({ preventScroll: true });
}

function hideLinks() {
  const id = state.link;
  const back = beforeLinks;
  state.link = '';
  beforeLinks = null;
  if (mapUI.map && back?.view) {
    mapUI.map.setView(back.view.center, back.view.zoom, { animate: false });
    mapUI.fittedFor = back.view.key;
  }
  if (state.tab !== 'mountains') return;
  renderMountains();
  if (back) listScroller().scrollTop = back.top;
  $(`#list-pane .link-btn[data-link="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
}

function linkPanelHTML(r, links) {
  const n = links.size;
  return `<div class="link-head"><h1 class="serif" id="link-title" tabindex="-1">${icon('chain')}<span>Passes at ${esc(shortName(r.name))}</span></h1>
      <button type="button" class="icon-btn" data-close="link" aria-label="Stop showing linked mountains">${icon('close')}</button></div>
    <div class="link-info">
      <p class="sub">${n} other mountain${n === 1 ? ' shares' : 's share'} at least one pass. Check each pass for restrictions.</p></p>
      <ul>${PS.passesFor(state.passes, r.id).map(p => `<li><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.name)} ↗</a> ${esc(p.about)}</li>`).join('')}</ul>
    </div>`;
}

// The passes a linked mountain shares with the chosen one, and what differs there.
function linkTagsHTML(passes, id) {
  return `<span class="link-tags">${passes.map(p => `<span class="link-tag">${esc(p.short)}</span>`).join('')}</span>${
    PS.passNotes(passes, id).map(n => `<span class="link-note">${esc(n)}</span>`).join('')}`;
}

// The trail map: the mountain's own page, or an archive copy whose age is noted under the buttons. Where the mountain
// also offers a PDF, the button opens a menu of the two. (Several resorts don't let other sites show their map inside
// a page, so both open in a new tab.)
function mapButton(r) {
  const { map, mapPdf: pdf } = r.links;
  if (!map) return '';
  if (!pdf) return `<a class="btn" href="${esc(map)}" target="_blank" rel="noopener">${icon('map')}Trail map</a>`;
  const open = state.mapOpen === r.id;
  const choice = (href, ic, name, about) => `<a href="${esc(href)}" target="_blank" rel="noopener">${icon(ic)}<span><b>${name}</b><span class="note">${esc(about)}</span></span></a>`;
  // The PDF's season, if marked, and its size, since some are big for a phone.
  return `<button type="button" class="btn map-toggle" data-map="${esc(r.id)}" aria-expanded="${open}">${icon('map')}Trail map${icon('chev', 'chev')}</button>
    <div class="map-menu" ${open ? '' : 'hidden'}>
      ${choice(pdf.url, 'file', 'PDF map', [pdf.year, `${pdf.mb} MB`].filter(Boolean).join(' · '))}
      ${choice(map, 'globe', 'Map page', new URL(map).hostname.replace(/^www\./, ''))}
    </div>`;
}

function mapNote(r) {
  const text = r.links.map ? r.links.mapNote : 'No trail map found online';
  return text ? `<p class="note map-note">${esc(text)}</p>` : '';
}

function toggleMapMenu(btn) {
  const open = btn.getAttribute('aria-expanded') !== 'true';
  btn.setAttribute('aria-expanded', open);
  btn.nextElementSibling.hidden = !open;
  state.mapOpen = open ? btn.dataset.map : ''; // stays open if the details redraw
}

function favToggleHTML(id) {
  const on = isFav(id);
  return `<button type="button" class="fav-toggle" data-fav="${esc(id)}" aria-pressed="${on}">${icon(on ? 'starFill' : 'star')}${on ? 'Favorite' : 'Add to favorites'}</button>`;
}

// The bar of shortcuts at the top of the Mountains view: each favorite's name (opens its details)
// and links straight to its mountain report, tickets and website.
function renderFavBar() {
  const el = $('#favbar');
  const favs = state.favs.map(byId).filter(Boolean);
  const wasHidden = el.hidden;
  el.hidden = !favs.length;
  const link = (href, ic, text, r) => `<a class="fav-link" href="${esc(href)}" target="_blank" rel="noopener" aria-label="${esc(r.name)} ${text.toLowerCase()} (opens the resort's site)">${icon(ic)}${text}</a>`;
  el.innerHTML = favs.length ? `<span class="favbar-label">${icon('starFill')}<span class="favbar-text">Favorites</span></span>
    ${favs.map(r => `<div class="fav-card">
      <button type="button" class="fav-name" data-r="${esc(r.id)}" data-d="${state.date}">${esc(shortName(r.name))}</button>
      ${link(r.links.report, 'report', 'Report', r)}${link(r.links.tickets, 'ticket', 'Tickets', r)}${link(r.links.site, 'globe', 'Website', r)}
    </div>`).join('')}` : '';
  // On a computer the bar takes room from the map, so let the map re-measure itself.
  if (wasHidden !== el.hidden && mapUI.map) setTimeout(() => mapUI.map.invalidateSize(), 0);
}

// ---------------------------------------------------------------- Mountains: list
function renderMountains() {
  renderFavBar();
  renderList();
  if (state.paneId && isDesktop()) renderPane();
  renderMap();
}

function renderList() {
  const el = $('#list-pane');
  const date = state.date;
  const ranked = rankFor(date);
  const pos = new Map(ranked.map((c, idx) => [c.resort.id, idx]));
  const rows = state.resorts.map(r => ({ r, i: info(r, date), inR: inRange(r) }));

  const driveMin = x => driveOf(x.r)?.minutes ?? 1e9;
  const sorters = {
    best: (a, b) => (pos.get(a.r.id) ?? 1e6) - (pos.get(b.r.id) ?? 1e6) || driveMin(a) - driveMin(b),
    drive: (a, b) => driveMin(a) - driveMin(b),
    price: (a, b) => (a.i.shown.opt?.price ?? 1e6) - (b.i.shown.opt?.price ?? 1e6) || driveMin(a) - driveMin(b),
    trails: (a, b) => (S.trailRatio(state.cond[b.r.id]) ?? -1) - (S.trailRatio(state.cond[a.r.id]) ?? -1),
    name: (a, b) => a.r.name.localeCompare(b.r.name),
  };
  rows.sort(sorters[state.sort] || sorters.best);
  const openCount = rows.filter(x => x.inR && x.i.day.status === 'open').length;
  // With a mountain's links showing, it and its linked mountains go first, whatever their range or season.
  const chosen = state.link && byId(state.link);
  const links = chosen ? PS.linkedTo(state.passes, chosen.id) : new Map();
  const linked = [...rows.filter(x => x.r === chosen), ...rows.filter(x => links.has(x.r.id))];
  // Favorites are pinned in their own section, whatever their range or season, and left out of the rest.
  const favs = chosen ? [] : rows.filter(x => isFav(x.r.id));
  const rest = rows.filter(x => !favs.includes(x) && !linked.includes(x));
  const main = rest.filter(x => x.inR && !NOT_IN_SEASON.has(x.i.day.status));
  const idle = rest.filter(x => x.inR && NOT_IN_SEASON.has(x.i.day.status));
  const over = idle.filter(x => x.i.day.status === 'after-season');
  const byOpening = (a, b) => (a.i.day.opening || '9').localeCompare(b.i.day.opening || '9'); // keeps the chosen sort within a day
  const soon = idle.filter(x => x.i.day.soon).sort(byOpening);
  const notYet = idle.filter(x => !x.i.day.soon && x.i.day.status !== 'after-season').sort(byOpening);
  const outside = rest.filter(x => !x.inR);
  const favsCoverRange = favs.some(x => x.inR && !NOT_IN_SEASON.has(x.i.day.status));
  const list = (xs, cls = '') => `<ul class="mlist ${cls}">${xs.map(x => rowHTML(x.r, x.i, date, cls === 'far' || !x.inR)).join('')}</ul>`;
  const fold = (key, title, xs, note = '') => (xs.length ? `<details class="fold" data-fold="${key}" ${state.folds[key] ? 'open' : ''}>
      <summary>${title} <span class="n">${xs.length}</span></summary>${note ? `<p class="fold-note">${note}</p>` : ''}${list(xs)}</details>` : '');

  const head = () => `<div class="list-head">
      <div class="list-title">
        <h1 class="serif">${openCount} open ${date === state.today ? 'today' : esc(S.formatDay(date))}</h1>
        <div class="tools">
          <label class="tool">${icon('sort')}<span class="sr-only">Sort by</span>
            <select id="sort-select">
              ${[['best', 'Best value'], ['drive', 'Drive time'], ['price', 'Price'], ['trails', '% trails open'], ['name', 'Name']]
                .map(([v, t]) => `<option value="${v}" ${state.sort === v ? 'selected' : ''}>${t}</option>`).join('')}
            </select>
          </label>
          <button type="button" class="tool" data-open="options">${icon('sliders')}Options</button>
        </div>
      </div>
      <p class="sub">${whereText()}${state.drivesLive ? '' : ' · estimated drives'}</p>
      ${priceSegHTML()}
    </div>`;
  const linkedList = () => `${linkPanelHTML(chosen, links)}
    <ul class="mlist linked">${linked.map(x => rowHTML(x.r, x.i, date, false, linkTagsHTML(links.get(x.r.id) || PS.passesFor(state.passes, x.r.id), x.r.id))).join('')}</ul>
    <h2 class="sec-head">Not linked</h2>`;

  el.innerHTML = `${chosen ? linkedList() : head()}<div class="${chosen ? 'unlinked' : ''}">
    ${favs.length ? `<h2 class="sec-head">${icon('starFill')}Favorites</h2>${list(favs)}${main.length ? '<h2 class="sec-head">Other mountains</h2>' : ''}` : ''}
    ${main.length ? list(main) : favsCoverRange || chosen ? '' : idle.length ? '<p class="empty">No mountain in your range has started its season yet.</p>' : emptyRange()}
    ${fold('soon', 'Opening soon', soon, `Planned to open by ${S.formatShort(S.addDays(state.pulled, S.SOON_DAYS))}, within ${S.SOON_DAYS} days of our last update (${S.formatShort(state.pulled)})`)}
    ${fold('notYet', 'Not open yet', notYet)}
    ${fold('over', 'Closed for the season', over)}
    ${outside.length ? `<details class="fold" data-fold="outside" ${state.folds.outside ? 'open' : ''}>
      <summary>Outside your drive range <span class="n">${outside.length}</span></summary>${list(outside, 'far')}</details>` : ''}
    </div>
    <p class="list-foot">${state.prices === 'beginner'
      ? 'Budget prices are beginner-only tickets: a carpet, rope tow or learning area, not the whole mountain. A mountain without one shows its full-day price in gray.'
      : 'Prices are full-day adult lift tickets.'} <b>$94+</b> is the lowest online price if you buy early; <b>Varies</b> means the resort prices that date but doesn't publish it.</p>`;
}

function rowHTML(r, i, date, far = false, extra = '') {
  const price = shortPrice(i);
  const drive = driveFull(r);
  return `<li><button type="button" class="mrow${state.paneId === r.id ? ' selected' : ''}${far ? ' far' : ''}" data-r="${esc(r.id)}" data-d="${date}">
    <span class="thumb">${postcard(r.id)}</span>
    <span class="mrow-main">
      <span class="mrow-name">${esc(r.name)}</span>
      <span class="mrow-town">${esc(r.town)}</span>
      ${drive ? `<span class="mrow-line">${icon('car')}${drive}</span>` : ''}
      <span class="mrow-status">${statusChip(r, i.day, date)}</span>${extra}
    </span>
    <span class="mrow-side">${price ? `<span class="mrow-price${noBeginnerPrice(i) ? ' alt' : ''}">${price}</span>${priceKindHTML(i, 'mrow-plabel')}` : '<span class="mrow-price none">—</span>'}</span>
    ${icon('chev', 'chev')}
  </button>${favBtnHTML(r)}${linkBtnHTML(r)}</li>`;
}

function markSelectedRow() {
  $$('#list-pane .mrow').forEach(b => b.classList.toggle('selected', b.dataset.r === state.paneId));
}

// ---------------------------------------------------------------- details (desktop pane or full-screen sheet)
function openDetail(id, date = state.date) {
  const r = byId(id);
  if (!r) return;
  state.mapOpen = '';
  if (state.tab === 'mountains' && isDesktop()) {
    const wasOpen = !!state.paneId;
    state.paneId = id;
    renderPane();
    $('#pane-detail').scrollTop = 0;
    if (!wasOpen) navOpen('pane');
    markSelectedRow();
    return;
  }
  $('#detail-body').innerHTML = detailHTML(r, date, 'detail');
  loadWeather(r);
  showSheet('detail');
}

function renderPane() {
  const r = byId(state.paneId);
  if (!r) return;
  const el = $('#pane-detail');
  el.innerHTML = detailHTML(r, state.date, 'pane');
  el.hidden = false;
  loadWeather(r);
}

function hidePane() {
  state.paneId = null;
  $('#pane-detail').hidden = true;
  markSelectedRow();
  if (mapUI.map) setTimeout(() => mapUI.map.invalidateSize(), 0);
}

function detailHTML(r, date, kind) {
  const i = info(r, date);
  const day = i.day;
  const c = state.cond[r.id];
  const ranked = rankFor(date);
  const idx = ranked.findIndex(x => x.resort.id === r.id);
  const next = day.status !== 'open' ? nextOpen(r, date) : null;
  const ups = upcomingDeals(r, date);
  const t = r.tickets;
  const rw = reportWhen(c);
  const ratio = S.trailRatio(c);
  const walk = t.walkUp?.price != null ? `Walk-up <b>${priceRange(t.walkUp)}</b>` : 'Walk-up <b>n/a</b>';
  const online = t.online?.price == null ? 'Online <b>n/a</b>'
    : t.kind === 'dynamic' ? `Online from <b>${S.fmtPrice(S.onlineFrom(r, state.today))}</b>` : `Online <b>${priceRange(t.online)}</b>`;
  // Standing offers (locals' prices, residents' days) are listed here with the day's deals.
  // On a closed day, leave out the ones for skiing that day of the week.
  const shownDeals = S.dealsFor(r, date, day, { includeInfo: true }).filter(d => day.status === 'open' || !d.days);
  const notices = S.noticesFor(r, date);
  const usual = NOT_OPEN_YET.has(day.status) ? S.usualHours(r) : null;
  const late = S.lateDay(day);
  const base = c && (c.baseMin || c.baseMax) ? (c.baseMin && c.baseMax && c.baseMin !== c.baseMax ? `${c.baseMin}–${c.baseMax}"` : `${c.baseMax || c.baseMin}"`) : '—';
  const sessions = day.sessions.map(s => `<li><span class="t">${esc(s.name)}</span> ${S.fmtSpan(s.start, s.end)}
      ${s.price != null ? ` · <b>${s.priceFrom ? 'from ' : ''}${s.est ? '~' : ''}${S.fmtPrice(s.price)}</b>` : s.priceVaries ? ' · <b>price varies</b>' : ''}
      ${s.tentative ? ' <span class="chip est">confirm</span>' : ''}${s.priceNote ? `<div class="note">${esc(s.priceNote)}</div>` : ''}</li>`).join('');
  const whenTag = dayTag(date);
  // The session list already shows a lone ticket's price; add the full-day line when a deal, a second session or "Varies" changes the answer.
  const showFullDay = day.status === 'open' && (day.sessions.length > 1 || (i.fullDay && i.fullDay.kind !== 'ticket') || (!i.fullDay && i.varies) || cheaperPartial(i));
  const back = kind === 'pane' || state.tab === 'mountains' ? 'All mountains' : state.tab === 'planner' ? 'Planner' : 'Back';
  const fullPrice = day.status !== 'open' ? '—' : i.fullDay ? priceText(i.fullDay) : i.varies ? 'Varies' : 'Not posted';

  return `
    <div class="banner">${postcard(r.id, { wide: true })}
      <button type="button" class="back-btn" data-close="${kind}">${icon('back')}${back}</button>${linkBtnHTML(r, 'link-open')}${favToggleHTML(r.id)}</div>
    <div class="article">
      <h1 class="serif" id="${kind}-title">${esc(r.name)}</h1>
      <p class="sub">${whenTag ? `${whenTag}, ` : ''}${S.formatDay(date)} · ${esc(r.town)}</p>
      <div class="d-status">${statusChip(r, day, date)}${idx >= 0 ? `<span class="note">#${idx + 1} of ${ranked.length} open in your range${whenTag === 'Today' ? ' today' : ' that day'}</span>` : ''}</div>

      <div class="metrics">
        <div class="metric">${icon('car')}<span class="k">Drive</span><b>${driveFull(r) || '—'}</b></div>
        <div class="metric">${icon('clock')}<span class="k">Hours</span><b>${day.status === 'open' ? esc(S.hoursText(day)) : esc(day.label || 'Closed')}</b></div>
        <div class="metric">${icon('ticket')}<span class="k">${i.shown.kind === 'beginner' ? 'Beginner' : late ? late.kind : 'Full-day'} ticket</span><b>${i.shown.kind === 'beginner' ? priceText(i.shown.opt) : fullPrice}</b></div>
      </div>

      ${notices.map(n => `<p class="warnline notice">${esc(n.text)}${n.url ? ` <a href="${esc(n.url)}" target="_blank" rel="noopener">Source ↗</a>` : ''}</p>`).join('')}
      <div class="report">
        <a href="${esc(r.links.report)}" target="_blank" rel="noopener">Mountain report</a>
        <span class="${rw?.stale ? 'stale' : ''}"> · ${rw ? `Conditions below dated ${esc(rw.text)}` : 'No conditions feed for this hill'}</span>
        ${c?.surface || c?.snowComments ? `<div class="note">${[c.surface, c.snowComments].filter(Boolean).map(esc).join(' · ')}</div>` : ''}
      </div>

      <div class="actions">
        <a class="btn" href="${esc(r.links.tickets)}" target="_blank" rel="noopener">${icon('ticket')}Tickets</a>
        <a class="btn" href="${esc(r.links.hours || r.links.site)}" target="_blank" rel="noopener">${icon('clock')}Hours</a>
        ${mapButton(r)}
        ${state.origin ? `<a class="btn" href="${esc(directionsUrl(state.origin, r))}" target="_blank" rel="noopener">${icon('car')}Directions</a>` : ''}
        ${state.reviews?.[r.id] && state.tab !== 'reviews' && !$('#guide')?.open ? `<button type="button" class="btn" data-g="${esc(r.id)}">${icon('chat')}Review guide</button>` : ''}
      </div>
      ${mapNote(r)}

      <section class="card">
        <h2>Hours &amp; tickets · ${S.formatDay(date)}</h2>
        ${day.status === 'open'
          ? `<ul class="sessions">${sessions}</ul>${day.label ? `<p class="note">${esc(day.label)}</p>` : ''}`
          : `<p>${esc(day.label || 'Closed')}${S.openingText(day) ? `: ${esc(S.openingText(day))}` : next ? ` <span class="note">· next open day ${S.formatDay(next)}</span>` : ''}</p>
             ${day.note && day.note !== c?.operatingStatus ? `<p class="note">${esc(day.note)}</p>` : ''}
             ${usual ? `<p class="note"><b>${usual.last ? 'Last posted hours' : 'Usual hours'}:</b> ${esc(usual.text)}</p>` : ''}`}
        <dl class="facts">
          ${showFullDay ? `<dt>${late ? late.kind : 'Full day'}</dt><dd>${fullDayHTML(i)}</dd>` : ''}
          <dt>Adult ticket</dt>
          <dd>${walk} · ${online}
            <details class="more"><summary>Ticket details · checked ${S.formatShort(r.lastChecked)}</summary>
              <div class="note">${[t.walkUp?.label, t.online?.label, t.other].filter(Boolean).map(x => esc(x.replace(/\.$/, ''))).join('. ')}.
              <a href="${esc(t.source)}" target="_blank" rel="noopener">Source ↗</a>${r.datePrices ? ` · <a href="${esc(r.datePrices.source)}" target="_blank" rel="noopener">Prices by date ↗</a>` : ''}</div></details></dd>
          ${beginnerHTML(r, i)}
        </dl>
        ${c?.operatingStatus && day.status !== 'open' ? `<p class="warnline">Snow report feed says: ${esc(c.operatingStatus)}</p>` : ''}
        ${r.hoursTentative ? `<p class="warnline">${esc(r.hoursTentative)}</p>` : ''}
      </section>

      ${shownDeals.length || ups.length ? `<section class="card">
        <h2>Deals</h2>
        ${shownDeals.length ? `<ul class="deal-list">${shownDeals.map(d => dealItem(d)).join('')}</ul>` : ''}
        ${ups.length ? `<p class="upcoming">Coming up: ${ups.map(u => `<b>${esc(u.deal.title)}</b> ${S.formatDay(u.date)}`).join(' · ')}</p>` : ''}
      </section>` : ''}

      <section class="card">
        <h2>Conditions now</h2>
        <div class="stats">
          <div class="stat"><span class="k">Trails open</span>
            <span class="v">${c?.trailsTotal ? `${c.trailsOpen ?? 0}<small> / ${c.trailsTotal}</small>` : '—'}</span>
            ${ratio != null ? `<div class="bar" title="${Math.round(ratio * 100)}% of trails open"><span style="width:${Math.round(ratio * 100)}%"></span></div>` : ''}
          </div>
          <div class="stat"><span class="k">Lifts</span><span class="v">${c?.liftsTotal ? `${c.liftsOpen ?? 0}<small> / ${c.liftsTotal}</small>` : '—'}</span></div>
          <div class="stat"><span class="k">Base</span><span class="v">${base}</span></div>
        </div>
        ${c ? '<p class="note">From the SnoCountry feed. The mountain report above can be newer.</p>' : ''}
      </section>

      <section class="card">
        <h2>Weather at the base</h2>
        <div class="wx" data-wx="${esc(r.id)}">${weatherHTML(r)}</div>
      </section>
    </div>`;
}

// ---------------------------------------------------------------- weather
function loadWeather(r) {
  const w = state.weather[r.id];
  if (w && (w.status === 'ok' || w.status === 'loading')) return;
  state.weather[r.id] = { status: 'loading' };
  fetchWeather(r)
    .then(summary => { state.weather[r.id] = { status: 'ok', summary }; })
    .catch(err => { state.weather[r.id] = { status: 'error', error: String(err) }; })
    .finally(() => { $$(`[data-wx="${r.id}"]`).forEach(el => { el.innerHTML = weatherHTML(r); }); });
}

function weatherHTML(r) {
  const w = state.weather[r.id];
  const nwsLink = `https://forecast.weather.gov/MapClick.php?lat=${r.lat}&lon=${r.lon}`;
  if (!w || w.status === 'loading') return '<span class="note">Loading weather…</span>';
  if (w.status === 'error') return `<span class="err">Weather is unavailable right now. <a href="${nwsLink}" target="_blank" rel="noopener">NWS forecast ↗</a></span>`;
  const s = w.summary;
  const days = s.daily.map(d => `<span><b>${d.date === s.today ? 'Today' : S.dowShort(d.date)}</b>H ${d.hi ?? '–'}° · L ${d.lo ?? '–'}°</span>`).join('');
  const now = Date.now();
  const events = s.events.filter(e => e.end > now).slice(0, 3).map(ev => {
    const de = describeEvent(ev, s.today, now);
    const cls = ev.kind === 'snow' || ev.kind === 'mix' ? 'snow' : ev.kind === 'freezing rain' ? 'fz' : 'rain';
    const glyph = ev.kind === 'snow' ? '❄️' : ev.kind === 'mix' ? '🌨️' : ev.kind === 'freezing rain' ? '🧊' : '🌧️';
    return `<li class="${cls}">${glyph} ${esc(de.text)} · ${esc(de.amount)}<span class="note">${esc(de.chance)}</span></li>`;
  });
  return `
    <div class="wx-top">
      <div class="wx-now"><span class="t">${s.nowF ?? '–'}°</span><span class="note">now</span></div>
      <div class="wx-days">${days}</div>
    </div>
    <ul class="wx-events">${events.length ? events.join('') : '<li class="rain">No rain or snow in the forecast for the next 5 days</li>'}</ul>
    <div class="wx-foot">National Weather Service forecast for the base area${s.elevationFt ? ` (forecast elevation ~${s.elevationFt.toLocaleString()} ft)` : ''} · <a href="${nwsLink}" target="_blank" rel="noopener">full forecast ↗</a></div>`;
}

// ---------------------------------------------------------------- Mountains: map
const mapUI = { map: null, layer: null, fittedFor: '', labeled: [] };
let leafletLoading = null;

function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (!leafletLoading) {
    leafletLoading = new Promise((resolve, reject) => {
      const css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = 'assets/vendor/leaflet/leaflet.css';
      document.head.append(css);
      const js = document.createElement('script');
      js.src = 'assets/vendor/leaflet/leaflet.js';
      js.onload = () => resolve(window.L);
      js.onerror = () => { leafletLoading = null; js.remove(); reject(new Error('the map library did not load')); };
      document.head.append(js);
    });
  }
  return leafletLoading;
}

function renderMap() {
  $('#map-legend').innerHTML = `<span><span class="sw open"></span>Open<span class="long"> · ${state.prices === 'beginner' ? 'beginner price (gray: full day)' : 'full-day price'}</span></span><span><span class="sw top"></span>Best pick</span>
    <span><span class="sw closed"></span>Closed<span class="long"> that day</span></span><span><span class="sw soon"></span>Opening soon</span><span><span class="sw notyet"></span>Not open yet</span>${state.link ? '<span><span class="sw linked"></span>Linked</span>' : ''}`;
  updateSetStart();
  loadLeaflet().then(drawMap).catch(err => {
    if (!mapUI.map) $('#map').innerHTML = `<p class="empty">The map couldn't load (${esc(err.message)}). Check your connection and reload.</p>`;
  });
}

function updateSetStart() {
  const b = $('#set-start');
  b.classList.toggle('active', state.picking);
  $('span', b).textContent = state.picking ? 'Tap the map to set your start' : 'Set start on map';
  $('#map').classList.toggle('picking', state.picking);
}

function drawMap(L) {
  if (state.tab !== 'mountains') return;
  const date = state.date;
  if (!mapUI.map) {
    $('#map').innerHTML = '';
    const map = L.map('map', { zoomSnap: 0.5, zoomControl: false });
    L.control.zoom({ position: 'topright' }).addTo(map);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
    }).addTo(map);
    mapUI.layer = L.layerGroup().addTo(map);
    // Popups stop clicks from reaching the page, so wire their buttons when each one opens.
    map.on('popupopen', e => {
      const btn = e.popup.getElement()?.querySelector('[data-detail]');
      if (btn) btn.addEventListener('click', () => { map.closePopup(); openDetail(btn.dataset.detail, state.date); });
    });
    map.on('click', e => { if (state.picking) pickStart(e.latlng); });
    map.on('zoomend resize', declutterLabels);
    mapUI.map = map;
  }
  const map = mapUI.map;
  map.invalidateSize();
  mapUI.layer.clearLayers();

  const ranked = rankFor(date);
  const topId = ranked[0]?.resort.id;
  const pos = new Map(ranked.map((c, idx) => [c.resort.id, idx]));
  const items = state.resorts.map(r => ({ r, i: info(r, date), inR: inRange(r) }));
  const kindOf = x => (x.i.day.status === 'open' ? (x.r.id === topId ? 'top' : 'open') : x.i.day.soon ? 'soon' : NOT_OPEN_YET.has(x.i.day.status) ? 'notyet' : 'closed');
  // Most important first: ranked picks in range, other open ones by price, opening soon, closed, not open yet, then out of range.
  const links = state.link ? PS.linkedTo(state.passes, state.link) : null;
  const linkRank = x => (x.r.id === state.link ? -20000 : links?.has(x.r.id) ? -10000 : 0); // the chosen mountain and its linked ones first
  const priority = x => linkRank(x) + (x.inR ? 0 : 5000) + (pos.has(x.r.id) ? pos.get(x.r.id) : kindOf(x) === 'open' ? 1000 + (x.i.shown.opt?.price ?? 999) : { soon: 2000, closed: 3000 }[kindOf(x)] ?? 4000);
  items.sort((a, b) => priority(a) - priority(b) || a.r.name.localeCompare(b.r.name));
  // A strict stacking order (Leaflet otherwise stacks by latitude), so a more important pin's label is never under another dot.
  const zFor = k => (items.length - k) * 2000;

  const o = state.origin;
  const labeled = [];
  if (o) {
    const radius = rangeRadiusMiles(o, state.resorts, state.drives, state.unit, state.max);
    if (radius) L.circle([o.lat, o.lon], { radius: radius * METERS_PER_MILE, className: 'range-ring', interactive: false }).addTo(mapUI.layer);
    const m = L.marker([o.lat, o.lon], {
      icon: L.divIcon({ className: 'start-pin', html: `<span class="start-dot"></span><span class="start-label">${esc(placeName(o.label) || 'Start')}</span>`, iconSize: [0, 0] }),
      title: `Start: ${o.label || ''}`, zIndexOffset: (items.length + 1) * 2000, keyboard: false,
    }).addTo(mapUI.layer);
    labeled.push({ m, sel: '.start-label', p: 0.5, sides: ['', 'right'] }); // after the best pick's label
  }

  items.forEach((x, k) => {
    const { r, i, inR } = x;
    const kind = kindOf(x);
    const price = shortPrice(i);
    const linkClass = !links ? '' : linkRank(x) ? ` linked${r.id === state.link ? ' chosen' : ''}` : ' unlinked';
    const label = `${kind === 'top' ? '★ ' : ''}${esc(shortName(r.name))}${price ? ` · <b${noBeginnerPrice(i) ? ' class="alt"' : ''}>${price}</b>` : ''}`;
    const m = L.marker([r.lat, r.lon], {
      icon: L.divIcon({ className: `mpin ${kind}${inR ? '' : ' far'}${linkClass}`, html: `<span class="mpin-dot">${icon('mountain')}</span><span class="mlabel">${label}</span>`, iconSize: [0, 0] }),
      title: r.name, riseOnHover: true, zIndexOffset: zFor(k),
    }).addTo(mapUI.layer).bindPopup(() => popupHTML(r, date), { maxWidth: 260, autoPanPadding: [24, 24], offset: [0, -10] });
    labeled.push({ m, sel: '.mlabel', p: k, sides: ['', 'left'] });
  });
  mapUI.labeled = labeled.sort((a, b) => a.p - b.p);

  const fitKey = links ? `linked to ${state.link}` : `${o?.lat},${o?.lon}|${state.max}|${state.unit}`;
  if (mapUI.fittedFor !== fitKey) {
    // Frame the open mountains in range and the start; fall back to everything in range, then everything.
    const ll = xs => xs.map(x => [x.r.lat, x.r.lon]);
    let pts = ll(items.filter(x => x.inR && x.i.day.status === 'open'));
    if (pts.length < 2) pts = ll(items.filter(x => x.inR));
    if (pts.length < 2) pts = ll(items);
    if (o) pts.push([o.lat, o.lon]);
    if (links) pts = ll(items.filter(linkRank)); // just the linked mountains
    // Extra room on the right for the name labels, which sit to the right of each pin, and at the bottom for the legend.
    const narrow = map.getSize().x < 600;
    // Linked mountains also stay clear of the legend. That move isn't animated: Leaflet ignores a new view while one is still zooming.
    const pad = links ? { paddingBottomRight: [110, $('#map-legend').offsetHeight + 44], animate: false } : { paddingBottomRight: narrow ? [56, 40] : [110, 40] };
    map.fitBounds(pts, { paddingTopLeft: [24, 56], maxZoom: 10, ...pad });
    mapUI.fittedFor = fitKey;
  }
  declutterLabels();
}

// Labels go on in priority order: the best pick, the start, then the other picks. Each one tries its usual side
// of the pin, then the other side; it must fit inside the map and clear the labels already placed and the dots
// of more important mountains, or it is hidden. (The start dot is drawn above everything.)
function declutterLabels() {
  const frame = $('#map').getBoundingClientRect();
  const items = mapUI.labeled.map(x => {
    const root = x.m.getElement();
    return { el: root?.querySelector(x.sel), dot: root?.querySelector('.mpin-dot'), p: x.p, sides: x.sides };
  }).filter(x => x.el);
  items.forEach(x => x.el.classList.remove('hide', 'left', 'right'));
  const dots = items.filter(x => x.dot).map(x => ({ r: x.dot.getBoundingClientRect(), p: x.p }));
  const start = state.link && $('#map .start-dot'); // it would hide part of a linked mountain's name
  if (start) dots.push({ r: start.getBoundingClientRect(), p: -1 });
  const overlap = (a, b) => a.left < b.right + 2 && a.right > b.left - 2 && a.top < b.bottom + 2 && a.bottom > b.top - 2;
  const inside = b => b.left >= frame.left + 2 && b.right <= frame.right - 2 && b.top >= frame.top + 2 && b.bottom <= frame.bottom - 2;
  const placed = [];
  for (const x of items) {
    let ok = false;
    for (const side of x.sides) {
      x.el.classList.remove('left', 'right');
      if (side) x.el.classList.add(side);
      const b = x.el.getBoundingClientRect();
      if (inside(b) && !placed.some(p => overlap(b, p)) && !dots.some(d => d.p < x.p && overlap(b, d.r))) {
        placed.push(b);
        ok = true;
        break;
      }
    }
    if (!ok) { x.el.classList.remove('left', 'right'); x.el.classList.add('hide'); }
  }
}

function popupHTML(r, date) {
  const i = info(r, date);
  const price = shortPrice(i);
  const drive = driveFull(r);
  return `<div class="pop">
    <b class="pop-name">${esc(r.name)}</b>
    <div>${statusChip(r, i.day, date)}</div>
    <div class="pop-facts">
      ${price ? `<span><b>${price}</b> ${priceKind(i)}${i.shown.why ? ` · ${NO_BEGINNER[i.shown.why]}` : ''}</span>` : ''}
      ${drive ? `<span>${drive}</span>` : ''}
    </div>
    <div class="pop-btns">
      <button type="button" class="btn primary" data-detail="${esc(r.id)}">Details</button>
      ${state.origin ? `<a class="btn" href="${esc(directionsUrl(state.origin, r))}" target="_blank" rel="noopener">Directions</a>` : ''}
    </div>
  </div>`;
}

async function pickStart(latlng) {
  state.picking = false;
  updateSetStart();
  const { lat, lng } = latlng;
  $('#origin-status').textContent = 'Looking up that spot…';
  let label = await reverseGeocode(lat, lng);
  if (label === 'My location') label = 'Map point';
  setOrigin({ lat, lon: lng, label, query: `${lat.toFixed(4)},${lng.toFixed(4)}` });
}

// ---------------------------------------------------------------- Planner
function renderPlanner() {
  const el = $('#tab-planner');
  const weeks = S.calendarWeeks(state.today, PLAN_DAYS);
  let wk = weeks.findIndex(w => w.includes(state.date));
  if (wk < 0) wk = 0;
  const week = weeks[wk];
  const days = week.filter(Boolean);
  const date = state.date;
  const ranked = rankFor(date);
  const tag = dayTag(date);
  const anyInRange = state.resorts.some(inRange);

  el.innerHTML = `<div class="page">
    <div class="page-head">
      <div><h1 class="serif">Planner</h1><p class="sub">Best value for the next ${PLAN_DAYS} days · ${whereText()}</p></div>
      <button type="button" class="tool" data-open="options">${icon('sliders')}Ranking</button>
    </div>
    ${priceSegHTML()}
    <div class="week-nav">
      <button type="button" class="icon-btn" data-week="${wk - 1}" ${wk === 0 ? 'disabled' : ''} aria-label="Previous week">${icon('back')}</button>
      <span class="week-label">${S.formatShort(days[0])} – ${S.formatShort(days.at(-1))}</span>
      <button type="button" class="icon-btn" data-week="${wk + 1}" ${wk >= weeks.length - 1 ? 'disabled' : ''} aria-label="Next week">${icon('chev')}</button>
    </div>
    <div class="week-strip" role="group" aria-label="Days">${week.map(dayCardHTML).join('')}</div>
    <p class="note strip-note">Each day shows its best pick's ${state.prices === 'beginner' ? 'beginner ticket, or its full-day price if it has none' : 'full-day price'}. A dash means nothing in your range is open.</p>
    <h2 class="serif day-title">${S.formatDay(date)}${tag ? ` · ${tag}` : ''} <span>${ranked.length} open</span></h2>
    ${!anyInRange ? emptyRange() : ranked.length
      ? `<ol class="picks">${ranked.slice(0, TOP_N).map((c, k) => pickHTML(c, k, date)).join('')}</ol>
         ${ranked.length > TOP_N ? `<details class="more-btn"><summary>Show ${ranked.length - TOP_N} more</summary>
           <ol class="picks" start="${TOP_N + 1}">${ranked.slice(TOP_N).map((c, k) => pickHTML(c, k + TOP_N, date)).join('')}</ol></details>` : ''}`
      : '<p class="empty">Nothing in your range is scheduled to be open that day.</p>'}
  </div>`;
}

function dayCardHTML(date) {
  if (!date) return '<span class="dcard blank" aria-hidden="true"></span>';
  const top = rankFor(date)[0];
  const price = top ? shortPrice(info(top.resort, date)) || 'Open' : '—';
  const dow = S.dayOfWeek(date);
  return `<button type="button" class="dcard${dow === 0 || dow === 6 ? ' wknd' : ''}" data-day="${date}" aria-pressed="${date === state.date}"
      aria-label="${S.formatDay(date)}: ${top ? `best pick ${esc(top.resort.name)} ${price}` : 'nothing open'}">
    <span class="dow">${S.dowShort(date)}</span><span class="dnum">${Number(date.slice(8))}</span><span class="dp">${price}</span></button>`;
}

function pickHTML(c, k, date) {
  const r = c.resort;
  const i = info(r, date);
  // A session name like "Day" says nothing; name the deal behind the price, and any other deals.
  const what = [...new Set([i.shown.kind === 'beginner' ? i.beginner.label : i.fullDay?.kind === 'deal' ? i.fullDay.label : '', ...i.deals.map(d => d.title)].filter(Boolean))];
  if (i.night) what.push('night skiing');
  if (what.length) what[0] = what[0][0].toUpperCase() + what[0].slice(1);
  const facts = [S.unconfirmed(c.day) ? 'Opening not confirmed' : '', `Hours ${S.hoursText(c.day)}`, driveFull(r), c.ratio != null ? `${Math.round(c.ratio * 100)}% of trails open now` : ''].filter(Boolean);
  return `<li><button type="button" class="pick${k === 0 ? ' top' : ''}" data-r="${esc(r.id)}" data-d="${date}">
    <span class="pick-main">
      <span class="pick-name"><span class="pick-n">${k + 1}</span>${esc(r.name)}${icon('chev')}</span>
      ${what.length ? `<span class="pick-line">${esc(what.join(' · '))}</span>` : ''}
      <span class="pick-line">${esc(facts.join(' · '))}</span>
    </span>
    <span class="pick-side"><span class="pick-price">${shortPrice(i) || '—'}</span>${state.prices === 'beginner' && shortPrice(i) ? priceKindHTML(i, 'pick-plabel') : ''}${k === 0 ? '<span class="badge">Best pick</span>' : ''}</span>
  </button></li>`;
}

// ---------------------------------------------------------------- Reviews
let reviewsLoading = null;

function loadReviews() {
  reviewsLoading ||= fetch('data/reviews.json', { cache: 'no-cache' })
    .then(r => (r.ok ? r.json() : null)).catch(() => null)
    .then(d => { state.reviews = d?.guides || {}; state.reviewsMeta = d; return state.reviews; });
  return reviewsLoading;
}

// Ski-trail symbols for the three levels: green circle, blue square, black diamond.
const LEVEL_SHAPE = {
  beginner: '<circle cx="6" cy="6" r="5"/>',
  intermediate: '<rect x="1.3" y="1.3" width="9.4" height="9.4"/>',
  advanced: '<path d="M6 .3 11.7 6 6 11.7.3 6Z"/>',
};
const levelMark = l => `<i class="lvl-mark ${l}" aria-hidden="true"><svg viewBox="0 0 12 12" fill="currentColor">${LEVEL_SHAPE[l]}</svg></i>`;
const abilityWords = g => RV.LEVELS.map(l => `${RV.LEVEL_NAME[l]}: ${RV.RATING[g.ability[l]].toLowerCase()}`).join(', ');
const pips = (n, cls = 'pips') => `<span class="${cls}" aria-hidden="true">${[1, 2, 3].map(k => `<span${k <= n ? ' class="on"' : ''}></span>`).join('')}</span>`;
const bestForChips = g => g.bestFor.map(l => `<span class="lvl">${levelMark(l)}${RV.LEVEL_NAME[l]}</span>`).join('');

function nearestFirst() {
  const driveMin = r => driveOf(r)?.minutes ?? 1e9;
  return [...state.resorts].sort((a, b) => driveMin(a) - driveMin(b) || a.name.localeCompare(b.name));
}

function renderReviews() {
  const el = $('#tab-reviews');
  if (!state.reviews) {
    el.innerHTML = '<p class="loading">Loading review guides…</p>';
    loadReviews().then(() => { if (state.tab === 'reviews') renderReviews(); });
    return;
  }
  const guides = state.reviews;
  const all = nearestFirst();
  const withGuide = all.filter(r => guides[r.id]);
  const shown = withGuide.filter(r => RV.matchesLevel(guides[r.id], state.level));
  const near = shown.filter(inRange);
  const far = shown.filter(r => !inRange(r));
  const soon = all.filter(r => !guides[r.id]);
  const desktop = isDesktop();
  if (desktop && state.guideId && !guides[state.guideId]) state.guideId = null;
  const list = (rs, isFar = false) => `<ul class="mlist">${rs.map(r => reviewRowHTML(r, guides[r.id], isFar)).join('')}</ul>`;
  const levelName = state.level ? RV.LEVEL_NAME[state.level].toLowerCase() : '';
  const empty = !shown.length
    ? `<p class="empty">No guide says it's best for ${levelName} skiers.${soon.length ? ' More guides are on the way.' : ''}</p>`
    : !near.length ? '<p class="empty">None of these guides is within your drive range. Raise the max drive, or open the list below.</p>' : '';

  el.innerHTML = `<div class="rsplit">
    <section class="list-pane" id="review-list" aria-label="Review guides">
      <div class="list-head">
        <div class="list-title"><h1 class="serif">Review guides</h1></div>
        <p class="sub">${soon.length ? `${withGuide.length} of ${all.length} mountains so far` : `All ${all.length} mountains`} · ${whereText()}</p>
        <div class="chips" role="group" aria-label="Best for">
          <span class="chips-label">Best for</span>
          ${[['', 'All'], ...RV.LEVELS.map(l => [l, RV.LEVEL_NAME[l]])].map(([v, t]) =>
            `<button type="button" class="fchip" data-level="${v}" aria-pressed="${state.level === v}">${v ? levelMark(v) : ''}${t}</button>`).join('')}
        </div>
      </div>
      ${near.length ? list(near) : empty}
      ${far.length ? `<details class="fold" data-fold2="outside" ${state.folds2.outside || !near.length ? 'open' : ''}>
        <summary>Outside your drive range <span class="n">${far.length}</span></summary>${list(far, true)}</details>` : ''}
      ${soon.length ? `<details class="fold" data-fold2="soon" ${state.folds2.soon ? 'open' : ''}>
        <summary>Guides coming soon <span class="n">${soon.length}</span></summary>
        <ul class="mlist">${soon.map(soonRowHTML).join('')}</ul></details>` : ''}
      <p class="list-foot">Guides sum up reviews, trip reports and each resort's own information in our words. Each one lists its sources and the date it was researched.</p>
    </section>
    <section class="guide-pane" id="guide-pane">${desktop ? (state.guideId ? guideHTML(byId(state.guideId), guides[state.guideId], 'gpane') : guideIntroHTML(shown)) : ''}</section>
  </div>`;
}

function reviewRowHTML(r, g, far) {
  const drive = driveFull(r);
  return `<li><button type="button" class="mrow rrow${state.guideId === r.id && isDesktop() ? ' selected' : ''}${far ? ' far' : ''}" data-g="${esc(r.id)}">
    <span class="thumb">${postcard(r.id)}</span>
    <span class="mrow-main">
      <span class="mrow-name">${esc(r.name)}</span>
      <span class="mrow-town">${esc(r.town)}</span>
      ${drive ? `<span class="mrow-line">${icon('car')}${drive}</span>` : ''}
      <span class="bestfor"><span class="sr-only">Best for </span>${bestForChips(g)}${g.short ? '<span class="chip est">Short guide</span>' : ''}${g.status ? `<span class="chip tbd">${esc(g.status.label)}</span>` : ''}</span>
    </span>
    <span class="abmini" role="img" aria-label="${esc(abilityWords(g))}">${RV.LEVELS.map(l => `<span class="abmini-row">${levelMark(l)}${pips(g.ability[l])}</span>`).join('')}</span>
    ${icon('chev', 'chev')}
  </button></li>`;
}

function soonRowHTML(r) {
  const drive = driveFull(r);
  return `<li><div class="mrow soon">
    <span class="thumb">${postcard(r.id)}</span>
    <span class="mrow-main">
      <span class="mrow-name">${esc(r.name)}</span>
      <span class="mrow-town">${esc(r.town)}</span>
      ${drive ? `<span class="mrow-line">${icon('car')}${drive}</span>` : ''}
    </span>
    <span class="soon-tag">Coming soon</span><span></span>
  </div></li>`;
}

// The comparison table's columns, and what each sort order is called.
const COMPARE_COLS = [['name', 'Mountain'], ...RV.LEVELS.map(l => [l, RV.LEVEL_NAME[l]])];
const sortWords = ({ key, dir }) => (key === 'name' ? (dir === 'asc' ? 'A to Z' : 'Z to A') : (dir === 'asc' ? 'lowest first' : 'highest first'));

// The Sort menu above the table. Clicking a column header sets the same sort.
const COMPARE_SORTS = [
  ['distance', 'Distance', null],
  ['ability-desc', 'Ability: high to low', { key: 'ability', dir: 'desc' }],
  ['ability-asc', 'Ability: low to high', { key: 'ability', dir: 'asc' }],
  ['overall', 'Best overall', { key: 'overall', dir: 'desc' }],
];
const sortNow = () => RV.resolveSort(state.compareSort, state.level);
const colName = key => COMPARE_COLS.find(([k]) => k === key)[1];

function compareSortOptions() {
  const s = state.compareSort;
  const picked = COMPARE_SORTS.find(([, , o]) => o?.key === s?.key && o?.dir === s?.dir)?.[0];
  // Sorted from a column header: name that column, though it isn't a choice in the menu.
  const byColumn = picked ? '' : `<option value="column" selected disabled hidden>${colName(s.key)}: ${sortWords(s)}</option>`;
  return byColumn + COMPARE_SORTS.map(([v, t]) => `<option value="${v}" ${v === picked ? 'selected' : ''}>${t}</option>`).join('');
}

// What a column's header shows now: its sort order (for the arrow and screen readers) and what a click does next.
function compareHead(key) {
  const s = sortNow();
  const now = s?.key === key ? s.dir : '';
  const next = RV.nextSort(s, key);
  return { aria: now ? `${now}ending` : 'none', title: next ? `Sort ${sortWords(next)}` : 'Back to nearest first' };
}

function compareNote() {
  const s = sortNow();
  if (!s) return 'Nearest first. Click a column to sort by it.';
  if (state.compareSort.key === 'overall') return 'Mountains that suit the most skill levels first.';
  if (s.key === 'overall') return `Sorted by all three ability ratings together, ${sortWords(s)}. Pick a level under “Best for” to sort by just that one.`;
  return `Sorted by ${colName(s.key).toLowerCase()}${s.key === 'name' ? '' : ' rating'}, ${sortWords(s)}.`;
}

const compareRowsHTML = shown => RV.sortMountains(shown, state.reviews, sortNow()).map(r => {
  const g = state.reviews[r.id];
  return `<tr>
        <th scope="row"><button type="button" class="linkish" data-g="${esc(r.id)}">${esc(r.name)}</button></th>
        ${RV.LEVELS.map(l => `<td><span class="sr-only">${RV.RATING[g.ability[l]]}</span>${pips(g.ability[l])}<span class="rword">${RV.RATING[g.ability[l]]}</span></td>`).join('')}
      </tr>`;
}).join('');

// Re-sort in place, so the header or menu keeps keyboard focus and the pane keeps its scroll position.
function sortCompare(sort) {
  state.compareSort = sort;
  const shown = nearestFirst().filter(r => state.reviews[r.id] && RV.matchesLevel(state.reviews[r.id], state.level));
  $('.compare tbody').innerHTML = compareRowsHTML(shown);
  $$('.compare [data-csort]').forEach(b => {
    const { aria, title } = compareHead(b.dataset.csort);
    b.closest('th').setAttribute('aria-sort', aria);
    b.title = title;
  });
  $('#compare-sort').innerHTML = compareSortOptions();
  $('#compare-note').textContent = compareNote();
}

// The desktop pane before a guide is picked: how the guides work, and a side-by-side comparison.
function guideIntroHTML(shown) {
  return `<div class="guide-intro">
    <h2 class="serif">Pick a mountain to read its guide</h2>
    <p>Each guide breaks a mountain down by trails, lifts, skier ability, beginner options, skiers vs. snowboarders and amenities,
      then sums up what reviewers like and complain about. It's written in our own words from the sources it lists, with no star scores.</p>
    ${shown.length ? `<div class="compare-top"><h3>Quick compare</h3>
      <label class="tool">${icon('sort')}<span>Sort by</span><select id="compare-sort">${compareSortOptions()}</select></label></div>
    <p class="note compare-note" id="compare-note" aria-live="polite">${compareNote()}</p>
    <table class="compare">
      <thead><tr>${COMPARE_COLS.map(([key, label]) => {
        const { aria, title } = compareHead(key);
        return `<th scope="col" aria-sort="${aria}"><button type="button" class="csort" data-csort="${key}" title="${title}">${key === 'name' ? '' : levelMark(key)}${label}<span class="sort-arrows" aria-hidden="true"></span></button></th>`;
      }).join('')}</tr></thead>
      <tbody>${compareRowsHTML(shown)}</tbody>
    </table>` : ''}
    <p class="note">${levelMark('beginner')} Beginner &nbsp;${levelMark('intermediate')} Intermediate &nbsp;${levelMark('advanced')} Advanced, like trail signs.
      Three bars means great, two good, one limited.</p>
  </div>`;
}

function guideHTML(r, g, kind) {
  const drive = driveFull(r);
  const yn = v => (v === true ? ['yes', 'check', 'Yes'] : v === false ? ['no', 'minus', 'No'] : ['unk', 'help', 'Not confirmed']);
  const checklist = (list, obj) => `<ul class="kit">${list.map(([k, label]) => {
    const [has, detail] = obj[k];
    const [cls, ic, word] = yn(has);
    return `<li class="${cls}">${icon(ic)}<span><b>${label}</b><span class="sr-only">: ${word}.</span>${detail ? `<span class="note">${esc(detail)}</span>` : ''}</span></li>`;
  }).join('')}</ul>`;
  const ICON_FOR = { trails: 'trail', lifts: 'lift', ability: 'gauge', beginners: 'sprout', riders: 'board', amenities: 'mug' };
  const EXTRA = {
    beginners: checklist(RV.KIT, g.kit),
    riders: `<p class="lean">${icon('board')}${RV.LEAN[g.lean]}</p>`,
    amenities: checklist(RV.AMENITIES, g.amenities),
  };
  const section = ([id, title]) => {
    const s = g.sections[id];
    return `<section class="card gsec" id="${kind}-${id}">
      <h2>${icon(ICON_FOR[id])}${esc(title)}</h2>
      <p class="verdict">${esc(s.verdict)}</p>
      ${EXTRA[id] || ''}
      <ul class="points">${s.points.map(p => `<li>${esc(p)}</li>`).join('')}</ul>
    </section>`;
  };
  const mix = g.mix ? `<div class="mix">
      <div class="mix-bar" role="img" aria-label="Terrain: ${RV.LEVELS.map(l => `${g.mix[l]}% ${RV.LEVEL_NAME[l].toLowerCase()}`).join(', ')}">
        ${RV.LEVELS.map(l => `<span class="${l}" style="width:${g.mix[l]}%"></span>`).join('')}</div>
      <div class="mix-legend">${RV.LEVELS.map(l => `<span>${levelMark(l)}${RV.LEVEL_NAME[l]} <b>${g.mix[l]}%</b></span>`).join('')}
        <span class="note">from ${esc(g.mix.from)}</span></div>
    </div>` : '';
  const jumps = [...RV.SECTIONS.map(([id, t]) => [id, t.replace('Skiers vs. snowboarders', 'Ski vs. board').replace('Trails & terrain', 'Trails')]), ['reviews', 'Reviews'], ['sources', 'Sources']];
  const back = state.tab === 'reviews' ? 'All guides' : 'Back';

  return `
    <div class="banner">${postcard(r.id, { wide: true })}
      ${kind === 'guide' ? `<button type="button" class="back-btn" data-close="guide">${icon('back')}${back}</button>` : ''}${favToggleHTML(r.id)}</div>
    <div class="article guide">
      <h1 class="serif" id="${kind}-title">${esc(r.name)}</h1>
      <p class="sub">${esc(r.town)}${drive ? ` · ${drive}` : ''}</p>
      <div class="g-badges"><span class="k">Best for</span>${bestForChips(g)}${g.short ? '<span class="chip est" title="Few reviews exist online for this hill">Short guide · few reviews online</span>' : ''}</div>
      ${g.status ? `<p class="warnline g-status">${icon('info')}<span><b>${esc(g.status.label)}.</b> ${esc(g.status.note)}</span></p>` : ''}
      <p class="lede">${esc(g.summary)}</p>

      <div class="actions">
        <button type="button" class="btn to-detail" data-r="${esc(r.id)}">${icon('ticket')}Prices &amp; hours</button>
        <a class="btn" href="${esc(r.links.report)}" target="_blank" rel="noopener">${icon('report')}Mountain report</a>
        <a class="btn" href="${esc(r.links.site)}" target="_blank" rel="noopener">${icon('globe')}Website</a>
        ${mapButton(r)}
      </div>
      ${mapNote(r)}

      <section class="card">
        <h2>Who it suits</h2>
        <div class="meter">${RV.LEVELS.map(l => `<div class="ab-row">
          <span class="ab-name">${levelMark(l)}${RV.LEVEL_NAME[l]}</span>${pips(g.ability[l], 'ab-bar')}<b class="r${g.ability[l]}">${RV.RATING[g.ability[l]]}</b></div>`).join('')}</div>
      </section>

      <nav class="jump" aria-label="Guide sections">${jumps.map(([id, t]) => `<button type="button" data-jump="${kind}-${id}">${esc(t)}</button>`).join('')}</nav>

      <section class="card">
        <h2>At a glance</h2>
        <div class="glance">${g.stats.map(([k, v]) => `<div><span class="k">${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>
        ${mix}
      </section>

      ${RV.SECTIONS.map(section).join('')}

      <section class="card gsec" id="${kind}-reviews">
        <h2>${icon('chat')}What reviewers say</h2>
        <p class="verdict">${esc(g.reviews.verdict)}</p>
        <div class="voices">
          <div class="liked"><h3>${icon('thumbUp')}Liked</h3><ul>${g.reviews.liked.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>
          <div class="disliked"><h3>${icon('thumbDown')}Complaints</h3><ul>${g.reviews.disliked.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>
        </div>
        <p class="note">Based on ${esc(g.reviews.basis.replace(/^based on /i, ''))}</p>
      </section>

      <section class="card gsec" id="${kind}-sources">
        <h2>${icon('book')}Sources</h2>
        <p class="note">Researched ${S.formatShort(g.researched)}. Summaries are in our own words; check the resort's site for current prices and hours.</p>
        <ul class="srcs">${g.sources.map(s => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)} ${icon('external')}</a>${s.note ? `<span class="note">${esc(s.note)}</span>` : ''}</li>`).join('')}</ul>
        ${g.unread ? `<p class="note">Couldn't read: ${esc(g.unread)}</p>` : ''}
      </section>
    </div>`;
}

// Scroll only the guide's own box (the desktop pane or the sheet), never the page behind it.
function scrollGuideTo(id) {
  const el = document.getElementById(id);
  const box = el?.closest('#guide-pane, dialog');
  if (!box) return;
  const top = el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 12;
  box.scrollTo({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

// Opens a guide: beside the list on a computer's Reviews view, otherwise as a full-screen sheet.
function openGuide(id) {
  const r = byId(id);
  const g = state.reviews?.[id];
  if (!r || !g) return;
  state.guideId = id;
  state.mapOpen = '';
  if (state.tab === 'reviews' && isDesktop() && $('#guide-pane')) {
    const pane = $('#guide-pane');
    pane.innerHTML = guideHTML(r, g, 'gpane');
    pane.scrollTop = 0;
    $$('#review-list .rrow').forEach(b => b.classList.toggle('selected', b.dataset.g === id));
    syncURL();
    return;
  }
  $('#guide-body').innerHTML = guideHTML(r, g, 'guide');
  showSheet('guide'); // adds a history entry first, so Back returns to the URL without the guide
  syncURL();
}

function guideClosed() {
  if (state.tab === 'reviews' && isDesktop()) return; // the pane keeps showing its guide
  state.guideId = null;
  syncURL();
}

// ---------------------------------------------------------------- Deals
function renderDeals() {
  const el = $('#tab-deals');
  const dates = S.dateRange(state.today, PLAN_DAYS);
  const inR = state.resorts.filter(inRange);
  const groups = dates.map(date => {
    const items = [];
    const nights = [];
    for (const r of inR) {
      const i = info(r, date);
      for (const d of i.allDeals) items.push({ r, d });
      for (const s of i.day.sessions.filter(s => s.night)) nights.push(`${esc(r.name)} ${s.name.toLowerCase().includes('twilight') ? 'twilight ' : ''}${S.fmtSpan(s.start, s.end)}`);
    }
    return { date, items, nights };
  }).filter(g => g.items.length || g.nights.length);

  const tba = inR.flatMap(r => (r.deals || []).filter(d => (d.tba || d.type === 'info') && !S.dealEnded(d, state.today)).map(d => ({ r, d })));

  el.innerHTML = `<div class="page">
    <div class="page-head"><div><h1 class="serif">Deals</h1>
      <p class="sub">Deals and night skiing for the next ${PLAN_DAYS} days · ${whereText()}${state.mainer ? '' : ' · Maine-resident deals are dimmed (turn them on in Options)'}</p></div></div>
    ${groups.length ? groups.map(g => `
      <section class="card deal-day">
        <h2>${S.formatDay(g.date)}${g.date === state.today ? ' · Today' : ''}</h2>
        <ul class="deal-list">
          ${g.items.map(({ r, d }) => dealItem(d, `<span class="who">${esc(r.name)}</span> `)).join('')}
          ${g.nights.length ? `<li class="deal-item night"><b>Night skiing</b>${g.nights.join(' · ')}</li>` : ''}
        </ul>
      </section>`).join('') : '<p class="empty">No dated deals in the next two weeks within your range.</p>'}
    ${tba.length ? `<section class="card deal-day"><h2>Ongoing &amp; dates to be announced</h2>
      <ul class="deal-list">${tba.map(({ r, d }) => dealItem(d, `<span class="who">${esc(r.name)}</span> `)).join('')}</ul></section>` : ''}
  </div>`;
}

// ---------------------------------------------------------------- Options & Sources sheets
function weightRow(name, label, value) {
  return `<div class="w-row"><label for="w-${name}">${label}</label><input type="range" id="w-${name}" name="${name}" min="0" max="5" step="1" value="${value}"><b>${value}</b></div>`;
}

function openOptions() {
  const w = state.weights;
  $('#options-body').innerHTML = `
    ${sheetHead('options-title', 'Options')}
    <div class="sheet-content">
      <label class="toggle-row"><span><b>I'm a Maine resident</b><span class="note">Counts Maine-resident deals in prices and the ranking.</span></span>
        <input type="checkbox" id="resident" ${state.mainer ? 'checked' : ''}></label>
      <div>
        <h3>Ranking</h3>
        <p class="note">How much each one counts when picking the best mountains for a day (0 = ignore, 5 = most).</p>
        <div class="weights">
          ${weightRow('price', 'Cheapest price', w.price)}
          ${weightRow('trails', 'Trails open %', w.trails)}
          ${weightRow('extras', 'Night &amp; deals', w.extras)}
        </div>
        <details class="more"><summary>How the ranking works</summary>
          <p class="note">Each open mountain in your drive range is scored on its cheapest full-day adult ticket that day (deals included${state.mainer ? ', with Maine-resident deals' : ''}),
          the share of its trails open right now, and whether it has night skiing or a deal. Ties go to the closer mountain.
          A mountain whose price that day isn't published ("Varies") gets no price points, since the site won't guess it.
          Half-day, twilight and night tickets don't count toward price; on a night-only day, the night ticket is the full day.
          With <b>Budget (beginner)</b> prices on, a mountain's beginner-only ticket counts instead; one without a beginner ticket counts at its full-day price.</p></details>
        <button type="button" class="btn" id="w-reset">Reset to ${DEFAULT_WEIGHTS.price} · ${DEFAULT_WEIGHTS.trails} · ${DEFAULT_WEIGHTS.extras}</button>
      </div>
      <div>
        <h3>Share</h3>
        <button type="button" class="btn" id="share-btn">${icon('link')}<span>Copy a link to this view</span></button>
      </div>
    </div>`;
  const body = $('#options-body');
  $('#resident', body).addEventListener('change', e => { state.mainer = e.target.checked; savePrefs(); renderAll(); });
  $$('input[type="range"]', body).forEach(inp => inp.addEventListener('input', () => {
    state.weights[inp.name] = Number(inp.value);
    inp.nextElementSibling.textContent = inp.value;
    savePrefs();
    renderAll();
  }));
  $('#w-reset', body).addEventListener('click', () => { state.weights = { ...DEFAULT_WEIGHTS }; savePrefs(); renderAll(); openOptions(); });
  $('#share-btn', body).addEventListener('click', shareLink);
  showSheet('options');
}

async function shareLink() {
  const url = shareURL();
  const label = $('#share-btn span');
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      await navigator.share({ title: 'Ski Mountain Report', url });
      return;
    }
    await navigator.clipboard.writeText(url);
    label.textContent = 'Link copied';
  } catch {
    prompt('Copy this link:', url);
  }
  setTimeout(() => { label.textContent = 'Copy a link to this view'; }, 2000);
}

function renderSources() {
  const m = state.condMeta;
  const checked = state.resorts.map(r => r.lastChecked).sort()[0];
  const updated = m?.updatedAt
    ? new Intl.DateTimeFormat('en-US', { timeZone: S.TZ, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(m.updatedAt)) + ' ET'
    : 'not available yet';
  const n = state.resorts.length;
  const count = f => state.resorts.filter(f).length;
  const rows = [
    ['Trail and lift counts', count(r => state.cond[r.id]?.trailsTotal || state.cond[r.id]?.liftsTotal)],
    ['Mountain report dated today', count(r => state.cond[r.id]?.reportDate === state.today)],
    ['Ticket prices by date (from the store)', count(r => r.datePrices)],
    ['Beginner-only tickets', count(r => r.tickets.beginner)],
    ['Weather forecast (loads when you open one)', n],
  ];
  $('#sources-body').innerHTML = `
    ${sheetHead('sources-title', 'Sources &amp; updates')}
    <div class="sheet-content">
      <div class="coverage">
        <b>Across ${n} ski areas</b><span class="note">Conditions last updated ${esc(updated)}</span>
        <dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v} / ${n}</dd>`).join('')}</dl>
      </div>
      <p><b>Trails, lifts and report dates</b> update automatically several times a day from the SnoCountry snow-report feed that the resorts post to.
        The date on a mountain is that feed's. The <b>Mountain report</b> link opens the mountain's own report, which can be newer, or its home or Facebook page if it doesn't post one.</p>
      <p><b>Ticket prices by date</b> are read once a day from each date-priced resort's online store. Other <b>prices, hours and deals</b> are checked by hand on each resort's website
        (oldest check ${checked ? S.formatShort(checked) : '—'}). Prices change, so confirm before you go.</p>
      <p><b>Season pass links</b> (the chain button) show mountains that share a season pass, or whose season passes include free days at each other.
        They're checked by hand against the passes' and mountains' own sites${state.passes?.checked ? ` (last ${S.formatShort(state.passes.checked)})` : ''}. Day-ticket packs, discounts between mountains and student passes aren't counted.</p>
      <p><b>Weather</b>: National Weather Service forecast for each base area.
        <b>Drive times</b>: from ${esc(state.data.defaultOrigin.query)}, checked against Google Maps on Dec 22, 2026. From anywhere else, OSRM routing on OpenStreetMap data, adjusted to match Google's pace${state.drivesLive ? '' : ' (showing estimates right now)'}.
        Both are for light traffic and clear roads, so allow more time in snow. Some mountain roads close for the winter; the <b>Directions</b> button has the current route.
        <b>Starting point lookup</b>: Zippopotam.us and OpenStreetMap Nominatim.</p>
      <p><b>Map</b>: &copy; OpenStreetMap contributors, drawn with Leaflet.</p>
      <p><b>Review guides</b> are written by hand, in our own words, from each resort's site, review sites (OnTheSnow, TripAdvisor and others), trip reports and articles.
        Each guide lists its sources and the date it was researched${state.reviewsMeta?.updated ? ` (latest ${S.formatShort(state.reviewsMeta.updated)})` : ''}.</p>
    </div>`;
}

// ---------------------------------------------------------------- search bar
const COORDS = /^(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)$/;

// What the starting-point box shows: what was typed, or the place name for a located or map-picked start.
function originText() {
  const o = state.origin;
  if (!o) return '';
  return COORDS.test(o.query || '') && o.label ? placeName(o.label) : o.query || '';
}

function renderSearch() {
  const active = document.activeElement;
  const oi = $('#origin-input');
  if (active !== oi) oi.value = originText();
  const mi = $('#max-input');
  if (active !== mi) mi.value = state.max ?? '';
  $$('#unit-seg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.unit === state.unit)));
  const di = $('#date-input');
  di.min = state.today;
  di.max = S.addDays(state.today, PLAN_DAYS - 1);
  di.value = state.date;
}

function renderAll() {
  rankCache.clear();
  renderSearch();
  if (state.tab === 'mountains') renderMountains();
  if (state.tab === 'planner') renderPlanner();
  if (state.tab === 'reviews') renderReviews();
  if (state.tab === 'deals') renderDeals();
  if ($('#sources').open) renderSources();
}

function showTab(tab) {
  state.tab = tab;
  document.body.dataset.tab = tab;
  $$('.tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
  $$('[data-panel]').forEach(p => { p.hidden = p.dataset.panel !== tab; });
  savePrefs();
  renderAll();
}

function setDate(date) {
  state.date = inWindow(date) ? date : state.today;
  syncURL();
  renderAll();
}

// ---------------------------------------------------------------- origin
async function setOrigin(origin, { quiet = false } = {}) {
  state.origin = origin;
  $('#origin-status').textContent = quiet ? '' : `Using ${origin.label}. Getting drive times…`;
  if (origin.query === state.data.defaultOrigin?.query) { // these drives were looked up ahead of time
    state.drives = Object.fromEntries(state.resorts.map(r => [r.id, { ...r.driveFromDefault, approx: false }]));
    state.drivesLive = true;
    $('#origin-status').textContent = '';
    savePrefs();
    renderAll();
    return;
  }
  state.drives = Object.fromEntries(state.resorts.map(r => [r.id, estimateDrive(origin, r)]));
  state.drivesLive = false;
  savePrefs();
  renderAll();
  const drives = await driveTimes(origin, state.resorts);
  if (state.origin !== origin) return; // a newer origin was chosen meanwhile
  state.drives = drives;
  state.drivesLive = !Object.values(drives).some(d => d.approx);
  $('#origin-status').textContent = state.drivesLive ? '' : 'Routing service unavailable, so drive times are estimates.';
  renderAll();
}

function bindControls() {
  const toggle = $('#map-toggle');
  toggle.addEventListener('click', () => {
    const expand = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', String(expand));
    $('span', toggle).textContent = expand ? 'Hide map' : 'Show map';
    if (!expand && state.picking) {
      state.picking = false;
      updateSetStart();
    }
    if (expand) mapUI.map?.invalidateSize();
  });
  $$('[data-icon]').forEach(el => { el.outerHTML = icon(el.dataset.icon); });

  $('#search').addEventListener('submit', async e => {
    e.preventDefault();
    const input = $('#origin-input');
    input.blur();
    const q = input.value.trim();
    const status = $('#origin-status');
    const def = state.data.defaultOrigin;
    if (q === originText() || q === state.origin?.query) { renderAll(); return; }
    if (!q || q === def.query) { setOrigin({ ...def }); return; }
    status.textContent = 'Looking up…';
    try {
      const g = await geocode(q);
      setOrigin({ ...g, query: q });
    } catch (err) {
      status.textContent = err.message || 'Could not find that place.';
    }
  });

  // A tap anywhere on a field box goes to its input.
  $$('.field').forEach(f => f.addEventListener('click', e => {
    if (e.target.closest('button, input')) return;
    const inp = $('input', f);
    inp.focus();
    if (inp.type === 'date') try { inp.showPicker(); } catch { /* not supported */ }
  }));

  $('#locate-btn').addEventListener('click', () => {
    const status = $('#origin-status');
    if (!navigator.geolocation) { status.textContent = 'Location is not available in this browser.'; return; }
    status.textContent = 'Finding your location…';
    navigator.geolocation.getCurrentPosition(async pos => {
      const { latitude: lat, longitude: lon } = pos.coords;
      const label = await reverseGeocode(lat, lon);
      setOrigin({ lat, lon, label, query: `${lat.toFixed(4)},${lon.toFixed(4)}` });
    }, err => { status.textContent = err.code === 1 ? 'Location permission was denied.' : 'Could not get your location.'; },
    { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 });
  });

  let maxTimer = 0;
  $('#max-input').addEventListener('input', e => {
    clearTimeout(maxTimer);
    maxTimer = setTimeout(() => {
      const v = Math.round(Number(e.target.value));
      state.max = e.target.value.trim() === '' || !(v > 0) ? null : Math.max(5, v);
      savePrefs();
      renderAll();
    }, 300);
  });

  $$('#unit-seg button').forEach(b => b.addEventListener('click', () => {
    const unit = b.dataset.unit;
    if (unit === state.unit) return;
    if (state.max != null) {
      const converted = unit === 'miles' ? state.max / 1.45 : state.max * 1.45;
      state.max = Math.max(5, Math.round(converted / 5) * 5);
    }
    state.unit = unit;
    savePrefs();
    renderAll();
  }));

  $('#date-input').addEventListener('change', e => setDate(e.target.value));

  $$('.tabs button').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));
  $('#sources-btn').addEventListener('click', () => { renderSources(); showSheet('sources'); });

  // Clicks anywhere: open a mountain, open or close a sheet.
  document.addEventListener('click', e => {
    const closer = e.target.closest('[data-close]');
    if (closer) { navClose(closer.dataset.close); return; }
    const fav = e.target.closest('[data-fav]');
    if (fav) { toggleFav(fav.dataset.fav); return; }
    const link = e.target.closest('[data-link]');
    if (link) { pressLink(link.dataset.link, link.classList.contains('link-btn')); return; }
    if (e.target.closest('[data-open="options"]')) { openOptions(); return; }
    const lvl = e.target.closest('[data-level]');
    if (lvl) { state.level = lvl.dataset.level; savePrefs(); renderReviews(); return; }
    const col = e.target.closest('[data-csort]');
    if (col) { sortCompare(RV.nextSort(sortNow(), col.dataset.csort)); return; }
    const map = e.target.closest('.map-toggle');
    if (map) { toggleMapMenu(map); return; }
    const g = e.target.closest('[data-g]');
    if (g) { openGuide(g.dataset.g); return; }
    const jump = e.target.closest('[data-jump]');
    if (jump) { scrollGuideTo(jump.dataset.jump); return; }
    const t = e.target.closest('.mrow[data-r], .pick[data-r], .fav-name[data-r], .to-detail[data-r]');
    if (t) openDetail(t.dataset.r, t.dataset.d);
  });

  // The list pane: sort and folds (toggle events don't bubble, so listen while capturing).
  const list = $('#list-pane');
  list.addEventListener('change', e => { if (e.target.id === 'sort-select') { state.sort = e.target.value; savePrefs(); renderList(); } });
  list.addEventListener('toggle', e => { const d = e.target; if (d.dataset?.fold) state.folds[d.dataset.fold] = d.open; }, true);

  $('#tab-reviews').addEventListener('change', e => {
    if (e.target.id === 'compare-sort') sortCompare(COMPARE_SORTS.find(([v]) => v === e.target.value)[2]);
  });
  $('#tab-reviews').addEventListener('toggle', e => { const d = e.target; if (d.dataset?.fold2) state.folds2[d.dataset.fold2] = d.open; }, true);

  // Adult full-day or beginner prices, from the switch above the list or the planner.
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-prices]');
    if (!b || b.dataset.prices === state.prices) return;
    state.prices = b.dataset.prices;
    savePrefs();
    renderAll();
    $(`[data-panel="${state.tab}"] [data-prices="${state.prices}"]`)?.focus({ preventScroll: true }); // the switch was redrawn
  });

  // The planner: change week or day.
  $('#tab-planner').addEventListener('click', e => {
    const wk = e.target.closest('[data-week]');
    if (wk) {
      const weeks = S.calendarWeeks(state.today, PLAN_DAYS);
      const week = weeks[Number(wk.dataset.week)];
      if (!week) return;
      const dow = (S.dayOfWeek(state.date) + 6) % 7;
      setDate(week[dow] || week.find(Boolean));
      return;
    }
    const day = e.target.closest('[data-day]');
    if (day) setDate(day.dataset.day);
  });

  $('#set-start').addEventListener('click', () => { state.picking = !state.picking; updateSetStart(); });

  // Sheets: a tap on the dimmed backdrop closes them; Escape or a close button goes through the same path.
  $$('dialog.sheet').forEach(dlg => {
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('close', () => {
      if (dlg.id === 'guide') guideClosed();
      if (dlg.dataset.quiet) { delete dlg.dataset.quiet; return; }
      if (navStack.at(-1) === dlg.id) history.back();
      else { const k = navStack.indexOf(dlg.id); if (k >= 0) navStack.splice(k, 1); }
    });
  });
  window.addEventListener('popstate', () => { const kind = navStack.pop(); if (kind) hideOverlay(kind); });

  // Refresh "today" when the date rolls over or the tab comes back into view.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && S.todayET() !== state.today) {
      state.today = S.todayET();
      if (!inWindow(state.date)) state.date = state.today;
      renderAll();
    }
  });
}

// ---------------------------------------------------------------- boot
async function init() {
  const fromParam = loadPrefs();
  loadFavs();
  try {
    const [data, cond, prices, passes] = await Promise.all([
      fetch('data/resorts.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('resorts.json ' + r.status); return r.json(); }),
      fetch('data/conditions.json', { cache: 'no-cache' }).then(r => (r.ok ? r.json() : null)).catch(() => null),
      fetch('data/prices.json', { cache: 'no-cache' }).then(r => (r.ok ? r.json() : null)).catch(() => null),
      fetch('data/passes.json', { cache: 'no-cache' }).then(r => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    state.data = data;
    state.passes = passes;
    state.resorts = S.attachPrices(data.resorts, prices);
    state.cond = S.attachTotals(cond?.resorts || {}, data.resorts);
    state.condMeta = cond ? { updatedAt: cond.updatedAt, source: cond.source } : null;
    state.pulled = cond?.updatedAt ? S.todayET(new Date(cond.updatedAt)) : state.today;
  } catch (err) {
    $('#list-pane').innerHTML = `<p class="empty">Couldn't load mountain data (${esc(err.message)}).</p>`;
    return;
  }

  bindControls();
  loadReviews().then(() => {
    if (state.guideId && !state.reviews[state.guideId]) state.guideId = null;
    if (state.tab === 'reviews') renderReviews();
    if (state.guideId && !(state.tab === 'reviews' && isDesktop())) openGuide(state.guideId);
  });
  document.body.dataset.tab = state.tab;
  $$('.tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === state.tab)));
  $$('[data-panel]').forEach(p => { p.hidden = p.dataset.panel !== state.tab; });

  const def = state.data.defaultOrigin;
  if (fromParam && fromParam !== def.query) {
    const m = COORDS.exec(fromParam);
    if (m) {
      setOrigin({ lat: +m[1], lon: +m[2], label: 'Shared location', query: fromParam }, { quiet: true });
    } else {
      setOrigin({ ...def }, { quiet: true });
      geocode(fromParam).then(g => setOrigin({ ...g, query: fromParam })).catch(() => {
        $('#origin-status').textContent = `Couldn't find "${fromParam}", so showing ${def.label}.`;
      });
    }
  } else if (fromParam === def.query || !state.origin) {
    setOrigin({ ...def }, { quiet: true });
  } else {
    setOrigin(state.origin, { quiet: true });
  }
}

init();
