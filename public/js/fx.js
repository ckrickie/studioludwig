/**
 * fx.js: small visual effects shared by the other modules.
 *
 *   wave(x, y, strength)   neon ring that spreads over the whole screen from (x, y)
 *   reducedMotion          true when the visitor asked the OS for less motion
 *   scrollToY(top)         scroll there: smoothly if it is close, as an instant jump if it is far
 *   scrollToEl(el, block)  the same for an element ('start' or 'center')
 *   isJumping()            true for a moment after such a jump
 *   view                   {w, h, y}: window size and scroll position, updated on resize and scroll.
 *                          Animation loops read these instead of innerWidth/innerHeight/scrollY:
 *                          reading those right after styles changed forces a layout mid-frame.
 *
 * Why jumps: scrolling smoothly across the whole page after a click would fire every scroll-
 * driven effect on the way (screens switching, flash, glitch, names rushing past) in two seconds.
 * A click that goes far therefore jumps, and the page counts as "jumping" for a moment, so those
 * effects stay quiet (js/sides.js checks isJumping()).
 */

export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

export const view = { w: innerWidth, h: innerHeight, y: scrollY };
addEventListener('scroll', () => { view.y = scrollY; }, { passive: true });
addEventListener('resize', () => { view.w = innerWidth; view.h = innerHeight; view.y = scrollY; });

let jumpingUntil = 0;
export const isJumping = () => performance.now() < jumpingUntil;
export function scrollToY(top) {
  if (!reducedMotion && Math.abs(top - scrollY) < innerHeight * 1.2) return scrollTo({ top, behavior: 'smooth' });
  jumpingUntil = performance.now() + 700;
  const root = document.documentElement, was = root.style.scrollBehavior;
  root.style.scrollBehavior = 'auto';            // html has scroll-behavior: smooth; a jump must not glide
  scrollTo(0, top);
  root.style.scrollBehavior = was;
}
export function scrollToEl(el, block = 'start') {
  const r = el.getBoundingClientRect();
  scrollToY(scrollY + r.top - (block === 'center' ? (innerHeight - r.height) / 2 : 0));
}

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
    const t = Math.max(0, Math.min(1, (now - t0) / 1300)), e = 1 - (1 - t) ** 3, r = 20 + e * far;
    ring.setAttribute('r', r); soft.setAttribute('r', r);
    ring.setAttribute('opacity', (1 - t) * 0.9 * Math.min(1, strength));
    soft.setAttribute('opacity', (1 - t) * 0.18 * strength);
    soft.setAttribute('stroke-width', 30 + 90 * t);
    if (t < 1) requestAnimationFrame(tick); else { ring.remove(); soft.remove(); }
  })(t0);
}
