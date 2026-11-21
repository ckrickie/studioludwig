/**
 * glow.js: the background lights up a little under the mouse.
 *
 * A soft disc of moonlight sits behind the page (above the night scene and the screens, below
 * all text) and follows the pointer. It only moves with transforms, so it costs nothing to draw.
 * Only for a real mouse; touch screens and reduced motion leave it out. Styles: #glow in base.css.
 */
import { reducedMotion } from './fx.js';
import { perfLevel, onPerfChange } from './perf.js';

export function initPointerGlow() {
  if (reducedMotion || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  if (perfLevel() < 2) return;                      // lagging device: no light (js/perf.js)
  const glow = document.createElement('div');
  glow.id = 'glow';
  glow.setAttribute('aria-hidden', 'true');
  (document.getElementById('wall') || document.querySelector('.backdrop')).after(glow);
  let x = -999, y = -999, queued = false;
  addEventListener('pointermove', e => {
    x = e.clientX; y = e.clientY;
    if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; glow.style.transform = `translate3d(${x}px, ${y}px, 0)`; glow.classList.add('on'); }); }
  }, { passive: true });
  document.addEventListener('pointerleave', () => glow.classList.remove('on'));
  onPerfChange(l => { if (l < 2) glow.remove(); });
}
