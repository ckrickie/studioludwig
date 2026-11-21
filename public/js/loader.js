/**
 * loader.js: the loading screen, measuring what actually loads.
 *
 * The screen itself is already in index.html and shown by a tiny script in <head>, so the
 * page never flashes before it. This module takes it over: the cube spins wildly, a wave
 * runs across the screen after each spin, and the percentage and the cube's edge glow follow
 * real progress. Every file the first screen needs is a task, weighted by its size, and is
 * counted when the browser has it (fonts via document.fonts, images via their load event,
 * which shares the browser's cache with the page, so nothing is downloaded twice).
 * When everything is in, the current spin finishes and the cube glides to its place.
 * It plays once per browser session (same rule as the <head> script).
 *
 * At the end it measures frame times for a moment (js/perf.js) and picks how many effects run.
 *
 * runLoader(cube, extra) returns a Promise that resolves when the page is ready to use.
 * extra: more tasks in the same form ({label, kb, done}), e.g. the pictures js/sides.js bakes,
 * so they are drawn while the loading screen shows and not later while you scroll.
 * To remove the loader: delete its call in main.js and the #loader block + <head> script in index.html.
 */
import { wave, reducedMotion } from './fx.js';
import { measureFrames, decide } from './perf.js';

const MIN_MS = 700;      // shortest it shows, so a cached visit is a clean spin, not a blink
const MAX_MS = 9000;     // give up waiting (slow network): show the page anyway
const phone = matchMedia('(max-width: 720px)').matches;

// What the first screen needs. kb = file size, used as the task's weight. label = shown while it loads.
const TASKS = [
  { label: 'Interface', kb: 60, done: () => Promise.resolve() },   // the scripts: already here when this runs
  { label: 'Typefaces', kb: 51, done: () => font('800 1em Unbounded') },
  { label: 'Typefaces', kb: 90, done: () => font('1em Archivo') },
  { label: 'Typefaces', kb: 22, done: () => font('800 1em "Unbounded Line"') },
  { label: 'Night scene', kb: 72, done: () => image('/assets/moon-texture.webp') },
  { label: 'Night scene', kb: 10, done: () => image('/assets/haze.svg') },
  ...(phone ? ['sea-still'] : ['sea-base', 'sea-w0', 'sea-w1', 'sea-w2', 'sea-w3', 'sea-w4', 'sea-w5', 'sea-r0', 'sea-r1', 'sea-r2', 'sea-r3'])
    .map(f => ({ label: 'Night scene', kb: phone ? 26 : 3, done: () => image(`/assets/${f}.svg`) })),
  { label: 'Interface', kb: 5, done: () => image('/assets/fox.svg') },
  { label: 'Page', kb: 40, done: () => (document.readyState === 'complete' ? Promise.resolve() : new Promise(r => addEventListener('load', r, { once: true }))) },
];
function font(spec) { return document.fonts ? document.fonts.load(spec) : Promise.resolve(); }
function image(src) {
  return new Promise(r => { const i = new Image(); i.onload = i.onerror = () => r(); i.src = src; });
}

export function runLoader(cube, extra = []) {
  const root = document.documentElement;
  const overlay = document.getElementById('loader');
  if (!overlay || !root.classList.contains('booting')) { cube.setGlow(0.6); overlay && overlay.remove(); return Promise.resolve(); }

  const pct = overlay.querySelector('.pct'), what = overlay.querySelector('.what'), bar = overlay.querySelector('.bar i');
  cube.setIntro(true);

  const all = [...TASKS, ...extra];
  const total = all.reduce((s, t) => s + t.kb, 0);
  let loaded = 0;
  const pending = new Set(all);
  // files load in parallel; the baking waits for the fonts and runs one picture after another
  TASKS.forEach(t => t.done().catch(() => {}).then(() => { loaded += t.kb; pending.delete(t); }));
  extra.reduce((prev, t) => prev.then(() => t.done().catch(() => {})).then(() => { loaded += t.kb; pending.delete(t); }),
    document.fonts ? document.fonts.ready : Promise.resolve());

  return new Promise(resolve => {
    const t0 = performance.now();
    let shown = 0, finishing = false, ended = false, measuring = false;

    const spinLoop = () => {
      if (reducedMotion) return;
      cube.spin(() => {
        const c = cube.center();
        wave(c.x, c.y, finishing ? 1.6 : 1);
        if (finishing) return finish();
        setTimeout(spinLoop, 120 + Math.random() * 260);
      });
    };
    spinLoop();

    const tick = now => {
      const real = loaded / total;
      const target = now - t0 > MAX_MS ? 1 : Math.min(real, 0.15 + (now - t0) / MIN_MS);   // a cached visit still counts up briefly
      shown += (target - shown) * 0.18;
      if (target >= 1 && 1 - shown < 0.004) shown = 1;
      pct.textContent = Math.round(shown * 100) + ' %';
      bar.style.transform = `scaleX(${shown.toFixed(3)})`;
      const next = [...pending][0];
      if (shown < 1) what.textContent = next ? next.label : 'Page';
      cube.setGlow(0.05 + shown * 0.8);
      if (shown < 1) return requestAnimationFrame(tick);
      if (measuring) return;
      // Benchmark: everything is in, so frame times now show what this device can do while the cube
      // still spins (earlier, the baking blocks the page and would make every device look slow).
      measuring = true;
      what.textContent = 'Calibrating';
      measureFrames(reducedMotion ? 300 : 600).then(frames => {
        decide(frames);
        what.textContent = 'Ready';
        finishing = true;
        if (reducedMotion) finish();
      });
    };
    requestAnimationFrame(tick);

    function finish() {
      if (ended) return;
      ended = true;
      overlay.classList.add('out');
      cube.setIntro(false);
      cube.setGlow(0.6);
      try { sessionStorage.setItem('sl-seen', '1'); } catch (e) { /* ignore */ }
      setTimeout(() => { root.classList.remove('booting'); overlay.remove(); }, 800);
      resolve();
    }
  });
}
