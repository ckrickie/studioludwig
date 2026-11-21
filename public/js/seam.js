/**
 * seam.js: the halftone seam between the night scene and the purple screen.
 *
 * A field of dots in the screen's purple: big and closed up at the bottom (where the purple
 * screen starts), smaller and fainter towards the top. The dots float upwards, shrink and
 * disappear, and come back in at the bottom, each at its own speed, so the edge of the purple
 * keeps dissolving into the night. Drawn on a canvas, only while the seam is on screen.
 *
 *   initSeam(el)  el: the seam element (its height sets the field's height)
 */
import { reducedMotion } from './fx.js';

const phone = matchMedia('(max-width: 720px)').matches;
const GAP = phone ? 13 : 11;   // dot spacing, px
const RISE = 16;               // average upward speed, px per second
const MAX_R = GAP * 0.74;      // radius at the bottom: dots touch and close up
const FRAME_MS = 33;           // redraw at most ~30 times a second: the dots move slowly, this halves the work
const DPR = phone ? 1 : Math.min(2, devicePixelRatio || 1);   // phones: soft dots at 1x are plenty, 4x fewer pixels

export function initSeam(el) {
  const canvas = document.createElement('canvas');
  el.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0, dots = [], color = '#3A2E68', running = false, last = 0;

  function setup() {
    const dpr = DPR;
    w = el.clientWidth; h = el.clientHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    color = getComputedStyle(el).getPropertyValue('--matte').trim() || color;
    // one dot per grid point, every other row shifted half a step; each has its own speed and sway
    dots = [];
    const rows = Math.ceil(h / GAP) + 1, cols = Math.ceil(w / GAP) + 1;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      dots.push({ x: c * GAP + (r % 2) * GAP / 2, y: r * GAP + Math.random() * GAP * 0.6, v: RISE * (0.55 + Math.random() * 0.9), p: Math.random() * 6.3 });
    }
    draw(0);
  }

  // radius and opacity depend on height: full at the bottom, nothing at the top
  function draw(dt) {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = color;
    const buckets = [[], [], [], [], []];            // group by opacity so each group is one fill
    for (const d of dots) {
      d.y -= d.v * dt;
      if (d.y < -GAP) { d.y += h + GAP; d.v = RISE * (0.55 + Math.random() * 0.9); }
      const k = Math.min(1, Math.max(0, d.y / h));
      const r = MAX_R * Math.pow(k, 1.35);
      if (r < 0.35) continue;
      buckets[Math.min(4, Math.floor(Math.min(1, k * 1.6) * 5))].push(d, r);
    }
    buckets.forEach((b, i) => {
      if (!b.length) return;
      ctx.globalAlpha = (i + 1) / 5;
      ctx.beginPath();
      for (let j = 0; j < b.length; j += 2) {
        const d = b[j], r = b[j + 1], x = d.x + Math.sin(d.p + d.y * 0.03) * 1.5;
        ctx.moveTo(x + r, d.y);
        ctx.arc(x, d.y, r, 0, 6.2832);
      }
      ctx.fill();
    });
    ctx.globalAlpha = 1;
    ctx.fillRect(0, h - 3, w, 3);                    // a closed edge where the purple screen starts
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
  addEventListener('resize', () => { if (Math.abs(el.clientWidth - w) > 2 || Math.abs(el.clientHeight - h) > 2) setup(); });
  if (reducedMotion) return;
  new IntersectionObserver(([en]) => {
    if (en.isIntersecting && !running) { running = true; last = 0; requestAnimationFrame(frame); }
    if (!en.isIntersecting) running = false;
  }).observe(el);
}
