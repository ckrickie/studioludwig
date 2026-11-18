/**
 * cube.js: the 3D project cube.
 *
 * One cube, fixed spots it jumps between (no in-between state while scrolling):
 *   - loading:  big in the middle of the screen (driven by loader.js)
 *   - hero:     big, in .hero-slot next to the intro, at the top of the page
 *   - corner:   small, top right, while you read; turns a little as you scroll
 *   - stage:    big, in .stage-slot above the projects
 * In hero and stage you can drag it and click a side to open it. Flick it and it keeps
 * turning for a while and slowly calms down (see SPIN_* below); grab it to stop it.
 *
 * Every side is a window, not a label: behind it floats that side's constellation (DEPTH
 * behind the glass, always facing you) and, far behind that, one shared night sky.
 * As the cube turns, the constellation slides towards the frame and the frame cuts it off.
 * Thresholds in pickSpot() decide when it jumps; the jump takes JUMP_MS.
 *
 * The cube is plain HTML (six <button> faces) placed with CSS 3D transforms.
 * Its orientation is kept as a quaternion and written out as a matrix3d.
 *
 * API returned by createCube():
 *   goTo(i)           turn side i to the front
 *   spin(done)        one wild random spin (used by the loader); calls done() at the end
 *   setIntro(on)      true = hold the cube in the screen centre; false = glide back to its place
 *   setGlow(v)        edge brightness 0..1 (the loader raises it with the loading progress)
 *   flash()           brief bright flare
 *   center()          {x, y} of the cube on screen (for waves)
 */
import { reducedMotion } from './fx.js';
import { ICONS, DEEP_SKY } from './icons.js';

/* ---------- quaternion helpers (w, x, y, z), CSS axes: x right, y down, z towards you ---------- */
const qMul = (a, b) => [a[0]*b[0]-a[1]*b[1]-a[2]*b[2]-a[3]*b[3], a[0]*b[1]+a[1]*b[0]+a[2]*b[3]-a[3]*b[2], a[0]*b[2]-a[1]*b[3]+a[2]*b[0]+a[3]*b[1], a[0]*b[3]+a[1]*b[2]-a[2]*b[1]+a[3]*b[0]];
const qAxis = (ax, a) => { const s = Math.sin(a / 2), l = Math.hypot(...ax); return [Math.cos(a / 2), ax[0]/l*s, ax[1]/l*s, ax[2]/l*s]; };
const qNorm = q => { const l = Math.hypot(...q); return q.map(v => v / l); };
const qConj = ([w, x, y, z]) => [w, -x, -y, -z];
function slerp(a, b, t) {
  let d = a[0]*b[0] + a[1]*b[1] + a[2]*b[2] + a[3]*b[3];
  if (d < 0) { b = b.map(v => -v); d = -d; }
  if (d > 0.9995) return qNorm(a.map((v, i) => v + (b[i] - v) * t));
  const th = Math.acos(d), s = Math.sin(th);
  return a.map((v, i) => (v * Math.sin((1 - t) * th) + b[i] * Math.sin(t * th)) / s);
}
function toMatrix3d([w, x, y, z]) {   // rotation matrix, written column by column as CSS expects
  return `matrix3d(${1-2*(y*y+z*z)},${2*(x*y+w*z)},${2*(x*z-w*y)},0,${2*(x*y-w*z)},${1-2*(x*x+z*z)},${2*(y*z+w*x)},0,${2*(x*z+w*y)},${2*(y*z-w*x)},${1-2*(x*x+y*y)},0,0,0,0,1)`;
}
const D90 = Math.PI / 2;
const X = [1, 0, 0], Y = [0, 1, 0];

/* Where each side sits on the cube, and the turn that brings it to the front.
   Order matches the order of the faces passed in. */
const SIDES = [
  { place: 'translateZ(var(--h))',                 front: [1, 0, 0, 0] },
  { place: 'rotateY(90deg) translateZ(var(--h))',  front: qAxis(Y, -D90) },
  { place: 'rotateY(180deg) translateZ(var(--h))', front: qAxis(Y, Math.PI) },
  { place: 'rotateY(-90deg) translateZ(var(--h))', front: qAxis(Y, D90) },
  { place: 'rotateX(90deg) translateZ(var(--h))',  front: qAxis(X, -D90) },
  { place: 'rotateX(-90deg) translateZ(var(--h))', front: qAxis(X, D90) },
];

export function createCube({ faces, slot, heroSlot, onOpen }) {
  /* ---- build the DOM ---- */
  const el = document.createElement('div');
  el.id = 'cube';
  el.setAttribute('role', 'group');
  el.setAttribute('aria-label', 'Project cube. Drag to turn it, choose a side to open it.');
  const body = document.createElement('div');
  body.className = 'cube-body';
  el.appendChild(body);
  // the far sky, defined once and shown through every face (see icons.js and windowFrame below)
  if (!document.getElementById('deep-sky')) {
    document.body.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><g id="deep-sky">${DEEP_SKY}</g></defs></svg>`);
  }
  const skies = [], deeps = [];
  faces.slice(0, 6).forEach((f, i) => {
    const b = document.createElement('button');
    b.className = 'face';
    b.style.transform = SIDES[i].place;
    b.setAttribute('aria-label', `Open ${f.title}`);
    b.innerHTML = `<span class="face-sky"><svg viewBox="-600 -600 1200 1200" aria-hidden="true"><use href="#deep-sky"/></svg></span><span class="face-deep"><span class="face-icon">${ICONS[f.icon] || ''}</span></span><span class="face-title">${f.title}</span>`;
    b.addEventListener('click', e => { if (dragMoved || p < 0.6) return; e.stopPropagation(); onOpen(i); });
    body.appendChild(b);
    skies.push(b.firstElementChild); deeps.push(b.children[1]);
  });
  document.body.appendChild(el);
  const BASE = 400;
  el.style.setProperty('--h', BASE / 2 + 'px');
  // Write a style only when its value changes. Re-setting CSS variables every frame makes the
  // browser repaint all six faces (and their glow filters) every frame, which made phones stutter.
  const last = {};
  const put = (key, value, apply) => { if (last[key] !== value) { last[key] = value; apply(value); } };

  /* ---- state ---- */
  let q = qNorm(qMul(qAxis(X, -0.45), qAxis(Y, 0.6)));
  let tween = null, spinState = null, intro = false, introBlend = 0, introFrom = null;
  let glow = 0.6, flashV = 0, p = 0, dragMoved = false;
  // Pose the cube takes when it lands on the stage: front side readable, top and right side visible.
  const SHOWCASE = qNorm(qMul(qAxis(X, -0.38), qAxis(Y, -0.55)));
  let settled = false;   // true once it has posed (or the visitor has touched it)

  /* ---- zero gravity: after a flick the cube keeps turning ----
     spin is an angular velocity (axis * speed, radians per ms). It fades very slowly
     towards a gentle drift and never quite stops, like something floating in space. */
  const SPIN_MIN = 0.0012;     // flick slower than this = just a drag, no momentum
  const SPIN_MAX = 0.016;      // top speed (about 2.5 turns per second)
  const SPIN_FADE_MS = 5000;   // how slowly the extra speed fades; higher = more weightless
  const SPIN_DRIFT = 0.00015;  // speed it keeps forever after a flick (one turn in ~40 s)
  let spin = null;             // [x, y, z] angular velocity, or null when still

  /* ---- input: drag to turn (stage only), click the small cube to fly to the stage ---- */
  let drag = null;
  el.addEventListener('pointerdown', e => {
    if (p < 0.6 || intro) return;
    drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: e.timeStamp, v: [0, 0, 0] };
    dragMoved = false; tween = null; spin = null;   // grabbing it catches it
  });
  addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y, dt = Math.max(1, e.timeStamp - drag.t);
    drag.x = e.clientX; drag.y = e.clientY; drag.t = e.timeStamp;
    if (!dragMoved && Math.abs(e.clientX - drag.sx) + Math.abs(e.clientY - drag.sy) > 6) { dragMoved = true; settled = true; el.classList.add('dragging'); }
    if (!dragMoved) return;
    const k = 2.4 / (BASE * scale);
    q = qNorm(qMul(qMul(qAxis(Y, dx * k), qAxis(X, -dy * k)), q));
    // smoothed hand speed, so one jittery event doesn't decide the throw
    const a = Math.min(1, dt / 40);
    drag.v = drag.v.map((v, i) => v + ([-dy * k / dt, dx * k / dt, 0][i] - v) * a);
  });
  function release(e) {
    if (!drag) return;
    const held = e.timeStamp - drag.t;                  // finger resting before letting go = no throw
    const v = drag.v, speed = Math.hypot(...v);
    if (dragMoved && !reducedMotion && held < 80 && speed > SPIN_MIN) spin = v.map(c => c / speed * Math.min(speed, SPIN_MAX));
    drag = null; el.classList.remove('dragging'); setTimeout(() => (dragMoved = false), 0);
  }
  addEventListener('pointerup', release);
  addEventListener('pointercancel', () => { drag = null; el.classList.remove('dragging'); dragMoved = false; });
  el.addEventListener('click', () => { if (spot === 'corner' && !intro) slot.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' }); });

  /* ---- placement: jump between fixed spots ---- */
  const JUMP_MS = reducedMotion ? 0 : 450;
  let scale = 0.16, spot = null, jump = null, cur = null;
  const rectSpot = r => ({ x: r.left + r.width / 2, y: r.top + r.height / 2, s: r.width / BASE / 1.25 });
  function pickSpot() {
    const st = slot.getBoundingClientRect();
    if (st.top < innerHeight * 0.62) return 'stage';                       // projects reached
    if (heroSlot && heroSlot.offsetWidth) {
      const h = heroSlot.getBoundingClientRect();
      if (h.bottom > innerHeight * 0.35) return 'hero';                     // intro still in view
    }
    return 'corner';
  }
  function target(name) {
    if (name === 'stage') return rectSpot(slot.getBoundingClientRect());
    if (name === 'hero') return rectSpot(heroSlot.getBoundingClientRect());
    const corner = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cube-corner')) || 64;
    return { x: innerWidth - 20 - corner / 2, y: 18 + corner / 2, s: corner / BASE / 1.25 };
  }
  function place(now) {
    const want = pickSpot();
    if (want !== spot) { if (spot && cur) jump = { from: cur, t0: now }; spot = want; }
    let { x, y, s } = target(spot);
    if (jump) {
      const t = JUMP_MS ? Math.min(1, (now - jump.t0) / JUMP_MS) : 1, k = ease(t);
      x = jump.from.x + (x - jump.from.x) * k; y = jump.from.y + (y - jump.from.y) * k; s = jump.from.s + (s - jump.from.s) * k;
      if (t >= 1) jump = null;
    }
    // loader: hold the cube in the middle, then blend back
    const mid = { x: innerWidth / 2, y: innerHeight / 2, s: Math.min(innerWidth, innerHeight) * 0.62 / BASE / 1.25 };
    if (introBlend > 0) { const k = introBlend; x += (mid.x - x) * k; y += (mid.y - y) * k; s += (mid.s - s) * k; }
    cur = { x, y, s };
    p = spot === 'corner' ? 0 : 1;
    scale = s;
    put('pos', `translate3d(${(x - BASE * s / 2).toFixed(1)}px, ${(y - BASE * s / 2).toFixed(1)}px, 0) scale(${s.toFixed(4)})`, v => (el.style.transform = v));
    put('p', (p * (1 - introBlend)).toFixed(2), v => el.style.setProperty('--p', v));
    put('pe', intro ? 'none' : '', v => (el.style.pointerEvents = v));
    put('spot', spot, v => (el.dataset.spot = v));
    return { x, y };
  }
  let pos = { x: 0, y: 0 };

  /* ---- windows: what you see through each face ----
     For every visible face, work out where the face lies on screen (its centre and its two
     edge directions after the turn) and give the layers behind it the inverse of that:
       far sky:        a point of the sky always lands on the same screen spot (infinitely far)
       constellation:  floats DEPTH px behind the face's centre, facing you, so it slides
                       towards the frame as the face turns away (parallax)
     Perspective is ignored; it is close enough. */
  const DEPTH = 100;
  function windowFrame(total) {
    for (let i = 0; i < skies.length; i++) {
      const [w, x, y, z] = qMul(total, qConj(SIDES[i].front));
      const nz = 1 - 2 * (x * x + y * y);
      if (nz < 0.03) continue;                                   // facing away: hidden anyway
      const ux = 1 - 2 * (y * y + z * z), uy = 2 * (x * y + w * z);   // face's x edge on screen
      const vx = 2 * (x * y - w * z), vy = 1 - 2 * (x * x + z * z);   // face's y edge on screen
      const cx = 2 * (x * z + w * y) * BASE / 2, cy = 2 * (y * z - w * x) * BASE / 2;   // face centre
      const det = ux * vy - vx * uy;
      if (Math.abs(det) < 0.04) continue;
      const a = vy / det, b = -uy / det, c = -vx / det, d = ux / det;
      const e = -(a * cx + c * cy), f = -(b * cx + d * cy);
      const m = `${a.toFixed(4)},${b.toFixed(4)},${c.toFixed(4)},${d.toFixed(4)}`;
      put('sky' + i, `matrix(${m},${e.toFixed(1)},${f.toFixed(1)})`, v => (skies[i].style.transform = v));
      const nx = 2 * (x * z + w * y) * DEPTH, ny = 2 * (y * z - w * x) * DEPTH;   // how far the depth pushes it on screen
      put('deep' + i, `matrix(${m},${(-(a * nx + c * ny)).toFixed(1)},${(-(b * nx + d * ny)).toFixed(1)})`, v => (deeps[i].style.transform = v));
    }
  }

  /* ---- animation loop ---- */
  const ease = t => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
  let lastNow = performance.now();
  function frame(now) {
    const dt = Math.min(50, now - lastNow); lastNow = now;
    if (tween || spinState) spin = null;              // opening a side or the loader takes over
    if (tween) {
      const t = Math.min(1, (now - tween.t0) / tween.dur);
      q = slerp(tween.from, tween.to, reducedMotion ? 1 : ease(t));
      if (t >= 1) { tween = null; }
    } else if (spinState) {
      const s = spinState, t = Math.min(1, (now - s.t0) / s.dur);
      // slow wind-up, then a fast turn that overshoots a little and settles
      const x = (t - 0.25) / 0.75;
      const k = t < 0.25 ? 0.12 * (t / 0.25) ** 2 : 0.12 + 0.88 * (1 + 2.9 * (x - 1) ** 3 + 1.9 * (x - 1) ** 2);
      q = qNorm(qMul(qAxis(s.ax, s.ang * k), s.from));
      if (t >= 1) { spinState = null; flashV = 1; s.done && s.done(); }
    } else if (spin && !drag) {
      const speed = Math.hypot(...spin);
      q = qNorm(qMul(qAxis(spin, speed * dt), q));
      const next = SPIN_DRIFT + (speed - SPIN_DRIFT) * Math.exp(-dt / SPIN_FADE_MS);
      spin = spin.map(c => c / speed * Math.max(next, Math.min(speed, SPIN_DRIFT)));
    } else if (!drag && !reducedMotion && p < 0.98) {
      q = qNorm(qMul(qAxis([0.3, 1, 0.2], 0.004), q));   // idle drift while small
    }
    if (introFrom !== null) {                                 // gliding out of the loader
      const t = Math.min(1, (now - introFrom) / 900);
      introBlend = 1 - ease(t);
      if (t >= 1) introFrom = null;
    }
    pos = place(now);
    if (p < 0.5) settled = false;
    if (p > 0.97 && !settled && !drag && !spinState && !intro) { settled = true; tween = { from: q, to: SHOWCASE, t0: now, dur: 900 }; }
    const scrollTurn = qAxis([0.35, 1, 0.15], scrollY * 0.004 * (1 - p));
    const total = qMul(scrollTurn, q).map(v => +v.toFixed(5));
    put('rot', `translateZ(${-BASE / 2}px) ${toMatrix3d(total)}`, v => (body.style.transform = v));
    if (p > 0) windowFrame(total);
    flashV *= 0.93;
    if (flashV < 0.01) flashV = 0;
    put('glow', Math.min(1, glow + flashV * 0.6).toFixed(2), v => el.style.setProperty('--glow', v));
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  return {
    el,
    goTo(i) { settled = true; tween = { from: q, to: SIDES[i].front, t0: performance.now(), dur: 700 }; spinState = null; },
    spin(done) {
      const rnd = Math.random;
      spinState = { from: q, ax: [rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1], ang: Math.PI * (0.55 + rnd() * 1.1) * (rnd() < 0.5 ? -1 : 1), t0: performance.now(), dur: 380 + rnd() * 380, done };
    },
    setIntro(on) { intro = on; if (on) { introBlend = 1; introFrom = null; } else introFrom = performance.now(); },
    setGlow(v) { glow = v; },
    flash() { flashV = 1; },
    center() { return pos; }
  };
}
