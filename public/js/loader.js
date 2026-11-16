/**
 * loader.js: the loading screen.
 *
 * The cube spins wildly in the middle of a black screen. After every spin the
 * cracks flare up and a wave runs across the screen. How bright and how long
 * the cracks are follows the real loading progress (page, both fonts, all files).
 * It never finishes faster than MIN_MS so the animation can be seen, and it only
 * plays once per browser session. When it ends the cube glides to its place.
 *
 * runLoader(cube) returns a Promise that resolves when the page is ready to use.
 * To remove the loader, delete its call in main.js.
 */
import { wave, reducedMotion } from './fx.js';

const MIN_MS = 2200, MAX_MS = 7000;

export function runLoader(cube) {
  let seen = false;
  try { seen = sessionStorage.getItem('sl-seen') === '1'; } catch (e) { /* storage blocked: just play it */ }
  if (seen) { cube.setGlow(0.6); cube.setGrow(1); return Promise.resolve(); }

  const overlay = document.createElement('div');
  overlay.id = 'loader';
  overlay.innerHTML = '<div class="pct">0 %</div>';
  document.body.appendChild(overlay);
  const pct = overlay.firstChild;
  document.documentElement.style.overflow = 'hidden';
  cube.setIntro(true);

  // real milestones
  const tasks = [
    document.fonts ? document.fonts.load('700 1em Unbounded') : Promise.resolve(),
    document.fonts ? document.fonts.load('1em Archivo') : Promise.resolve(),
    new Promise(r => (document.readyState === 'complete' ? r() : addEventListener('load', r, { once: true })))
  ];
  let done = 0;
  tasks.forEach(t => t.catch(() => {}).then(() => done++));

  return new Promise(resolve => {
    const t0 = performance.now();
    let shown = 0, finishing = false;

    const spinLoop = () => {
      if (reducedMotion) return;
      cube.spin(() => {
        const c = cube.center();
        wave(c.x, c.y, finishing ? 1.6 : 1);
        if (finishing) return finish();
        setTimeout(spinLoop, 140 + Math.random() * 320);
      });
    };
    spinLoop();

    const tick = now => {
      const target = Math.min(done / tasks.length, (now - t0) / MIN_MS, 1);
      shown += (target - shown) * 0.12;
      if (target === 1 && 1 - shown < 0.004) shown = 1;
      if (now - t0 > MAX_MS) shown = 1;
      pct.textContent = Math.round(shown * 100) + ' %';
      cube.setGlow(0.08 + shown * 0.75);
      cube.setGrow(0.15 + shown * 0.85);
      if (shown < 1) return requestAnimationFrame(tick);
      finishing = true;
      if (reducedMotion) finish();
    };
    requestAnimationFrame(tick);

    function finish() {
      overlay.classList.add('out');
      document.documentElement.style.overflow = '';
      cube.setIntro(false);
      cube.setGlow(0.6);
      try { sessionStorage.setItem('sl-seen', '1'); } catch (e) { /* ignore */ }
      setTimeout(() => overlay.remove(), 800);
      resolve();
    }
  });
}
