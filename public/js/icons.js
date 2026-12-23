/**
 * icons.js: the constellations printed on the cube's sides.
 * Each article in index.html picks one with data-icon="…".
 *
 * Every logo is a star figure on a 100 × 100 grid:
 *   stars  named points [x, y, size]; size 1 = faint, 2 = normal, 3 = bright
 *   lines  strings of star names, each string is one connected line ("a b c" = a–b–c)
 *   alpha  the one brightest star, drawn in Bloom (the rare third accent)
 *   dust   tiny unconnected background stars, for depth
 *   guide  optional extra SVG (e.g. a dashed line), drawn faint behind the figure
 * Lines stop short of each star, like in a star atlas, and are drawn in when the cube
 * arrives on screen (css/cube.css). To add a logo, add an entry and use its name in data-icon.
 */
const R = [0, 1.5, 2.3, 3.2];   // star radius per size
const GAP = 2.4;                // space between a star and the start of its line

function constellation({ stars, lines, alpha, dust = [], guide = '' }) {
  let d = '';
  for (const chain of lines) {
    const names = chain.split(' ');
    for (let i = 0; i < names.length - 1; i++) {
      const [x1, y1, s1] = stars[names[i]], [x2, y2, s2] = stars[names[i + 1]];
      const len = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / len, uy = (y2 - y1) / len;
      const a = R[s1] + GAP, b = R[s2] + GAP;
      d += `M${(x1 + ux * a).toFixed(1)} ${(y1 + uy * a).toFixed(1)}L${(x2 - ux * b).toFixed(1)} ${(y2 - uy * b).toFixed(1)}`;
    }
  }
  const dots = Object.entries(stars).map(([n, [x, y, s]]) =>
    `<circle cx="${x}" cy="${y}" r="${R[s]}" class="st${n === alpha ? ' al' : ''}"/>`).join('');
  const specks = dust.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="0.9" class="du"/>`).join('');
  return `<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false"><g class="gd">${guide}</g>${specks}<path class="ln" pathLength="1" d="${d}"/>${dots}</svg>`;
}

// The figures: data only. ICONS (small, on the cube) and halftoneFigure (big, js/sides.js) draw them.
const FIG = {
  // Stemrack: three faders of a mixer, each pushed to its own height
  faders: ({
    stars: { a1: [24, 16, 1], k1: [24, 60, 2], b1: [24, 86, 1], a2: [50, 16, 1], k2: [50, 34, 3], b2: [50, 86, 1], a3: [76, 16, 1], k3: [76, 70, 2], b3: [76, 86, 1] },
    lines: ['a1 k1 b1', 'a2 k2 b2', 'a3 k3 b3'],
    alpha: 'k2',
    dust: [[10, 34], [37, 72], [63, 54], [91, 28]] }),

  // Backtest Lab: a rising run of stars that breaks after the dashed "unseen data" line
  chart: ({
    stars: { a: [12, 74, 1], b: [24, 64, 2], c: [35, 68, 2], d: [47, 50, 2], e: [59, 36, 3], f: [74, 54, 2], g: [84, 50, 1], h: [90, 76, 2] },
    lines: ['a b c d e f g h'],
    alpha: 'e',
    dust: [[18, 26], [80, 18], [40, 88], [92, 34]],
    guide: '<path d="M66 16 V88"/>' }),

  // Racing model: a horse's head (ears, face, jaw, neck, mane), the eye is the bright star
  horse: ({
    stars: { wither: [16, 88, 2], crest: [24, 52, 2], poll: [36, 24, 1], ear: [42, 8, 2], fore: [54, 24, 2], nose: [78, 46, 2],
             muzzle: [84, 60, 2], chin: [72, 64, 1], cheek: [54, 56, 2], throat: [50, 70, 1], chest: [60, 90, 2], eye: [54, 37, 3] },
    lines: ['wither crest poll ear fore nose muzzle chin cheek throat chest'],
    alpha: 'eye',
    dust: [[14, 22], [86, 18], [84, 84], [12, 60]] }),

  // Plasma probe: a bright sphere inside a ring of glow, on a thin shaft
  plasma: ({
    stars: { c: [50, 42, 3], r1: [24, 42, 2], r2: [33, 28, 1], r3: [50, 23, 2], r4: [67, 28, 1], r5: [76, 42, 2], r6: [67, 56, 1], r7: [50, 61, 2], r8: [33, 56, 1],
             foot: [50, 88, 2] },
    lines: ['r1 r2 r3 r4 r5 r6 r7 r8 r1', 'r7 foot'],
    alpha: 'c',
    dust: [[14, 16], [88, 14], [86, 78], [16, 80]] }),

  // Experience: a staircase of stars, one step per stage so far
  timeline: ({
    stars: { a: [14, 84, 1], b: [34, 84, 2], c: [34, 64, 1], d: [54, 64, 2], e: [54, 44, 1], f: [74, 44, 2], g: [74, 24, 1], h: [90, 24, 3] },
    lines: ['a b c d e f g h'],
    alpha: 'h',
    dust: [[20, 30], [46, 16], [86, 70], [62, 88]] }),

  // Spare: Circinus, the drafting compass (a real constellation, and an engineer's tool); was the Skills side
  compass: ({
    stars: { top: [50, 8, 1], hinge: [50, 22, 3], l1: [41, 52, 2], l2: [32, 86, 2], r1: [59, 52, 2], r2: [68, 86, 2] },
    lines: ['top hinge l1 l2', 'hinge r1 r2', 'l1 r1'],
    alpha: 'hinge',
    dust: [[16, 24], [84, 30], [14, 70], [88, 64]] }),

  // Contact: an envelope of stars, the bright one where the flap closes
  mail: ({
    stars: { tl: [16, 30, 2], tr: [84, 30, 2], br: [84, 74, 2], bl: [16, 74, 2], flap: [50, 54, 3] },
    lines: ['tl tr br bl tl', 'tl flap tr'],
    alpha: 'flap',
    dust: [[30, 14], [72, 12], [50, 88], [92, 52]] }),
};

export const ICONS = Object.fromEntries(Object.entries(FIG).map(([k, f]) => [k, constellation(f)]));

/* ---------- The same figures, big and in halftone (for the side introduction) ----------
   Thick lines and large stars filled with a dot screen (pattern #sx-dots, defined in
   js/sides.js), like a print photo blown up on an LED wall. */
export function halftoneFigure(name) {
  const f = FIG[name];
  if (!f) return '';
  let d = '';
  for (const chain of f.lines) {
    const n = chain.split(' ');
    for (let i = 0; i < n.length - 1; i++) {
      const [x1, y1, s1] = f.stars[n[i]], [x2, y2, s2] = f.stars[n[i + 1]];
      const len = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / len, uy = (y2 - y1) / len;
      const a = R[s1] * 1.9 + 3, b = R[s2] * 1.9 + 3;
      d += `M${(x1 + ux * a).toFixed(1)} ${(y1 + uy * a).toFixed(1)}L${(x2 - ux * b).toFixed(1)} ${(y2 - uy * b).toFixed(1)}`;
    }
  }
  const dots = Object.entries(f.stars).map(([n, [x, y, s]]) =>
    `<circle cx="${x}" cy="${y}" r="${(R[s] * 1.9).toFixed(1)}" class="ht-st${n === f.alpha ? ' al' : ''}"/>`).join('');
  return `<path class="ht-ln" d="${d}"/>${dots}`;
}

/* ---------- The hidden sky behind the faces ----------
   One star map, fixed to the screen. Each face of the cube is a window onto it: when the
   cube turns, the faces slide over the map like masks (js/cube.js keeps it in place).
   Coordinates are in cube pixels around the cube's centre (the cube is 400 × 400). */
function figure(pts, lines, ox, oy, k) {
  const P = Object.fromEntries(Object.entries(pts).map(([n, [x, y, s]]) => [n, [ox + x * k, oy + y * k, s]]));
  let d = '';
  for (const chain of lines) {
    const n = chain.split(' ');
    for (let i = 0; i < n.length - 1; i++) {
      const [x1, y1] = P[n[i]], [x2, y2] = P[n[i + 1]];
      const len = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / len, uy = (y2 - y1) / len;
      d += `M${(x1 + ux * 7).toFixed(1)} ${(y1 + uy * 7).toFixed(1)}L${(x2 - ux * 7).toFixed(1)} ${(y2 - uy * 7).toFixed(1)}`;
    }
  }
  return { d, dots: Object.values(P).map(([x, y, s]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${s + 1}"/>`).join('') };
}
function deepSky() {
  const figs = [
    // Orion: shoulders, belt, feet, head
    figure({ be: [10, 0, 2], bl: [46, 6, 1.5], me: [28, -12, 1], b1: [22, 40, 1.5], b2: [30, 38, 1.5], b3: [38, 36, 1.5], sa: [14, 72, 1.5], ri: [50, 70, 2] },
      ['me be b1 b2 b3 bl me', 'b1 sa', 'b3 ri'], -300, -60, 3),
    // Big Dipper
    figure({ a: [0, 10, 1.5], m: [18, 4, 1.5], al: [32, 6, 1.5], me: [46, 12, 1], p: [50, 30, 1.5], mk: [72, 32, 1.5], d: [70, 12, 2] },
      ['a m al me p mk d me'], 20, -300, 3),
    // Cassiopeia
    figure({ a: [0, 0, 1.5], b: [16, 22, 1.5], c: [32, 8, 2], d: [48, 26, 1.5], e: [66, 10, 1.5] }, ['a b c d e'], -150, 190, 3),
    // Cygnus, the swan
    figure({ de: [30, 0, 2], sa: [30, 26, 1.5], al: [30, 72, 1.5], w1: [4, 20, 1.5], w2: [56, 32, 1.5] }, ['de sa al', 'w1 sa w2'], 130, 20, 2.8),
    // Lyra
    figure({ v: [0, 0, 2], a: [8, 14, 1], b: [18, 12, 1], c: [14, 30, 1], d: [4, 32, 1] }, ['v a b c d a'], -70, -230, 2.6),
  ];
  let s = 4242;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  let dust = '';
  for (let i = 0; i < 150; i++) dust += `<circle cx="${(rnd() * 1200 - 600).toFixed(0)}" cy="${(rnd() * 1200 - 600).toFixed(0)}" r="${(0.6 + rnd() * rnd() * 1.6).toFixed(2)}"/>`;
  return `<g class="sky-dust">${dust}</g><path class="sky-ln" d="${figs.map(f => f.d).join('')}"/><g class="sky-st">${figs.map(f => f.dots).join('')}</g>`;
}
export const DEEP_SKY = deepSky();

/* ---------- Self-contained versions for baking into images (js/bake.js) ----------
   An SVG drawn as an image cannot see the page's CSS, so these carry their own colours. */
export function halftoneSvg(name, c) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs>
    <pattern id="d" width="1.15" height="1.15" patternUnits="userSpaceOnUse" patternTransform="rotate(28)"><circle cx="0.575" cy="0.575" r="0.4" fill="${c.moonlit}"/></pattern>
    <pattern id="b" width="1.15" height="1.15" patternUnits="userSpaceOnUse" patternTransform="rotate(28)"><circle cx="0.575" cy="0.575" r="0.42" fill="${c.bloom}"/></pattern></defs>
    <style>.ht-ln{fill:none;stroke:url(#d);stroke-width:4.4;stroke-linecap:round}.ht-st{fill:url(#d)}.ht-st.al{fill:url(#b)}</style>${halftoneFigure(name)}</svg>`;
}
export function deepSkySvg(c) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-600 -600 1200 1200">
    <style>.sky-dust circle{fill:${c.haze};opacity:.4}.sky-st circle{fill:${c.moonlight};opacity:.55}.sky-ln{fill:none;stroke:${c.kitsune};stroke-width:1.2;stroke-linecap:round;opacity:.22}</style>${DEEP_SKY}</svg>`;
}
