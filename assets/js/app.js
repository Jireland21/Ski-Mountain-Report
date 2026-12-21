import * as S from './schedule.js';
import { fetchWeather, describeEvent } from './weather.js';
import { geocode, reverseGeocode, driveTimes, directionsUrl, estimateDrive, rangeRadiusMiles } from './geo.js';

const PLAN_DAYS = 14;
const RANGES = { minutes: { min: 15, max: 240, step: 5 }, miles: { min: 10, max: 200, step: 5 } };
const PREFS_KEY = 'smr:prefs:v1';
const TOP_N = 3;
const TABS = ['today', 'planner', 'map', 'deals'];
const DEFAULT_WEIGHTS = { price: 5, trails: 3, extras: 1 };
// Mountains whose season hasn't started (or has ended) go in a folded list at the bottom of Today.
const NOT_IN_SEASON = new Set(['tbd', 'before-season', 'after-season']);
const METERS_PER_MILE = 1609.344;

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const state = {
  data: null,
  resorts: [],
  cond: {},
  condMeta: null,
  origin: null,
  drives: {},
  drivesLive: false,
  unit: 'minutes',
  max: null,
  mainer: true,
  tab: 'today',
  sort: 'best',
  plannerView: 'best',
  weights: { ...DEFAULT_WEIGHTS },
  today: S.todayET(),
  weather: {},
  calDay: null, // the calendar day whose top 3 is shown
  mapDate: null,
  folds: { notYet: false, outside: false },
};

// ---------------------------------------------------------------- prefs & URL
function loadPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
    for (const k of ['unit', 'max', 'mainer', 'sort', 'plannerView', 'tab']) if (p[k] !== undefined) state[k] = p[k];
    if (p.weights) state.weights = { ...state.weights, ...p.weights };
    if (p.origin?.lat) state.origin = p.origin;
  } catch { /* ignore */ }
  const q = new URLSearchParams(location.search);
  if (q.get('unit') === 'miles' || q.get('unit') === 'minutes') state.unit = q.get('unit');
  if (q.has('max')) state.max = q.get('max') === 'any' ? null : Number(q.get('max')) || null;
  if (TABS.includes(q.get('tab'))) state.tab = q.get('tab');
  if (q.has('resident')) state.mainer = q.get('resident') !== '0';
  if (!TABS.includes(state.tab)) state.tab = 'today';
  return q.get('from');
}

function savePrefs() {
  const { unit, max, mainer, sort, plannerView, tab, weights, origin } = state;
  try { localStorage.setItem(PREFS_KEY, JSON.stringify({ unit, max, mainer, sort, plannerView, tab, weights, origin })); } catch { /* ignore */ }
  syncURL();
}

function shareURL() {
  const q = new URLSearchParams();
  const def = state.data?.defaultOrigin;
  if (state.origin && (!def || state.origin.query !== def.query)) q.set('from', state.origin.query || `${state.origin.lat.toFixed(4)},${state.origin.lon.toFixed(4)}`);
  if (state.unit !== 'minutes') q.set('unit', state.unit);
  if (state.max != null) q.set('max', String(state.max));
  if (state.tab !== 'today') q.set('tab', state.tab);
  if (!state.mainer) q.set('resident', '0');
  const qs = q.toString();
  return `${location.origin}${location.pathname}${qs ? '?' + qs : ''}`;
}

function syncURL() {
  try { history.replaceState(null, '', shareURL()); } catch { /* file:// etc. */ }
}

// ---------------------------------------------------------------- derived data
const byId = id => state.resorts.find(r => r.id === id);

function info(r, date) {
  const cond = state.cond[r.id];
  const day = S.resolveDay(r, date, cond, state.today);
  const allDeals = S.dealsFor(r, date, day);
  // Packages (lodging, multi-day packs) are listed but don't count as a day's lift-ticket deal.
  const deals = allDeals.filter(d => d.type !== 'package' && S.dealEligible(d, { mainer: state.mainer }));
  const cheapest = S.cheapestFor(day, allDeals, { mainer: state.mainer });
  // Ranking, sorting, the calendar and the map use the cheapest full-day ticket; details also show cheaper partial-day tickets.
  const fullDay = S.cheapestFor(day, allDeals, { mainer: state.mainer, fullDay: true });
  return { day, allDeals, deals, cheapest, fullDay, varies: S.priceVaries(day), night: S.hasNight(day) };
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
  const key = `${date}|${state.mainer}|${state.max}|${state.unit}|${JSON.stringify(state.weights)}|${state.drivesLive}`;
  if (rankCache.has(key)) return rankCache.get(key);
  const candidates = state.resorts.filter(inRange).map(resort => {
    const i = info(resort, date);
    return { resort, day: i.day, cheapest: i.fullDay, deals: i.deals, ratio: S.trailRatio(state.cond[resort.id]), drive: driveOf(resort) };
  });
  const ranked = S.rankCandidates(candidates, state.weights);
  rankCache.set(key, ranked);
  return ranked;
}

function nextOpen(r, fromDate, maxDays = 30) {
  for (let i = 1; i <= maxDays; i++) {
    const d = S.addDays(fromDate, i);
    if (S.resolveDay(r, d, state.cond[r.id], state.today).status === 'open') return d;
  }
  return null;
}

function upcomingDeals(r, fromDate, days = 21, limit = 2) {
  // Skip deals already running on fromDate: the details list those above.
  const seen = new Set(S.dealsFor(r, fromDate, S.resolveDay(r, fromDate, state.cond[r.id], state.today)).map(d => d.id));
  const out = [];
  for (let i = 1; i <= days && out.length < limit; i++) {
    const date = S.addDays(fromDate, i);
    const day = S.resolveDay(r, date, state.cond[r.id], state.today);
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

// Compact price for rows, calendar cells and map pins: "$94+" means "from $94", "~$30" an estimate.
function cellPrice(opt) {
  return `${opt.est ? '~' : ''}${S.fmtPrice(opt.price)}${opt.from ? '+' : ''}`;
}

// The full-day price for a row, pin or calendar cell, or a stand-in when there isn't one.
function shortPrice(i) {
  if (i.day.status !== 'open') return '';
  if (i.fullDay) return cellPrice(i.fullDay);
  return i.varies ? 'Varies' : '';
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

function driveText(r) {
  const d = driveOf(r);
  if (!d) return '';
  return `<b>${d.approx ? '~' : ''}${d.minutes} min</b> · ${d.approx ? '~' : ''}${Math.round(d.miles)} mi`;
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

function dayTag(date) {
  if (date === state.today) return 'Today';
  if (date === S.addDays(state.today, 1)) return 'Tomorrow';
  return '';
}

function reportWhen(c) {
  if (!c?.reportDate) return null;
  const time = c.reportTime ? S.fmtTime(c.reportTime) : '';
  if (c.reportDate === state.today) return { text: `Today${time ? ' ' + time : ''}`, stale: false };
  if (c.reportDate === S.addDays(state.today, -1)) return { text: `Yesterday${time ? ' ' + time : ''}`, stale: false };
  return { text: S.formatDay(c.reportDate), stale: true };
}

function toMin(hhmm) { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; }

function statusChip(r, day, date) {
  if (day.status === 'open') {
    if (date === state.today) {
      const nowM = S.minutesNowET();
      const start = day.sessions.map(s => s.start).sort()[0];
      const end = day.sessions.map(s => s.end).sort().at(-1);
      const tentative = day.sessions.every(s => s.tentative);
      if (tentative) return `<span class="chip tbd">Likely open</span>`;
      if (!start || !end || day.sessions.some(s => !s.start || !s.end)) return `<span class="chip open">Open today</span>`;
      if (nowM < toMin(start)) return `<span class="chip soon">Opens ${S.fmtTime(start)}</span>`;
      if (nowM >= toMin(end)) return `<span class="chip closed">Closed for today</span>`;
      return `<span class="chip open">Open until ${S.fmtTime(end)}</span>`;
    }
    return `<span class="chip open">Open</span>`;
  }
  if (day.status === 'before-season') return `<span class="chip soon">${esc(day.label)}</span>`;
  if (day.status === 'tbd') return `<span class="chip tbd">${esc(day.label)}</span>`;
  if (day.status === 'after-season') return `<span class="chip closed">${esc(day.label)}</span>`;
  return `<span class="chip closed">${date === state.today ? 'Closed today' : esc(day.label || 'Closed')}</span>`;
}

function dealClass(d) {
  return { llbean: 'bean', night: 'night', free: 'free', info: 'info' }[d.type] || '';
}

function dealItem(d, extra = '') {
  const ineligible = !S.dealEligible(d, { mainer: state.mainer });
  const req = d.requires === 'maine-resident' ? '<span class="req">Maine residents only</span>' : '';
  const price = d.price != null ? ` · <b style="display:inline">${S.fmtPrice(d.price)}</b>` : '';
  return `<li class="deal-item ${dealClass(d)} ${ineligible ? 'dim' : ''}">${extra}<b>${esc(d.title)}${price}</b>${esc(d.summary)} ${req}
    ${d.url ? `<a href="${esc(d.url)}" target="_blank" rel="noopener">Details ↗</a>` : ''}</li>`;
}

function emptyRange() {
  return '<p class="empty">No mountains within your drive range. Widen the range above.</p>';
}

// ---------------------------------------------------------------- Today tab
function renderToday() {
  const el = $('#tab-today');
  const date = state.today;
  const ranked = rankFor(date);
  const pos = new Map(ranked.map((c, idx) => [c.resort.id, idx]));
  const rows = state.resorts.map(r => ({ r, i: info(r, date), inR: inRange(r) }));

  const driveMin = x => driveOf(x.r)?.minutes ?? 1e9;
  const sorters = {
    best: (a, b) => (pos.get(a.r.id) ?? 1e6) - (pos.get(b.r.id) ?? 1e6) || driveMin(a) - driveMin(b),
    drive: (a, b) => driveMin(a) - driveMin(b),
    price: (a, b) => (a.i.fullDay?.price ?? 1e6) - (b.i.fullDay?.price ?? 1e6) || driveMin(a) - driveMin(b),
    trails: (a, b) => (S.trailRatio(state.cond[b.r.id]) ?? -1) - (S.trailRatio(state.cond[a.r.id]) ?? -1),
    name: (a, b) => a.r.name.localeCompare(b.r.name),
  };
  rows.sort(sorters[state.sort] || sorters.best);
  const main = rows.filter(x => x.inR && !NOT_IN_SEASON.has(x.i.day.status));
  const notYet = rows.filter(x => x.inR && NOT_IN_SEASON.has(x.i.day.status));
  const outside = rows.filter(x => !x.inR);
  const openCount = main.filter(x => x.i.day.status === 'open').length;
  const list = (xs, cls = '') => `<ul class="rows ${cls}">${xs.map(x => rowHTML(x.r, x.i, date)).join('')}</ul>`;
  const overSeason = notYet.some(x => x.i.day.status === 'after-season');

  el.innerHTML = `
    <div class="toolbar">
      <span class="count">${S.formatDay(date)} · <b>${openCount}</b> open today in your range</span>
      <label class="sort">Sort
        <select id="sort-select">
          ${[['best', 'Best value'], ['drive', 'Drive time'], ['price', 'Price'], ['trails', '% trails open'], ['name', 'Name']]
            .map(([v, t]) => `<option value="${v}" ${state.sort === v ? 'selected' : ''}>${t}</option>`).join('')}
        </select>
      </label>
    </div>
    ${main.length ? list(main) : notYet.length ? '<p class="empty">No mountain in your range has started its season yet.</p>' : emptyRange()}
    ${notYet.length ? `<details class="fold" data-fold="notYet" ${state.folds.notYet ? 'open' : ''}>
      <summary>${overSeason ? 'Not open this season' : 'Not open yet'} <span class="n">${notYet.length}</span></summary>${list(notYet)}</details>` : ''}
    ${outside.length ? `<details class="fold" data-fold="outside" ${state.folds.outside ? 'open' : ''}>
      <summary>Outside your drive range <span class="n">${outside.length}</span></summary>${list(outside, 'far')}</details>` : ''}
    <p class="explain">Price is today's full-day adult lift ticket; <b>$94+</b> is the lowest online price if you buy early. Tap a mountain for hours, conditions, deals and weather.</p>
  `;
  $('#sort-select', el).addEventListener('change', e => { state.sort = e.target.value; savePrefs(); renderToday(); });
  $$('details.fold', el).forEach(d => d.addEventListener('toggle', () => { state.folds[d.dataset.fold] = d.open; }));
}

function rowHTML(r, i, date) {
  const price = shortPrice(i);
  return `<li><button type="button" class="row" data-r="${esc(r.id)}" data-d="${date}">
    <span class="row-main"><span class="name">${esc(r.name)}</span>${statusChip(r, i.day, date)}</span>
    <span class="row-side"><span class="price">${price || '<span class="none">—</span>'}</span><span class="drive">${driveShort(r)}</span></span>
    <span class="chev" aria-hidden="true">›</span>
  </button></li>`;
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
    const icon = ev.kind === 'snow' ? '❄️' : ev.kind === 'mix' ? '🌨️' : ev.kind === 'freezing rain' ? '🧊' : '🌧️';
    return `<li class="${cls}">${icon} ${esc(de.text)} · ${esc(de.amount)}<span class="note">${esc(de.chance)}</span></li>`;
  });
  return `
    <div class="wx-top">
      <div class="wx-now"><span class="t">${s.nowF ?? '–'}°</span><span class="note">now</span></div>
      <div class="wx-days">${days}</div>
    </div>
    <ul class="wx-events">${events.length ? events.join('') : '<li class="rain">No rain or snow in the forecast for the next 5 days</li>'}</ul>
    <div class="wx-foot">National Weather Service forecast for the base area${s.elevationFt ? ` (forecast elevation ~${s.elevationFt.toLocaleString()} ft)` : ''} · <a href="${nwsLink}" target="_blank" rel="noopener">full forecast ↗</a></div>`;
}

// ---------------------------------------------------------------- Planner tab
function renderPlanner() {
  const el = $('#tab-planner');
  const dates = S.dateRange(state.today, PLAN_DAYS);
  if (!dates.includes(state.calDay)) state.calDay = state.today;
  el.innerHTML = `
    <div class="planner-head">
      <div class="seg" id="plan-seg" role="group" aria-label="Planner view">
        <button type="button" data-view="best" aria-pressed="${state.plannerView === 'best'}">Best by day</button>
        <button type="button" data-view="calendar" aria-pressed="${state.plannerView === 'calendar'}">Calendar</button>
      </div>
      <button type="button" class="btn small ghost" id="weights-btn">⚙ Ranking</button>
    </div>
    <div id="plan-body">${planBodyHTML(dates)}</div>`;

  $$('#plan-seg button', el).forEach(b => b.addEventListener('click', () => { state.plannerView = b.dataset.view; savePrefs(); renderPlanner(); }));
  $('#weights-btn', el).addEventListener('click', openSettings);
  $('#plan-body', el).addEventListener('click', e => {
    const day = e.target.closest('[data-cal]');
    if (day) { state.calDay = day.dataset.cal; refreshPlanBody(); return; }
    const t = e.target.closest('[data-r][data-d]');
    if (t) openDetail(t.dataset.r, t.dataset.d);
  });
}

function planBodyHTML(dates) {
  return state.plannerView === 'calendar' ? calendarHTML(dates) : bestByDayHTML(dates);
}

function refreshPlanBody() {
  const body = $('#plan-body');
  if (body) body.innerHTML = planBodyHTML(S.dateRange(state.today, PLAN_DAYS));
}

function rankItemHTML(c, idx, date) {
  const r = c.resort;
  const i = info(r, date);
  const meta = [driveShort(r), c.ratio != null ? `${Math.round(c.ratio * 100)}% trails` : ''].filter(Boolean).join(' · ');
  const icons = `${i.night ? ' <span title="Night or twilight skiing">🌙</span>' : ''}${i.deals.length ? ` <span title="${esc(i.deals.map(d => d.title).join(', '))}">🏷️</span>` : ''}`;
  return `<li><button type="button" class="rank-item ${idx === 0 ? 'top' : ''}" data-r="${esc(r.id)}" data-d="${date}">
    <span class="pos">${idx + 1}</span>
    <span class="mid"><span class="name">${esc(r.name)}</span><span class="meta">${meta}${icons}</span></span>
    <span class="price">${shortPrice(i) || '—'}</span>
  </button></li>`;
}

function dayHead(date) {
  const tag = dayTag(date);
  return `<h3>${S.formatDay(date)}${tag ? ` <small class="note">${tag}</small>` : ''}</h3>`;
}

function bestByDayHTML(dates) {
  if (!state.resorts.some(inRange)) return emptyRange();
  return `<p class="explain">Top ${TOP_N} open mountains in your range each day. 🌙 night skiing · 🏷️ deal · <b>$94+</b> lowest online price if you buy early.</p>
    <div class="days">${dates.map(date => {
    const ranked = rankFor(date);
    const top = ranked.slice(0, TOP_N).map((c, idx) => rankItemHTML(c, idx, date)).join('');
    const rest = ranked.slice(TOP_N).map((c, idx) => rankItemHTML(c, idx + TOP_N, date)).join('');
    return `<section class="day-card">
      ${dayHead(date)}
      ${ranked.length ? `<ol class="rank">${top}</ol>` : '<p class="closed-list">Nothing in your range is scheduled to be open.</p>'}
      ${rest ? `<details class="more-btn"><summary>Show ${ranked.length - TOP_N} more</summary><ol class="rank">${rest}</ol></details>` : ''}
    </section>`;
  }).join('')}</div>`;
}

function calendarHTML(dates) {
  if (!state.resorts.some(inRange)) return emptyRange();
  const sel = state.calDay;
  const cell = date => {
    if (!date) return '<div class="cal-cell blank" aria-hidden="true"></div>';
    const top = rankFor(date)[0];
    const dow = S.dayOfWeek(date);
    const dnum = Number(date.slice(8));
    const label = dnum === 1 || date === dates[0] ? `${S.formatShort(date).replace(/\s\d+$/, '')} ${dnum}` : dnum;
    const price = top ? shortPrice(info(top.resort, date)) : '';
    return `<button type="button" class="cal-cell ${dow === 0 || dow === 6 ? 'wknd' : ''} ${top ? '' : 'none'}" data-cal="${date}" aria-pressed="${date === sel}"
        aria-label="${S.formatDay(date)}: ${top ? `best pick ${esc(top.resort.name)}${price ? ' ' + price : ''}` : 'nothing open'}">
      <span class="dnum">${label}</span>
      ${top ? `<span class="cp">${price || 'Open'}</span><span class="cn">${esc(shortName(top.resort.name))}</span>` : '<span class="cn">—</span>'}
    </button>`;
  };
  const ranked = rankFor(sel);
  return `<p class="explain">Each day shows the best pick in your range and its full-day price. Tap a day for its top ${TOP_N}.</p>
    <div class="cal-grid" role="group" aria-label="Next ${PLAN_DAYS} days">
      ${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d, k) => `<span class="cal-dow ${k > 4 ? 'wknd' : ''}">${d}</span>`).join('')}
      ${S.calendarWeeks(dates[0], dates.length).flat().map(cell).join('')}
    </div>
    <section class="day-card cal-day">
      ${dayHead(sel)}
      ${ranked.length ? `<ol class="rank">${ranked.slice(0, TOP_N).map((c, idx) => rankItemHTML(c, idx, sel)).join('')}</ol>`
        : '<p class="closed-list">Nothing in your range is scheduled to be open.</p>'}
    </section>`;
}

// ---------------------------------------------------------------- ranking settings sheet
function weightRow(name, label, value) {
  return `<div class="w-row"><label for="w-${name}">${label}</label><input type="range" id="w-${name}" name="${name}" min="0" max="5" step="1" value="${value}"><b>${value}</b></div>`;
}

function openSettings() {
  const w = state.weights;
  $('#settings-body').innerHTML = `
    ${sheetHead('settings-title', 'Ranking')}
    <div class="sheet-content">
      <p class="note">How much each one counts when the Planner picks the best mountains for a day (0 = ignore, 5 = most).</p>
      <div class="weights">
        ${weightRow('price', 'Cheapest price', w.price)}
        ${weightRow('trails', 'Trails open %', w.trails)}
        ${weightRow('extras', 'Night &amp; deals', w.extras)}
      </div>
      <p class="note">Each open mountain in your drive range is scored on its cheapest full-day adult ticket that day (deals included${state.mainer ? ', with Maine-resident deals' : ''}),
        the share of its trails open right now, and whether it has night skiing or a deal. Ties go to the closer mountain.
        A mountain whose price that day isn't published ("Varies") gets no price points, since the site won't guess it.
        Half-day, twilight and night tickets don't count toward price; on a night-only day, the night ticket is the full day.</p>
      <button type="button" class="btn" id="w-reset">Reset to ${DEFAULT_WEIGHTS.price} · ${DEFAULT_WEIGHTS.trails} · ${DEFAULT_WEIGHTS.extras}</button>
    </div>`;
  const body = $('#settings-body');
  $$('input[type="range"]', body).forEach(inp => inp.addEventListener('input', () => {
    state.weights[inp.name] = Number(inp.value);
    inp.nextElementSibling.textContent = inp.value;
    savePrefs();
    refreshPlanBody();
  }));
  $('#w-reset', body).addEventListener('click', () => {
    state.weights = { ...DEFAULT_WEIGHTS };
    savePrefs();
    refreshPlanBody();
    openSettings();
  });
  showSheet($('#settings'));
}

// ---------------------------------------------------------------- Map tab
const mapUI = { map: null, layer: null, fittedFor: '' };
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
  const el = $('#tab-map');
  const dates = S.dateRange(state.today, PLAN_DAYS);
  if (!dates.includes(state.mapDate)) state.mapDate = state.today;
  if (!el.dataset.built) {
    el.innerHTML = `
      <div class="date-strip" id="map-dates" role="group" aria-label="Day to show"></div>
      <div id="map" class="map" aria-label="Map of ski mountains"></div>
      <div class="legend" id="map-legend"></div>`;
    el.dataset.built = '1';
    $('#map-dates').addEventListener('click', e => {
      const b = e.target.closest('[data-date]');
      if (b && b.dataset.date !== state.mapDate) { state.mapDate = b.dataset.date; renderMap(); }
    });
  }
  const strip = $('#map-dates');
  strip.innerHTML = dates.map(d => `<button type="button" data-date="${d}" aria-pressed="${d === state.mapDate}">${d === state.today ? 'Today' : `${S.dowShort(d)} ${Number(d.slice(8))}`}</button>`).join('');
  const selBtn = $('[aria-pressed="true"]', strip);
  if (selBtn) strip.scrollLeft = selBtn.offsetLeft - strip.clientWidth / 2 + selBtn.clientWidth / 2;
  $('#map-legend').innerHTML = mapLegendHTML();

  loadLeaflet().then(drawMap).catch(err => {
    if (!mapUI.map) $('#map').innerHTML = `<p class="empty">The map couldn't load (${esc(err.message)}). Check your connection and open the Map tab again.</p>`;
  });
}

function drawMap(L) {
  if (state.tab !== 'map') return;
  const date = state.mapDate;
  if (!mapUI.map) {
    $('#map').innerHTML = '';
    const map = L.map('map', { zoomSnap: 0.5 });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
    }).addTo(map);
    mapUI.layer = L.layerGroup().addTo(map);
    // Popups stop clicks from reaching the page, so wire their buttons when each one opens.
    map.on('popupopen', e => {
      const btn = e.popup.getElement()?.querySelector('[data-detail]');
      if (btn) btn.addEventListener('click', () => { map.closePopup(); openDetail(btn.dataset.detail, state.mapDate); });
    });
    const zoomClass = () => $('#map').classList.toggle('zoomed', map.getZoom() >= 9);
    map.on('zoomend', () => { zoomClass(); declutterPins(); });
    map.on('resize', declutterPins);
    mapUI.map = map;
    mapUI.zoomClass = zoomClass;
  }
  const map = mapUI.map;
  map.invalidateSize();
  mapUI.layer.clearLayers();

  const ranked = rankFor(date);
  const topId = ranked[0]?.resort.id;
  const pos = new Map(ranked.map((c, idx) => [c.resort.id, idx]));
  const labeled = [];
  const items = state.resorts.map(r => ({ r, i: info(r, date), inR: inRange(r) }));
  // Draw closed and far-away pins first so open, in-range ones sit on top.
  const weight = x => (x.i.day.status === 'open' ? 2 : 0) + (x.inR ? 1 : 0) + (x.r.id === topId ? 4 : 0);
  items.sort((a, b) => weight(a) - weight(b));

  const o = state.origin;
  if (o) {
    const radius = rangeRadiusMiles(o, state.resorts, state.drives, state.unit, state.max);
    if (radius) {
      L.circle([o.lat, o.lon], { radius: radius * METERS_PER_MILE, className: 'range-ring', interactive: false }).addTo(mapUI.layer);
    }
    L.marker([o.lat, o.lon], {
      icon: L.divIcon({ className: 'pin-start', html: '<span></span>', iconSize: [0, 0] }),
      title: `Start: ${o.label || ''}`, zIndexOffset: 2000,
    }).addTo(mapUI.layer).bindPopup(`<div class="pop"><b class="pop-name">Start</b><div class="note">${esc(o.label || '')}</div></div>`);
  }

  for (const { r, i, inR } of items) {
    const open = i.day.status === 'open';
    const kind = open ? 'open' : NOT_IN_SEASON.has(i.day.status) ? 'notyet' : 'closed';
    const top = r.id === topId;
    const html = open
      ? `<span class="pin-dot"></span><span class="pin-label"><b>${top ? '★ ' : ''}${shortPrice(i) || 'Open'}</b><span class="pin-name">${esc(shortName(r.name))}</span></span>`
      : `<span class="pin-dot"></span><span class="pin-name">${esc(shortName(r.name))}</span>`;
    const m = L.marker([r.lat, r.lon], {
      icon: L.divIcon({ className: `pin ${kind}${inR ? '' : ' far'}${top ? ' top' : ''}`, html, iconSize: [0, 0] }),
      title: r.name, riseOnHover: true, zIndexOffset: weight({ r, i, inR }) * 100,
    }).addTo(mapUI.layer).bindPopup(() => popupHTML(r, date), { maxWidth: 260, autoPanPadding: [24, 24] });
    if (open) labeled.push({ m, rank: pos.has(r.id) ? pos.get(r.id) : 1000 + (i.fullDay?.price ?? 999) });
  }
  mapUI.labeled = labeled.sort((a, b) => a.rank - b.rank).map(x => x.m);

  const fitKey = `${o?.lat},${o?.lon}|${state.max}|${state.unit}`;
  if (mapUI.fittedFor !== fitKey) {
    // Frame the open mountains in range and the start; fall back to everything in range, then everything.
    const ll = xs => xs.map(x => [x.r.lat, x.r.lon]);
    let pts = ll(items.filter(x => x.inR && x.i.day.status === 'open'));
    if (pts.length < 2) pts = ll(items.filter(x => x.inR));
    if (pts.length < 2) pts = ll(items);
    if (o) pts.push([o.lat, o.lon]);
    // Extra room on the sides and top for the price labels, which hang above each point.
    map.fitBounds(pts, { paddingTopLeft: [48, 52], paddingBottomRight: [48, 16], maxZoom: 10 });
    mapUI.fittedFor = fitKey;
  }
  mapUI.zoomClass();
  declutterPins();
}

// Price labels go on in rank order (best pick first); one that would overlap a label already placed shows as a dot.
function declutterPins() {
  const els = (mapUI.labeled || []).map(m => m.getElement()).filter(Boolean);
  els.forEach(el => el.classList.remove('compact'));
  const boxes = els.map(el => el.querySelector('.pin-label').getBoundingClientRect());
  const placed = [];
  const pad = 2;
  els.forEach((el, k) => {
    const b = boxes[k];
    const hit = placed.some(p => b.left < p.right + pad && b.right > p.left - pad && b.top < p.bottom + pad && b.bottom > p.top - pad);
    if (hit) el.classList.add('compact'); else placed.push(b);
  });
}

function popupHTML(r, date) {
  const i = info(r, date);
  const d = driveOf(r);
  const price = shortPrice(i);
  return `<div class="pop">
    <b class="pop-name">${esc(r.name)}</b>
    <div class="pop-status">${statusChip(r, i.day, date)}</div>
    <div class="pop-facts">
      ${price ? `<span><b>${price}</b> full day</span>` : ''}
      ${d ? `<span>${d.approx ? '~' : ''}${d.minutes} min · ${Math.round(d.miles)} mi</span>` : ''}
    </div>
    <div class="pop-btns">
      <button type="button" class="btn small primary" data-detail="${esc(r.id)}">Details</button>
      ${state.origin ? `<a class="btn small" href="${esc(directionsUrl(state.origin, r))}" target="_blank" rel="noopener">Directions</a>` : ''}
    </div>
  </div>`;
}

function mapLegendHTML() {
  const range = state.max == null ? ''
    : `<span><span class="sw ring"></span>Rough reach of a ${state.max} ${state.unit === 'minutes' ? 'min' : 'mi'} drive; faded pins are beyond it</span>`;
  return `<span><span class="sw open"></span>Open: full-day adult price</span>
    <span>★ Best pick that day</span>
    <span><span class="sw closed"></span>Closed that day</span>
    <span><span class="sw notyet"></span>Not open yet</span>
    <span><span class="sw start"></span>Your starting point</span>
    ${range}
    <span>Tap a pin for details and directions</span>`;
}

// ---------------------------------------------------------------- Deals tab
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

  const tba = inR.flatMap(r => (r.deals || []).filter(d => d.tba || d.type === 'info').map(d => ({ r, d })));

  el.innerHTML = `
    <p class="explain">Deals and specials at mountains within your drive range for the next ${PLAN_DAYS} days.
      ${state.mainer ? '' : 'Maine-resident deals are dimmed (turn on "I\'m a Maine resident" above to count them).'}</p>
    ${groups.length ? groups.map(g => `
      <section class="deal-day">
        <h3>${S.formatDay(g.date)}${g.date === state.today ? ' · Today' : ''}</h3>
        <ul class="deal-list">
          ${g.items.map(({ r, d }) => dealItem(d, `<span class="who">${esc(r.name)}</span> `)).join('')}
          ${g.nights.length ? `<li class="deal-item night"><b>🌙 Night skiing</b>${g.nights.join(' · ')}</li>` : ''}
        </ul>
      </section>`).join('') : '<p class="empty">No dated deals in the next two weeks within your range.</p>'}
    ${tba.length ? `<h3 class="section-title">Ongoing &amp; dates to be announced</h3>
      <ul class="deal-list">${tba.map(({ r, d }) => dealItem(d, `<span class="who">${esc(r.name)}</span> `)).join('')}</ul>` : ''}
  `;
}

// ---------------------------------------------------------------- sheets (detail & settings)
function sheetHead(id, title) {
  return `<div class="sheet-head"><h2 id="${id}">${title}</h2>
    <form method="dialog"><button class="btn ghost close" aria-label="Close">✕</button></form></div>`;
}

function showSheet(dlg) {
  if (!dlg.open) {
    if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
  }
  dlg.scrollTop = 0;
}

// Everything about one mountain on one date: opened from Today rows, the Planner, the calendar and map pins.
function openDetail(id, date) {
  const r = byId(id);
  if (!r) return;
  const i = info(r, date);
  const day = i.day;
  const c = state.cond[r.id];
  const ranked = rankFor(date);
  const idx = ranked.findIndex(x => x.resort.id === id);
  const next = day.status !== 'open' ? nextOpen(r, date) : null;
  const ups = upcomingDeals(r, date);
  const t = r.tickets;
  const rw = reportWhen(c);
  const ratio = S.trailRatio(c);
  const walk = t.walkUp?.price != null ? `Walk-up <b>${S.fmtPrice(t.walkUp.price)}</b>` : 'Walk-up <b>n/a</b>';
  const online = t.online?.price != null ? `Online ${t.kind === 'dynamic' ? 'from ' : ''}<b>${t.online.est ? '~' : ''}${S.fmtPrice(t.online.price)}</b>` : 'Online <b>n/a</b>';
  const base = c && (c.baseMin || c.baseMax) ? (c.baseMin && c.baseMax && c.baseMin !== c.baseMax ? `${c.baseMin}–${c.baseMax}"` : `${c.baseMax || c.baseMin}"`) : '—';
  const sessions = day.sessions.map(s => `<li><span class="t">${esc(s.name)}</span> ${S.fmtSpan(s.start, s.end)}
      ${s.price != null ? ` · <b>${s.priceFrom ? 'from ' : ''}${s.est ? '~' : ''}${S.fmtPrice(s.price)}</b>` : s.priceVaries ? ' · <b>price varies</b>' : ''}
      ${s.tentative ? ' <span class="chip est">confirm</span>' : ''}${s.priceNote ? `<div class="note">${esc(s.priceNote)}</div>` : ''}</li>`).join('');
  const whenTag = dayTag(date);
  // The session list already shows a lone ticket's price; add the full-day line when a deal, a second session or "Varies" changes the answer.
  const showFullDay = day.status === 'open' && (day.sessions.length > 1 || (i.fullDay && i.fullDay.kind !== 'ticket') || (!i.fullDay && i.varies) || cheaperPartial(i));

  $('#detail-body').innerHTML = `
    ${sheetHead('detail-title', esc(r.name))}
    <div class="sheet-content">
      <p class="sub">${whenTag ? `${whenTag}, ` : ''}${S.formatDay(date)} · ${esc(r.town)}${driveOf(r) ? ' · ' + driveText(r) : ''}</p>
      <div class="d-status">${statusChip(r, day, date)}${idx >= 0 ? `<span class="note">#${idx + 1} of ${ranked.length} open in your range${whenTag === 'Today' ? ' today' : ' that day'}</span>` : ''}</div>

      <div class="card-links">
        <a class="btn primary" href="${esc(r.links.report)}" target="_blank" rel="noopener">Mountain report</a>
        <a class="btn" href="${esc(r.links.tickets)}" target="_blank" rel="noopener">Tickets</a>
        <a class="btn" href="${esc(r.links.hours || r.links.site)}" target="_blank" rel="noopener">Hours</a>
        ${state.origin ? `<a class="btn" href="${esc(directionsUrl(state.origin, r))}" target="_blank" rel="noopener">Directions</a>` : ''}
      </div>

      <section class="d-sec">
        <h3>Hours &amp; price</h3>
        ${day.status === 'open'
          ? `<ul class="sessions">${sessions}</ul>${day.label ? `<p class="note">${esc(day.label)}</p>` : ''}`
          : `<p>${esc(day.label || 'Closed')}${next ? ` <span class="note">· next open day ${S.formatDay(next)}</span>` : ''}</p>
             ${day.note && !c?.operatingStatus ? `<p class="note">${esc(day.note)}</p>` : ''}`}
        <dl class="facts">
          ${showFullDay ? `<dt>Full day</dt><dd>${fullDayHTML(i)}</dd>` : ''}
          <dt>Adult ticket</dt>
          <dd>${walk} · ${online}
            <details class="more"><summary>Ticket details · checked ${S.formatShort(r.lastChecked)}</summary>
              <div class="note">${[t.walkUp?.label, t.online?.label, t.other].filter(Boolean).map(x => esc(x.replace(/\.$/, ''))).join('. ')}.
              <a href="${esc(t.source)}" target="_blank" rel="noopener">Source ↗</a>${r.datePrices ? ` · <a href="${esc(r.datePrices.source)}" target="_blank" rel="noopener">Prices by date ↗</a>` : ''}</div></details></dd>
        </dl>
        ${c?.operatingStatus && day.status !== 'open' ? `<p class="warnline">Resort says: ${esc(c.operatingStatus)}</p>` : ''}
        ${r.hoursTentative ? `<p class="warnline">${esc(r.hoursTentative)}</p>` : ''}
      </section>

      ${i.allDeals.length || ups.length ? `<section class="d-sec">
        <h3>Deals</h3>
        ${i.allDeals.length ? `<ul class="deal-list">${i.allDeals.map(d => dealItem(d)).join('')}</ul>` : ''}
        ${ups.length ? `<p class="upcoming">Coming up: ${ups.map(u => `<b>${esc(u.deal.title)}</b> ${S.formatDay(u.date)}`).join(' · ')}</p>` : ''}
      </section>` : ''}

      <section class="d-sec">
        <h3>Conditions now</h3>
        <div class="stats">
          <div class="stat"><span class="k">Trails open</span>
            <span class="v">${c?.trailsTotal ? `${c.trailsOpen ?? 0}<small> / ${c.trailsTotal}</small>` : '—'}</span>
            ${ratio != null ? `<div class="bar" title="${Math.round(ratio * 100)}% of trails open"><span style="width:${Math.round(ratio * 100)}%"></span></div>` : ''}
          </div>
          <div class="stat"><span class="k">Lifts</span><span class="v">${c?.liftsTotal ? `${c.liftsOpen ?? 0}<small> / ${c.liftsTotal}</small>` : '—'}</span></div>
          <div class="stat"><span class="k">Base</span><span class="v">${base}</span></div>
        </div>
        <p class="report-line">${rw ? `Report: <b class="${rw.stale ? 'stale' : ''}">${esc(rw.text)}</b>` : 'Report: <b>not available</b>'}${c?.surface ? ` · ${esc(c.surface)}` : ''}${c?.snowComments ? ` · ${esc(c.snowComments)}` : ''}</p>
      </section>

      <section class="d-sec">
        <h3>Weather at the base</h3>
        <div class="wx" data-wx="${esc(r.id)}">${weatherHTML(r)}</div>
      </section>
    </div>`;
  loadWeather(r);
  showSheet($('#detail'));
}

// ---------------------------------------------------------------- footer & summary
function renderFooter() {
  const m = state.condMeta;
  const checked = state.resorts.map(r => r.lastChecked).sort()[0];
  let updated = 'not available yet';
  if (m?.updatedAt) {
    updated = new Intl.DateTimeFormat('en-US', { timeZone: S.TZ, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(m.updatedAt));
  }
  $('#foot').innerHTML = `
    <p><b>Trails, lifts and report dates</b> update automatically several times a day (last update ${esc(updated)} ET) from the SnoCountry snow-report feed that the resorts post to.
      The <b>Mountain report</b> button always opens the resort's own latest report.</p>
    <p><b>Prices, hours and deals</b> are checked by hand on each resort's website (last checked ${checked ? S.formatShort(checked) : '—'}). Prices change, and some resorts price every date differently, so confirm before you go.</p>
    <p><b>Weather</b>: National Weather Service. <b>Drive times</b>: OSRM routing on OpenStreetMap data (no live traffic)${state.drivesLive ? '' : '. Showing estimated drive times right now'}.
      <b>Map</b>: &copy; OpenStreetMap contributors, drawn with Leaflet.</p>`;
}

function renderSummary() {
  $('#sum-origin').textContent = state.origin?.label || '…';
  $('#sum-range').textContent = state.max == null ? 'Any distance' : `Within ${state.max} ${state.unit === 'minutes' ? 'min' : 'mi'}`;
  const range = $('#max-range');
  const cfg = RANGES[state.unit];
  range.min = cfg.min; range.max = cfg.max; range.step = cfg.step;
  range.value = state.max == null ? cfg.max : state.max;
  $('#max-out').textContent = state.max == null ? 'Any' : `${state.max} ${state.unit === 'minutes' ? 'min' : 'mi'}`;
  $$('#unit-seg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.unit === state.unit)));
  $('#resident').checked = state.mainer;
}

function renderAll() {
  rankCache.clear();
  renderSummary();
  ({ today: renderToday, planner: renderPlanner, map: renderMap, deals: renderDeals })[state.tab]?.();
  renderFooter();
}

function showTab(tab) {
  state.tab = tab;
  $$('.tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
  $$('[data-panel]').forEach(p => { p.hidden = p.dataset.panel !== tab; });
  savePrefs();
  renderAll();
}

// ---------------------------------------------------------------- origin
async function setOrigin(origin, { quiet = false } = {}) {
  state.origin = origin;
  $('#origin-input').value = origin.query || '';
  $('#origin-status').textContent = quiet ? '' : `Using ${origin.label}. Getting drive times…`;
  const def = state.data.defaultOrigin;
  if (def && origin.query === def.query) {
    state.drives = Object.fromEntries(state.resorts.filter(r => r.driveFromDefault).map(r => [r.id, { ...r.driveFromDefault, approx: false }]));
    state.drivesLive = true;
  } else {
    state.drives = Object.fromEntries(state.resorts.map(r => [r.id, estimateDrive(origin, r)]));
    state.drivesLive = false;
  }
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
  const controls = $('#controls');
  if (window.matchMedia('(min-width: 900px)').matches) controls.open = true;

  $('#origin-form').addEventListener('submit', async e => {
    e.preventDefault();
    const q = $('#origin-input').value.trim();
    const status = $('#origin-status');
    const def = state.data.defaultOrigin;
    if (!q || q === def.query) { setOrigin({ ...def }); return; }
    status.textContent = 'Looking up…';
    try {
      const g = await geocode(q);
      setOrigin({ ...g, query: q });
    } catch (err) {
      status.textContent = err.message || 'Could not find that place.';
    }
  });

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

  $$('#unit-seg button').forEach(b => b.addEventListener('click', () => {
    const unit = b.dataset.unit;
    if (unit === state.unit) return;
    if (state.max != null) {
      const cfg = RANGES[unit];
      const converted = unit === 'miles' ? state.max / 1.45 : state.max * 1.45;
      state.max = Math.min(cfg.max - cfg.step, Math.max(cfg.min, Math.round(converted / cfg.step) * cfg.step));
    }
    state.unit = unit;
    savePrefs();
    renderAll();
  }));

  let rangeFrame = 0;
  $('#max-range').addEventListener('input', e => {
    const v = Number(e.target.value);
    state.max = v >= RANGES[state.unit].max ? null : v;
    renderSummary();
    cancelAnimationFrame(rangeFrame);
    rangeFrame = requestAnimationFrame(() => { savePrefs(); renderAll(); });
  });

  $('#resident').addEventListener('change', e => { state.mainer = e.target.checked; savePrefs(); renderAll(); });

  $('#share-btn').addEventListener('click', async () => {
    const url = shareURL();
    const btn = $('#share-btn');
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) {
        await navigator.share({ title: 'Ski Mountain Report', url });
        return;
      }
      await navigator.clipboard.writeText(url);
      btn.textContent = 'Link copied';
    } catch {
      prompt('Copy this link:', url);
    }
    setTimeout(() => { btn.textContent = 'Copy link'; }, 2000);
  });

  $$('.tabs button').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));

  // A tapped Today row opens the mountain's details.
  $('#tab-today').addEventListener('click', e => {
    const t = e.target.closest('[data-r][data-d]');
    if (t) openDetail(t.dataset.r, t.dataset.d);
  });

  // Tapping the dimmed area around a sheet closes it.
  $$('dialog.sheet').forEach(dlg => dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); }));

  // Refresh "today" when the date rolls over or the tab comes back into view.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && S.todayET() !== state.today) { state.today = S.todayET(); renderAll(); }
  });
}

// ---------------------------------------------------------------- boot
async function init() {
  const fromParam = loadPrefs();
  try {
    const [data, cond, prices] = await Promise.all([
      fetch('data/resorts.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('resorts.json ' + r.status); return r.json(); }),
      fetch('data/conditions.json', { cache: 'no-cache' }).then(r => (r.ok ? r.json() : null)).catch(() => null),
      fetch('data/prices.json', { cache: 'no-cache' }).then(r => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    state.data = data;
    state.resorts = S.attachPrices(data.resorts, prices);
    state.cond = cond?.resorts || {};
    state.condMeta = cond ? { updatedAt: cond.updatedAt, source: cond.source } : null;
  } catch (err) {
    $('#tab-today').innerHTML = `<p class="empty">Couldn't load mountain data (${esc(err.message)}).</p>`;
    return;
  }

  bindControls();
  $$('.tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === state.tab)));
  $$('[data-panel]').forEach(p => { p.hidden = p.dataset.panel !== state.tab; });

  const def = state.data.defaultOrigin;
  if (fromParam && fromParam !== def.query) {
    const m = /^(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)$/.exec(fromParam);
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
