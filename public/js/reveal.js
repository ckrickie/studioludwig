/**
 * reveal.js: text comes in as you scroll down.
 *
 * Each block rises a little and comes into focus (out of a soft blur, like a star
 * sharpening) the first time it scrolls into view. Blocks that share a parent follow
 * each other in a short wave. Runs once per block; nothing happens with reduced motion
 * or without JavaScript (then everything is simply visible). Styles: .rv in css/base.css.
 *
 * To change what comes in: edit SELECTOR. To change the feel: the .rv rules in base.css.
 */
import { reducedMotion } from './fx.js';

const SELECTOR = [
  '.project > h2', '.project > h3', '.project > p', '.project > ul', '.project > .facts',
  '.project .instrument', '.project .table-scroll', '.timeline li', '.contact-form',
].join(',');
const STAGGER_MS = 80;   // delay between neighbours in the same group
const MAX_STAGGER = 6;   // after this many, the rest come in together

export function initReveal(root = document) {
  if (reducedMotion || !('IntersectionObserver' in window)) return;
  const els = [...root.querySelectorAll(SELECTOR)].filter(el => !el.hasAttribute('data-wipe'));   // those are uncovered by js/wipe.js
  const io = new IntersectionObserver(entries => {
    // number the blocks that arrive in the same moment, per parent, for the wave
    const count = new Map();
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const n = count.get(e.target.parentNode) || 0;
      count.set(e.target.parentNode, n + 1);
      e.target.style.setProperty('--rv-delay', `${Math.min(n, MAX_STAGGER) * STAGGER_MS}ms`);
      e.target.classList.add('in');
      io.unobserve(e.target);
    }
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
  for (const el of els) {
    // anything already on screen when the page opens stays as it is
    const r = el.getBoundingClientRect();
    if (r.height && r.top < innerHeight * 0.92) continue;
    el.classList.add('rv');
    io.observe(el);
  }
}
