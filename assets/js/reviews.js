// Review guides: the vocabulary shared by the page and the data checks.
// The guides themselves live in data/reviews.json, keyed by resort id.

export const LEVELS = ['beginner', 'intermediate', 'advanced'];
export const LEVEL_NAME = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' };
// How well a mountain suits each level, 0–3.
export const RATING = ['Not suited', 'Limited', 'Good', 'Great'];

// The guide's sections, in reading order: each is a one- or two-sentence verdict, then short bullets.
export const SECTIONS = [
  ['trails', 'Trails & terrain'],
  ['lifts', 'Lifts'],
  ['ability', 'Skier ability'],
  ['beginners', 'Beginner options'],
  ['riders', 'Skiers vs. snowboarders'],
  ['amenities', 'Amenities'],
];

// Quick yes/no checklists shown above the beginner and amenities sections.
// Each entry in a guide is [has, detail]: has is true, false, or null when no source says.
export const KIT = [
  ['carpet', 'Magic carpet'],
  ['ropeTow', 'Rope tow'],
  ['surface', 'T-bar or handle tow'],
  ['learningArea', 'Bunny hill or learning area'],
  ['greenTop', 'Easy way down from the top'],
  ['lessons', 'Lessons'],
  ['rentals', 'Rentals'],
];
export const AMENITIES = [
  ['lodge', 'Base lodge'],
  ['food', 'Food'],
  ['bar', 'Bar or pub'],
  ['storage', 'Lockers or cubbies'],
  ['childcare', 'Childcare'],
  ['lodging', 'Lodging at the mountain'],
];

export const LEAN = { skiers: 'Better for skiers', both: 'Good for both', boarders: 'Better for snowboarders' };

export const matchesLevel = (g, level) => !level || g.bestFor.includes(level);

// Sorting the comparison table. Clicking a column goes ascending, descending, then back to
// the default order (null). A different column starts over at ascending.
export function nextSort(sort, key) {
  if (sort?.key !== key) return { key, dir: 'asc' };
  return sort.dir === 'asc' ? { key, dir: 'desc' } : null;
}

// "Ability" means the level picked in the Best for filter, or all three together when none is picked.
export const resolveSort = (sort, level) => (sort?.key === 'ability' ? { key: level || 'overall', dir: sort.dir } : sort);

// How well a mountain suits everyone: its three ratings added up. Only for ordering, never shown.
const suitsAll = g => LEVELS.reduce((sum, l) => sum + g.ability[l], 0);

// key is 'name', a level or 'overall'. Ties keep the order the list came in.
export function sortMountains(list, guides, sort) {
  if (!sort) return list;
  const { key, dir } = sort;
  const rating = r => (key === 'overall' ? suitsAll(guides[r.id]) : guides[r.id].ability[key]);
  const compare = key === 'name' ? (a, b) => a.name.localeCompare(b.name) : (a, b) => rating(a) - rating(b);
  return [...list].sort((a, b) => (dir === 'desc' ? -1 : 1) * compare(a, b));
}

// Everything wrong with one guide, as readable strings (an empty list means it's fine).
export function guideProblems(id, g, resortIds = null) {
  const bad = [];
  const isStr = (v, min = 1, max = 1e9) => typeof v === 'string' && v.trim().length >= min && v.length <= max;
  const check = (ok, msg) => { if (!ok) bad.push(`${id}: ${msg}`); };
  // Summaries are written in our own words: flag any long quoted passage.
  const longQuote = s => /["“][^"”]{60,}["”]/.test(s);

  if (resortIds) check(resortIds.has(id), 'no mountain with this id in resorts.json');
  check(/^\d{4}-\d{2}-\d{2}$/.test(g.researched || ''), 'researched must be YYYY-MM-DD');
  check(typeof g.short === 'boolean', 'short must be true or false');
  check(isStr(g.summary, 40, 480), 'summary must be 40–480 characters');
  // It's also the review in a mountain's details, so it stays short.
  check([2, 3].includes((g.summary?.match(/[.!?](?=\s+[A-Z]|$)/g) || []).length), 'summary must be 2 or 3 sentences');
  // Optional: a short tag for the list and a sentence for the guide, e.g. a hill that isn't running this winter.
  if (g.status != null) check(isStr(g.status?.label, 3, 28) && isStr(g.status?.note, 20, 240), 'status needs a label (3–28 characters) and a note (20–240)');
  check(g.ability && LEVELS.every(l => Number.isInteger(g.ability[l]) && g.ability[l] >= 0 && g.ability[l] <= 3), 'ability needs a 0–3 rating for each level');
  check(Array.isArray(g.bestFor) && g.bestFor.length > 0 && g.bestFor.every(l => LEVELS.includes(l)), 'bestFor must list one or more levels');
  if (Array.isArray(g.bestFor) && g.ability) for (const l of g.bestFor) check(g.ability[l] >= 2, `bestFor ${l} needs an ability rating of 2 or 3`);
  check(Object.hasOwn(LEAN, g.lean || ''), `lean must be one of ${Object.keys(LEAN).join(', ')}`);
  check(Array.isArray(g.stats) && g.stats.length >= 3 && g.stats.length <= 8 && g.stats.every(s => Array.isArray(s) && s.length === 2 && isStr(s[0]) && isStr(s[1], 1, 60)), 'stats must be 3–8 [label, value] pairs');
  if (g.mix) {
    const sum = LEVELS.reduce((a, l) => a + (g.mix[l] ?? NaN), 0);
    check(Math.abs(sum - 100) <= 1 && isStr(g.mix.from), 'mix percentages must add to 100 and say where they come from');
  }
  for (const [key, list] of [['kit', KIT], ['amenities', AMENITIES]]) {
    const obj = g[key] || {};
    for (const [k] of list) {
      const v = obj[k];
      check(Array.isArray(v) && v.length === 2 && [true, false, null].includes(v[0]) && typeof v[1] === 'string' && v[1].length <= 140, `${key}.${k} must be [true|false|null, "detail"]`);
    }
  }
  const minPoints = g.short ? 1 : 2;
  for (const [sid] of SECTIONS) {
    const s = g.sections?.[sid];
    check(s && isStr(s.verdict, 20, 320), `sections.${sid}.verdict must be 20–320 characters`);
    check(s && Array.isArray(s.points) && s.points.length >= minPoints && s.points.length <= 8 && s.points.every(p => isStr(p, 8, 280)), `sections.${sid}.points must be ${minPoints}–8 bullets of up to 280 characters`);
  }
  const rv = g.reviews || {};
  check(isStr(rv.verdict, 20, 420), 'reviews.verdict must be 20–420 characters');
  check(isStr(rv.basis, 10, 300), 'reviews.basis must say what the summary is based on');
  for (const k of ['liked', 'disliked']) check(Array.isArray(rv[k]) && rv[k].length >= 1 && rv[k].length <= 8 && rv[k].every(p => isStr(p, 4, 200)), `reviews.${k} must be 1–8 short bullets`);
  check(Array.isArray(g.sources) && g.sources.length >= 2 && g.sources.every(s => isStr(s.name) && /^https?:\/\/\S+$/.test(s.url || '') && (s.note == null || isStr(s.note, 1, 160))), 'sources needs 2 or more {name, url, note}');
  check(g.unread == null || isStr(g.unread, 1, 300), 'unread must be a short note');

  const strings = [];
  (function walk(v) {
    if (typeof v === 'string') strings.push(v);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  })(g);
  check(!strings.some(longQuote), 'has a quoted passage of 60+ characters; summarize it instead');
  return bad;
}
