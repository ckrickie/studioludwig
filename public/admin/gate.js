/* The sign-in gate: a dark, slowly moving dot field with film grain behind a weathered fox mark.
   Drawn on two canvases at reduced resolution, about 30 frames a second, only while the gate shows. */

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const DPR = Math.min(devicePixelRatio || 1, 1.5);

let bg, bctx, sigil, sctx, fox = null, grit = null, grain = [], raf = 0, last = 0, running = false;
let glitchUntil = 0, nextGlitch = 0, hurt = 0;

function noiseCanvas(w, h, alpha) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d'), img = x.createImageData(w, h);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() * 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = Math.random() * alpha;
  }
  x.putImageData(img, 0, 0);
  return c;
}

/* Weathering for the mark: blotches (coarse noise blown up) plus fine speckle, punched out of the logo. */
function makeGrit(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = true;
  x.globalAlpha = 0.55;
  x.drawImage(noiseCanvas(Math.ceil(w / 9), Math.ceil(h / 9), 255), 0, 0, w, h);
  x.globalAlpha = 0.7;
  x.drawImage(noiseCanvas(Math.ceil(w / 3), Math.ceil(h / 3), 200), 0, 0, w, h);
  x.globalAlpha = 1;
  const fine = x.getImageData(0, 0, w, h);
  for (let i = 3; i < fine.data.length; i += 4) fine.data[i] = fine.data[i] > 150 ? 255 : fine.data[i] * 0.35;   // harsh threshold: chipped, not blurred
  x.putImageData(fine, 0, 0);
  for (let k = 0; k < 7; k++) {   // a few scratches
    x.strokeStyle = 'rgba(0,0,0,0.9)'; x.lineWidth = Math.random() * 1.4 + 0.4;
    const y = Math.random() * h, dy = (Math.random() - 0.5) * h * 0.25;
    x.beginPath(); x.moveTo(-5, y); x.lineTo(w + 5, y + dy); x.stroke();
  }
  return c;
}

function sizeBg() {
  bg.width = Math.round(innerWidth * DPR / 2);
  bg.height = Math.round(innerHeight * DPR / 2);
}

function drawBg(t) {
  const w = bg.width, h = bg.height, s = 7 * DPR / 2 + 3;     // dot spacing in canvas pixels
  bctx.fillStyle = '#030207';
  bctx.fillRect(0, 0, w, h);
  const tt = t / 1000;
  const cx = w * 0.5, cy = h * 0.42;
  for (let y = s / 2; y < h; y += s) {
    for (let x = s / 2; x < w; x += s) {
      const dx = (x - cx) / w, dy = (y - cy) / h;
      const r = Math.sqrt(dx * dx + dy * dy);
      // two slow interference fields: rings breathing out from the mark, and a diagonal swell
      let v = Math.sin(r * 38 - tt * 0.9) * 0.5 + Math.sin((dx * 9 + dy * 14) + tt * 0.35) * 0.35
            + Math.sin(dx * 23 - dy * 7 - tt * 0.6) * 0.25;
      v = Math.max(0, v - 0.35);
      if (v <= 0) continue;
      const fade = Math.max(0, 1 - r * 1.1);
      const a = v * 0.42 * fade;
      if (a < 0.008) continue;
      bctx.fillStyle = hurt > 0 ? `rgba(232,120,170,${a * (1 + hurt)})` : `rgba(196,168,253,${a})`;
      bctx.fillRect(x - 1, y - 1, 2.2, 2.2);
    }
  }
  // a dim bar rolling down, like a badly synced monitor
  const band = ((tt * 0.07) % 1.4 - 0.2) * h;
  const g = bctx.createLinearGradient(0, band - h * 0.08, 0, band + h * 0.08);
  g.addColorStop(0, 'rgba(236,232,244,0)'); g.addColorStop(0.5, 'rgba(236,232,244,0.025)'); g.addColorStop(1, 'rgba(236,232,244,0)');
  bctx.fillStyle = g; bctx.fillRect(0, band - h * 0.08, w, h * 0.16);
  // grain
  const tile = grain[(Math.random() * grain.length) | 0];
  bctx.globalAlpha = 0.35;
  bctx.fillStyle = bctx.createPattern(tile, 'repeat');
  bctx.save(); bctx.translate((Math.random() * 128) | 0, (Math.random() * 128) | 0);
  bctx.fillRect(-128, -128, w + 128, h + 128);
  bctx.restore();
  bctx.globalAlpha = 1;
}

function drawSigil(t) {
  const w = sigil.width, h = sigil.height;
  sctx.clearRect(0, 0, w, h);
  if (!fox) return;
  // the mark: bone-grey, chipped by the grit
  sctx.globalCompositeOperation = 'source-over';
  sctx.drawImage(fox, 0, 0, w, h);
  sctx.globalCompositeOperation = 'source-in';
  sctx.fillStyle = hurt > 0 ? '#E8A3D8' : '#8A84A0';
  sctx.fillRect(0, 0, w, h);
  sctx.globalCompositeOperation = 'destination-out';
  sctx.drawImage(grit, 0, 0);
  sctx.globalCompositeOperation = 'source-over';
  // now and then a short tear: one slice jumps sideways
  if (!reduce && t > nextGlitch) { glitchUntil = t + 90 + Math.random() * 110; nextGlitch = t + 2500 + Math.random() * 5000; }
  if (t < glitchUntil || hurt > 0.3) {
    for (let k = 0; k < 3; k++) {
      const sy = (Math.random() * h) | 0, sh = (4 + Math.random() * h * 0.12) | 0, off = ((Math.random() - 0.5) * 18 * DPR) | 0;
      const slice = sctx.getImageData(0, sy, w, Math.min(sh, h - sy));
      sctx.clearRect(0, sy, w, slice.height);
      sctx.putImageData(slice, off, sy);
    }
  }
}

function frame(t) {
  if (!running) return;
  raf = requestAnimationFrame(frame);
  if (t - last < 33) return;      // ~30 fps is plenty for this
  last = t;
  hurt = Math.max(0, hurt - 0.04);
  drawBg(t);
  if (!document.body.classList.contains('in-room')) drawSigil(t);
}

export function startGate() {
  bg = bg || document.getElementById('gate-bg');
  sigil = sigil || document.getElementById('sigil');
  if (!bg || !sigil) return;
  bctx = bctx || bg.getContext('2d');
  sctx = sctx || sigil.getContext('2d', { willReadFrequently: true });
  sigil.width = Math.round(132 * DPR); sigil.height = Math.round(132 * 1.376 * DPR);
  if (!grain.length) grain = [0, 1, 2, 3].map(() => noiseCanvas(128, 128, 60));
  if (!grit) grit = makeGrit(sigil.width, sigil.height);
  if (!fox) {
    const img = new Image();
    img.onload = () => { fox = img; if (reduce) { drawBg(0); drawSigil(0); } };
    img.src = '/assets/fox.svg';
  }
  sizeBg();
  addEventListener('resize', sizeBg);
  running = true;
  if (reduce) { drawBg(0); drawSigil(0); return; }
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(frame);
}

export function stopGate() {
  running = false;
  cancelAnimationFrame(raf);
  removeEventListener('resize', sizeBg);
}

/* A wrong password: the field and the mark flare in the danger colour for a moment. */
export function hurtGate() {
  hurt = 1;
  if (reduce && running) { drawBg(0); drawSigil(0); }
}

document.addEventListener('visibilitychange', () => {
  if (!bg || reduce) return;
  if (document.hidden) cancelAnimationFrame(raf);
  else if (running) raf = requestAnimationFrame(frame);
});
