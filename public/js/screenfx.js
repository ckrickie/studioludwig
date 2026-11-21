/* Screen filter: shows a video *through* the wall's screens instead of laying it over them.
   Every screen gets its own small canvas inside it (under the screen's scanlines and vignette),
   drawn at low resolution and blown up pixelated, so the picture becomes a mosaic of big pixels.
   Like real separate monitors, each screen is a little off: shifted by a pixel or two, slightly
   brighter or dimmer, its own tint, so the picture breaks at the seams. On top: glitches, one
   screen at a time (tear, colour split, freeze, dropout to static, block shift, vertical roll).

   Used by js/sides.js on the site and by the editor preview in the admin panel.
   Cheap by design: canvases are a few hundred pixels wide, drawn ~30 times a second only while running. */

/* phones draw 20 times a second (they reported lag before), everything else 30 */
const FRAME_MS = matchMedia('(pointer: coarse), (max-width: 720px)').matches ? 50 : 33;

/* Where the video sits on the wall: same rules as the old CSS placement (left 2 %, bottom, 92 % high,
   at most 60 % wide, contained), then moved by x/y (% of its box) and scaled from its bottom centre. */
function placement(W, H, aspect, { scale = 1, x = 0, y = 0 } = {}) {
  let bw = H * 0.92 * aspect, bh = H * 0.92;
  if (bw > W * 0.6) bw = W * 0.6;
  let cw = bw, ch = cw / aspect;
  if (ch > bh) { ch = bh; cw = ch * aspect; }
  const bx = W * 0.02, by = H - bh;
  // content centred in its box (object-fit: contain)
  let cx = bx + (bw - cw) / 2, cy = by + (bh - ch) / 2;
  // scale around the box's bottom centre, then translate by % of the box
  const ox = bx + bw / 2, oy = by + bh;
  cx = ox + (cx - ox) * scale; cy = oy + (cy - oy) * scale;
  return { x: cx + bw * x / 100, y: cy + bh * y / 100, w: cw * scale, h: ch * scale };
}

function rand(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export function createScreenFx({ video, panes, host, canvasClass = 'sx-vc', reduced = false }) {
  const rnd = rand(1234567);
  const screens = panes.map((pane, i) => {
    const canvas = document.createElement('canvas');
    canvas.className = canvasClass;
    canvas.setAttribute('aria-hidden', 'true');
    pane.append(canvas);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const hold = document.createElement('canvas');
    return {
      pane, canvas, ctx, hold, hctx: hold.getContext('2d'),
      // what makes this monitor not quite match its neighbours
      jx: (rnd() - 0.5) * 2.4, jy: (rnd() - 0.5) * 1.8,
      gain: 0.86 + rnd() * 0.2,
      tint: [`rgb(236 228 255)`, `rgb(226 236 255)`, `rgb(244 226 246)`, `rgb(232 232 250)`][i % 4],
      rect: null, glitch: null, i
    };
  });
  const tmp = document.createElement('canvas'), tctx = tmp.getContext('2d');
  // the video, shrunk once per frame to mosaic size (on the graphics card); the screens copy from this
  const src = document.createElement('canvas'), sctx = src.getContext('2d');
  let srcScale = 1;
  let params = { pixel: 6, glitch: 0.35, invert: false, scale: 1, x: 0, y: 0 };
  let W = 0, H = 0, place = null, raf = 0, last = 0, running = false, noise = [], frameMs = FRAME_MS;

  function measure() {
    const hr = host.getBoundingClientRect();
    W = hr.width; H = hr.height;
    const px = Math.max(1, params.pixel);
    for (const s of screens) {
      const r = s.pane.getBoundingClientRect();
      s.rect = { x: r.left - hr.left, y: r.top - hr.top, w: r.width, h: r.height };
      s.canvas.width = Math.max(2, Math.round(r.width / px));
      s.canvas.height = Math.max(2, Math.round(r.height / px));
      s.hold.width = s.canvas.width; s.hold.height = s.canvas.height;
      s.ctx.imageSmoothingEnabled = true;
    }
    const big = screens.reduce((m, s) => Math.max(m, s.canvas.width * s.canvas.height), 0);
    const side = Math.ceil(Math.sqrt(big)) + 8;
    noise = [0, 1, 2].map(() => {
      const c = document.createElement('canvas'); c.width = side; c.height = side;
      const x = c.getContext('2d'), img = x.createImageData(side, side);
      for (let i = 0; i < img.data.length; i += 4) { const v = Math.random() < 0.5 ? Math.random() * 70 : Math.random() * 230; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
      x.putImageData(img, 0, 0);
      return c;
    });
    rePlace();
  }

  function rePlace() {
    const aspect = video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 16 / 9;
    place = W ? placement(W, H, aspect, params) : null;
    if (place) {
      srcScale = 1 / Math.max(1, params.pixel);
      src.width = Math.max(2, Math.round(place.w * srcScale) + 2);
      src.height = Math.max(2, Math.round(place.h * srcScale) + 2);
    }
  }

  function startGlitch(s, now) {
    const kinds = ['tear', 'tear', 'split', 'split', 'freeze', 'drop', 'blocks', 'blocks', 'roll'];
    const kind = kinds[(Math.random() * kinds.length) | 0];
    const len = { tear: 120 + Math.random() * 260, split: 140 + Math.random() * 300, freeze: 250 + Math.random() * 700,
      drop: 60 + Math.random() * 120, blocks: 120 + Math.random() * 280, roll: 300 + Math.random() * 400 }[kind];
    s.glitch = { kind, until: now + len, start: now, seed: Math.random() };
    if (kind === 'freeze') s.hctx.drawImage(s.canvas, 0, 0);
  }

  function drawScreen(s, now) {
    const { ctx, canvas } = s, cw = canvas.width, ch = canvas.height, px = canvas.width / s.rect.w;
    const g = s.glitch && now < s.glitch.until ? s.glitch : (s.glitch = null);
    if (g && g.kind === 'freeze') { ctx.clearRect(0, 0, cw, ch); ctx.drawImage(s.hold, 0, 0); return; }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, cw, ch);
    if (g && g.kind === 'drop') {
      // signal lost: clearly static (a faint one just looked like the picture had vanished), with a brighter band rolling through
      ctx.drawImage(noise[(Math.random() * noise.length) | 0], (Math.random() * 6) | 0, (Math.random() * 6) | 0, cw, ch, 0, 0, cw, ch);
      ctx.globalAlpha = 0.25; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cw, ch); ctx.globalAlpha = 1;
      const by = (((now - g.start) / 4) % (ch + 8)) - 4;
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgb(90 90 110)'; ctx.fillRect(0, by, cw, Math.max(2, ch * 0.06));
      ctx.globalCompositeOperation = 'source-over';
      return toAlpha(s);
    }
    if (!place) return toAlpha(s);
    let dx = (place.x - s.rect.x + s.jx) * px, dy = (place.y - s.rect.y + s.jy) * px;
    const dw = place.w * px, dh = place.h * px;
    if (g && g.kind === 'roll') dy += ((now - g.start) / 6) % ch;
    ctx.drawImage(src, dx, dy, dw * src.width / (place.w * srcScale), dh * src.height / (place.h * srcScale));
    if (g && g.kind === 'roll') ctx.drawImage(src, dx, dy - ch, dw * src.width / (place.w * srcScale), dh * src.height / (place.h * srcScale));
    if (params.invert) { ctx.globalCompositeOperation = 'difference'; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cw, ch); }
    // phosphor: each monitor its own tint and strength
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = s.tint;
    ctx.fillRect(0, 0, cw, ch);
    ctx.globalCompositeOperation = 'source-over';
    if (s.gain < 1) { ctx.globalAlpha = 1 - s.gain; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cw, ch); ctx.globalAlpha = 1; }

    if (g) glitchOn(s, g, now);
    toAlpha(s);
  }

  /* Brightness becomes opacity: black turns see-through, light stays. Does what a "screen" blend would,
     without asking the browser to blend four full-height layers every frame (measurably slower). */
  function toAlpha(s) {
    const { ctx, canvas } = s;
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const m = d[i] > d[i + 1] ? (d[i] > d[i + 2] ? d[i] : d[i + 2]) : (d[i + 1] > d[i + 2] ? d[i + 1] : d[i + 2]);
      if (m < 10) { d[i + 3] = 0; continue; }
      const k = 255 / m;
      d[i] *= k; d[i + 1] *= k; d[i + 2] *= k; d[i + 3] = m;
    }
    ctx.putImageData(img, 0, 0);
  }

  function glitchOn(s, g, now) {
    const { ctx, canvas } = s, cw = canvas.width, ch = canvas.height;
    const r = rand(Math.floor(g.seed * 1e9) + Math.floor((now - g.start) / 50));
    if (g.kind === 'tear') {
      for (let k = 0; k < 3; k++) {
        const y = (r() * ch) | 0, hgt = Math.max(1, (r() * ch * 0.18) | 0), off = Math.round((r() - 0.5) * cw * 0.25);
        ctx.drawImage(canvas, 0, y, cw, hgt, off, y, cw, hgt);
      }
    } else if (g.kind === 'split') {
      // colour split: a red and a blue copy, pushed apart
      tmp.width = cw; tmp.height = ch;
      for (const [col, off] of [['rgb(255 40 90)', -1 - (r() * 2 | 0)], ['rgb(60 120 255)', 1 + (r() * 2 | 0)]]) {
        tctx.globalCompositeOperation = 'source-over'; tctx.drawImage(canvas, 0, 0);
        tctx.globalCompositeOperation = 'multiply'; tctx.fillStyle = col; tctx.fillRect(0, 0, cw, ch);
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.7;
        ctx.drawImage(tmp, off, 0);
      }
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    } else if (g.kind === 'blocks') {
      const bw = Math.max(2, (cw / 8) | 0), bh = Math.max(2, (ch / 14) | 0);
      for (let k = 0; k < 6; k++) {
        const sx = (r() * (cw - bw)) | 0, sy = (r() * (ch - bh)) | 0;
        ctx.drawImage(canvas, sx, sy, bw, bh, (r() * (cw - bw)) | 0, Math.min(ch - bh, sy + ((r() - 0.5) * bh * 3) | 0), bw, bh);
      }
    }
  }

  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    if (now - last < frameMs || video.readyState < 2 || video.seeking) return;   // between frames (loop point, seek): keep the last picture
    last = now;
    if (place) sctx.drawImage(video, 0, 0, place.w * srcScale, place.h * srcScale);
    const rate = reduced ? 0 : 0.04 + params.glitch * 0.9;        // glitches per screen per second
    for (const s of screens) {
      if (!s.rect) continue;
      if (!s.glitch && rate && Math.random() < rate * frameMs / 1000) startGlitch(s, now);
      drawScreen(s, now);
    }
    // now and then the whole wall loses sync for a moment
    if (!reduced && params.glitch > 0.2 && Math.random() < params.glitch * 0.006) for (const s of screens) if (!s.glitch) startGlitch(s, now);
  }

  const ro = new ResizeObserver(() => measure());
  ro.observe(host);
  video.addEventListener('loadedmetadata', rePlace);

  return {
    set(p) {
      if (p.fps) frameMs = Math.max(FRAME_MS, 1000 / p.fps);
      const pixelChanged = p.pixel != null && p.pixel !== params.pixel;
      params = { ...params, ...p };
      pixelChanged ? measure() : rePlace();
    },
    start() { if (running) return; running = true; if (!W) measure(); raf = requestAnimationFrame(frame); },
    stop() { running = false; cancelAnimationFrame(raf); },
    destroy() { this.stop(); ro.disconnect(); video.removeEventListener('loadedmetadata', rePlace); for (const s of screens) s.canvas.remove(); }
  };
}
