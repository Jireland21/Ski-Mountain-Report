// The season pass screen, drawn as a giant lift pass: its color schemes and the layout of its map pins.
// No DOM here, so it can be tested on its own.

const INK = '#17171c';
const WHITE = '#ffffff';

/**
 * Background, pass, strap and pins. One is picked at random each time a pass opens.
 * The pins must stand out from the map as well as the page: tests/lift.test.mjs checks that nothing blends in.
 */
export const SCHEMES = [
  ['Violet and gold', '#24103f', '#ffd046', '#f0683a', '#f0683a'],
  ['Bluebird day', '#1a70bd', '#fff3c4', '#ff7a1a', '#ff7a1a'],
  ['Alpine night', '#0a1f44', '#9adcff', '#ff6257', '#ff6257'],
  ['Cabin plaid', '#123c2c', '#f7e8c9', '#d2322d', '#d2322d'],
  ['Lavender frost', '#e4d6fb', '#5a2ca0', '#ff8412', '#5a2ca0'],
  ['Hot cocoa', '#3b1f14', '#f6c9a0', '#e8503a', '#e8503a'],
  ['Glacier', '#bfeaf5', '#0f5f8c', '#ff5a4d', '#0f5f8c'],
  ['Bubblegum', '#ffc2dd', '#c2156a', '#3a2bd1', '#c2156a'],
  ['Black diamond', '#0d0d10', '#f2f2f5', '#9a9aa6', '#4a4a57'],
  ['Raspberry', '#7a0f3f', '#ffb3c7', '#2fb5a5', '#ff5c8a'],
  ['Mint chip', '#3a211a', '#a8f0cf', '#ff6b86', '#ff6b86'],
  ['Northern lights', '#1a0f3d', '#6df2b0', '#c77dff', '#c77dff'],
  ['Grape soda', '#6a1fb0', '#d6ff5c', '#ff7ac0', '#ff5cb0'],
  ['Maple syrup', '#8a3b0c', '#ffe0a3', '#6d9cf5', '#c81f2a'],
  ['Peach fuzz', '#ffd3b5', '#c2303a', '#2b5fa8', '#c2303a'],
  ['Storm day', '#4b5563', '#e8edf3', '#ff8412', '#ff8412'],
  ['Powder day', '#f3f6fb', '#2b3fd6', '#ff5fa8', '#2b3fd6'],
  ['Flamingo', '#f9426d', '#fff3df', '#1c1560', '#1c1560'],
  ['Moonlight', '#2a2a5c', '#f5f0c9', '#a07bff', '#a07bff'],
  ['Campfire', '#ff4015', '#fff76b', '#1d1d24', '#1d1d24'],
].map(([name, bg, pass, strap, pin]) => ({ name, bg, pass, strap, pin }));

/** A random scheme, but never the one named `last`, so two passes in a row always look different. */
export function nextScheme(last, random = Math.random) {
  const pool = SCHEMES.filter(s => s.name !== last);
  return pool[Math.floor(random() * pool.length)];
}

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, k) => {
  const to = rgb(b);
  return `#${rgb(a).map((v, i) => Math.round(v + (to[i] - v) * k).toString(16).padStart(2, '0')).join('')}`;
};
const luminance = hex => {
  const [r, g, b] = rgb(hex).map(v => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** WCAG contrast, from 1 (the same) to 21 (black on white). */
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
/** Text is only ever near-black or white, whichever reads better on `color`. */
export const textOn = color => (contrast(INK, color) >= contrast(WHITE, color) ? INK : WHITE);

/** Every color the screen uses, worked out from a scheme's four. */
export function schemeColors({ bg, pass, strap, pin }) {
  const pale = contrast(WHITE, bg) < 3; // white tickets would fade into the page, so they get a dark outline
  const strong = Math.max(...rgb(bg), 1);
  const bright = `#${rgb(bg).map(v => Math.round(v * 210 / strong).toString(16).padStart(2, '0')).join('')}`;
  const lighter = mix(bg, WHITE, 0.16);
  return {
    bg, pass, strap, pin,
    ink: INK,
    'on-bg': textOn(bg), 'on-pass': textOn(pass), 'on-pin': textOn(pin),
    tint: mix(bright, WHITE, 0.68), // the ticket stub of the mountain the pass was opened from
    glow: pale ? WHITE : contrast(textOn(bg), lighter) >= 4.5 ? lighter : mix(bg, INK, 0.16),
    edge: pale ? INK : 'transparent',
    line: mix(bg, textOn(bg), 0.3), // under the top bar, where the strap hangs from
  };
}

/** How far to nudge each map pin so none sit closer than `gap` pixels. Takes and returns [x, y] pairs. */
export function spread(points, gap) {
  const at = points.map(p => [...p]);
  for (let pass = 0; pass < 60; pass++) {
    let moved = false;
    for (let i = 0; i < at.length; i++) {
      for (let j = i + 1; j < at.length; j++) {
        let dx = at[j][0] - at[i][0];
        let dy = at[j][1] - at[i][1];
        const d = Math.hypot(dx, dy);
        if (d >= gap - 0.01) continue;
        if (d < 0.01) { dx = Math.cos(j); dy = Math.sin(j); } else { dx /= d; dy /= d; }
        const push = (gap - d) / 2;
        at[i][0] -= dx * push; at[i][1] -= dy * push;
        at[j][0] += dx * push; at[j][1] += dy * push;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return at.map(([x, y], i) => [x - points[i][0], y - points[i][1]]);
}
