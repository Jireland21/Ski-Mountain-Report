// Season passes (data/passes.json). No DOM here, so it can be tested on its own.

/** The headings for families of passes good at several mountains, in the order they're listed. */
export const FAMILIES = ['New England Pass', 'Ikon Pass', 'Epic Pass', 'White Mountains passes', 'Indy Pass'];
export const MORE = 'More passes that work here';

/** The age selector: the key, its name, the ages shown on it, and those ages as numbers. */
export const AGE_GROUPS = [
  ['all', 'All', 'Any age', 0, 120],
  ['child', 'Children', '0–12', 0, 12],
  ['teen', 'Teen', '13–18', 13, 18],
  ['adult', 'Adult', '19–64', 19, 64],
  ['senior', 'Senior', '65+', 65, 120],
];

/** Every pass that works at this mountain, in the file's order. */
export function passesFor(data, id) {
  return (data?.passes || []).filter(p => id in p.members);
}

/** Vouchers, discounts and uphill passes, listed apart from the passes that let you ski. */
export const isExtra = p => ['voucher', 'discount', 'uphill'].includes(p.kind);

/** The other mountains on a pass: a Map of mountain id to a note on what differs there, if anything. */
export function othersOn(data, passId, id) {
  const pass = passesFor(data, id).find(p => p.id === passId);
  return new Map(Object.entries(pass?.members || {}).filter(([other]) => other !== id));
}

/** "30-64" → [30, 64], "65+" → [65, 120]. */
export function ageRange(ages) {
  const m = /^(\d+)(?:-(\d+)|\+)$/.exec(ages || '');
  return m ? [Number(m[1]), m[2] ? Number(m[2]) : 120] : null;
}

/** Who pays a price: "Ages 30–64", "Franklin County, ages 30–64" or "Family of 4". */
export function whoPays(line) {
  const r = ageRange(line.ages);
  if (!r) return line.who;
  const [lo, hi] = r;
  const text = !lo && hi === 120 ? 'All ages' : !lo ? `Ages ${hi} and under` : hi === 120 ? `Ages ${lo} and up` : `Ages ${lo}–${hi}`;
  return line.who ? `${line.who}, ${text.toLowerCase()}` : text;
}

/**
 * Whether a price suits an age group. Passes split ages their own way, so a price counts when it covers at least
 * two years of the group: ages 18–29 is an adult price, though a teen of 18 could buy it too.
 * A family's price has no ages, so it only shows with every age.
 */
export function suits(line, group) {
  if (group === 'all') return true;
  const r = ageRange(line.ages || line.fits);
  const g = AGE_GROUPS.find(([key]) => key === group);
  return !!r && !!g && Math.min(r[1], g[4]) - Math.max(r[0], g[3]) >= 1;
}

export const pricesFor = (pass, group = 'all') => (pass.prices || []).filter(line => suits(line, group));

/** 'off' when it's no longer sold, the last day on sale while one is set, or ''. */
export const saleOf = (pass, today) => (pass.off || (pass.ends && pass.ends < today) ? 'off' : pass.ends || '');

/**
 * A mountain's passes under their headings: its own first (under its name), then each family, then the rest.
 * With an age group picked, passes that post prices but none for that group are left out and counted.
 */
export function groupPasses(data, resort, group = 'all') {
  const all = passesFor(data, resort.id);
  const open = all.filter(p => !isExtra(p));
  const shown = open.filter(p => !p.prices || pricesFor(p, group).length);
  const own = p => p.home === resort.id || Object.keys(p.members).length === 1;
  const heading = p => (own(p) ? resort.name : p.family || MORE);
  const groups = [resort.name, ...FAMILIES, MORE]
    .map(title => ({ title, passes: shown.filter(p => heading(p) === title) }))
    .filter(g => g.passes.length);
  return { groups, extras: all.filter(isExtra), hidden: open.length - shown.length };
}
