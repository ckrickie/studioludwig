/**
 * seam.js: a slim band of halftone dots rising out of a purple edge into the night.
 *
 * Dots in the screens' purple: biggest at the bottom (on the edge of the purple), smaller
 * and fainter towards the top. They float upwards, shrink and disappear, and come back in at
 * the bottom, each at its own speed. Drawn on a canvas, only while the band is on screen.
 *
 *   const seam = initSeam(el, { cols })
 *     el:    the band (its size sets the field's size)
 *     cols:  optional function returning [[x0, x1], ...] in el pixels: draw dots only there
 *            (used above the lit screens of the side introduction)
 *   seam.setLevel(v)  0..1, fades the whole band (0 = nothing drawn)
 */
import { reducedMotion } from './fx.js';

const phone = matchMedia('(max-width: 720px)').matches;
const GAP = phone ? 9 : 8;     // dot spacing, px (a fine, even grid)
const RISE = 12;               // average upward speed, px per second
const MAX_R = GAP * 0.42;      // radius at the bottom edge: dots almost touch
const FRAME_MS = 33;           // redraw at most ~30 times a second: the dots move slowly, this halves the work
const DPR = phone ? 1 : Math.min(2, devicePixelRatio || 1);   // phones: soft dots at 1x are plenty, 4x fewer pixels

export function initSeam(el, { cols = null } = {}) {
  const canvas = document.createElement('canvas');
  el.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0, color = '#3A2E68', running = false, last = 0, level = 1, ranges = null;

  function setup() {
    const dpr = DPR;
    w = el.clientWidth; h = el.clientHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    color = getComputedStyle(el).getPropertyValue('--matte').trim() || color;
    draw(0);
  }

  // A regular halftone grid that drifts upwards as a whole: every row moves at the same speed,
  // every other row is shifted half a step; a dot's size and opacity depend only on its height,
  // so the dots shrink and fade as they rise and vanish at the top.
  let shift = 0;
  function draw(dt) {
    ctx.clearRect(0, 0, w, h);
    if (level <= 0.01) return;
    ranges = cols ? cols() : null;
    ctx.fillStyle = color;
    shift += RISE * dt;
    const base = Math.floor(shift / GAP), frac = shift - base * GAP;
    const rows = Math.ceil(h / GAP) + 2, colsN = Math.ceil(w / GAP) + 1;
    const buckets = [[], [], [], [], []];            // group by opacity so each group is one fill
    for (let r = 0; r < rows; r++) {
      const y = r * GAP - frac + GAP / 2, k = Math.min(1, Math.max(0, y / h));
      const rad = MAX_R * Math.pow(k, 1.5);
      if (rad < 0.4) continue;
      const off = ((r + base) % 2) * GAP / 2, bucket = buckets[Math.min(4, Math.floor(Math.min(1, k * 1.5) * 5))];
      for (let c = 0; c < colsN; c++) {
        const x = c * GAP + off;
        if (ranges && !ranges.some(([a, b]) => x >= a && x <= b)) continue;
        bucket.push(x, y, rad);
      }
    }
    buckets.forEach((b, i) => {
      if (!b.length) return;
      ctx.globalAlpha = (i + 1) / 5 * level;
      ctx.beginPath();
      for (let j = 0; j < b.length; j += 3) { ctx.moveTo(b[j] + b[j + 2], b[j + 1]); ctx.arc(b[j], b[j + 1], b[j + 2], 0, 6.2832); }
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  function frame(now) {
    if (!running) return;
    if (last && now - last < FRAME_MS) return requestAnimationFrame(frame);
    const dt = last ? Math.min(0.08, (now - last) / 1000) : 0;
    last = now;
    draw(dt);
    requestAnimationFrame(frame);
  }

  setup();
  const api = { setLevel(v) { level = v; if (!running) draw(0); } };
  addEventListener('resize', () => { if (Math.abs(el.clientWidth - w) > 2 || Math.abs(el.clientHeight - h) > 2) setup(); });
  if (reducedMotion) return api;
  new IntersectionObserver(([en]) => {
    if (en.isIntersecting && !running) { running = true; last = 0; requestAnimationFrame(frame); }
    if (!en.isIntersecting) running = false;
  }).observe(el);
  return api;
}
