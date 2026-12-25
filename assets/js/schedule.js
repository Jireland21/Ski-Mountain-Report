// Pure date / schedule / deal / ranking logic. No DOM access, so it runs in
// the browser and in Node tests alike. Dates are plain "YYYY-MM-DD" strings
// in Eastern time (every resort here is in America/New_York).

export const TZ = 'America/New_York';

/** Today's date in Eastern time as YYYY-MM-DD. */
export function todayET(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** Minutes since midnight, Eastern time. */
export function minutesNowET(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(now);
  const h = Number(parts.find(p => p.type === 'hour').value);
  const m = Number(parts.find(p => p.type === 'minute').value);
  return h * 60 + m;
}

function toUTC(date) {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function dayOfWeek(date) {
  return new Date(toUTC(date)).getUTCDay();
}

export function addDays(date, n) {
  return new Date(toUTC(date) + n * 86400000).toISOString().slice(0, 10);
}

export function dateRange(start, count) {
  return Array.from({ length: count }, (_, i) => addDays(start, i));
}

/** Monday-first calendar weeks covering `count` days from `start`; cells outside those days are null. */
export function calendarWeeks(start, count) {
  const lead = (dayOfWeek(start) + 6) % 7;
  const cells = [...Array(lead).fill(null), ...dateRange(start, count)];
  while (cells.length % 7) cells.push(null);
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** Does `date` match a spec like "2027-01-04" or "2027-01-04..2027-03-08"? */
export function matchesSpec(date, spec) {
  const [from, to] = spec.split('..');
  return to ? date >= from && date <= to : date === from;
}

export function matchesAny(date, specs) {
  return Array.isArray(specs) && specs.some(s => matchesSpec(date, s));
}

function ruleMatches(rule, date) {
  if (rule.dates && !matchesAny(date, rule.dates)) return false;
  if (rule.days && !rule.days.includes(dayOfWeek(date))) return false;
  if (rule.exclude && matchesAny(date, rule.exclude)) return false;
  return true;
}

/**
 * Interpret the live conditions record for season status.
 * preSeason: the resort says it hasn't opened yet ("Opening soon", "Plan to open 12/26").
 */
export function seasonState(cond) {
  if (!cond) return { known: false, open: false, preSeason: false, closedForSeason: false, tempClosed: false };
  const text = `${cond.operatingStatus || ''}`.toLowerCase();
  const closedForSeason = cond.status === '4' || /closed for (the )?season/.test(text);
  const preSeason = !closedForSeason && (cond.status === '5' || cond.status === '6' || /open(ing)? soon|plan to open|opening day/.test(text));
  const open = cond.status === '1' || (cond.trailsOpen ?? 0) > 0;
  // Status 2 ("Reopen 12/26"): open for the season but shut for now.
  const tempClosed = !closedForSeason && !preSeason && (cond.status === '2' || /re-?open/.test(text));
  return { known: true, open: open && !preSeason && !closedForSeason && !tempClosed, preSeason, closedForSeason, tempClosed };
}

/** The day in a feed status like "Plan to Open 01/09" or "Reopen 12/26", or null when it names none ("Reopen TBA"). */
export function feedDate(cond, today = todayET()) {
  const m = /open\D{0,12}\b(\d{1,2})\/(\d{1,2})\b/i.exec(cond?.operatingStatus || '');
  if (!m) return null;
  // The feed gives no year, and a season runs over New Year's: use the year that lands nearest the report's date.
  const ref = cond.reportDate || today;
  const year = Number(ref.slice(0, 4));
  const near = d => Math.abs(toUTC(d) - toUTC(ref));
  return [year - 1, year, year + 1].map(y => `${y}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`).sort((a, b) => near(a) - near(b))[0];
}

/**
 * The opening (or reopening) day a mountain plans: { date, firm }, or { date: null }.
 * Ours comes from the mountain itself; a later day in a newer snow report means it was pushed back.
 * firm is false when the mountain calls the day tentative, or only the feed gives it.
 */
export function plannedOpening(resort, cond, today = todayET()) {
  const season = resort.season || {};
  if (season.openingTbd) return { date: null, firm: false };
  const state = seasonState(cond);
  const fromFeed = state.preSeason || state.tempClosed ? feedDate(cond, today) : null;
  if (!season.opening) return { date: state.preSeason ? fromFeed : null, firm: false };
  // A mountain that has opened and shut again ("Reopen 12/29") is closed for now, not waiting to open.
  const opened = state.tempClosed && season.opening < today;
  const newer = !opened && fromFeed > season.opening && (cond.reportDate || '') >= (season.checked || resort.lastChecked || '');
  return newer ? { date: fromFeed, firm: false } : { date: season.opening, firm: !season.openingTentative };
}

/** "Opening soon" covers this many days from the date the data was last pulled. */
export const SOON_DAYS = 7;

/**
 * What a resort is doing on a given date.
 * Returns { status, sessions, label, note }
 *   status: 'open' | 'closed' | 'before-season' | 'after-season' | 'tbd'
 * Before the season the label is "Opening soon" (a planned day within SOON_DAYS of `pulled`, the date the data was
 * last pulled) or "Not open yet", with soon: true/false, and opening + firm when a day is planned.
 * A hill that isn't running this winter (season.closedForSeason) is "Closed for the season".
 */
export function resolveDay(resort, date, cond, today = todayET(), pulled = today) {
  const season = resort.season || {};
  const state = seasonState(cond);

  if (season.closing && date > season.closing) {
    return { status: 'after-season', sessions: [], label: 'Season over', note: `Season ended ${formatShort(season.closing)}` };
  }
  if (state.closedForSeason || (season.closedForSeason && !state.open)) {
    return { status: 'after-season', sessions: [], label: 'Closed for the season', note: season.openingNote || cond?.operatingStatus || '' };
  }
  const plan = plannedOpening(resort, cond, today);
  const notOpen = (status, opening, note) => {
    const soon = !!opening && opening <= addDays(pulled, SOON_DAYS);
    return { status, sessions: [], label: soon ? 'Opening soon' : 'Not open yet', soon, opening, firm: !!opening && plan.firm, note };
  };
  if (season.openingTbd && !state.open) {
    // No opening day from the mountain yet.
    return notOpen('tbd', null, season.openingNote || '');
  }
  if (plan.date && date < plan.date) return notOpen('before-season', plan.date, season.openingNote || '');
  if (state.preSeason) {
    if (!plan.date) return notOpen('tbd', null, season.openingNote || cond.operatingStatus || '');
    // The planned day has passed and the resort still reports it hasn't opened.
    if (date === today && plan.date < today) return notOpen('tbd', null, cond.operatingStatus || '');
  }
  let ownReopening = null; // our reopening day, where the feed gives none and its report is older than that day
  if (state.tempClosed && date >= today) {
    const named = feedDate(cond, today);
    if (!named && season.opening > (cond.reportDate || today)) ownReopening = season.opening;
    const back = named || ownReopening;
    if (back ? date < back : date === today) {
      return { status: 'closed', sessions: [], label: date === today ? 'Closed today' : `Closed until ${formatShort(back)}`, note: cond.operatingStatus || '' };
    }
  }

  let sessions = [];
  let label = '';
  let closedLabel = '';
  let matched = false;
  for (const rule of resort.schedule || []) {
    if (!ruleMatches(rule, date)) continue;
    matched = true;
    if (rule.closed) {
      sessions = [];
      closedLabel = rule.label || 'Closed';
      label = '';
    } else if (rule.add) {
      sessions = sessions.concat(rule.sessions || []);
    } else {
      sessions = [...(rule.sessions || [])];
      label = rule.label || '';
      closedLabel = '';
    }
  }
  if (!sessions.length) {
    return { status: 'closed', sessions: [], label: closedLabel || 'Closed', note: matched ? '' : 'Not a scheduled operating day' };
  }
  sessions.sort((a, b) => (a.start || '').localeCompare(b.start || ''));
  // Until the resort reports it's open, a tentative opening, or one planned for today or missed, isn't confirmed.
  const unsure = plan.date && !state.open && (!plan.firm || (state.preSeason && plan.date <= today) || (ownReopening && ownReopening <= today));
  if (unsure) sessions = sessions.map(s => ({ ...s, tentative: true }));
  return { status: 'open', sessions: withDatePrices(resort, date, sessions), label, note: '' };
}

/**
 * Per-date store prices (data/prices.json, attached by attachPrices) replace a session's
 * price for that date. Stores raise prices closer to the day, so the price is a "from" price.
 */
function withDatePrices(resort, date, sessions) {
  const dp = resort.datePrices;
  if (!dp) return sessions;
  return sessions.map(s => {
    const p = dp.sessions?.[s.name]?.[date];
    if (p == null) return s;
    return {
      ...s, price: p, priceFrom: true, est: false, priceVaries: false,
      priceNote: `Online price for this date as of ${formatShort(dp.checked)}; it can go up closer to the day`,
    };
  });
}

/** The lowest online full-day price still on sale: from the store's prices by date when we have them. */
export function onlineFrom(resort, today = todayET()) {
  const byDate = Object.entries(resort.datePrices?.sessions?.Day || {}).filter(([d]) => d >= today).map(([, p]) => p);
  return byDate.length ? Math.min(...byDate) : resort.tickets.online?.price ?? null;
}

/**
 * Use the mountain's own trail and lift totals (resort.totals) where the snow-report feed counts
 * differently, for example by including a tubing carpet. The open counts still come from the feed.
 */
export function attachTotals(conditions, resorts) {
  for (const r of resorts) {
    const c = conditions?.[r.id];
    if (!c || !r.totals) continue;
    if (r.totals.trails) c.trailsTotal = r.totals.trails;
    if (r.totals.lifts) c.liftsTotal = r.totals.lifts;
  }
  return conditions;
}

/** Attach data/prices.json to the resorts it covers. */
export function attachPrices(resorts, prices) {
  if (!prices?.resorts) return resorts;
  for (const r of resorts) {
    const p = prices.resorts[r.id];
    if (p) r.datePrices = { checked: p.checked || prices.checked, source: p.source, sessions: p.sessions };
  }
  return resorts;
}

/** Dated warnings to show in a mountain's details (limited terrain, early closing, storm news). */
export function noticesFor(resort, date) {
  return (resort.notices || []).filter(n => matchesAny(date, n.dates));
}

/** True once every date a deal lists is in the past. A deal with no dates never ends. */
export function dealEnded(deal, today = todayET()) {
  return Array.isArray(deal.dates) && deal.dates.every(s => (s.split('..')[1] || s) < today);
}

/** The planned day for a mountain that isn't open yet: "Dec 26" or "Dec 26, not confirmed"; '' when there isn't one. */
export function openingText(day) {
  return day?.opening ? `${formatShort(day.opening)}${day.firm ? '' : ', not confirmed'}` : '';
}

/** An open day whose every session is unconfirmed: the mountain hasn't said it will open. */
export function unconfirmed(day) {
  return !!day && day.status === 'open' && day.sessions.length > 0 && day.sessions.every(s => s.tentative);
}

/**
 * The usual week, from the schedule rules that aren't tied to dates, for mountains with no opening day yet:
 * { text: 'Wed–Fri 4–7 PM · Sat 11 AM–7 PM', last: true when the hours are the last ones posted }.
 * Returns null when no regular hours are known.
 */
export function usualHours(resort) {
  const rules = (resort.schedule || []).filter(r => !r.dates && !r.closed && !r.add);
  const days = [1, 2, 3, 4, 5, 6, 0].map(dow => {
    const sessions = rules.filter(r => !r.days || r.days.includes(dow)).at(-1)?.sessions || [];
    if (!sessions.length || sessions.some(s => !s.start)) return null;
    const ends = sessions.map(s => s.end);
    return { dow, last: sessions.some(s => s.tentative), span: fmtSpan(sessions.map(s => s.start).sort()[0], ends.every(Boolean) ? ends.sort().at(-1) : null) };
  });
  const runs = [];
  for (const [i, d] of days.entries()) {
    if (!d) continue;
    const prev = runs.at(-1);
    if (prev && prev.to === i - 1 && prev.span === d.span) prev.to = i;
    else runs.push({ from: i, to: i, span: d.span });
  }
  if (!runs.length) return null;
  const name = i => DOWS[days[i].dow];
  const label = r => (r.from === r.to ? name(r.from) : r.to === r.from + 1 ? `${name(r.from)} & ${name(r.to)}` : `${name(r.from)}–${name(r.to)}`);
  return { text: runs.map(r => `${label(r)} ${r.span}`).join(' · '), last: days.some(d => d?.last) };
}

/** Deals that apply on `date`. Pass the resolved day so price deals only show on operating days. */
export function dealsFor(resort, date, day, { includeInfo = false } = {}) {
  return (resort.deals || []).filter(deal => {
    if (deal.tba) return false;
    if (deal.type === 'info' && !includeInfo) return false;
    if (deal.dates && !matchesAny(date, deal.dates)) return false;
    if (deal.days && !deal.days.includes(dayOfWeek(date))) return false;
    if (deal.exclude && matchesAny(date, deal.exclude)) return false;
    if (deal.price != null && day && day.status !== 'open') return false;
    return true;
  });
}

export function dealEligible(deal, { mainer = true } = {}) {
  if (deal.audience === 'youth') return false;
  if (deal.requires === 'maine-resident' && !mainer) return false;
  return true;
}

/**
 * The day's full-day tickets: the sessions that start when the mountain opens
 * (a session with no posted start counts as starting at opening). Half-day,
 * twilight and night tickets start later, so they're left out. On a day with
 * one session, such as a night-only weekday, that session is the full day.
 */
export function fullDaySessions(day) {
  if (!day || day.status !== 'open' || !day.sessions.length) return [];
  const first = day.sessions.map(s => s.start || '').sort()[0];
  return day.sessions.filter(s => (s.start || '') === first);
}

/**
 * When the lifts only start at 2 PM or later, the day's main ticket is an afternoon or night ticket, not a
 * full day: { kind: 'Night' | 'Afternoon', span: '3–8 PM' }. Null on an ordinary day.
 */
export function lateDay(day) {
  const main = fullDaySessions(day);
  if (!main.length || !main[0].start || main[0].start < '14:00') return null;
  const ends = main.map(s => s.end);
  return { kind: main.some(s => s.night) ? 'Night' : 'Afternoon', span: fmtSpan(main[0].start, ends.every(Boolean) ? ends.sort().at(-1) : null) };
}

/**
 * Cheapest adult option on a day, from scheduled session prices and eligible deal prices.
 * With { fullDay: true }, only full-day tickets count: later-starting sessions and
 * deals marked `partial` (a night or afternoon ticket) are skipped.
 * Returns null when no price is known.
 */
export function cheapestFor(day, deals, opts = {}) {
  if (!day || day.status !== 'open') return null;
  const options = [];
  for (const s of opts.fullDay ? fullDaySessions(day) : day.sessions) {
    if (s.price == null) continue;
    options.push({ price: s.price, label: s.name, est: !!s.est, from: !!s.priceFrom, tentative: !!s.tentative, note: s.priceNote || '', kind: 'ticket' });
  }
  for (const d of deals) {
    if (d.price == null || !dealEligible(d, opts) || (opts.fullDay && d.partial)) continue;
    options.push({ price: d.price, label: d.title, est: false, from: false, tentative: false, note: d.summary, kind: 'deal', dealId: d.id, requires: d.requires });
  }
  if (!options.length) return null;
  options.sort((a, b) => a.price - b.price || (a.est - b.est));
  return options[0];
}

/**
 * When the day's main ticket is priced by date and not published, return
 * { floor, cap, note } so the page can say "varies" instead of guessing.
 * The floor is shown for context only and never used for ranking.
 */
export function priceVaries(day) {
  if (!day || day.status !== 'open') return null;
  const s = day.sessions.find(x => x.priceVaries);
  return s ? { floor: s.priceFloor ?? null, cap: s.priceCap ?? null, note: s.priceNote || '' } : null;
}

/**
 * The adult beginner-only ticket (carpet, rope tow or learning lifts) on a date, from tickets.beginner.
 * Returns null when the mountain is closed or lists no such ticket. `price` is null when the ticket
 * exists but its price for the date isn't posted.
 *   beginner.prices: [{ price, days?, dates? }] change the base price; the last match wins.
 *   beginner.dated: the price comes from the store's calendar (data/prices.json, "Beginner"). A date
 *   missing from that calendar isn't on sale; without a calendar the lowest price shows as "from".
 */
export function beginnerFor(resort, date, day) {
  const b = resort.tickets?.beginner;
  if (!b || !day || day.status !== 'open') return null;
  let { price } = b;
  let from = false;
  const calendar = b.dated ? resort.datePrices?.sessions?.Beginner : null;
  if (calendar) price = calendar[date] ?? null;
  else if (b.dated) from = true;
  else for (const rule of b.prices || []) if (ruleMatches(rule, date)) price = rule.price;
  return { price, from: from && price != null, est: false, label: b.name, note: '', kind: 'beginner' };
}

/**
 * The price to show and rank on. In beginner mode that's the beginner-only ticket when its price is
 * known and lower; otherwise the full-day ticket, with `why` saying what's missing.
 */
export function priceForMode(fullDay, beginner, mode) {
  if (mode !== 'beginner') return { opt: fullDay, kind: 'full' };
  if (beginner?.price != null && (!fullDay || beginner.price < fullDay.price)) return { opt: beginner, kind: 'beginner' };
  return { opt: fullDay, kind: 'full', why: !beginner ? 'none' : beginner.price == null ? 'unposted' : 'cheaper' };
}

/**
 * The lift hours running at `minutes` past midnight, as { start, end }, or null between or outside sessions.
 * Sessions that overlap or follow straight on count as one stretch: day skiing to 4 with twilight 3 to 6 ends at 6.
 */
export function runningHours(day, minutes) {
  const at = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const spans = day.sessions.filter(s => s.start && s.end).map(s => ({ start: s.start, end: s.end })).sort((a, b) => at(a.start) - at(b.start));
  const stretches = [];
  for (const s of spans) {
    const last = stretches.at(-1);
    if (!last || at(s.start) > at(last.end)) stretches.push(s);
    else if (at(s.end) > at(last.end)) last.end = s.end;
  }
  return stretches.find(s => at(s.start) <= minutes && minutes < at(s.end)) || null;
}

export function hasNight(day) {
  return !!day && day.status === 'open' && day.sessions.some(s => s.night);
}

export function hoursText(day) {
  if (!day || day.status !== 'open') return '';
  const main = day.sessions.filter(s => !s.night || s.name.toLowerCase().includes('day'));
  const night = day.sessions.filter(s => s.night && !s.name.toLowerCase().includes('day'));
  const parts = [];
  if (main.length) {
    const start = main.every(s => s.start) ? main.map(s => s.start).sort()[0] : null;
    const end = main.every(s => s.end) ? main.map(s => s.end).sort().at(-1) : null;
    parts.push(fmtSpan(start, end));
  }
  for (const n of night) parts.push(`${n.name.toLowerCase().includes('twilight') ? 'twilight' : 'night'} ${fmtSpan(n.start, n.end)}`);
  return parts.join(' · ');
}

export function trailRatio(cond) {
  if (!cond || !cond.trailsTotal) return null;
  return Math.max(0, Math.min(1, (cond.trailsOpen || 0) / cond.trailsTotal));
}

/**
 * Rank resorts for a single day.
 * candidates: [{ resort, day, cheapest, deals, ratio, drive }]
 * weights: { price, trails, extras } (0–5 each)
 * Price is scaled within the day's candidates (cheapest = 1). Unknown prices score 0 on price.
 * Extras = night skiing (0.5) + a deal or special that day (0.5).
 * A candidate marked far (a favorite past the drive limit) is scored on the others' price scale, so it never moves them.
 * Days the mountain hasn't confirmed go below every confirmed one, whatever they score.
 */
export function rankCandidates(candidates, weights = { price: 5, trails: 3, extras: 1 }) {
  const open = candidates.filter(c => c.day.status === 'open');
  const priced = open.filter(c => c.cheapest?.price != null);
  const prices = (priced.some(c => !c.far) ? priced.filter(c => !c.far) : priced).map(c => c.cheapest.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const wSum = (weights.price + weights.trails + weights.extras) || 1;
  const scored = open.map(c => {
    const p = c.cheapest?.price;
    const priceScore = p == null ? 0 : (max === min ? +(p <= min) : (max - p) / (max - min));
    const trailScore = c.ratio ?? 0;
    const extras = (hasNight(c.day) ? 0.5 : 0) + (c.deals.length ? 0.5 : 0);
    const score = (weights.price * priceScore + weights.trails * trailScore + weights.extras * extras) / wSum;
    return { ...c, score: Math.round(score * 100), parts: { priceScore, trailScore, extras } };
  });
  scored.sort((a, b) => unconfirmed(a.day) - unconfirmed(b.day) || b.score - a.score || ((a.drive?.minutes ?? 1e9) - (b.drive?.minutes ?? 1e9)));
  return scored;
}

// ---------- formatting ----------
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DOWS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function formatShort(date) {
  const [, m, d] = date.split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}`;
}

export function formatDay(date) {
  return `${DOWS[dayOfWeek(date)]} ${formatShort(date)}`;
}

export function dowShort(date) {
  return DOWS[dayOfWeek(date)];
}

export function fmtTime(hhmm) {
  if (!hhmm) return '?';
  const [h, m] = hhmm.split(':').map(Number);
  const ap = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return m ? `${h12}:${String(m).padStart(2, '0')} ${ap}` : `${h12} ${ap}`;
}

/** A session's hours; a missing time (not posted by the resort) reads as open or close. */
export function fmtSpan(start, end) {
  return `${start ? fmtTime(start) : 'open'}–${end ? fmtTime(end) : 'close'}`;
}

export function fmtPrice(p) {
  if (p == null) return '—';
  return Number.isInteger(p) ? `$${p}` : `$${p.toFixed(2)}`;
}
