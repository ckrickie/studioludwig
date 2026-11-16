/**
 * fx.js: small visual effects shared by the other modules.
 *
 *   wave(x, y, strength)   neon ring that spreads over the whole screen from (x, y)
 *   reducedMotion          true when the visitor asked the OS for less motion
 */

export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const NS = 'http://www.w3.org/2000/svg';
let layer = null;

function getLayer() {
  if (layer) return layer;
  layer = document.createElementNS(NS, 'svg');
  layer.id = 'waves';
  layer.setAttribute('aria-hidden', 'true');
  document.body.appendChild(layer);
  return layer;
}

export function wave(x, y, strength = 1) {
  if (reducedMotion) return;
  const svg = getLayer();
  const css = getComputedStyle(document.documentElement);
  const soft = document.createElementNS(NS, 'circle');
  const ring = document.createElementNS(NS, 'circle');
  for (const c of [soft, ring]) { c.setAttribute('cx', x); c.setAttribute('cy', y); svg.appendChild(c); }
  soft.setAttribute('stroke', css.getPropertyValue('--neon-b').trim());
  ring.setAttribute('stroke', css.getPropertyValue('--neon-a').trim());
  ring.setAttribute('stroke-width', 2);
  const far = Math.max(Math.hypot(x, y), Math.hypot(innerWidth - x, y), Math.hypot(x, innerHeight - y), Math.hypot(innerWidth - x, innerHeight - y)) + 60;
  const t0 = performance.now();
  (function tick(now) {
    const t = Math.min(1, (now - t0) / 1300), e = 1 - (1 - t) ** 3, r = 20 + e * far;
    ring.setAttribute('r', r); soft.setAttribute('r', r);
    ring.setAttribute('opacity', (1 - t) * 0.9 * Math.min(1, strength));
    soft.setAttribute('opacity', (1 - t) * 0.18 * strength);
    soft.setAttribute('stroke-width', 30 + 90 * t);
    if (t < 1) requestAnimationFrame(tick); else { ring.remove(); soft.remove(); }
  })(t0);
}
