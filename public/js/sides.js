/**
 * sides.js: the "side introduction" on the projects stage.
 *
 * Styled after a concert's band-member introduction. The whole page has always been four tall
 * screens side by side (#wall, fixed behind everything): at the top they show the night scene,
 * and their tube look (vignette per screen, scanlines, pixel grille) is invisible. It fades in as
 * you scroll down, so it slowly becomes obvious they are screens. At the projects they switch
 * program, one after another with a flicker, from the night scene to the purple showcase, and
 * the section stays pinned while you scroll on.
 * Every scroll step introduces one side of the cube:
 *   - the cube (middleground) turns to that side and sways slowly
 *   - the side's name rushes in, solid; where it crosses the cube it is only an outline,
 *     so you see the cube through it and can still read it
 *   - huge outline text streams past behind the cube
 *   - the side's constellation, blown up in halftone dots, sits behind everything,
 *     cut into the wall's screens that each show it from a slightly different angle (the "prism");
 *     every screen follows the cube: turn the cube and the pieces turn and slide with it
 * A rail at the bottom jumps to a side; "Open" unfolds its article.
 *
 * Optional screen video (set in the admin panel at /admin; data-screen-video is the fallback): loaded
 * only when the projects come near, played only while the screens show the showcase, paused otherwise.
 *
 * The way in: the screens switch to the showcase as the projects come up (and back to the
 * night if you scroll back), and when everything locks in place the wall flashes. The first time, "Selected work" glitches in front of the cube and then
 * sinks back into the outline rows behind it (the first row says the same).
 * The opener's two lines come from data-opener="line 1|line 2" on the section.
 *
 * Layout and look: css/sides.css. Scroll length per side: --seg there.
 * Without JavaScript the section is just its heading; reduced motion keeps the text still.
 */
import { halftoneFigure, halftoneSvg, deepSkySvg } from './icons.js';
import { bake, colour, whenIdle } from './bake.js';
import { reducedMotion, isJumping, view } from './fx.js';
import { createScreenFx } from './screenfx.js';
import { videoAllowed, onPerfChange, perfLevel } from './perf.js';
import { playGlitch } from './glitch.js';

const ROWS = ['Selected work', 'Studio Ludwig', 'Research and engineering'];   // outline text streaming behind the cube
const GLITCH = ['Selected', 'work'];                                         // the title that glitches in on first arrival, then sinks into the rows
const ROW_SPEED = [0.55, -0.8, 0.4];   // px of sideways travel per px scrolled (sign = direction)
const ROW_DRIFT = 0.018;               // px per ms, so the rows also move while you do not scroll
// The wall: four tall screens side by side, covering the whole background with no gaps;
// on phones eight, in a top and a bottom row (four tall ones would be too slim there).
// Each screen shows the side's figure from its own angle and follows the cube with its own
// strength: rest = [turn deg, scale, shift x vmin, shift y vmin], turn = how much of the cube's
// in-plane turn it copies, slide = how far (vmin) it moves when the side faces away.
// The values come from a fixed seed, so the wall looks the same on every visit.
const TILES = matchMedia('(max-width: 720px)').matches ? 8 : 4;
const GLITCH_MS = 1900;            // how long the first-arrival glitch title plays
const seeded = (seed => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646)(97);
const PRISM = Array.from({ length: TILES }, () => ({
  rest: [(seeded() - 0.5) * 14, 0.92 + seeded() * 0.2, (seeded() - 0.5) * 6, (seeded() - 0.5) * 6],
  turn: 0.7 + seeded() * 0.6,
  slide: 16 + seeded() * 24,
}));
// how far the wall must have risen (0..1) for each screen to switch on: scattered, not in order
const SWITCH_ON = Array.from({ length: TILES }, () => 0.22 + seeded() * 0.5);
const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = t => 1 - Math.pow(1 - t, 3);
const easeIn = t => t * t * t;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function initSides({ section, articles, cube, open }) {
  if (!section) return;
  const screen = section.querySelector('.sx-screen');
  const slot = section.querySelector('.stage-slot');
  const [open1, open2] = (section.dataset.opener || section.querySelector('h2').textContent).split('|');
  const n = articles.length;
  const rest = cube.restView();
  section.classList.add('sx-on');
  section.style.setProperty('--segs', n + 1);   // the opener plus one step per side

  // the dot screen used by the halftone figures (one pattern for all panels)
  document.body.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    <pattern id="sx-dots" width="1.15" height="1.15" patternUnits="userSpaceOnUse" patternTransform="rotate(28)"><circle cx="0.575" cy="0.575" r="0.4"/></pattern>
    <pattern id="sx-dots-b" width="1.15" height="1.15" patternUnits="userSpaceOnUse" patternTransform="rotate(28)"><circle cx="0.575" cy="0.575" r="0.42"/></pattern></defs></svg>`);

  /* ---- the wall: fixed behind the whole page, just above the night scene ---- */
  const wall = document.createElement('div');
  wall.id = 'wall';
  wall.setAttribute('aria-hidden', 'true');
  wall.innerHTML = `
    <div class="sx-prism">${PRISM.map(() => `<div class="sx-pane"><div><svg viewBox="0 0 100 100"></svg></div></div>`).join('')}</div>
    <div class="sx-marquee">${ROWS.map(t => `<div class="sx-row"><span>${t}</span></div>`).join('')}</div>`;
  (document.querySelector('.backdrop') || document.body.firstElementChild).after(wall);


  screen.insertAdjacentHTML('beforeend', `
    <button type="button" class="btn go sx-open" hidden></button>
    <nav class="sx-rail" aria-label="Sides of the cube">${articles.map((a, i) =>
      `<button type="button" data-i="${i}">${a.dataset.title}</button>`).join('')}</nav>`);
  const screens = [...wall.querySelectorAll('.sx-pane')];
  const panes = screens.map(s => s.firstElementChild);
  const figs = panes;   // each screen's picture layer: holds the figure (baked image, or SVG until it is baked)

  /* ---- geometry, computed instead of measured ----
     Positions are read only on resize and layout changes. In between, everything follows from
     view.y: reading positions inside the animation loop forces the browser to lay the page out
     again mid-frame, which was the biggest cost on phones. */
  let secTop = 0, secH = 1, screenH = 1;
  function readGeo() {
    secTop = section.getBoundingClientRect().top + view.y;
    secH = section.offsetHeight;
    screenH = screen.offsetHeight;
  }
  // where the pinned screen's top is right now (sticky: follows the page, holds at 0, then leaves)
  const screenTop = () => { const st = secTop - view.y; return st > 0 ? st : Math.min(0, secTop + secH - screenH - view.y); };
  readGeo();
  new ResizeObserver(readGeo).observe(document.body);
  addEventListener('resize', readGeo);
  const rows = [...wall.querySelectorAll('.sx-row')];
  const openBtn = screen.querySelector('.sx-open');
  const rail = [...screen.querySelectorAll('.sx-rail button')];

  /* ---- the wall's state, kept up to date on every scroll, wherever you are on the page ----
     - the tube look fades in: nothing at the top, fully there when the projects pin
     - the screens switch from the night to the showcase one by one as the projects come up, and
       back (a little higher) when you scroll back. After a jump, a reload in the middle of the page
       or a very fast scroll they switch quietly, without the flicker.
     - while an article is open, the wall steps back so the text reads on a calm background */
  const unfoldPanel = document.getElementById('unfold');
  let tubeLast = '', queued = false, lastY = null;
  function wallState() {
    queued = false;
    const sTopNow = screenTop();
    const v = clamp(view.y / Math.max(1, secTop), 0, 1);
    const t = (v * v * (3 - 2 * v)).toFixed(3);
    if (t !== tubeLast) { tubeLast = t; wall.style.setProperty('--tube', t); }
    wall.classList.toggle('dim', !!(unfoldPanel && unfoldPanel.classList.contains('open')));
    const quiet = reducedMotion || isJumping() || lastY === null || Math.abs(view.y - lastY) > view.h * 0.75;
    lastY = view.y;
    const risen = clamp(1 - sTopNow / view.h, 0, 1);
    let lit = 0;
    screens.forEach((p, i) => {
      const on = p.classList.contains('on');
      if (!on && risen >= SWITCH_ON[i]) p.classList.add('on'), p.classList.toggle('quiet', quiet);
      if (on && risen < SWITCH_ON[i] - 0.06) p.classList.remove('on', 'quiet');
      if (p.classList.contains('on')) lit++;
    });
    wall.classList.toggle('live', lit === screens.length);
  }
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(wallState); } }, { passive: true });
  wallState();

  // fill each marquee row with enough copies to cover twice the screen width
  let rowW = [];
  function fillRows() {
    rowW = rows.map((r, i) => {
      const one = r.firstElementChild;
      r.innerHTML = '';
      r.appendChild(one);
      const w = one.getBoundingClientRect().width || 400;
      const copies = Math.ceil((view.w * 2) / w) + 1;
      for (let c = 1; c < copies; c++) r.appendChild(one.cloneNode(true));
      return w;
    });
  }

  /* ---- the way in: flash and glitch layers ---- */
  const flash = document.createElement('div');
  flash.id = 'sx-flash';
  const glitch = document.createElement('div');
  glitch.id = 'sx-glitch';
  glitch.setAttribute('aria-hidden', 'true');
  document.body.append(flash, glitch);
  let glitched = false, prevTop = null;
  function arrive() {
    if (reducedMotion) return;
    flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go');
    if (glitched) return;
    glitched = true;
    front.classList.add('hold');                 // the side names wait until the title is gone
    playGlitch(glitch, GLITCH, {
      duration: GLITCH_MS, shake: [screen],
      onSink: () => screen.classList.add('absorb'),   // rows light up as the title sinks into them
    }).then(() => { front.classList.remove('hold'); screen.classList.remove('absorb'); });
  }

  /* ---- the name in front of the cube: a fixed layer above the cube (z-index), moved with the screen ---- */
  const front = document.createElement('div');
  front.id = 'sx-front';
  front.setAttribute('aria-hidden', 'true');
  front.innerHTML = ['solid', 'outline'].map(k => `<div class="sx-${k}"><p class="sx-l1"></p><p class="sx-l2"></p></div>`).join('');
  document.body.appendChild(front);
  const l1 = [...front.querySelectorAll('.sx-l1')], l2 = [...front.querySelectorAll('.sx-l2')];

  // where the cube sits inside the screen: the outline copy shows inside this circle, the solid one outside
  function measure() {
    const s = screen.getBoundingClientRect(), r = slot.getBoundingClientRect();
    front.style.setProperty('--cx', `${r.left - s.left + r.width / 2}px`);
    front.style.setProperty('--cy', `${r.top - s.top + r.height / 2}px`);
    front.style.setProperty('--cr', `${r.width * 0.54}px`);
    // each screen's picture layer covers the whole wall, shifted back by the screen's position,
    // so the four screens together show one picture
    const wr = wall.getBoundingClientRect();
    screens.forEach((p, i) => {
      const pr = p.getBoundingClientRect();
      Object.assign(panes[i].style, { left: `${wr.left - pr.left}px`, top: `${wr.top - pr.top}px`, width: `${wr.width}px`, height: `${wr.height}px` });
    });
    fillRows();
  }

  /* ---- what is on screen for step k (0 = opener, 1..n = sides) ---- */
  let step = -1, side = -1;
  function setStep(k) {
    step = k; side = k - 1;
    const a = articles[side];
    const t1 = a ? a.dataset.title : open1;
    const t2 = a ? (a.dataset.intro || a.dataset.tag) : (open2 || '');   // under the name: what came out of it
    l1.forEach(e => (e.textContent = t1));
    l2.forEach(e => (e.textContent = t2));
    const url = a && baked.get(a.dataset.icon);
    const art = !a ? '' : url ? `<img src="${url}" alt="" decoding="async">` : `<svg viewBox="0 0 100 100">${halftoneFigure(a.dataset.icon)}</svg>`;
    figs.forEach(f => (f.innerHTML = art));
    openBtn.hidden = !a;
    if (a) openBtn.textContent = a.dataset.cta || `Open ${a.dataset.title}`;   // says what happens; the name is already huge above it
    screen.classList.toggle('hint-off', k > 1);   // the how-to label is only needed at the start
    rail.forEach((b, i) => b.setAttribute('aria-current', String(i === side)));
    aim();
  }
  // turn the cube to the step's side once it has landed on the stage
  let aimed = null;
  function aim() {
    if (cube.el.dataset.spot !== 'stage') { aimed = null; return; }
    if (aimed === step) return;
    aimed = step;
    side >= 0 ? cube.goTo(side) : cube.showcase();
  }

  // jump to a side: scroll to the middle of its step
  const scrollToSide = i => {
    const top = secTop;
    const seg = (secH - view.h) / (n + 1);
    scrollTo({ top: top + seg * (i + 1.35), behavior: reducedMotion ? 'auto' : 'smooth' });
  };
  rail.forEach((b, i) => b.addEventListener('click', () => scrollToSide(i)));
  openBtn.addEventListener('click', () => side >= 0 && open(side));

  // touch screens: each step gently snaps to its middle when you stop scrolling, so the screen feels locked
  if (matchMedia('(pointer: coarse)').matches) {
    section.insertAdjacentHTML('beforeend', Array.from({ length: n + 1 }, (_, k) => `<i class="sx-snap" style="--k:${k}"></i>`).join(''));
    document.documentElement.classList.add('sx-snapping');
  }

  /* ---- every frame while the section is near the screen ---- */
  let running = false, last = {};
  const put = (k, v, f) => { if (last[k] !== v) { last[k] = v; f(v); } };
  function frame(now) {
    if (!running) return;
    const r = { top: secTop - view.y };
    const travel = secH - view.h;
    const t = clamp(-r.top / travel, 0, 0.99999);
    const f = t * (n + 1), k = Math.floor(f), u = f - k;
    if (k !== step) setStep(k);
    aim();

    // the name: rushes in from the sides, drifts a little, rushes out (not after the last side)
    let x;
    if (r.top > 0) x = 1;                                   // nothing in front while the screen rises
    else if (u < 0.2) x = 1 - easeOut(u / 0.2);
    else if (u < 0.8 || k === n) x = -0.05 * clamp((u - 0.2) / 0.6, 0, 1);
    else x = -0.05 - 1.1 * easeIn((u - 0.8) / 0.2);
    if (reducedMotion) x = 0;
    put('x', x.toFixed(4), v => { front.style.setProperty('--x1', v * 110); front.style.setProperty('--x2', -v * 110); });

    // the front layer follows the screen while it rises and leaves
    const sTop = screenTop();
    put('top', Math.round(sTop), v => (front.style.transform = `translate3d(0, ${v}px, 0)`));
    put('vis', Math.abs(sTop) < view.h ? '1' : '0', v => front.classList.toggle('on', v === '1'));
    // reaching the threshold by scrolling down: flash (and the first time, the glitch title).
    // Not on the first frame (a reload in the middle of the page), not after a jump (a click
    // elsewhere) and not when the page moved too far in one frame (scroll restoration).
    if (prevTop !== null && prevTop > 0.5 && sTop <= 0.5 && prevTop - sTop < view.h * 0.75 && !isJumping()) arrive();
    prevTop = sTop;

    // the cube sways slowly during a step
    cube.setYaw(reducedMotion ? 0 : (ease(u) - 0.5) * 0.55);

    // outline rows stream past: driven by scrolling, plus a slow drift of their own
    if (!reducedMotion && wall.classList.contains('live')) rows.forEach((row, i) => {   // only while the rows are shown
      const w = rowW[i] || 1;
      const d = view.y * ROW_SPEED[i] + now * ROW_DRIFT * Math.sign(ROW_SPEED[i]);
      const off = ((d % w) + w) % w;
      row.style.transform = `translate3d(${(-off).toFixed(1)}px, 0, 0)`;
    });

    // prism: every panel follows how the side currently lies on screen (compared with its resting pose)
    let dr = 0, dx = 0, dy = 0;
    if (side >= 0) {
      const v = cube.view(side), b = rest;
      dr = Math.atan2(Math.sin(v.roll - b.roll), Math.cos(v.roll - b.roll)) * 180 / Math.PI;
      dx = v.nx - b.nx; dy = v.ny - b.ny;
    }
    panes.forEach((p, i) => {
      const { rest: [r0, s0, x0, y0], turn, slide } = PRISM[i];
      put('p' + i, `translate(${(x0 + dx * slide).toFixed(2)}vmin, ${(y0 + dy * slide).toFixed(2)}vmin) rotate(${(r0 + dr * turn).toFixed(2)}deg) scale(${s0})`, v => (p.style.transform = v));
    });
    requestAnimationFrame(frame);
  }
  new IntersectionObserver(([en]) => {
    const on = en.isIntersecting;
    if (on && !running) { running = true; prevTop = null; measure(); requestAnimationFrame(frame); }
    if (!on) { running = false; front.classList.remove('on'); cube.setYaw(0); }
  }).observe(section);
  addEventListener('resize', () => running && measure());
  document.fonts && document.fonts.ready.then(() => running && measure());

  /* ---- optional screen video ----
     Set in the admin panel (/admin, stored in R2, read from /api/screen-video). Without one there,
     data-screen-video on the section is the fallback. Only a path to our own /media/screen/ files
     is accepted from the server, and the credit goes in as plain text. */
  const creditEl = document.querySelector('.site-footer .credit');
  let video = null, wanted = null, near = false;
  const setCredit = text => {
    if (!creditEl) return;
    const t = typeof text === 'string' ? text.slice(0, 160) : '';
    creditEl.textContent = t ? ' · ' + t : '';
    creditEl.hidden = !t;
  };
  let fx = null;
  const mount = () => {
    if (!wanted || video || !near || reducedMotion || !videoAllowed()) return;   // lagging device or slow connection: no video (js/perf.js)
    // the video itself stays invisible; js/screenfx.js shows it through the screens
    video = document.createElement('video');
    Object.assign(video, { muted: true, loop: true, playsInline: true, preload: 'auto', src: wanted.src, className: 'sx-video' });
    video.setAttribute('aria-hidden', 'true');
    video.addEventListener('error', () => { if (fx) fx.destroy(); fx = null; video.remove(); });   // a missing or broken file simply shows nothing
    // phones pause muted videos they think nobody sees; while the screens show it, start it again
    video.addEventListener('pause', () => { if (video && wall.classList.contains('live') && !document.hidden) setTimeout(() => video && wall.classList.contains('live') && video.play().catch(() => {}), 250); });
    wall.append(video);
    fx = createScreenFx({ video, panes: screens, host: wall, reduced: reducedMotion });
    fx.set(perfLevel() < 2 ? { ...wanted, fps: 15 } : wanted);
    wall.style.setProperty('--vc-op', String(wanted.opacity ?? 0.5));   // strength set in the admin panel
    if (wall.classList.contains('live')) { video.play().catch(() => {}); fx.start(); }
  };
  const fallback = () => {
    const src = (section.dataset.screenVideo || '').trim();
    if (src) wanted = { src, invert: false, scale: 1, x: 0, y: 0, pixel: 6, glitch: 0.35 };
    setCredit((section.dataset.screenVideoCredit || '').trim());
  };
  fetch('/api/screen-video', { credentials: 'omit' })
    .then(r => (r.ok ? r.json() : null))
    .then(cfg => {
      const ok = cfg && typeof cfg.src === 'string' && /^\/media\/screen\/[a-f0-9]{32}\.(mp4|webm)$/.test(cfg.src);
      if (!ok) return fallback();
      const num = (v, lo, hi, d) => (typeof v === 'number' && v >= lo && v <= hi ? v : d);
      wanted = { src: cfg.src, invert: cfg.invert === true, scale: num(cfg.scale, 0.3, 4, 1), x: num(cfg.x, -100, 100, 0), y: num(cfg.y, -100, 100, 0),
        pixel: num(cfg.pixel, 1, 24, 6), glitch: num(cfg.glitch, 0, 1, 0.35), opacity: num(cfg.opacity, 0.05, 1, 0.5),
        rows: ['mirror', 'same', 'flip'].includes(cfg.rows) ? cfg.rows : 'mirror' };
      setCredit(cfg.credit);
    })
    .catch(fallback)
    .then(mount);
  // load when the projects are about one screen away; play only while the screens are switched over
  new IntersectionObserver(([en], io) => { if (en.isIntersecting) { near = true; mount(); io.disconnect(); } }, { rootMargin: '100% 0px' }).observe(section);
  onPerfChange(l => {
    if (fx && l < 2) fx.set({ fps: 15 });            // lite: the screens are drawn less often
    if (videoAllowed() || !video) return;
    if (fx) { fx.destroy(); fx = null; }
    video.pause(); video.removeAttribute('src'); video.load(); video.remove(); video = null;
    wanted = null;                                   // stays off for this visit
  });
  new MutationObserver(() => {
    if (!video) return;
    if (wall.classList.contains('live')) { video.play().catch(() => {}); fx && fx.start(); }
    else { video.pause(); fx && fx.stop(); }
  }).observe(wall, { attributes: true, attributeFilter: ['class'] });

  /* ---- baking (js/bake.js): the six halftone figures and the cube's far sky become images ----
     The loading screen runs these as tasks (js/main.js passes them on); without it they run
     when the browser is idle. Until a figure is baked, the screens show it as SVG. */
  const baked = new Map();
  const size = Math.round(Math.min(Math.min(view.w, view.h) * 1.12, 1050) * Math.min(devicePixelRatio || 1, 1.5));
  const cols = () => ({ moonlit: colour('moonlit'), bloom: colour('bloom'), haze: colour('haze'), moonlight: colour('moonlight'), kitsune: colour('kitsune') });
  const icons = [...new Set(articles.map(a => a.dataset.icon))];
  const tasks = [
    ...icons.map(icon => ({ label: 'Showcase', kb: 30, done: () => baked.has(icon) ? Promise.resolve()
      : bake(halftoneSvg(icon, cols()), size).then(url => { baked.set(icon, url); if (articles[side] && articles[side].dataset.icon === icon) setStep(step); }) })),
    { label: 'Cube', kb: 40, done: () => bake(deepSkySvg(cols()), 1500).then(url => cube.setSkyImage(url)) },
  ];
  let started = false;
  const runAll = () => { if (started) return; started = true; tasks.reduce((p, t) => p.then(() => t.done().catch(() => {})), Promise.resolve()); };
  return { tasks, bakeWhenIdle: () => whenIdle(runAll), markBaking: () => (started = true) };
}