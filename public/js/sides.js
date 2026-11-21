/**
 * sides.js: the "side introduction" on the projects stage.
 *
 * Styled after a concert's band-member introduction: when you scroll into the projects, four
 * purple screens (an LED wall with gaps, the night scene stays visible behind and between them)
 * rise, flicker on one after another, and stay pinned while you scroll on.
 * Every scroll step introduces one side of the cube:
 *   - the cube (middleground) turns to that side and sways slowly
 *   - the side's name rushes in, solid; where it crosses the cube it is only an outline,
 *     so you see the cube through it and can still read it
 *   - huge outline text streams past behind the cube
 *   - the side's constellation, blown up in halftone dots, sits behind everything,
 *     cut into 4 panels that each show it from a slightly different angle (the "prism");
 *     every panel follows the cube: turn the cube and the pieces turn and slide with it
 * A rail at the bottom jumps to a side; "Open" unfolds its article.
 *
 * The way in: the screens flicker on as they rise (and off again if you scroll back), a slim
 * band of dots rises from the lit screens' top edges, and when everything locks in place
 * the screens flash. The first time, "Selected work" glitches in front of the cube and then
 * sinks back into the outline rows behind it (the first row says the same).
 * The opener's two lines come from data-opener="line 1|line 2" on the section.
 *
 * Layout and look: css/sides.css. Scroll length per side: --seg there.
 * Without JavaScript the section is just its heading; reduced motion keeps the text still.
 */
import { halftoneFigure } from './icons.js';
import { reducedMotion } from './fx.js';
import { playGlitch } from './glitch.js';
import { initSeam } from './seam.js';

const ROWS = ['Selected work', 'Studio Ludwig', 'Research and engineering'];   // outline text streaming behind the cube
const GLITCH = ['Selected', 'work'];                                         // the title that glitches in on first arrival, then sinks into the rows
const ROW_SPEED = [0.55, -0.8, 0.4];   // px of sideways travel per px scrolled (sign = direction)
const ROW_DRIFT = 0.018;               // px per ms, so the rows also move while you do not scroll
// Prism panels. Each has its own resting angle (turn deg, scale, shift x/y in vmin) and follows the
// cube with its own strength: turn = how much of the cube's in-plane turn it copies, slide = how far
// (vmin) it moves when the side faces away. Different values per panel make the pieces split apart.
const PRISM = [
  { rest: [-5, 1.06, 2, -1.5], turn: 1.0, slide: 26 },
  { rest: [4, 0.97, -1.5, 1.5], turn: 0.75, slide: 36 },
  { rest: [-2, 1.1, 1.5, -2.5], turn: 1.25, slide: 18 },
  { rest: [5, 0.94, -2.5, 1], turn: 0.9, slide: 30 },
];
const GLITCH_MS = 1900;
const SWITCH_ON = [0.3, 0.52, 0.4, 0.62];   // how far the screen must have risen (0..1) for each panel to switch on                // how long the first-arrival glitch title plays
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

  /* ---- layers inside the pinned screen, back to front ---- */
  screen.insertAdjacentHTML('afterbegin', `
    <div class="sx-prism" aria-hidden="true">${[0, 1, 2, 3].map(() => `<div class="sx-pane"><div><svg viewBox="0 0 100 100"></svg></div></div>`).join('')}</div>
    <div class="sx-seam" aria-hidden="true"></div>
    <div class="sx-marquee" aria-hidden="true">${ROWS.map(t => `<div class="sx-row"><span>${t}</span></div>`).join('')}</div>`);
  screen.insertAdjacentHTML('beforeend', `
    <button type="button" class="btn go sx-open" hidden></button>
    <nav class="sx-rail" aria-label="Sides of the cube">${articles.map((a, i) =>
      `<button type="button" data-i="${i}">${a.dataset.title}</button>`).join('')}</nav>`);
  const screens = [...screen.querySelectorAll('.sx-pane')];
  const panes = screens.map(s => s.firstElementChild);
  const figs = panes.map(p => p.firstElementChild);
  const rows = [...screen.querySelectorAll('.sx-row')];
  const openBtn = screen.querySelector('.sx-open');
  const rail = [...screen.querySelectorAll('.sx-rail button')];

  // fill each marquee row with enough copies to cover twice the screen width
  let rowW = [];
  function fillRows() {
    rowW = rows.map((r, i) => {
      const one = r.firstElementChild;
      r.innerHTML = '';
      r.appendChild(one);
      const w = one.getBoundingClientRect().width || 400;
      const copies = Math.ceil((innerWidth * 2) / w) + 1;
      for (let c = 1; c < copies; c++) r.appendChild(one.cloneNode(true));
      return w;
    });
  }

  /* ---- the way in: halftone seam above the screen, flash and glitch layers ---- */
  // dots rising from the top edges of the lit screens (js/seam.js), and from the purple contact area at the bottom
  const seamEl = screen.querySelector('.sx-seam');
  const seam = initSeam(seamEl, {
    cols: () => { const o = seamEl.getBoundingClientRect().left; return screens.filter(s => s.classList.contains('on')).map(s => { const r = s.getBoundingClientRect(); return [r.left - o, r.right - o]; }); },
  });
  const finale = document.querySelector('.finale');
  if (finale) {
    const fs = document.createElement('div');
    fs.className = 'sx-seam finale-seam';
    fs.setAttribute('aria-hidden', 'true');
    finale.prepend(fs);
    initSeam(fs);
  }
  const flash = document.createElement('div');
  flash.id = 'sx-flash';
  const glitch = document.createElement('div');
  glitch.id = 'sx-glitch';
  glitch.setAttribute('aria-hidden', 'true');
  document.body.append(flash, glitch);
  let glitched = false, prevTop = Infinity;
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
    // each panel's inner layer covers the whole screen, shifted back by the panel's position
    screens.forEach((p, i) => {
      const pr = p.getBoundingClientRect();
      Object.assign(panes[i].style, { left: `${s.left - pr.left}px`, top: `${s.top - pr.top}px`, width: `${s.width}px`, height: `${s.height}px` });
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
    const art = a ? halftoneFigure(a.dataset.icon) : '';
    figs.forEach(f => (f.innerHTML = art));
    openBtn.hidden = !a;
    if (a) openBtn.textContent = `Open ${a.dataset.title}`;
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
    const top = section.getBoundingClientRect().top + scrollY;
    const seg = (section.offsetHeight - innerHeight) / (n + 1);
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
    const r = section.getBoundingClientRect();
    const travel = section.offsetHeight - innerHeight;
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
    const sTop = screen.getBoundingClientRect().top;
    put('top', Math.round(sTop), v => (front.style.transform = `translate3d(0, ${v}px, 0)`));
    put('vis', Math.abs(sTop) < innerHeight ? '1' : '0', v => front.classList.toggle('on', v === '1'));
    // reaching the threshold from above: flash (and the first time, the glitch title)
    if (prevTop > 0.5 && sTop <= 0.5) arrive();
    prevTop = sTop;
    // the night scene tints purple while the screen rises over it
    // the screens switch on one by one while rising, and off again (a little lower) when you scroll back
    const risen = clamp(1 - sTop / innerHeight, 0, 1);
    let lit = 0;
    screens.forEach((p, i) => {
      const on = p.classList.contains('on');
      if (!on && risen >= SWITCH_ON[i]) p.classList.add('on');
      if (on && risen < SWITCH_ON[i] - 0.06) p.classList.remove('on');
      if (p.classList.contains('on')) lit++;
    });
    put('lit', lit, v => seam.setLevel(v / 4));

    // the cube sways slowly during a step
    cube.setYaw(reducedMotion ? 0 : (ease(u) - 0.5) * 0.55);

    // outline rows stream past: driven by scrolling, plus a slow drift of their own
    if (!reducedMotion) rows.forEach((row, i) => {
      const w = rowW[i] || 1;
      const d = scrollY * ROW_SPEED[i] + now * ROW_DRIFT * Math.sign(ROW_SPEED[i]);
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
    if (on && !running) { running = true; measure(); requestAnimationFrame(frame); }
    if (!on) { running = false; front.classList.remove('on'); cube.setYaw(0); }
  }, { rootMargin: '100px 0px' }).observe(section);
  addEventListener('resize', () => running && measure());
  document.fonts && document.fonts.ready.then(() => running && measure());
}
