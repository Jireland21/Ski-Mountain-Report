import * as S from './schedule.js';
import { fetchWeather, describeEvent } from './weather.js';
import { geocode, reverseGeocode, driveTimes, directionsUrl, estimateDrive } from './geo.js';

const PLAN_DAYS = 14;
const RANGES = { minutes: { min: 15, max: 240, step: 5 }, miles: { min: 10, max: 200, step: 5 } };
const PREFS_KEY = 'smr:prefs:v1';
const TOP_N = 5;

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
  weights: { price: 5, trails: 3, extras: 1 },
  today: S.todayET(),
  weather: {},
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
  if (['today', 'planner', 'deals'].includes(q.get('tab'))) state.tab = q.get('tab');
  if (q.has('resident')) state.mainer = q.get('resident') !== '0';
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
  // Ranking, sorting and the calendar use the cheapest full-day ticket; cards also show cheaper partial-day tickets.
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
  // Skip deals already running on fromDate: the card lists those above.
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

// A half-day, twilight or night ticket (or deal) that costs less than the full-day ticket.
function cheaperPartial(i) {
  return i.cheapest && (!i.fullDay || i.cheapest.price < i.fullDay.price) ? i.cheapest : null;
}

// The card's "Today" line: the full-day price, then any cheaper partial-day ticket.
function todayPriceHTML(i) {
  const opt = i.fullDay;
  const main = opt
    ? `<span class="price">${priceText(opt)}</span> <span class="note">${esc(opt.label)}${opt.kind === 'ticket' && opt.note ? ' · ' + esc(opt.note) : ''}</span>`
    : i.varies ? `<span class="price">${variesText(i.varies)}</span> <span class="note">${esc(variesNote(i.varies))}</span>`
      : i.cheapest ? '<span class="note">Full-day price not posted</span>' : '<span class="note">No ticket price for today</span>';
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

function dayLabel(date) {
  if (date === state.today) return 'Today';
  if (date === S.addDays(state.today, 1)) return 'Tomorrow';
  return S.dowShort(date);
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

function dealTags(i) {
  const tags = [];
  if (i.night) tags.push('<span class="chip night" title="Night or twilight skiing">🌙 Night</span>');
  for (const d of i.deals) tags.push(`<span class="chip ${d.type === 'llbean' ? 'bean' : 'deal'}" title="${esc(d.title)}">${d.type === 'llbean' ? 'L.L.Bean' : 'Deal'}</span>`);
  return tags.join('');
}

function dealItem(d, extra = '') {
  const ineligible = !S.dealEligible(d, { mainer: state.mainer });
  const req = d.requires === 'maine-resident' ? '<span class="req">Maine residents only</span>' : '';
  const price = d.price != null ? ` · <b style="display:inline">${S.fmtPrice(d.price)}</b>` : '';
  return `<li class="deal-item ${dealClass(d)} ${ineligible ? 'dim' : ''}">${extra}<b>${esc(d.title)}${price}</b>${esc(d.summary)} ${req}
    ${d.url ? `<a href="${esc(d.url)}" target="_blank" rel="noopener">Details ↗</a>` : ''}</li>`;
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
  const shown = rows.filter(x => x.inR);
  const hidden = rows.filter(x => !x.inR);
  const openCount = shown.filter(x => x.i.day.status === 'open').length;

  el.innerHTML = `
    <div class="toolbar">
      <span class="count">${S.formatDay(date)} · ${shown.length} mountain${shown.length === 1 ? '' : 's'} in range · ${openCount} scheduled open</span>
      <label>Sort
        <select id="sort-select">
          ${[['best', 'Best value today'], ['drive', 'Drive time'], ['price', "Today's price"], ['trails', '% trails open'], ['name', 'Name']]
            .map(([v, t]) => `<option value="${v}" ${state.sort === v ? 'selected' : ''}>${t}</option>`).join('')}
        </select>
      </label>
    </div>
    ${shown.length ? `<div class="cards">${shown.map(x => cardHTML(x.r, x.i, date)).join('')}</div>`
      : '<p class="empty">No mountains within your drive range. Widen the range above.</p>'}
    ${hidden.length ? `<h3 class="section-title">Outside your range (${hidden.length})</h3>
      <div class="cards">${hidden.map(x => cardHTML(x.r, x.i, date, true)).join('')}</div>` : ''}
  `;
  $('#sort-select', el).addEventListener('change', e => { state.sort = e.target.value; savePrefs(); renderToday(); });
  for (const r of state.resorts) loadWeather(r);
}

function cardHTML(r, i, date, outOfRange = false) {
  const c = state.cond[r.id];
  const ratio = S.trailRatio(c);
  const rw = reportWhen(c);
  const day = i.day;
  const hours = S.hoursText(day);
  const tentative = day.sessions.some(s => s.tentative);
  const next = day.status !== 'open' ? nextOpen(r, date) : null;
  const ups = upcomingDeals(r, date);
  const t = r.tickets;
  const walk = t.walkUp?.price != null ? `Walk-up <b>${S.fmtPrice(t.walkUp.price)}</b>` : 'Walk-up <b>n/a</b>';
  const online = t.online?.price != null ? `Online ${t.kind === 'dynamic' ? 'from ' : ''}<b>${t.online.est ? '~' : ''}${S.fmtPrice(t.online.price)}</b>` : 'Online <b>n/a</b>';
  const base = c && (c.baseMin || c.baseMax) ? (c.baseMin && c.baseMax && c.baseMin !== c.baseMax ? `${c.baseMin}–${c.baseMax}"` : `${c.baseMax || c.baseMin}"`) : '—';

  return `
  <article class="card ${outOfRange ? 'out-of-range' : ''}" id="r-${esc(r.id)}">
    <header class="card-head">
      <div>
        <h2>${esc(r.name)}</h2>
        <p class="sub">${esc(r.town)}${driveOf(r) ? ' · ' + driveText(r) : ''}</p>
      </div>
      ${statusChip(r, day, date)}
    </header>

    <div class="stats">
      <div class="stat"><span class="k">Trails open</span>
        <span class="v">${c?.trailsTotal ? `${c.trailsOpen ?? 0}<small> / ${c.trailsTotal}</small>` : '—'}</span>
        ${ratio != null ? `<div class="bar" title="${Math.round(ratio * 100)}% of trails open"><span style="width:${Math.round(ratio * 100)}%"></span></div>` : ''}
      </div>
      <div class="stat"><span class="k">Lifts</span><span class="v">${c?.liftsTotal ? `${c.liftsOpen ?? 0}<small> / ${c.liftsTotal}</small>` : '—'}</span></div>
      <div class="stat"><span class="k">Base</span><span class="v">${base}</span></div>
    </div>

    <p class="report-line">
      <span>${rw ? `Report: <b class="${rw.stale ? 'stale' : ''}">${esc(rw.text)}</b>` : 'Report: <b>not available</b>'}${c?.surface ? ` · ${esc(c.surface)}` : ''}${c?.snowComments ? ` · ${esc(c.snowComments)}` : ''}</span>
      <a class="btn small" href="${esc(r.links.report)}" target="_blank" rel="noopener">Mountain report ↗</a>
    </p>
    ${c?.operatingStatus && day.status !== 'open' ? `<p class="warnline">Resort says: ${esc(c.operatingStatus)}</p>` : ''}

    <dl class="facts">
      <dt>Hours</dt>
      <dd>${day.status === 'open' ? `${esc(hours)}${day.label ? ` <span class="note">(${esc(day.label)})</span>` : ''}${tentative ? ' <span class="chip est">confirm</span>' : ''}`
        : `${esc(day.label || 'Closed')}${next ? ` <span class="note">· next scheduled day ${S.formatDay(next)}</span>` : ''}${day.status === 'tbd' && day.note && !c?.operatingStatus ? `<div class="note">${esc(day.note)}</div>` : ''}`}</dd>
      <dt>Today</dt>
      <dd>${todayPriceHTML(i)}</dd>
      <dt>Adult ticket</dt>
      <dd>${walk} · ${online}
        <details class="more"><summary>Ticket details · checked ${S.formatShort(r.lastChecked)}</summary>
          <div class="note">${[t.walkUp?.label, t.online?.label, t.other].filter(Boolean).map(x => esc(x.replace(/\.$/, ''))).join('. ')}.
          <a href="${esc(t.source)}" target="_blank" rel="noopener">Source ↗</a>${r.datePrices ? ` · <a href="${esc(r.datePrices.source)}" target="_blank" rel="noopener">Prices by date ↗</a>` : ''}</div></details></dd>
    </dl>
    ${r.hoursTentative ? `<p class="warnline">${esc(r.hoursTentative)}</p>` : ''}

    ${i.allDeals.length ? `<ul class="deal-list">${i.allDeals.map(d => dealItem(d)).join('')}</ul>` : ''}
    ${ups.length ? `<p class="upcoming">Coming up: ${ups.map(u => `<b>${esc(u.deal.title)}</b> ${S.formatDay(u.date)}`).join(' · ')}</p>` : ''}

    <div class="wx" data-wx="${esc(r.id)}">${weatherHTML(r)}</div>

    <div class="card-links">
      <a class="btn primary" href="${esc(r.links.report)}" target="_blank" rel="noopener">Mountain report</a>
      <a class="btn" href="${esc(r.links.tickets)}" target="_blank" rel="noopener">Tickets</a>
      <a class="btn" href="${esc(r.links.hours || r.links.site)}" target="_blank" rel="noopener">Hours</a>
      ${state.origin ? `<a class="btn" href="${esc(directionsUrl(state.origin, r))}" target="_blank" rel="noopener">Directions</a>` : ''}
    </div>
  </article>`;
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
  const w = state.weights;
  el.innerHTML = `
    <div class="planner-head">
      <div class="seg" id="plan-seg" role="group" aria-label="Planner view">
        <button type="button" data-view="best" aria-pressed="${state.plannerView === 'best'}">Best by day</button>
        <button type="button" data-view="calendar" aria-pressed="${state.plannerView === 'calendar'}">Calendar</button>
      </div>
      <details class="weights">
        <summary>Ranking: price ${w.price} · trails ${w.trails} · night &amp; deals ${w.extras}</summary>
        ${weightRow('price', 'Cheapest price', w.price)}
        ${weightRow('trails', 'Trails open %', w.trails)}
        ${weightRow('extras', 'Night & deals', w.extras)}
        <p class="note">Each open mountain in your drive range is scored on its cheapest full-day adult ticket that day (deals included${state.mainer ? ', with Maine-resident deals' : ''}),
          the share of its trails open right now, and whether it has night skiing or a deal. Ties go to the closer mountain.
          A mountain whose price that day isn't published ("Varies") gets no price points, since the site won't guess it.
          Half-day, twilight and night tickets still show on each mountain but don't count toward price; on a night-only day, the night ticket is the full day.</p>
      </details>
    </div>
    <p class="explain">Next ${PLAN_DAYS} days · <b>from</b>/<b>+</b> lowest online price if you buy early · <b>Varies</b> priced by date, not published · tap a mountain for details</p>
    <div id="plan-body">${state.plannerView === 'calendar' ? calendarHTML(dates) : bestByDayHTML(dates)}</div>`;

  $$('#plan-seg button', el).forEach(b => b.addEventListener('click', () => { state.plannerView = b.dataset.view; savePrefs(); renderPlanner(); }));
  $$('.weights input', el).forEach(inp => inp.addEventListener('input', () => {
    state.weights[inp.name] = Number(inp.value);
    inp.nextElementSibling.textContent = inp.value;
    savePrefs();
    $('.weights summary', el).textContent = `Ranking: price ${state.weights.price} · trails ${state.weights.trails} · night & deals ${state.weights.extras}`;
    $('#plan-body', el).innerHTML = state.plannerView === 'calendar' ? calendarHTML(dates) : bestByDayHTML(dates);
  }));
  $('#plan-body', el).addEventListener('click', e => {
    const t = e.target.closest('[data-r][data-d]');
    if (t) openDetail(t.dataset.r, t.dataset.d);
  });
}

function weightRow(name, label, value) {
  return `<div class="w-row"><span>${label}</span><input type="range" name="${name}" min="0" max="5" step="1" value="${value}" aria-label="${label} weight"><b>${value}</b></div>`;
}

function rankItemHTML(c, idx, date) {
  const r = c.resort;
  const ratio = c.ratio;
  const i = info(r, date);
  const cond = state.cond[r.id];
  const trails = cond?.trailsTotal ? `${cond.trailsOpen ?? 0}/${cond.trailsTotal} trails now (${Math.round((ratio ?? 0) * 100)}%)` : 'trails n/a';
  const d = driveOf(r);
  return `<li><button type="button" class="rank-item ${idx === 0 ? 'top' : ''}" data-r="${esc(r.id)}" data-d="${date}">
    <span class="pos">${idx + 1}</span>
    <span><span class="name">${esc(r.name)}</span><span class="tags">${dealTags(i)}</span>
      <span class="meta" style="display:block">${esc(S.hoursText(c.day))} · ${trails}${d ? ` · ${d.approx ? '~' : ''}${d.minutes} min` : ''}${c.day.sessions.some(s => s.tentative) ? ' · confirm hours' : ''}</span></span>
    <span class="right"><span class="price">${c.cheapest ? priceText(c.cheapest) : i.varies ? 'Varies' : '—'}</span><span class="score">score ${c.score}</span></span>
  </button></li>`;
}

function bestByDayHTML(dates) {
  const inR = state.resorts.filter(inRange);
  if (!inR.length) return '<p class="empty">No mountains within your drive range. Widen the range above.</p>';
  return `<div class="days">${dates.map(date => {
    const ranked = rankFor(date);
    const closed = inR.filter(r => !ranked.some(c => c.resort.id === r.id)).map(r => {
      const day = S.resolveDay(r, date, state.cond[r.id], state.today);
      return `${esc(r.name)} <span>(${esc(day.label || 'closed')})</span>`;
    });
    const top = ranked.slice(0, TOP_N).map((c, idx) => rankItemHTML(c, idx, date)).join('');
    const rest = ranked.slice(TOP_N).map((c, idx) => rankItemHTML(c, idx + TOP_N, date)).join('');
    return `<section class="day-card">
      <h3>${S.formatDay(date)} <small class="note">${date === state.today ? 'Today' : date === S.addDays(state.today, 1) ? 'Tomorrow' : ''}</small></h3>
      ${ranked.length ? `<ol class="rank">${top}</ol>` : '<p class="closed-list">No mountains in range are scheduled to be open.</p>'}
      ${rest ? `<details class="more-btn"><summary>Show ${ranked.length - TOP_N} more</summary><ol class="rank">${rest}</ol></details>` : ''}
      ${closed.length ? `<p class="closed-list">Not open: ${closed.join(' · ')}</p>` : ''}
    </section>`;
  }).join('')}</div>`;
}

function cellPrice(opt) {
  return `${opt.est ? '~' : ''}${S.fmtPrice(opt.price)}${opt.from ? '+' : ''}`;
}

function calendarHTML(dates) {
  const rows = state.resorts.filter(inRange).sort((a, b) => (driveOf(a)?.minutes ?? 1e9) - (driveOf(b)?.minutes ?? 1e9));
  if (!rows.length) return '<p class="empty">No mountains within your drive range. Widen the range above.</p>';
  const best = new Map(dates.map(d => [d, rankFor(d)[0]?.resort.id]));
  const head = dates.map(d => {
    const dow = S.dayOfWeek(d);
    return `<th class="${dow === 0 || dow === 6 ? 'wknd' : ''}">${S.dowShort(d)}<span class="dnum">${Number(d.slice(8))}</span></th>`;
  }).join('');
  const body = rows.map(r => {
    const d = driveOf(r);
    const cells = dates.map(date => {
      const i = info(r, date);
      if (i.day.status !== 'open') {
        const short = i.day.status === 'tbd' ? 'TBD' : i.day.status === 'before-season' ? 'Not yet' : 'Closed';
        return `<td class="cell closed" data-r="${esc(r.id)}" data-d="${date}" title="${esc(i.day.label)}"><span class="p">${short}</span><span class="ic"></span></td>`;
      }
      const isBest = best.get(date) === r.id;
      const icons = `${i.night ? '🌙' : ''}${i.deals.length ? '🏷️' : ''}${i.day.sessions.some(s => s.tentative) ? '?' : ''}`;
      return `<td class="cell ${isBest ? 'best' : ''}" data-r="${esc(r.id)}" data-d="${date}" title="${esc(r.name)} · ${S.formatDay(date)}">
        <span class="p">${isBest ? '★ ' : ''}${i.fullDay ? cellPrice(i.fullDay) : i.varies ? 'Varies' : 'Open'}</span><span class="ic">${icons}</span></td>`;
    }).join('');
    return `<tr><th class="rcol" scope="row">${esc(r.name)}<small class="note">${d ? `${d.approx ? '~' : ''}${d.minutes} min` : ''}</small></th>${cells}</tr>`;
  }).join('');
  return `<div class="cal-wrap"><table class="cal">
      <thead><tr><th class="rcol">Mountain</th>${head}</tr></thead>
      <tbody>${body}</tbody>
    </table></div>
    <div class="legend">
      <span><span class="sw" style="background:var(--good-soft)"></span>★ Best-ranked that day</span>
      <span>🌙 Night/twilight skiing</span><span>🏷️ Deal or special</span><span>$69+ lowest online price if you buy early</span><span>Varies: priced by date, not published</span><span>? hours not confirmed</span>
      <span>Tap a day for details</span>
    </div>`;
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

// ---------------------------------------------------------------- detail dialog
function openDetail(id, date) {
  const r = byId(id);
  if (!r) return;
  const i = info(r, date);
  const ranked = rankFor(date);
  const idx = ranked.findIndex(c => c.resort.id === id);
  const c = ranked[idx];
  const cond = state.cond[r.id];
  const sessions = i.day.sessions.map(s => `<li><span class="t">${esc(s.name)}</span> ${S.fmtSpan(s.start, s.end)}
      ${s.price != null ? ` · <b>${s.priceFrom ? 'from ' : ''}${s.est ? '~' : ''}${S.fmtPrice(s.price)}</b>` : s.priceVaries ? ' · <b>price varies</b>' : ''}
      ${s.tentative ? ' <span class="chip est">confirm</span>' : ''}${s.priceNote ? `<div class="note">${esc(s.priceNote)}</div>` : ''}</li>`).join('');
  $('#detail-body').innerHTML = `
    <h2 id="detail-title">${esc(r.name)}</h2>
    <p class="sub">${S.formatDay(date)} · ${esc(r.town)}${driveOf(r) ? ' · ' + driveText(r) : ''}</p>
    <p>${statusChip(r, i.day, date)} ${i.day.label && i.day.status === 'open' ? `<span class="note">${esc(i.day.label)}</span>` : ''}</p>
    ${i.day.status === 'open' ? `<ul class="sessions">${sessions}</ul>` : `<p class="note">${esc(i.day.note || '')}</p>`}
    ${i.fullDay ? `<p>Full-day adult ticket: <b>${priceText(i.fullDay)}</b> <span class="note">(${esc(i.fullDay.label)})</span></p>`
      : i.varies ? `<p>Full-day adult price: <b>${variesText(i.varies)}</b> <span class="note">${esc(variesNote(i.varies))}</span></p>` : ''}
    ${cheaperPartial(i) ? `<p>Cheapest ticket of any kind: <b>${priceText(i.cheapest)}</b> <span class="note">(${esc(i.cheapest.label)})</span></p>` : ''}
    ${i.allDeals.length ? `<ul class="deal-list">${i.allDeals.map(d => dealItem(d)).join('')}</ul>` : ''}
    ${c ? `<p class="note">Rank #${idx + 1} of ${ranked.length} open that day · score ${c.score}
        (price ${Math.round(c.parts.priceScore * 100)}%, trails ${Math.round(c.parts.trailScore * 100)}%, night/deals ${Math.round(c.parts.extras * 100)}%)</p>` : ''}
    ${cond?.trailsTotal ? `<p class="note">Right now: ${cond.trailsOpen ?? 0}/${cond.trailsTotal} trails, ${cond.liftsOpen ?? 0}/${cond.liftsTotal ?? '?'} lifts.</p>` : ''}
    ${r.hoursTentative ? `<p class="warnline">${esc(r.hoursTentative)}</p>` : ''}
    <div class="card-links">
      <a class="btn primary" href="${esc(r.links.report)}" target="_blank" rel="noopener">Mountain report</a>
      <a class="btn" href="${esc(r.links.tickets)}" target="_blank" rel="noopener">Tickets</a>
      <a class="btn" href="${esc(r.links.hours || r.links.site)}" target="_blank" rel="noopener">Hours</a>
    </div>`;
  const dlg = $('#detail');
  if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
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
    <p><b>Weather</b>: National Weather Service. <b>Drive times</b>: OSRM routing on OpenStreetMap data (no live traffic)${state.drivesLive ? '' : '. Showing estimated drive times right now'}.</p>`;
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
  if (state.tab === 'today') renderToday();
  if (state.tab === 'planner') renderPlanner();
  if (state.tab === 'deals') renderDeals();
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
