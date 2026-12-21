// Illustrated "postcards" for each mountain: sky, sun, two ranges of peaks, a snowfield,
// pines and a chairlift. Each mountain always gets the same picture (seeded by its id).
// Pure string output with no DOM access, so it can be tested in Node.

export const PALETTES = [
  { sky: '#60a6cb', haze: '#ffedbe', back: '#789bb1', front: '#31658a', trees: '#123a53' }, // clear morning
  { sky: '#ef8760', haze: '#ffdfaa', back: '#bd7670', front: '#745773', trees: '#333354' }, // sunset
  { sky: '#82c7bf', haze: '#fff3c2', back: '#7ab0a5', front: '#367577', trees: '#15454a' }, // spruce
  { sky: '#a59fdd', haze: '#fbe1ce', back: '#9493c6', front: '#525d93', trees: '#222e51' }, // dusk
  { sky: '#359dd7', haze: '#e3f8ff', back: '#539ac3', front: '#246090', trees: '#102e4a' }, // bluebird
];

const PINE = 'M0-12l-3.6 6h2.1l-3.9 5.6h2.4L-7.2 6h6.1v3.4h2.2V6h6.1l-4.2-6.4h2.4L1.5-6h2.1Z';

/** A stable 32-bit hash of a mountain id. */
export function hashId(id) {
  let h = 2166136261;
  for (const ch of String(id)) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

let serial = 0;

/**
 * SVG markup for a mountain's postcard. `wide` draws more trees for a banner.
 * The picture fills its box (it is cropped, not stretched), so any size works.
 */
export function postcard(id, { wide = false } = {}) {
  const h = hashId(id);
  const p = PALETTES[h % PALETTES.length];
  let seed = (h % 2147483646) + 1;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const uid = `pc${++serial}`;
  const n = v => Math.round(v * 10) / 10;

  const sunX = n(170 + rnd() * 260);
  const b1 = n(150 + rnd() * 90);
  const b2 = n(340 + rnd() * 120);
  const f1 = n(220 + rnd() * 90);
  const cap = (x, y, w) => `M${x} ${y}l${-w} ${n(w * 0.75)}l${n(w * 0.45)} ${n(-w * 0.2)}l${n(w * 0.3)} ${n(w * 0.3)}l${n(w * 0.35)} ${n(-w * 0.35)}l${n(w * 0.45)} ${n(w * 0.3)}l${n(w * 0.45)} ${n(-w * 0.15)}Z`;

  const trees = [];
  for (let i = 0; i < (wide ? 110 : 40); i++) {
    const y = 152 + rnd() * 56;
    trees.push({ x: n(rnd() * 600), y: n(y), s: n(0.45 + ((y - 150) / 56) * 1.5 + rnd() * 0.4) });
  }
  trees.sort((a, b) => a.y - b.y);

  const cx = n(250 + rnd() * 70);
  const at = t => [n(cx + (640 - cx) * t), n(214 - 214 * t)];
  const chair = t => {
    const [x, y] = at(t);
    return `<g transform="translate(${x} ${y})"><path d="M0 0v15M-9 15h18M-9 15v10h18v-10M-9 21h18"/></g>`;
  };

  return `<svg class="postcard" viewBox="0 0 600 210" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
  <defs><linearGradient id="${uid}s" x2="0" y2="1"><stop stop-color="${p.sky}"/><stop offset=".7" stop-color="${p.haze}"/></linearGradient><path id="${uid}t" d="${PINE}"/></defs>
  <rect width="600" height="210" fill="url(#${uid}s)"/>
  <circle cx="${sunX}" cy="60" r="28" fill="#fff4c7"/>
  <path fill="${p.back}" d="M0 104L${n(b1 - 110)} 72L${b1} 28L${n(b1 + 80)} 86L${n(b2 - 70)} 66L${b2} 34L${n(b2 + 90)} 90L600 60V210H0Z"/>
  <path fill="#eef9fc" d="${cap(b1, 28, 26)}${cap(b2, 34, 24)}"/>
  <path fill="${p.front}" d="M0 138L${n(f1 - 120)} 100L${f1} 58L${n(f1 + 90)} 108L${n(f1 + 200)} 84L600 112V210H0Z"/>
  <path fill="#f4fbfd" d="${cap(f1, 58, 30)}"/>
  <path fill="#e3f1f4" d="M0 158Q300 128 600 150V210H0Z"/>
  <path fill="#fbfeff" d="M0 180Q280 160 600 190V210H0Z"/>
  <g fill="${p.trees}">${trees.map(t => `<use href="#${uid}t" transform="translate(${t.x} ${t.y}) scale(${t.s})"/>`).join('')}</g>
  <path d="M${cx} 214L640 0" stroke="${p.trees}" stroke-width="2.5"/>
  <g fill="none" stroke="${p.trees}" stroke-width="2.6" stroke-linejoin="round">${chair(0.42)}${chair(0.74)}</g>
</svg>`;
}
