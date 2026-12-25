import * as S from './schedule.js?v=each1';
import { fetchWeather, describeEvent } from './weather.js';
import { geocode, reverseGeocode, driveTimes, directionsUrl, estimateDrive, rangeRadiusMiles } from './geo.js?v=ring1';
import { postcard } from './art.js';
import * as RV from './reviews.js?v=each1';
import * as PS from './passes.js?v=each1';
import * as LP from './lift.js?v=lift1';
import { posterRun, BAR } from './posters.js?v=run1';
import * as PL from './planner.js?v=cal1';

const PLAN_DAYS = 14;
const PREFS_KEY = 'smr:prefs:v1';
const LIFT_KEY = 'smr:lift:v1'; // the last pass screen's color scheme, so the next one differs
const FAVS_KEY = 'smr:favs:v1'; // favorites stay on this device: never in share links
const TABS = ['mountains', 'planner', 'reviews', 'deals'];
const PRICE_MODES = ['full', 'beginner'];
const DEFAULT_WEIGHTS = { price: 5, trails: 3, extras: 1 };
// Mountains whose season hasn't started (or has ended) fold away at the bottom of the list.
const NOT_OPEN_YET = new Set(['tbd', 'before-season']);
const NOT_IN_SEASON = new Set([...NOT_OPEN_YET, 'after-season']);
const METERS_PER_MILE = 1609.344;
// The drive limits on offer, in the search and on the planner's slider.
const DRIVE_CHOICES = {
  minutes: [15, 30, 45, 60, 75, 90, 105, 120, 150, 180, 210, 240],
  miles: [5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 100, 125, 150, 200],
};

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PAPER = '#fcfaf4'; // the site's background, as in styles.css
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
  savedMax: null, // the visitor's saved drive limit, set aside while they browse every mountain
  borrowed: null, // the visitor's own start, limit and date, kept safe while they look at a shared link
  mainer: true,
  tab: 'mountains',
  sort: 'best',
  prices: 'full', // which ticket the prices and ranking use: 'full' (adult full day) or 'beginner'
  weights: { ...DEFAULT_WEIGHTS },
  plan: PL.cleanPlan(), // the planner's choices: difficulty, what counts most, and this visitor's own times
  today: S.todayET(),
  date: S.todayET(), // the ski date the list, map and planner show
  weather: {},
  folds: { soon: true, notYet: false, over: false },
  paneId: null, // the mountain open in the desktop detail pane
  picking: false, // waiting for a map tap to set the starting point
  favs: [], // favorite mountain ids, in the order they were starred
  reviews: null, // review guides by resort id, once data/reviews.json has loaded
  reviewsMeta: null,
  level: '', // Reviews filter: '', 'beginner', 'intermediate' or 'advanced'
  guideId: null, // the review guide open now (desktop pane or phone sheet)
  compareSort: null, // comparison table: null (nearest first) or { key: 'name', a level, 'ability' or 'overall', dir: 'asc' or 'desc' }
  folds2: { soon: false }, // folds in the Reviews list
  mapOpen: '', // the mountain whose trail map menu is open
  passes: null, // data/passes.json: every season pass, with the mountains it works at
  passAge: 'all', // whose prices the Season passes section shows (PS.AGE_GROUPS)
};

// ---------------------------------------------------------------- prefs & URL
const tabFrom = t => (t === 'today' || t === 'map' ? 'mountains' : TABS.includes(t) ? t : null);

/**
 * Every load of the page starts at the opening page, filled in with what this visitor last entered.
 * The exception is a link made with the share button (shared=1), which goes straight to its view.
 * Its start, drive limit and date are only borrowed, so they don't replace the visitor's own.
 * Returns { shared, from }.
 */
function loadPrefs() {
  let p = {};
  try {
    p = JSON.parse(localStorage.getItem(PREFS_KEY)) || {};
    for (const k of ['unit', 'max', 'mainer', 'sort']) if (p[k] !== undefined) state[k] = p[k];
    if (PRICE_MODES.includes(p.prices)) state.prices = p.prices;
    if (RV.LEVELS.includes(p.level)) state.level = p.level;
    if (PS.AGE_GROUPS.some(([key]) => key === p.passAge)) state.passAge = p.passAge;
    if (tabFrom(p.tab)) state.tab = tabFrom(p.tab);
    if (p.weights) state.weights = { ...state.weights, ...p.weights };
    state.plan = PL.cleanPlan(p.plan);
    if (p.origin?.lat) state.origin = p.origin;
    if (inWindow(p.date)) state.date = p.date; // a day that has passed starts over at today
  } catch { /* ignore */ }
  const q = new URLSearchParams(location.search);
  if (!q.has('shared')) return { shared: false };

  if (state.origin) state.borrowed = { unit: state.unit, max: state.max, origin: state.origin, date: state.date };
  state.unit = q.get('unit') === 'miles' ? 'miles' : 'minutes';
  state.max = Number(q.get('max')) || null;
  state.date = inWindow(q.get('date')) ? q.get('date') : state.today;
  state.tab = tabFrom(q.get('tab')) || 'mountains';
  if (PRICE_MODES.includes(q.get('prices'))) state.prices = q.get('prices');
  if (q.has('resident')) state.mainer = q.get('resident') !== '0';
  if (/^[a-z0-9-]+$/.test(q.get('guide') || '')) state.guideId = q.get('guide');
  return { shared: true, from: q.get('from') };
}

function savePrefs() {
  const { unit, origin, date, mainer, sort, prices, tab, weights, plan, level, passAge } = state;
  const trip = state.borrowed || { unit, max: state.max ?? state.savedMax, origin, date };
  try { localStorage.setItem(PREFS_KEY, JSON.stringify({ ...trip, mainer, sort, prices, tab, weights, plan, level, passAge })); } catch { /* ignore */ }
}

function shareURL(includeOrigin = false) {
  const q = new URLSearchParams({ shared: '1' });
  const def = state.data?.defaultOrigin;
  if (includeOrigin && state.origin && (!def || state.origin.query !== def.query)) q.set('from', state.origin.query || `${state.origin.lat.toFixed(4)},${state.origin.lon.toFixed(4)}`);
  if (state.unit !== 'minutes') q.set('unit', state.unit);
  if (state.max != null) q.set('max', String(state.max));
  q.set('tab', state.tab);
  if (state.date !== state.today) q.set('date', state.date);
  if (state.prices !== 'full') q.set('prices', state.prices);
  if (!state.mainer) q.set('resident', '0');
  if (state.guideId && (state.tab === 'reviews' || $('#guide')?.open)) q.set('guide', state.guideId);
  return `${location.origin}${location.pathname}?${q}`;
}

function planningEnd() {
  const year = Number(state.today.slice(0, 4));
  return (year + (state.today.slice(5, 7) >= '11' ? 1 : 0)) + '-04-30';
}

function hasPlannerData(date) {
  return state.resorts.some(r => r.season?.closing >= date);
}

function inWindow(date) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date || '') && date >= state.today && date <= planningEnd();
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
function rankFor(date, withFavs = false) { // withFavs: also place the favorites past the drive limit
  const key = `${date}|${state.prices}|${state.mainer}|${state.max}|${state.unit}|${JSON.stringify(state.weights)}|${state.drivesLive}|${withFavs ? state.favs : ''}`;
  if (rankCache.has(key)) return rankCache.get(key);
  const candidates = state.resorts.filter(r => inRange(r) || (withFavs && isFav(r.id))).map(resort => {
    const i = info(resort, date);
    return { resort, day: i.day, cheapest: i.shown.opt, deals: i.deals, ratio: S.trailRatio(state.cond[resort.id]), drive: driveOf(resort), far: !inRange(resort) };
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
      const hours = S.runningHours(day, nowM);
      if (!hours) return '<span class="chip soon">Between sessions</span>';
      if (toMin(hours.end) - nowM <= 45) return `<span class="chip soon">Closing soon · ${S.fmtTime(hours.end)}</span>`;
      return `<span class="chip open">Open until ${S.fmtTime(hours.end)}</span>`;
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
  return '<p class="empty">No mountains within your drive limit. Tap <b>Edit search</b> to raise it.</p>';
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
  if (state.tab === 'mountains') { renderFavBar(); renderList(); renderMap(); }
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

// ---------------------------------------------------------------- season passes
// In a mountain's details: every pass that works there, each on its own with each of its prices, under headings.
// A pass good at other mountains too has a button that opens it on a screen of its own.
const pricesHTML = lines => (lines.length ? `<ul class="pass-prices">${lines.map(l => `<li><span>${esc(PS.whoPays(l))}</span><b>${esc(l.cost)}</b></li>`).join('')}</ul>` : '');

function saleChip(p) {
  const sale = PS.saleOf(p, state.today);
  return sale === 'off' ? '<span class="chip closed">Off sale</span>' : sale ? `<span class="chip est">On sale through ${S.formatShort(sale)}</span>` : '';
}

function passItemHTML(p, r, date, group) {
  const n = PS.othersOn(state.passes, p.id, r.id).size;
  const here = p.members[r.id];
  return `<li class="pass">
      <div class="pass-top"><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.name)} ↗</a>${saleChip(p)}</div>
      <p>${esc(p.about)}${here ? ` <span class="here">Here: ${esc(here[0].toLowerCase() + here.slice(1))}.</span>` : ''}</p>
      ${pricesHTML(PS.pricesFor(p, group))}
      ${n ? `<button type="button" class="pass-link" data-link="${esc(r.id)}" data-pass="${esc(p.id)}" data-d="${date}">${icon('chain')}Show ${n} other mountain${n === 1 ? '' : 's'}</button>` : ''}</li>`;
}

function passesHTML(r, date) {
  const age = state.passAge;
  const { groups, extras, hidden } = PS.groupPasses(state.passes, r, age);
  if (!groups.length && !extras.length && !hidden) return '';
  const list = (ps, group) => `<ul class="passes">${ps.map(p => passItemHTML(p, r, date, group)).join('')}</ul>`;
  const name = PS.AGE_GROUPS.find(([key]) => key === age)[1].toLowerCase();
  return `<section class="card" data-passes="${esc(r.id)}" data-d="${date}">
        <h2>Season passes</h2>
        ${groups.length || hidden ? `<div class="ages" role="group" aria-label="Show pass prices for">${PS.AGE_GROUPS.map(([key, label, ages]) => `<button type="button" data-age="${key}" aria-pressed="${key === age}"><b>${label}</b><span>${ages}</span></button>`).join('')}</div>` : ''}
        ${groups.map(g => `<h3>${esc(g.title)}</h3>${list(g.passes, age)}`).join('')}
        ${hidden ? `<p class="note">${hidden === 1 ? '1 pass has' : `${hidden} passes have`} no ${name === 'children' ? "children's" : name} price, so ${hidden === 1 ? "it isn't" : "they aren't"} shown.</p>` : ''}
        ${extras.length ? `<details class="more"><summary>Vouchers, discounts &amp; uphill · ${extras.length}</summary>${list(extras, 'all')}</details>` : ''}
        <p class="note">Checked ${S.formatShort(state.passes.checked)}. Prices and terms can change, so confirm before you buy.</p>
      </section>`;
}

// Redraw every open Season passes section in place, so nothing else on the page moves.
function pickAge(age, button) {
  if (!PS.AGE_GROUPS.some(([key]) => key === age)) return;
  state.passAge = age;
  savePrefs();
  const box = button.closest('[data-passes]');
  $$('[data-passes]').forEach(el => {
    const wasOpen = $('details.more', el)?.open;
    const tpl = document.createElement('template');
    tpl.innerHTML = passesHTML(byId(el.dataset.passes), el.dataset.d).trim();
    const fresh = tpl.content.firstChild;
    if (wasOpen && $('details.more', fresh)) $('details.more', fresh).open = true;
    el.replaceWith(fresh);
    if (el === box) $(`[data-age="${age}"]`, fresh).focus({ preventScroll: true });
  });
}

// ---------------------------------------------------------------- the season pass screen
// A full-screen lift pass with only that pass's mountains, on a map and as ticket stubs. It looks nothing like the rest
// of the site, so nobody takes it for the main list, and its X stays in the top right corner. It opens over a mountain's
// details, which are still there when it closes. A mountain tapped on it opens over it in turn.
const PASS_KIND = {
  voucher: ['Lift ticket vouchers', 'Where the vouchers work'],
  discount: ['Passholder discount', 'Mountains in this deal'],
  uphill: ['Uphill pass', 'Where this pass works'],
};
let lift = null; // the pass on screen: { date, scheme, map }

const themeColor = color => { $('meta[name="theme-color"]').content = color; }; // the phone's status bar

function pickScheme() {
  let last = '';
  try { last = localStorage.getItem(LIFT_KEY); } catch { /* ignore */ }
  const scheme = LP.nextScheme(last);
  try { localStorage.setItem(LIFT_KEY, scheme.name); } catch { /* ignore */ }
  return scheme;
}

function openPass(id, passId, date) {
  const r = byId(id);
  const p = PS.passesFor(state.passes, id).find(x => x.id === passId);
  if (!r || !p) return;
  if ($('#pass-detail').open) { // pressed in a mountain opened from another pass: show this pass in its place
    navStack[navStack.length - 1] = 'spare';
    hideOverlay('pass-detail');
    history.back();
  }
  const dlg = $('#pass');
  lift?.map?.remove();
  lift = { date, scheme: pickScheme(), map: null };
  for (const [name, color] of Object.entries(LP.schemeColors(lift.scheme))) dlg.style.setProperty(`--${name}`, color);
  // The mountain it was opened from is number 1, then the nearest first.
  const away = x => driveOf(x)?.minutes ?? 1e9;
  const others = Object.keys(p.members).filter(m => m !== id).map(byId).filter(Boolean).sort((a, b) => away(a) - away(b));
  const all = [r, ...others];
  dlg.innerHTML = passHTML(p, all, date);
  if (!dlg.open) { dlg.showModal(); navOpen('pass'); }
  $('.lift-scroll', dlg).scrollTop = 0;
  $('#pass-title').focus({ preventScroll: true });
  themeColor(lift.scheme.bg);
  const mine = lift;
  loadLeaflet().then(L => { if (lift === mine) drawPassMap(L, all); }).catch(() => {
    if (lift === mine) $('#pass-map').innerHTML = '<p>The map couldn\'t load. The mountains are listed below.</p>';
  });
}

function passHTML(p, all, date) {
  const [kind, heading] = PASS_KIND[p.kind] || ['Season pass', 'Where this pass works'];
  const count = `${all.length} mountains`;
  const prices = PS.pricesFor(p);
  const sale = PS.saleOf(p, state.today);
  const headline = sale === 'off' ? 'Off sale' : sale ? `On sale through ${S.formatShort(sale)}` : '';
  const span = k => Math.max(...all.map(r => r[k])) - Math.min(...all.map(r => r[k]));
  const tall = all.length > 8 || span('lat') * 1.35 > span('lon'); // a map that runs north to south
  return `<div class="lift-bar"><span>${icon('chain')}${kind}</span>
      <button type="button" class="lift-x" data-close="pass" aria-label="Close and go back to ${esc(all[0].name)}">${icon('close')}</button></div>
    <div class="lift-scroll"><div class="lift-in">
      <div class="lift-top">
        <section class="lift-card">
          <h1 id="pass-title" class="${p.name.length > 30 ? 'long' : ''}" tabindex="-1">${esc(p.name)}</h1>
          <p class="lift-cost">${headline ? `<b>${headline}</b>` : ''}<b>${count}</b></p>
          <p>${esc(p.about)}</p>
          ${pricesHTML(prices)}
          <div class="lift-foot"><a href="${esc(p.url)}" target="_blank" rel="noopener">Pass details ↗</a><span class="bars" aria-hidden="true"></span></div>
        </section>
        <div class="lift-map${tall ? ' tall' : ''}"><div id="pass-map" role="group" aria-label="Map of the ${count}"></div></div>
      </div>
      <h2>${heading}</h2>
      <p class="lift-sub">Prices and lift status for ${dayTag(date) ? `${dayTag(date).toLowerCase()}, ` : ''}${S.formatDay(date)}. Tap a mountain for its details.</p>
      <ol class="stubs">${all.map((r, k) => `<li>${stubHTML(r, k, p.members[r.id], date)}</li>`).join('')}</ol>
    </div></div>`;
}

function stubHTML(r, k, note, date) {
  const i = info(r, date);
  const price = shortPrice(i);
  const kind = priceKind(i);
  const ticket = !price ? '' : `${kind === 'beginner' ? 'Beginner' : kind === 'full day' ? 'Day' : esc(kind)} ticket ${price === 'Varies' ? 'price varies' : price}`;
  return `<button type="button" class="stub${k ? '' : ' me'}" data-stub="${esc(r.id)}">
      <span class="stub-n">${k + 1}</span>
      <span class="stub-main"><b>${esc(r.name)}</b><span>${esc(r.town)}</span>
        <span>${[driveShort(r), ticket].filter(Boolean).map(x => `<span class="keep">${x}</span>`).join(' · ')}</span>
        ${note ? `<span class="stub-note">${esc(note)}</span>` : ''}
        <span class="stub-tags">${statusChip(r, i.day, date)}${k ? '' : '<span class="chip here">You came from here</span>'}</span></span>
      ${icon('chev', 'chev')}</button>`;
}

function drawPassMap(L, all) {
  const el = $('#pass-map');
  const small = all.length > 8;
  const size = small ? 28 : 34;
  const touch = matchMedia('(pointer: coarse)').matches;
  // On a phone one finger scrolls the page past the map; two fingers or the buttons zoom it, and then one finger moves it.
  const map = L.map(el, { zoomSnap: 0.25, zoomControl: false, scrollWheelZoom: false, dragging: !touch, maxZoom: 13 });
  lift.map = map;
  L.control.zoom({ position: 'topright' }).addTo(map);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
  }).addTo(map);
  const pins = all.map((r, k) => L.marker([r.lat, r.lon], {
    icon: L.divIcon({ className: `lift-pin${k ? '' : ' me'}${small ? ' small' : ''}`, html: String(k + 1), iconSize: [size, size] }),
    title: r.name, riseOnHover: true, zIndexOffset: (all.length - k) * 1000,
  }).on('click', () => openDetail(r.id, lift.date)));
  const frame = () => {
    map.setMinZoom(0);
    map.fitBounds(all.map(r => [r.lat, r.lon]), { paddingTopLeft: [size, size], paddingBottomRight: [size + 16, size + 6], maxZoom: 11, animate: false });
    map.setMinZoom(map.getZoom());
  };
  frame();
  pins.forEach(m => m.addTo(map));
  const nudge = () => {
    const at = pins.map(m => { const { x, y } = map.latLngToLayerPoint(m.getLatLng()); return [x, y]; });
    LP.spread(at, size + 2).forEach(([dx, dy], k) => { pins[k].getElement().style.translate = `${dx.toFixed(1)}px ${dy.toFixed(1)}px`; });
  };
  nudge();
  map.on('zoomend', () => {
    nudge();
    const out = map.getZoom() <= map.getMinZoom();
    if (touch) map.dragging[out ? 'disable' : 'enable']();
    if (touch && out) frame(); // all the way out: every mountain is back in view
  });
  map.on('resize', () => { frame(); nudge(); });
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

// The bar of favorites at the top of the Mountains view. Tapping a name shows that mountain's links
// in a row below the names, and tapping it again hides them. One mountain's links show at a time.
let openFav = null;

function renderFavBar() {
  const el = $('#favbar');
  const favs = state.favs.map(byId).filter(Boolean);
  const chosen = favs.find(r => r.id === openFav);
  if (!chosen) openFav = null; // it was just unstarred
  const height = el.offsetHeight;
  const scrolled = $('.fav-names')?.scrollLeft ?? 0;
  const link = (href, ic, text) => `<a class="fav-link" href="${esc(href)}" target="_blank" rel="noopener" aria-label="${esc(chosen.name)} ${text.toLowerCase()} (opens the resort's site)">${icon(ic)}${text}</a>`;
  el.hidden = !favs.length;
  el.innerHTML = favs.length ? `<div class="fav-names"><span class="favbar-label">${icon('starFill')}<span class="favbar-text">Favorites</span></span>
    ${favs.map(r => `<button type="button" class="fav-name" data-favlinks="${esc(r.id)}" aria-expanded="${r === chosen}"${r === chosen ? ' aria-controls="fav-links"' : ''}>${esc(shortName(r.name))}${icon('chev')}</button>`).join('')}</div>
    ${chosen ? `<div class="fav-links" id="fav-links" role="group" aria-label="${esc(chosen.name)}">
      <button type="button" class="fav-link" data-r="${esc(chosen.id)}" data-d="${state.date}" aria-label="${esc(chosen.name)} details">${icon('info')}Details</button>
      ${link(chosen.links.report, 'report', 'Report')}${link(chosen.links.tickets, 'ticket', 'Tickets')}${link(chosen.links.site, 'globe', 'Website')}
    </div>` : ''}` : '';
  if (favs.length) $('.fav-names').scrollLeft = scrolled;
  // On a computer the bar takes room from the map, so let the map re-measure itself.
  if (el.offsetHeight !== height && mapUI.map) setTimeout(() => mapUI.map.invalidateSize(), 0);
}

function toggleFavLinks(id) {
  openFav = openFav === id ? null : id;
  renderFavBar();
  const name = $(`.fav-name[data-favlinks="${CSS.escape(id)}"]`); // the bar was redrawn
  name.focus({ preventScroll: true });
  name.scrollIntoView({ block: 'nearest', inline: 'nearest' });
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
  const pos = new Map(rankFor(date, true).map((c, idx) => [c.resort.id, idx]));
  const rows = state.resorts.map(r => ({ r, i: info(r, date), inR: inRange(r) })).filter(matches);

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
  // Mountains that aren't in season go in groups below the rest. Saved keeps every starred one in a single list.
  const idle = filters.saved ? [] : rows.filter(x => NOT_IN_SEASON.has(x.i.day.status));
  const main = rows.filter(x => !idle.includes(x));
  const over = idle.filter(x => x.i.day.status === 'after-season');
  const byOpening = (a, b) => (a.i.day.opening || '9').localeCompare(b.i.day.opening || '9'); // keeps the chosen sort within a day
  const soon = idle.filter(x => x.i.day.soon).sort(byOpening);
  const notYet = idle.filter(x => !x.i.day.soon && x.i.day.status !== 'after-season').sort(byOpening);
  const list = xs => `<ul class="mlist">${xs.map(x => rowHTML(x.r, x.i, date, !x.inR)).join('')}</ul>`;
  const fold = (key, title, xs, note = '') => (xs.length ? `<details class="fold" data-fold="${key}" ${state.folds[key] ? 'open' : ''}>
      <summary>${title} <span class="n">${xs.length}</span></summary>${note ? `<p class="fold-note">${note}</p>` : ''}${list(xs)}</details>` : '');

  const head = `<div class="list-head">
      <div class="list-title">
        <h1 class="serif">${openCount} open ${date === state.today ? 'today' : esc(S.formatDay(date))}</h1>
        <div class="tools">
          <label class="tool">${icon('sort')}<span class="sr-only">Sort by</span>
            <select id="sort-select">
              ${[['best', 'Best value'], ['drive', 'Drive time'], ['price', 'Price'], ['trails', '% trails open'], ['name', 'Name']]
                .map(([v, t]) => `<option value="${v}" ${state.sort === v ? 'selected' : ''}>${t}</option>`).join('')}
            </select>
          </label>
          <button type="button" class="tool" data-filter>${icon('sliders')}Filters${Object.keys(filters).length?` (${Object.keys(filters).length})`:''}</button>
        </div>
      </div>
      <div class="uxbar">${Object.entries(filters).map(([k,v])=>`<button data-remove="${k}">${flags[k]||limits[k]+' '+v} ×</button>`).join('')}${Object.keys(filters).length?'<button data-reset>Clear filters</button>':''}</div>
      <p class="sub"><button class="settings-link" data-open="options">Settings</button> ${whereText()}${state.drivesLive ? '' : ' · estimated drives'}</p>
      ${priceSegHTML()}
    </div>`;
  const noneInRange = Object.keys(filters).length ? '<p class="empty">No matches. Try a longer max drive or clear filters.</p>' : emptyRange();

  el.innerHTML = `${head}
    ${!rows.length && filters.saved?'<p class="empty">No saved mountains match. Clear filters and tap the star on any mountain to save it on this device.</p>':!rows.length?noneInRange:''}
    ${!rows.length || filters.saved || main.some(x => x.inR) ? '' : idle.some(x => x.inR) ? '<p class="empty">No mountain in your range has started its season yet.</p>' : noneInRange}
    ${main.length ? list(main) : ''}
    ${fold('soon', 'Opening soon', soon, `Planned to open by ${S.formatShort(S.addDays(state.pulled, S.SOON_DAYS))}, within ${S.SOON_DAYS} days of our last update (${S.formatShort(state.pulled)})`)}
    ${fold('notYet', 'Not open yet', notYet)}
    ${fold('over', 'Closed for the season', over)}
    <p class="list-foot">${state.prices === 'beginner'
      ? 'Budget prices are beginner-only tickets: a carpet, rope tow or learning area, not the whole mountain. A mountain without one shows its full-day price in gray.'
      : 'Prices are full-day adult lift tickets.'} <b>$94+</b> is the lowest online price if you buy early; <b>Varies</b> means the resort prices that date but doesn't publish it.</p>`;
}

function conditionLine(r){
  const c=state.cond[r.id], when=reportWhen(c);
  if(!when)return 'Report unavailable';
  return esc([c.trailsOpen!=null?c.trailsOpen+' trails':'',c.liftsOpen!=null?c.liftsOpen+' lifts':'',(when.stale?'Older · ':'')+when.text].filter(Boolean).join(' · '));
}
function rowHTML(r, i, date, far = false) {
  const price = shortPrice(i);
  const drive = driveFull(r);
  return `<li><button type="button" class="mrow${state.paneId === r.id ? ' selected' : ''}" data-r="${esc(r.id)}" data-d="${date}">
    <span class="thumb">${postcard(r.id)}</span>
    <span class="mrow-main">
      <span class="mrow-name">${esc(r.name)}</span>
      <span class="mrow-town">${esc(r.town)}</span>
      ${drive ? `<span class="mrow-line">${icon('car')}${drive}</span>` : ''}
      <span class="mrow-status">${statusChip(r, i.day, date)}${far ? '<span class="chip far">Past max drive</span>' : ''}</span>
    </span>
    <span class="mrow-side">${price ? `<span class="mrow-price${noBeginnerPrice(i) ? ' alt' : ''}">${price}</span>${priceKindHTML(i, 'mrow-plabel')}` : '<span class="mrow-price none">—</span>'}</span>
    ${icon('chev', 'chev')}
  </button>${favBtnHTML(r)}
    <div class="row-tools"><span>${conditionLine(r)}</span><button data-pick="${esc(r.id)}" aria-pressed="${selected.has(r.id)}">${selected.has(r.id)?'✓ Selected':'＋ Compare'}</button></div></li>`;
}

function markSelectedRow() {
  $$('#list-pane .mrow').forEach(b => b.classList.toggle('selected', b.dataset.r === state.paneId));
}

// ---------------------------------------------------------------- details (desktop pane or full-screen sheet)
function openDetail(id, date = state.date) {
  const r = byId(id);
  if (!r) return;
  state.mapOpen = '';
  const onPass = $('#pass').open; // a mountain on the pass screen: its details go over the pass
  if (!onPass && state.tab === 'mountains' && isDesktop()) {
    const wasOpen = !!state.paneId;
    state.paneId = id;
    renderPane();
    $('#pane-detail').scrollTop = 0;
    if (!wasOpen) navOpen('pane');
    markSelectedRow();
    const row = $('#list-pane .mrow.selected');
    const fold = row?.closest('details');
    if (fold) fold.open = true;
    row?.scrollIntoView({block:'center'});
    return;
  }
  const sheet = onPass ? 'pass-detail' : 'detail';
  $(`#${sheet}-body`).innerHTML = detailHTML(r, date, sheet);
  loadWeather(r);
  showSheet(sheet);
  if (onPass) themeColor(PAPER);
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
  const planning = state.tab === 'planner';
  const ranked = planning ? planDay(date).list : rankFor(date).map(x => x.resort);
  const idx = ranked.findIndex(x => x.id === r.id);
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
  const back = kind === 'pass-detail' ? 'Back to pass' : kind === 'pane' || state.tab === 'mountains' ? 'All mountains' : state.tab === 'planner' ? 'Planner' : 'Back';
  const fullPrice = day.status !== 'open' ? '—' : i.fullDay ? priceText(i.fullDay) : i.varies ? 'Varies' : 'Not posted';

  return `
    <div class="banner">${postcard(r.id, { wide: true })}
      <button type="button" class="back-btn" data-close="${kind}">${icon('back')}${back}</button>${favToggleHTML(r.id)}</div>
    <div class="article">
      <h1 class="serif" id="${kind}-title">${esc(r.name)}</h1>
      <p class="sub">${whenTag ? `${whenTag}, ` : ''}${S.formatDay(date)} · ${esc(r.town)}</p>
      <div class="d-status">${statusChip(r, day, date)}${idx >= 0 ? `<span class="note">#${idx + 1} of ${ranked.length} ${planning ? 'matches' : 'open in your range'}${whenTag === 'Today' ? ' today' : ' that day'}</span>` : ''}</div>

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

      ${reviewHTML(r)}

      ${passesHTML(r, date)}

      ${shownDeals.length || ups.length ? `<section class="card">
        <h2>Deals</h2>
        ${shownDeals.length ? `<ul class="deal-list">${shownDeals.map(d => dealItem(d)).join('')}</ul>` : ''}
        ${ups.length ? `<p class="upcoming">Coming up: ${ups.map(u => `<b>${esc(u.deal.title)}</b> ${S.formatDay(u.date)}`).join(' · ')}</p>` : ''}
      </section>` : ''}

      <section class="card">
        <h2>Conditions now</h2>
        <div class="stats">
          <div class="stat"><span class="k">Trails open</span>
            <span class="v">${c?.trailsTotal && c.trailsOpen!=null ? `${c.trailsOpen ?? 0}<small> / ${c.trailsTotal}</small>` : '—'}</span>
            ${ratio != null ? `<div class="bar" title="${Math.round(ratio * 100)}% of trails open"><span style="width:${Math.round(ratio * 100)}%"></span></div>` : ''}
          </div>
          <div class="stat"><span class="k">Lifts</span><span class="v">${c?.liftsTotal && c.liftsOpen!=null ? `${c.liftsOpen ?? 0}<small> / ${c.liftsTotal}</small>` : '—'}</span></div>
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

// The review in a mountain's details: its summary, and a way into the whole thing. Empty until the reviews have loaded.
function reviewHTML(r) {
  const g = state.reviews?.[r.id];
  if (!g) return state.reviews ? '' : `<div data-review="${esc(r.id)}" hidden></div>`;
  return `<section class="card" data-review="${esc(r.id)}">
        <h2>Mountain review</h2>
        <p class="rv-sum">${esc(g.summary)}</p>
        <button type="button" class="rv-link" data-full="${esc(r.id)}">See full mountain review${icon('chev')}</button>
      </section>`;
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
const mapUI = { map: null, layer: null, fittedFor: '', openedAt: '', labeled: [] };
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
    <span><span class="sw closed"></span>Closed<span class="long"> that day</span></span><span><span class="sw soon"></span>Opening soon</span><span><span class="sw notyet"></span>Not open yet</span>`;
  updateSetStart();
  loadLeaflet().then(drawMap).catch(err => {
    if (!mapUI.map) $('#map').innerHTML = `<p class="empty">The map couldn't load (${esc(err.message)}). Check your connection and reload.</p>`;
  });
}

function updateSetStart() {
  const b = $('#set-start');
  $('#map-options').textContent = state.picking ? 'Cancel' : 'Map key & tools';
  $('.map-tools').classList.toggle('placing', state.picking);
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
      for (const btn of e.popup.getElement().querySelectorAll('[data-detail]')) {
        btn.onclick = () => { map.closePopup(); openDetail(btn.dataset.detail, state.date); };
      }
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
  const items = state.resorts.map(r => ({ r, i: info(r, date), inR: inRange(r) })).filter(matches);
  const openOnly = !showAllPins && !filters.saved && items.some(x=>x.inR && x.i.day.status==='open');

  const kindOf = x => (x.i.day.status === 'open' ? (x.r.id === topId ? 'top' : 'open') : x.i.day.soon ? 'soon' : NOT_OPEN_YET.has(x.i.day.status) ? 'notyet' : 'closed');
  // Most important first: ranked picks in range, other open ones by price, opening soon, closed, not open yet, then favorites past the drive limit.
  const priority = x => (x.inR ? 0 : 5000) + (pos.has(x.r.id) ? pos.get(x.r.id) : kindOf(x) === 'open' ? 1000 + (x.i.shown.opt?.price ?? 999) : { soon: 2000, closed: 3000 }[kindOf(x)] ?? 4000);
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
    if (openOnly && i.day.status !== 'open' && !isFav(r.id)) return;
    const kind = kindOf(x);
    const price = shortPrice(i);
    const label = `${kind === 'top' ? '★ ' : ''}${esc(shortName(r.name))}${price ? ` · <b${noBeginnerPrice(i) ? ' class="alt"' : ''}>${price}</b>` : ''}`;
    const m = L.marker([r.lat, r.lon], {
      icon: L.divIcon({ className: `mpin ${kind}${inR ? '' : ' far'}`, html: `<span class="mpin-dot">${icon('mountain')}</span><span class="mlabel">${label}</span>`, iconSize: [0, 0] }),
      title: r.name, riseOnHover: true, zIndexOffset: zFor(k),
    }).addTo(mapUI.layer).bindPopup(() => m.group?.length > 1
      ? '<strong>Nearby mountains</strong>' + m.group.map(id =>
        `<button class="nearby" data-detail="${esc(id)}">${esc(byId(id).name)} ›</button>`).join('')
      : popupHTML(r, date), { maxHeight: 210, maxWidth: 260, autoPanPadding: [24, 24], offset: [0, -10] });
    m.areaId=r.id;
    labeled.push({ m, sel: '.mlabel', p: k, sides: ['', 'left'] });
  });
  mapUI.labeled = labeled.sort((a, b) => a.p - b.p);

  const fitKey = `${o?.lat},${o?.lon}|${state.max}|${state.unit}|${date}|${showAllPins}|${JSON.stringify(filters)}`;
  const originKey = o && [o.lat, o.lon].join(',');
  const firstOpen = o && !isDesktop() && $('#map-toggle').getAttribute('aria-expanded') === 'true'
    && mapUI.openedAt !== originKey;
  if (firstOpen || mapUI.fittedFor !== fitKey) {
    // Frame the open mountains in range and the start; fall back to everything in range, then everything.
    const ll = xs => xs.map(x => [x.r.lat, x.r.lon]);
    let pts = ll(items.filter(x => x.inR && x.i.day.status === 'open'));
    if (pts.length < 2) pts = ll(items.filter(x => x.inR));
    if (!pts.length) pts = ll(items); // only favorites, past the limit
    if (showAllPins) pts = ll(items);
    if (o) pts.push([o.lat, o.lon]);
    // Extra room on the right for the name labels, which sit to the right of each pin.
    const paddingBottomRight = map.getSize().x < 600 ? [32, 36] : [110, 40];
    if (firstOpen) {
      // Mirror the targets in projected pixels to fit them around the starting pin.
      const center = L.latLng(o.lat, o.lon);
      const pivot = map.project(center, 10);
      const bounds = L.latLngBounds([center]);
      for (const point of pts) {
        bounds.extend(point);
        bounds.extend(map.unproject(pivot.multiplyBy(2).subtract(map.project(point, 10)), 10));
      }
      map.stop();
      map.setView(center, Math.min(10, map.getBoundsZoom(bounds, false, L.point(56, 64))), {animate:false});
      mapUI.openedAt = originKey;
    } else if(pts.length && !filters.area) map.fitBounds(pts, { paddingTopLeft: [24, 30], paddingBottomRight, maxZoom: 10 });
    mapUI.fittedFor = fitKey;
  }
  declutterLabels();
}

// Labels go on in priority order: the best pick, the start, then the other picks. Each one tries its usual side
// of the pin, then the other side; it must fit inside the map and clear the labels already placed and the dots
// of more important mountains, or it is hidden. (The start dot is drawn above everything.)
// Group overlapping pins at the current zoom, keeping each resort accessible in the popup.
function groupPins() {
  const groups = [];
  for (const {m} of mapUI.labeled) {
    if (!m.areaId || !m.getElement()) continue;
    const point = mapUI.map.latLngToLayerPoint(m.getLatLng());
    const parent = groups.find(g => g.point.distanceTo(point) < 31);
    m.group = [m.areaId];
    m.getElement().style.display = parent ? 'none' : '';
    if (parent) parent.m.group.push(m.areaId);
    else groups.push({m, point});
  }
  for (const {m} of groups) {
    const root = m.getElement();
    const count = m.group.length;
    root.classList.toggle('grouped', count > 1);
    root.querySelector('.mpin-dot').innerHTML = count > 1 ? count : icon('mountain');
    root.title = count > 1 ? count + ' nearby mountains' : byId(m.areaId).name;
    root.setAttribute('aria-label', root.title);
  }
}

function declutterLabels() {
  groupPins();
  const frame = $('#map').getBoundingClientRect();
  const items = mapUI.labeled.map(x => {
    const root = x.m.getElement();
    if (root?.style.display === 'none' || root?.classList.contains('grouped')) return {};
    return { el: root?.querySelector(x.sel), dot: root?.querySelector('.mpin-dot'), p: x.p, sides: x.sides };
  }).filter(x => x.el);
  items.forEach(x => x.el.classList.remove('hide', 'left', 'right'));
  const dots = items.filter(x => x.dot).map(x => ({ r: x.dot.getBoundingClientRect(), p: x.p }));
  const overlap = (a, b) => a.left < b.right + 2 && a.right > b.left - 2 && a.top < b.bottom + 2 && a.bottom > b.top - 2;
  const inside = b => b.left >= frame.left + 2 && b.right <= frame.right - 2 && b.top >= frame.top + 2 && b.bottom <= frame.bottom - 2;
  const placed = [...document.querySelectorAll('.map-btn, .leaflet-control-zoom, .grouped .mpin-dot')].map(el => el.getBoundingClientRect());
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
  const label = await reverseGeocode(lat, lng, towns) || 'Map point';
  state.borrowed = null;
  setOrigin({ lat, lon: lng, label, query: `${lat.toFixed(4)},${lng.toFixed(4)}` });
}

// ---------------------------------------------------------------- Trip Planner
// What's showing now: the month, the day opened in place (or null), the mountain picked for it, and which folds are open.
const cal = { month: '', date: null, picked: '', all: false, why: true, tune: false, limits: [] };

// Everything the planner says about each mountain that's open that day, before this visitor's limits.
const tripCache = new Map();
function tripsOn(date) {
  if (tripCache.has(date)) return tripCache.get(date);
  const trips = state.resorts.flatMap(r => {
    const i = info(r, date);
    if (i.day.status !== 'open') return [];
    const d = driveOf(r);
    const c = state.cond[r.id];
    const g = state.reviews?.[r.id];
    const why = i.shown.kind === 'beginner' ? 'beginner ticket' : `${S.lateDay(i.day)?.kind.toLowerCase() || 'full-day'} ticket`;
    return [{
      id: r.id, name: r.name, short: shortName(r.name),
      cost: i.shown.opt?.price ?? null, price: shortPrice(i),
      ticket: [why, NO_BEGINNER[i.shown.why]].filter(Boolean).join(', '),
      min: d?.minutes ?? null, miles: d ? Math.round(d.miles) : null, approx: !!d?.approx,
      hours: PL.liftHours(i.day), night: i.night, unsure: S.unconfirmed(i.day), deals: i.deals.map(x => x.title),
      ratio: S.trailRatio(c), trails: c?.trailsOpen ?? null, trailsTotal: c?.trailsTotal ?? null,
      ability: g?.ability, best: g?.bestFor || [], mix: g?.mix,
      directions: state.origin ? directionsUrl(state.origin, r) : '',
    }];
  });
  tripCache.set(date, trips);
  return trips;
}

// Until the review guides load there are no difficulty ratings to go by.
const planNow = () => (Object.keys(state.reviews || {}).length ? state.plan : { ...state.plan, level: '' });

function planDay(date) {
  const trips = tripsOn(date);
  return { open: trips.length, list: PL.rankTrips(trips.filter(t => inRange(byId(t.id))), planNow()) };
}

function limitText() {
  if (state.max == null) return 'Any distance';
  return `Up to ${state.unit === 'miles' ? `${state.max} miles` : PL.span(state.max)}`;
}

function plannerView() {
  const has = d => inWindow(d) && hasPlannerData(d);
  const months = PL.monthsBetween(state.today, planningEnd());
  if (!has(cal.date)) cal.date = null;
  if (!months.includes(cal.month)) cal.month = (cal.date || state.today).slice(0, 7);
  const days = new Map();
  const day = d => days.get(d) || days.set(d, planDay(d)).get(d);
  const limits = [...new Set([...DRIVE_CHOICES[state.unit], ...(state.max == null ? [] : [state.max])])].sort((a, b) => a - b);
  return { ...cal, today: state.today, months, has, day, plan: planNow(), prices: state.prices, limits: [...limits, null], limit: state.max, limitText: limitText() };
}

function renderPlanner() {
  const el = $('#tab-planner');
  if (state.today > planningEnd()) {
    el.innerHTML = '<div class="page"><h1 class="serif">Trip Planner</h1><p>The ski season planner reopens November 1. You can still browse mountains and guides.</p></div>';
    return;
  }
  const view = plannerView();
  cal.limits = view.limits;
  el.innerHTML = PL.plannerHTML(view);
}

/**
 * Redraws the planner without moving the page under the visitor: `hold` (a selector) stays at the same height on screen.
 * The control they used keeps the focus, unless `focus` names another.
 */
function redrawPlanner({ hold, focus } = {}) {
  const el = $('#tab-planner');
  const used = el.contains(document.activeElement) ? document.activeElement : null;
  const same = used && (used.id ? `#${used.id}` : ['plan', 'v', 'by'].filter(k => k in used.dataset).map(k => `[data-${k}="${used.dataset[k]}"]`).join(''));
  const before = hold && $(hold, el)?.getBoundingClientRect().top;
  renderPlanner();
  const after = hold && $(hold, el)?.getBoundingClientRect().top;
  if (before != null && after != null) window.scrollBy({ top: after - before, behavior: 'instant' });
  const next = focus || same;
  if (next) $(next, el)?.focus({ preventScroll: true });
}

const dayButton = date => `.cal-grid [data-v="${date}"]`;

function openDay(date) {
  Object.assign(cal, { date, month: date.slice(0, 7), picked: '', all: false });
  if (date !== state.today) delete filters.now;
  state.date = date; // the list, map and details follow along
  savePrefs();
  renderSearch();
  redrawPlanner({ hold: dayButton(date), focus: dayButton(date) });
  $('.cal-day').classList.add('opening');
  const top = $(dayButton(date)).getBoundingClientRect().top - 8;
  window.scrollBy({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

function closeDay() {
  const button = dayButton(cal.date);
  cal.date = null;
  redrawPlanner({ hold: button, focus: button });
  $(button).scrollIntoView({ block: 'nearest' });
}

// While someone changes a time: refresh the day bar and the other time boxes, but leave the one they're using alone.
function refreshTimes() {
  const t = planDay(cal.date).list;
  const trip = t.find(x => x.id === cal.picked) || t[0];
  const box = $('.cal-times');
  const fresh = document.createElement('div');
  fresh.innerHTML = PL.timesHTML(trip, state.plan);
  const parts = '.cal-bar, .cal-sum, .cal-own, .cal-reset';
  const next = $$(parts, fresh);
  $$(parts, box).forEach((el, k) => {
    if (!el.contains(document.activeElement)) el.replaceWith(next[k]);
    else if (document.activeElement.tagName === 'BUTTON') $('input', el).value = $('input', next[k]).value;
  });
}

const PLAN_TAPS = {
  day: v => (v === cal.date ? closeDay() : openDay(v)),
  close: closeDay,
  month: v => { Object.assign(cal, { month: v, date: null }); redrawPlanner({ hold: '.cal-month' }); },
  pick: v => { cal.picked = v; redrawPlanner({ hold: '.cal-picks' }); },
  all: () => { cal.all = !cal.all; redrawPlanner({ hold: '.cal-picks' }); },
  level: v => { state.plan.level = v; cal.picked = ''; redrawPlanner({ hold: '.cal-hard' }); },
  clear: () => {
    state.plan.level = '';
    state.savedMax = state.max ?? state.savedMax; // as with "Browse all mountains", the saved limit is kept for next time
    state.max = null;
    renderSearch();
    redrawPlanner({ focus: dayButton(cal.date) });
  },
  bump: (v, by) => { state.plan[v] = PL.gearMinutes(v, (state.plan[v] ?? PL.GEAR[v]) + by); refreshTimes(); },
  reset: () => { Object.assign(state.plan, { ready: null, pack: null, start: null, stop: null }); $('.cal-owns').focus({ preventScroll: true }); redrawPlanner({ hold: '.cal-times', focus: '.cal-owns' }); },
};

function bindPlanner() {
  const el = $('#tab-planner');
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-plan]');
    if (!b) return;
    PLAN_TAPS[b.dataset.plan](b.dataset.v, Number(b.dataset.by));
    savePrefs();
  });
  el.addEventListener('input', e => {
    const t = e.target;
    const { weight, gear } = t.dataset;
    if (gear) {
      state.plan[gear] = PL.gearMinutes(gear, t.value.trim() ? parseInt(t.value, 10) : null);
      refreshTimes();
    } else if (weight || t.id === 'plan-far') {
      if (weight) state.plan.weights[weight] = Number(t.value);
      else {
        setLimit(cal.limits[t.value]); // the choices as drawn: they stay put while the slider moves
        renderSearch();
      }
      const says = weight ? PL.WEIGHT_WORD[t.value] : limitText();
      t.setAttribute('aria-valuetext', says);
      $(`[data-says="${weight || 'far'}"]`, el).textContent = says;
      $('.cal-grid', el).outerHTML = PL.gridHTML(plannerView());
    }
    savePrefs();
  });
  el.addEventListener('change', e => {
    const { gear, time } = e.target.dataset;
    if (gear) e.target.value = state.plan[gear] ?? '';
    if (time) {
      state.plan[time] = e.target.value === '' ? null : Number(e.target.value);
      refreshTimes();
    }
    savePrefs();
  });
  el.addEventListener('toggle', e => { const { keep } = e.target.dataset; if (keep) cal[keep] = e.target.open; }, true);
  el.addEventListener('keydown', e => { // arrow keys move between days
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    const from = e.target.closest('[data-plan="day"]')?.dataset.v;
    if (!step || !from) return;
    e.preventDefault();
    $(dayButton(S.addDays(from, step)))?.focus();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && state.tab === 'planner' && cal.date && !document.querySelector('dialog[open]')) closeDay();
  });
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
  const soon = all.filter(r => !guides[r.id]);
  const desktop = isDesktop();
  if (desktop && state.guideId && !guides[state.guideId]) state.guideId = null;
  const list = rs => `<ul class="mlist">${rs.map(r => reviewRowHTML(r, guides[r.id])).join('')}</ul>`;
  const levelName = state.level ? RV.LEVEL_NAME[state.level].toLowerCase() : '';
  const empty = !shown.length
    ? `<p class="empty">No guide says it's best for ${levelName} skiers.${soon.length ? ' More guides are on the way.' : ''}</p>`
    : !near.length ? '<p class="empty">None of these guides is within your drive limit. Tap <b>Edit search</b> to raise it.</p>' : '';

  el.innerHTML = `<div class="rsplit">
    <section class="list-pane" id="review-list" aria-label="Review guides">
      <div class="list-head">
        <div class="list-title"><h1 class="serif">Review guides</h1></div>
        <p class="sub">${soon.length ? `${withGuide.length} of ${all.length} mountains so far` : state.max == null ? `All ${all.length} mountains` : `${all.filter(inRange).length} of ${all.length} mountains`} · ${whereText()}</p>
        <div class="chips" role="group" aria-label="Best for">
          <span class="chips-label">Best for</span>
          ${[['', 'All'], ...RV.LEVELS.map(l => [l, RV.LEVEL_NAME[l]])].map(([v, t]) =>
            `<button type="button" class="fchip" data-level="${v}" aria-pressed="${state.level === v}">${v ? levelMark(v) : ''}${t}</button>`).join('')}
        </div>
      </div>
      ${near.length ? list(near) : empty}
      ${soon.length ? `<details class="fold" data-fold2="soon" ${state.folds2.soon ? 'open' : ''}>
        <summary>Guides coming soon <span class="n">${soon.length}</span></summary>
        <ul class="mlist">${soon.map(soonRowHTML).join('')}</ul></details>` : ''}
      <p class="list-foot">Guides sum up reviews, trip reports and each resort's own information in our words. Each one lists its sources and the date it was researched.</p>
    </section>
    <section class="guide-pane" id="guide-pane">${desktop ? (state.guideId ? guideHTML(byId(state.guideId), guides[state.guideId], 'gpane') : guideIntroHTML(near)) : ''}</section>
  </div>`;
}

function reviewRowHTML(r, g) {
  const drive = driveFull(r);
  return `<li><button type="button" class="mrow rrow${state.guideId === r.id && isDesktop() ? ' selected' : ''}" data-g="${esc(r.id)}">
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
  const shown = nearestFirst().filter(r => inRange(r) && state.reviews[r.id] && RV.matchesLevel(state.reviews[r.id], state.level));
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
    return;
  }
  $('#guide-body').innerHTML = guideHTML(r, g, 'guide');
  showSheet('guide');
}

// The full review, as a run of ski posters. It opens only from a mountain's details, over them, and goes back to the same spot.
let reviewFrom = null; // the details behind it, and how far down they were: { box, top }

function openReview(id, button) {
  const r = byId(id);
  const g = state.reviews?.[id];
  if (!r || !g) return;
  const box = button.closest('dialog, #pane-detail');
  reviewFrom = { box, top: box.scrollTop };
  const dlg = $('#review');
  dlg.innerHTML = posterRun(r, g);
  dlg.showModal();
  navOpen('review');
  themeColor(BAR);
  const run = $('.run-scroll', dlg);
  let due = false;
  run.addEventListener('scroll', () => {
    if (due) return;
    due = true;
    requestAnimationFrame(() => { due = false; if (run.isConnected) markPoster(run); }); // it may have closed since
  }, { passive: true });
  for (const type of ['wheel', 'touchstart']) run.addEventListener(type, () => { posterGoal = ''; }, { passive: true });
  markPoster(run);
  $('#review-title').focus({ preventScroll: true });
}

// Names the poster on screen in the top bar, and marks its button in the row below.
function markPoster(run) {
  const posters = $$('.poster', run);
  const line = run.getBoundingClientRect().top + run.clientHeight * 0.4;
  const atEnd = run.scrollTop > 0 && run.scrollTop + run.clientHeight >= run.scrollHeight - 2;
  const now = atEnd ? posters.at(-1) : posters.filter(p => p.getBoundingClientRect().top <= line).at(-1) || posters[0];
  const button = $(`#review [data-go="${now.dataset.poster}"]`);
  if (button.getAttribute('aria-current') === 'true') return;
  $$('#review [data-go]').forEach(b => b.setAttribute('aria-current', String(b === button)));
  $('#review .run-now').textContent = $('h2', now)?.textContent || 'Full review';
  const row = button.parentElement;
  row.scrollLeft = button.offsetLeft - (row.clientWidth - button.offsetWidth) / 2;
}

let posterGoal = ''; // the poster a jump button is heading for, until the visitor scrolls by hand
function goToPoster(id) {
  const run = $('#review .run-scroll');
  const go = () => {
    const top = $(`[data-poster="${id}"]`, run).getBoundingClientRect().top - run.getBoundingClientRect().top + run.scrollTop;
    run.scrollTo({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  posterGoal = id;
  go();
  // The first review opened is still loading its fonts, which changes the posters' heights: aim again once they're in.
  if (document.fonts.status === 'loading') document.fonts.ready.then(() => { if (run.isConnected && posterGoal === id) go(); });
}

function reviewClosed() {
  if (reviewFrom && reviewFrom.box.scrollTop !== reviewFrom.top) reviewFrom.box.scrollTop = reviewFrom.top;
  reviewFrom = null;
  $('#review').innerHTML = '';
}

function guideClosed() {
  if (state.tab === 'reviews' && isDesktop()) return; // the pane keeps showing its guide
  state.guideId = null;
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
        <p class="note">How much each one counts in Explore's Best value order (0 = ignore, 5 = most). The Trip Planner has its own, under What counts most.</p>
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
  let url = shareURL(true);
  if (new URL(url).searchParams.has('from') && !confirm('Include your starting point? Choose Cancel to share without it.')) url = shareURL();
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
      <p><b>Town suggestions</b> use approximate ZIP centers for New England and New York from <a href="https://www.npmjs.com/package/zipcodes">zipcodes 8.0.0</a>, extracted December 25, 2026. Postal names may differ from municipal names. <a href="data/zipcodes-license.txt">License</a></p>
      <p><b>Season passes</b> are checked by hand against the passes' and mountains' own sites${state.passes?.checked ? ` (last ${S.formatShort(state.passes.checked)})` : ''}.
        Each price says who pays it. A discount for another mountain's passholders may only run one way. Multi-day ticket packs, cross-country-only passes and summer passes are left out.</p>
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
  const found = /^\d{5}$/.test(o.query) || COORDS.test(o.query || ''); // a ZIP or a spot on the map: show its town
  return found && o.label ? o.label : o.query || '';
}

function renderSearch() {
  const when = state.date === state.today ? 'Today' : S.formatShort(state.date);
  const range = state.max ? state.max + (state.unit === 'miles' ? ' mi' : ' min') : 'Any drive';
  $('#trip-summary').textContent = [originText(), range, when].join(' · ');
}

// A saved start that never got a town's name (the lookup was down, or it was saved before towns were shown) gets one now.
const MY_LOCATION = 'My location';
async function nameSavedStart() {
  const { label, query, lat, lon } = state.origin || {};
  if (label !== MY_LOCATION) return;
  const town = await reverseGeocode(lat, lon, towns);
  if (!town || state.origin.query !== query) return;
  state.origin.label = town;
  if ($('#origin-input').value === MY_LOCATION) $('#origin-input').value = town;
  savePrefs();
  renderSearch();
}

// A drive limit of the visitor's own, from the search or the planner's slider. The map goes back to the pins inside it.
function setLimit(max) {
  state.max = max;
  state.savedMax = null;
  if (max) { showAllPins = false; $('.all-pins').textContent = 'All pins'; }
}

// A ski date chosen in the search, or sent in a shared link, is the day the planner opens on.
function planFromDate() {
  Object.assign(cal, { month: state.date.slice(0, 7), date: state.date === state.today ? null : state.date, picked: '', all: false });
}

// Keep the form separate from committed results until the user applies it.
let towns = [], refreshTowns;
fetch('data/towns.json').then(r => r.json()).then(rows => {
  towns = rows;
  if (document.activeElement === $('#origin-input')) refreshTowns?.();
}).catch(() => {}); // Manual search stays available.
function openSearch(home, remembered = true) {
  const dialog = $('#trip');
  const form = $('#search');
  const input = $('#origin-input');
  const status = $('#trip-error');
  const def = state.data.defaultOrigin;
  let unit = state.unit;
  let located = null;
  let request = 0;
  const limit = $('#max-input');
  const options = $('#drive-options');
  const drive = limit.closest('.drive');
  function updateOptions(custom) {
    const values = DRIVE_CHOICES[unit];
    options.replaceChildren(new Option('No limit', ''),
      ...values.map(n => new Option(n + ' ' + unit, String(n))),
      new Option('Enter custom ' + unit, 'custom'));
    options.value = custom || (limit.value && !values.includes(Number(limit.value))) ? 'custom' : limit.value;
    drive.classList.toggle('custom', options.value === 'custom');
    limit.required = options.value === 'custom';
    limit.placeholder = limit.required ? 'Enter ' + unit + ' (5 or more)' : 'Any';
    limit.setAttribute('aria-label', 'Max drive in ' + unit);
    options.setAttribute('aria-label', 'Choose max drive in ' + unit);
  }
  options.onchange = () => {
    const custom = options.value === 'custom';
    limit.value = custom ? '' : options.value;
    updateOptions(custom);
    status.textContent = '';
    if (custom) limit.focus();
  };
  limit.oninput = () => {
    if (!matchMedia('(max-width:899px)').matches) updateOptions(false);
  };
  function chooseUnit(value) {
    const custom = drive.classList.contains('custom') && value !== unit;
    unit = value;
    updateOptions(custom);
    $$('#unit-seg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.unit === unit)));
  }
  function busy(value) {
    for (const el of form.elements) el.disabled = value;
  }
  dialog.classList.toggle('home', home);
  $('#cancel-trip').hidden = home;
  $('#trip-title').textContent = home ? 'Find your mountain' : 'Edit your search';
  $('.search-btn span').textContent = home ? 'Search mountains' : 'Apply changes';
  input.value = remembered ? originText() : ''; // a first-time visitor starts with an empty box
  $('#max-input').value = state.max ?? '';
  const date = $('#date-input');
  date.min = state.today;
  date.max = state.today > planningEnd() ? state.today : planningEnd();
  date.value = state.date;
  chooseUnit(unit);
  status.textContent = '';
  busy(false);
  function dismiss() {
    request++;
    dialog.close();
  }
  dialog.onclose = () => { request++; }; // the back button closes it too: drop any lookup still running
  dialog.oncancel = e => { e.preventDefault(); if (!home) dismiss(); };
  $('#cancel-trip').onclick = dismiss;
  $$('#unit-seg button').forEach(b => b.onclick = () => chooseUnit(b.dataset.unit));
  const list = $('#town-list');
  let active = -1;
  function hideTowns() {
    active = -1;
    list.hidden = true;
    input.setAttribute('aria-expanded','false');
    input.removeAttribute('aria-activedescendant');
  }
  function pickTown(row) {
    const [label,query,lat,lon] = row;
    located = query === def.query ? def : {label,query,lat,lon};
    input.value = label;
    hideTowns();
    input.blur();
  }
  function suggest() {
    hideTowns();
    const normalize = s => s.toLowerCase().replace(/[.,]/g,'').replace(/\s+/g,' ').trim();
    const term = normalize(input.value);
    if (!term || located || document.activeElement !== input) return;
    const matches = towns.filter(([label,zip]) => zip.startsWith(term) || normalize(label).startsWith(term));
    const seen = new Set();
    const more = [];
    const first = matches.filter(row => {
      const name = row[0].slice(0,-6);
      if (seen.has(name)) { more.push(row); return false; }
      seen.add(name);
      return true;
    });
    list.replaceChildren();
    for (const row of first.concat(more).slice(0,20)) {
      const option = document.createElement('div');
      option.id = 'town-' + row[1];
      option.setAttribute('role','option');
      option.textContent = row[0];
      option.onclick = e => { e.stopPropagation(); pickTown(row); };
      list.append(option);
    }
    list.scrollTop = 0;
    list.hidden = !list.childElementCount;
    input.setAttribute('aria-expanded',String(!list.hidden));
  }
  hideTowns();
  list.onmousedown = e => e.preventDefault();
  input.onblur = hideTowns;
  refreshTowns = suggest;
  input.oninput = () => { located = null; status.textContent = ''; suggest(); };
  input.onkeydown = e => {
    if (e.isComposing) return;
    if (list.hidden && e.key === 'ArrowDown') suggest();
    if (list.hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); hideTowns(); return; }
    if (e.key === 'Enter' && active >= 0) {
      e.preventDefault();
      list.children[active].click();
      return;
    }
    if (!['ArrowUp','ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const items = [...list.children];
    active = e.key === 'ArrowDown' ? (active+1)%items.length : (active<=0 ? items.length-1 : active-1);
    items.forEach((item,i) => item.setAttribute('aria-selected',String(i===active)));
    input.setAttribute('aria-activedescendant',items[active].id);
    items[active].scrollIntoView({block:'nearest'});
  };

  $('#locate-btn').onclick = () => {
    if (!navigator.geolocation) { status.textContent = 'Location unavailable. Enter a ZIP or town.'; return; }
    const id = ++request;
    busy(true);
    status.textContent = 'Finding your location…';
    navigator.geolocation.getCurrentPosition(async pos => {
      if (id !== request) return;
      const {latitude:lat, longitude:lon} = pos.coords;
      status.textContent = 'Finding your town…';
      const label = await reverseGeocode(lat, lon, towns) || MY_LOCATION;
      if (id !== request) return;
      located = {lat, lon, label, query:lat.toFixed(4)+','+lon.toFixed(4)};
      input.value = located.label;
      status.textContent = '';
      busy(false);
    }, () => {
      if (id !== request) return;
      status.textContent = 'Location unavailable. Enter a ZIP or town.';
      busy(false);
    }, {timeout:12000, maximumAge:0});
  };
  function apply(origin, all) {
    dismiss();
    if (all) { // every mountain, for now: the saved limit is kept for next time
      state.savedMax = state.max ?? state.savedMax;
      state.max = null;
    } else {
      state.borrowed = null; // a search of their own replaces what a shared link brought
      state.unit = unit;
      setLimit(Number($('#max-input').value) || null);
    }
    state.date = inWindow(date.value) ? date.value : state.today;
    if (state.date !== state.today) delete filters.now;
    delete filters.area;
    if (all) {
      filters = {};
      showAllPins = true;
      $('.all-pins').textContent = 'Open only';
      $('.split').classList.remove('wide');
      $('[data-wide]').textContent = 'Full map';
    }
    planFromDate();
    if (home || all) state.tab = 'mountains';
    setOrigin({...origin});
    showTab(state.tab);
    toTop();
    $('#edit-trip').focus({preventScroll:true});
  }
  $('#browse').onclick = () => apply(located || state.origin || def, true);
  async function validateTrip(search) {
    hideTowns();
    status.textContent = '';
    const q = input.value.trim();
    if (!q) {
      status.textContent = 'Enter a ZIP, town or address.';
      input.focus();
      return;
    }
    if (/^[\d\s-]+$/.test(q) && !/^\d{5}$/.test(q)) {
      status.textContent = 'Enter a five-digit ZIP code, including any leading zero.';
      input.focus();
      return;
    }
    let origin = located || (q === originText() || q === state.origin?.query ? state.origin :
      q === def.query || q === def.label ? def : null);
    if (!origin) {
      const id = ++request;
      busy(true);
      status.textContent = 'Checking your starting point…';
      try {
        const place = await geocode(q);
        if (id !== request) return;
        origin = {...place, query:q};
      } catch {
        if (id !== request) return;
        busy(false);
        status.textContent = 'Could not verify this location. Check the ZIP or include the town and state.';
        input.focus();
        return;
      }
      busy(false);
    }
    located = origin;
    input.value = origin.label || q;
    status.textContent = '';
    if (!form.reportValidity()) return;
    if (search) apply(origin, false);
    else status.textContent = 'Check the location above, then tap ' + $('.search-btn span').textContent + '.';
  }
  form.oninput = () => { status.textContent = ''; };
  form.onkeydown = e => {
    if (e.defaultPrevented || e.key !== 'Enter' || e.isComposing || !e.target.matches('input')) return;
    e.preventDefault();
    if (!e.repeat) validateTrip(false);
  };
  form.onsubmit = e => { e.preventDefault(); validateTrip(false); };
  $('.search-btn').onclick = () => validateTrip(true);
  dialog.showModal();
  if (!home) navOpen('trip');
  $('#trip-title').focus({preventScroll:true});
  dialog.scrollTop = 0;
}

function renderAll() {
  rankCache.clear();
  tripCache.clear();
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

// Explore controls are session-only. Ranking preferences and stars keep their existing storage.
let showAllPins=false;
let filters = {}, bounds = null;
const selected = new Set();
const flags = {open:'Open on ski date', now:'Open now', night:'Night skiing', deals:'Ticket deals', saved:'Saved only',
  beginner:'Beginner', intermediate:'Intermediate', advanced:'Advanced', rentals:'Rentals', lessons:'Lessons',
  food:'Food', childcare:'Childcare', lodging:'Lodging', area:'Map area'};
const limits = {price:'Max ticket $', trails:'Min open trails', lifts:'Min open lifts'};
function matches({r,i,inR}) {
  if (!inR && !isFav(r.id)) return false; // past the drive limit only favorites show
  const g=state.reviews?.[r.id], c=state.cond[r.id];
  return Object.entries(filters).every(([key,v])=>{
    switch(key){
      case 'open': return i.day.status==='open' && !S.unconfirmed(i.day);
      case 'now': return state.date===state.today && i.day.status==='open' && !S.unconfirmed(i.day) && S.runningHours(i.day, S.minutesNowET());
      case 'night': return i.night;
      case 'deals': return i.deals.length;
      case 'saved': return isFav(r.id);
      case 'area': return bounds?.contains([r.lat,r.lon]);
      case 'price': return i.shown.opt?.price != null && i.shown.opt.price <= v;
      case 'trails': case 'lifts': return c?.[key+'Open']!=null && c[key+'Open']>=v;
      case 'beginner': case 'intermediate': case 'advanced': return g?.bestFor.includes(key);
      default: return (g?.kit?.[key] || g?.amenities?.[key])?.[0]===true;
    }
  });
}
function panel(title,html) {
  const d=$('#extras');
  d.innerHTML='<form method="dialog"><button class="icon-btn dismiss" aria-label="Close">×</button></form><h2 id="extra-title" class="serif">'+title+'</h2>'+html;
  if (!d.open) d.showModal();
  d.scrollTop = 0;
  navOpen('extras');
}
function filterPanel(){
  panel('Filter mountains',`<form id="refine">
    ${[['When & where','open now night deals saved'],['Best for','beginner intermediate advanced'],['Amenities','rentals lessons food childcare lodging']].map(([name,keys])=>
      `<fieldset><legend>${name}</legend>${keys.split(' ').map(k=>`<label><input type="checkbox" name="${k}" ${filters[k]?'checked':''} ${k==='now'&&state.date!==state.today?'disabled':''}>${flags[k]}</label>`).join('')}</fieldset>`).join('')}
    <div class="numbers">${Object.entries(limits).map(([k,t])=>`<label>${t}<input type="number" min="0" name="${k}" value="${filters[k]??''}"></label>`).join('')}</div>
    <p class="note">Prices include advertised starting rates. Trail and lift counts use the latest reports. Missing values are excluded when filtered.</p>
    <div class="uxbar"><button class="btn primary">Apply filters</button><button type="button" class="tool" data-reset>Reset</button></div></form>`);
  $('#refine').onsubmit=e=>{
    e.preventDefault();
    const next=filters.area?{area:true}:{};
    for(const [k,v] of new FormData(e.target)) if(v!=='') next[k]=k in limits?Number(v):true;
    filters=next; $('#extras').close(); renderMountains();
  };
}
function compareTrips(){
  const cap = t => t && t[0].toUpperCase() + t.slice(1);
  const cell = v => esc(String(v ?? '')).replace(/(\d) (AM|PM|min|mi|hr)\b/g, '$1&nbsp;$2') || '—'; // so "9 PM" never splits
  const picks = [...selected].map(byId);
  const rows = picks.map(r=>{
    const i=info(r,state.date), c=state.cond[r.id], g=state.reviews?.[r.id];
    return [driveFull(r),shortPrice(i),S.hoursText(i.day).replaceAll(' · ','\n'),c?.trailsOpen,c?.liftsOpen,i.night?'Yes':'None listed',
      cap(g?.bestFor.join(', ')),i.deals.map(d=>d.title).join(', '),cap(reportWhen(c)?.text),S.formatShort(r.lastChecked)];
  });
  // On a phone each label sits above its row, so the mountains get the full width. The roles keep it a table for screen readers.
  panel('Compare · '+S.formatShort(state.date),`<table class="cmp" role="table" style="--n:${picks.length}">
    <thead role="rowgroup"><tr role="row"><td role="cell"></td>${picks.map(r=>`<th scope="col" role="columnheader">${esc(r.name)}</th>`).join('')}</tr></thead>
    <tbody role="rowgroup">${['Drive','Ticket','Ski hours','Trails open','Lifts open','Night','Best for','Deals','Report','Ticket check'].map((name,n)=>
    `<tr role="row"><th scope="row" role="rowheader">${name}</th>${rows.map(row=>`<td role="cell">${cell(row[n])}</td>`).join('')}</tr>`).join('')}</tbody></table>
    <p class="note">— Unavailable. Terrain reflects the latest report, even for future dates. + indicates a starting price.</p>
    <button class="tool" data-clearcompare>Clear selection</button>`);
}
function toTop() {
  $('#list-pane').scrollTop = 0;
  window.scrollTo(0, 0);
}
function bindExplore(){
  document.addEventListener('click',e=>{
    const b=e.target.closest('button'); if(!b)return;
    const d=b.dataset;
    if('filter' in d)filterPanel();
    if('saved' in d){$('.split').classList.remove('wide'); $('[data-wide]').textContent='Full map'; filters={saved:true}; showTab('mountains'); toTop();}
    if('reset' in d||'remove' in d){
      if('reset' in d)filters={};else delete filters[d.remove];
      $('#extras').close();renderMountains();
    }
    if('pick' in d){
      if(selected.has(d.pick))selected.delete(d.pick);
      else if(selected.size<3)selected.add(d.pick);
      else return panel('Three mountains selected','Remove one or compare your current picks.<button class="btn" data-compare>Compare</button>');
      b.setAttribute('aria-pressed',String(selected.has(d.pick)));
      b.textContent=selected.has(d.pick)?'✓ Selected':'＋ Compare';
      $('#tray').hidden=!selected.size;
      $('#tray span').textContent=selected.size;
    }
    if('compare' in d)compareTrips();
    if('clearcompare' in d){selected.clear();$('#extras').close();$('#tray').hidden=true;renderList();}
    if ('recenter' in d && mapUI.map && state.origin) {
      const { lat, lon } = state.origin;
      const map = mapUI.map;
      map.closePopup();
      map.stop();
      map.invalidateSize({ pan: false });
      map.setView([lat, lon], map.getZoom(), { animate: false });
      declutterLabels();
    }
    if('area' in d && mapUI.map){bounds=mapUI.map.getBounds();filters.area=true;renderMountains();}
    if('wide' in d){$('.split').classList.toggle('wide');b.textContent=$('.split').classList.contains('wide')?'Show list':'Full map';mapUI.map?.invalidateSize();}
  });
  const pane=$('#mountain-map');
  const allPins=document.createElement('button');
  allPins.className='tool all-pins';
  allPins.textContent='All pins';
  allPins.onclick=()=>{showAllPins=!showAllPins;allPins.textContent=showAllPins?'Open only':'All pins';renderMap();};
  const menu = $('#map-menu');
  $('#map-options').onclick = () => {
    if (!state.picking) { menu.showModal(); navOpen('map-menu'); return; }
    state.picking = false;
    updateSetStart();
  };
  $('#map-actions').append(allPins);
  $('#map-actions').onclick = e => { if (e.target.closest('button')) menu.close(); };
  const handle=$('#resize-map');
  handle.onpointerdown=e=>{
    handle.setPointerCapture(e.pointerId);
    const start=e.clientY,h=pane.offsetHeight;
    handle.onpointermove=ev=>{
      pane.style.setProperty('--map-height',Math.min(innerHeight*.72,Math.max(280,h+ev.clientY-start))+'px');
      mapUI.map?.invalidateSize();
    };
  };
  handle.onlostpointercapture=()=>{handle.onpointermove=null;};

  $('#list-pane').addEventListener('mouseover',e=>{
    const id=e.target.closest('li')?.querySelector('.mrow')?.dataset.r;
    mapUI.labeled.forEach(({m})=>m.getElement()?.classList.toggle('hovered',!!id&&m.group?.includes(id)));
  });
  $('#list-pane').onmouseleave=()=>mapUI.labeled.forEach(({m})=>m.getElement()?.classList.remove('hovered'));
}

function bindControls() {
  bindExplore();
  const toggle = $('#map-toggle');
  toggle.addEventListener('click', () => {
    const expand = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', String(expand));
    $('span', toggle).textContent = expand ? 'Hide map' : 'Show map';
    if (!expand && state.picking) {
      state.picking = false;
      updateSetStart();
    }
    if (expand) renderMap();
  });
  $$('[data-icon]').forEach(el => { el.outerHTML = icon(el.dataset.icon); });

  $('#edit-trip').onclick = () => openSearch(false);
  // A tap anywhere on a field box goes to its input.
  $$('.field').forEach(f => f.addEventListener('click', e => {
    if (e.target.closest('button, input, select')) return;
    const inp = $('input', f);
    if (inp === $('#max-input') && !inp.offsetWidth) { $('#drive-options').focus(); return; }
    inp.focus();
    if (inp.type === 'date') try { inp.showPicker(); } catch { /* not supported */ }
  }));

  $$('.tabs button').forEach(b => b.addEventListener('click', () => { showTab(b.dataset.tab); window.scrollTo(0, 0); }));
  $('#sources-btn').addEventListener('click', () => { renderSources(); showSheet('sources'); });

  // Clicks anywhere: open a mountain, open or close a sheet.
  document.addEventListener('click', e => {
    const closer = e.target.closest('[data-close]');
    if (closer) { navClose(closer.dataset.close); return; }
    const fav = e.target.closest('[data-fav]');
    if (fav) { toggleFav(fav.dataset.fav); return; }
    const favName = e.target.closest('[data-favlinks]');
    if (favName) { toggleFavLinks(favName.dataset.favlinks); return; }
    const link = e.target.closest('[data-link]');
    if (link) { openPass(link.dataset.link, link.dataset.pass, link.dataset.d); return; }
    const age = e.target.closest('[data-age]');
    if (age) { pickAge(age.dataset.age, age); return; }
    const stub = e.target.closest('[data-stub]');
    if (stub) { openDetail(stub.dataset.stub, lift.date); return; }
    if (e.target.closest('[data-open="options"]')) { openOptions(); return; }
    const lvl = e.target.closest('[data-level]');
    if (lvl) { state.level = lvl.dataset.level; savePrefs(); renderReviews(); return; }
    const col = e.target.closest('[data-csort]');
    if (col) { sortCompare(RV.nextSort(sortNow(), col.dataset.csort)); return; }
    const map = e.target.closest('.map-toggle');
    if (map) { toggleMapMenu(map); return; }
    const g = e.target.closest('[data-g]');
    if (g) { openGuide(g.dataset.g); return; }
    const full = e.target.closest('[data-full]');
    if (full) { openReview(full.dataset.full, full); return; }
    const go = e.target.closest('[data-go]');
    if (go) { goToPoster(go.dataset.go); return; }
    const jump = e.target.closest('[data-jump]');
    if (jump) { scrollGuideTo(jump.dataset.jump); return; }
    const t = e.target.closest('.mrow[data-r], .fav-link[data-r], .to-detail[data-r]');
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

  bindPlanner();

  $('#set-start').addEventListener('click', () => { state.picking = !state.picking; updateSetStart(); });

  // Sheets: a tap on the dimmed backdrop closes them; Escape or a close button goes through the same path.
  $$('dialog.sheet, #trip, #map-menu, #pass, #review').forEach(dlg => {
    if (dlg.matches('.sheet')) dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('close', () => {
      if (dlg.id === 'guide') guideClosed();
      if (dlg.id === 'pass' && !dlg.open) { lift?.map?.remove(); lift = null; dlg.innerHTML = ''; } // this event comes late: it may be open again
      if (dlg.id === 'review' && !dlg.open) reviewClosed();
      themeColor(lift && !$('#pass-detail').open ? lift.scheme.bg : PAPER);
      if (dlg.dataset.quiet) { delete dlg.dataset.quiet; return; }
      if (navStack.at(-1) === dlg.id) history.back();
      else { const k = navStack.indexOf(dlg.id); if (k >= 0) navStack.splice(k, 1); }
    });
  });
  window.addEventListener('popstate', () => {
    const kind = navStack.pop();
    if (kind) hideOverlay(kind);
  });

  // Refresh "today" when the date rolls over or the tab comes back into view.
  function refreshDay() {
    if (document.visibilityState === 'visible' && S.todayET() !== state.today) {
      state.today = S.todayET();
      if (!inWindow(state.date)) state.date = state.today;
      renderAll();
    }
  }
  document.addEventListener('visibilitychange', refreshDay);
  setInterval(refreshDay, 60000);
}

// ---------------------------------------------------------------- boot
async function init() {
  const { shared, from: fromParam } = loadPrefs();
  // Keep the address plain, so a refresh, bookmark or home screen icon starts at the opening page.
  try { history.replaceState(history.state, '', location.pathname); } catch { /* file:// etc. */ }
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
  planFromDate();
  loadReviews().then(() => {
    $$('[data-review]').forEach(el => { el.outerHTML = reviewHTML(byId(el.dataset.review)); });
    if (state.guideId && !state.reviews[state.guideId]) state.guideId = null;
    if (state.tab === 'reviews') renderReviews();
    tripCache.clear(); // the planner's trips include each guide's ratings
    if (state.tab === 'planner') redrawPlanner();
    if (state.tab === 'mountains' && Object.keys(filters).length) renderMountains();
    if (state.guideId && !(state.tab === 'reviews' && isDesktop())) openGuide(state.guideId);
  });
  document.body.dataset.tab = state.tab;
  $$('.tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === state.tab)));
  $$('[data-panel]').forEach(p => { p.hidden = p.dataset.panel !== state.tab; });

  if (!shared) {
    const remembered = !!state.origin;
    state.origin ||= {...state.data.defaultOrigin};
    openSearch(true, remembered);
    nameSavedStart();
    return;
  }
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
