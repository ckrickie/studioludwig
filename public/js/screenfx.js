/* Screen video: shows a video *through* the wall's screens, in the wall's own halftone.

   Like the figures on the screens, the picture becomes a dot screen turned 28 degrees, with dots
   of one size: each dot takes its strength and colour from the video under it (bright: moonlit
   white, mid tones: kitsune violet), so black simply has no dots. Every screen draws its own
   part, in a canvas inside the screen, under its scanlines and vignette. Like real separate monitors, each screen is a little
   off: shifted by a pixel or two, slightly brighter or dimmer, so the picture breaks at the seams.
   On top: glitches, one screen at a time (tear, colour split in bloom and moonlight, freeze,
   dropout to static, block shift, vertical roll), now and then all of them at once.

   Placement: the video stands on the bottom edge, as tall as the wall, centred; size and position
   from the admin panel scale it from its bottom centre and move it by % of its own size. A wall with
   several rows of screens (phones: two) gets the video once per row, placed the same way in each;
   rows below the first are mirrored, the same, or upside down (admin setting "rows").

   Used by js/sides.js on the site and by the editor preview in the admin panel (same look in both).
   Cost: each screen's canvas has one pixel per dot and is coloured there; the browser scales it up
   smoothly and cuts it with a fixed dot mask (/assets/dotmask.svg: the 28-degree lattice repeats
   exactly every 17 dots at tan = 8/15, so one small tile covers everything). No per-dot drawing.
   ~30 frames a second (phones 20), only while running. */

const FRAME_MS = matchMedia('(pointer: coarse), (max-width: 720px)').matches ? 50 : 33;
const MOONLIT = [236, 232, 244], KITSUNE = [196, 168, 253], BLOOM = [232, 163, 216], MOONLIGHT = [191, 217, 238];

export function placement(W, H, aspect, { scale = 1, x = 0, y = 0 } = {}) {
  const w0 = H * aspect, h0 = H;
  const w = w0 * scale, h = h0 * scale;
  return { x: W / 2 + w0 * x / 100 - w / 2, y: H - h + h0 * y / 100, w, h, w0, h0 };
}

function rand(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export function createScreenFx({ video, panes, host, canvasClass = 'sx-vc', reduced = false }) {
  const rnd = rand(1234567);
  const screens = panes.map(pane => {
    const col = document.createElement('canvas');            // what you see: one pixel per dot, coloured; masked to dots by CSS
    col.className = canvasClass;
    col.setAttribute('aria-hidden', 'true');
    pane.append(col);
    const low = document.createElement('canvas');            // the same, raw: where the glitches happen
    const hold = document.createElement('canvas');
    return {
      pane, col, cctx: col.getContext('2d'), low, ctx: low.getContext('2d', { willReadFrequently: true }),
      hold, hctx: hold.getContext('2d'),
      jx: (rnd() - 0.5) * 3, jy: (rnd() - 0.5) * 2.4,         // this monitor sits a little off its neighbours
      gain: 0.82 + rnd() * 0.22,
      rect: null, glitch: null, step: 6
    };
  });
  const tmp = document.createElement('canvas'), tctx = tmp.getContext('2d');
  const src = document.createElement('canvas'), sctx = src.getContext('2d', { willReadFrequently: true });   // the video at one sample per dot (kept in memory: the screens copy from it)
  let params = { pixel: 6, glitch: 0.35, invert: false, scale: 1, x: 0, y: 0, rows: 'mirror' };
  let rowH = 0;
  let W = 0, H = 0, place = null, raf = 0, last = 0, running = false, noise = [], frameMs = FRAME_MS;

  /* Layout sizes (offset*), not screen rectangles: the editor shows the wall scaled down, and the
     dots must be laid out for the real size. Read on resize only. */
  function measure() {
    W = host.offsetWidth; H = host.offsetHeight;
    const step = Math.max(3, params.pixel);
    for (const s of screens) {
      const p = s.pane;
      s.rect = { x: p.offsetLeft, y: p.offsetTop, w: p.offsetWidth, h: p.offsetHeight };
      s.step = step;
      s.low.width = s.hold.width = s.col.width = Math.max(2, Math.ceil(s.rect.w / step) + 2);
      s.low.height = s.hold.height = s.col.height = Math.max(2, Math.ceil(s.rect.h / step) + 2);
      s.col.style.width = s.col.width * step + 'px';
      s.col.style.height = s.col.height * step + 'px';
      s.col.style.setProperty('--dot', step + 'px');
    }
    // rows of screens: each row is a wall of its own for the video
    const tops = [...new Set(screens.map(s => s.rect.y))].sort((a, b) => a - b);
    rowH = H / Math.max(1, tops.length);
    for (const s of screens) { s.row = tops.indexOf(s.rect.y); s.rowY = s.rect.y - s.row * rowH; }
    const big = screens.reduce((m, s) => Math.max(m, s.low.width, s.low.height), 0) + 8;
    noise = [0, 1, 2].map(() => {
      const c = document.createElement('canvas'); c.width = c.height = big;
      const x = c.getContext('2d'), img = x.createImageData(big, big);
      for (let i = 0; i < img.data.length; i += 4) { const v = Math.random() < 0.55 ? 0 : 90 + Math.random() * 165; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
      x.putImageData(img, 0, 0);
      return c;
    });
    rePlace();
  }

  function rePlace() {
    const aspect = video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 16 / 9;
    place = W ? placement(W, rowH || H, aspect, params) : null;
    if (place) {
      const k = 1 / Math.max(3, params.pixel);
      src.width = Math.max(2, Math.round(place.w * k));
      src.height = Math.max(2, Math.round(place.h * k));
    }
  }

  function startGlitch(s, now) {
    const kinds = ['tear', 'tear', 'split', 'split', 'freeze', 'drop', 'blocks', 'blocks', 'roll'];
    const kind = kinds[(Math.random() * kinds.length) | 0];
    const len = { tear: 120 + Math.random() * 260, split: 140 + Math.random() * 300, freeze: 250 + Math.random() * 700,
      drop: 80 + Math.random() * 140, blocks: 120 + Math.random() * 280, roll: 300 + Math.random() * 400 }[kind];
    s.glitch = { kind, until: now + len, start: now, seed: Math.random() };
    if (kind === 'freeze') s.hctx.drawImage(s.low, 0, 0);
  }

  /* 1) the low canvas: this screen's part of the video, one pixel per dot, glitched */
  function drawLow(s, now) {
    const { ctx, low } = s, cw = low.width, ch = low.height, step = s.step;
    const g = s.glitch && now < s.glitch.until ? s.glitch : (s.glitch = null);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    if (g && g.kind === 'freeze') { ctx.globalCompositeOperation = 'copy'; ctx.drawImage(s.hold, 0, 0); ctx.globalCompositeOperation = 'source-over'; return; }
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cw, ch);
    if (g && g.kind === 'drop') {                                   // signal lost: static with a rolling bar
      ctx.drawImage(noise[(Math.random() * noise.length) | 0], (Math.random() * 6) | 0, (Math.random() * 6) | 0, cw, ch, 0, 0, cw, ch);
      ctx.globalAlpha = 0.45; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cw, ch); ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgb(120 120 140)'; ctx.fillRect(0, (((now - g.start) / 5) % (ch + 6)) - 3, cw, Math.max(1, ch * 0.05));
      return;
    }
    if (!place) return;
    // where this screen sits in its row; lower rows can show the row mirrored or upside down
    const flipX = s.row > 0 && params.rows === 'mirror', flipY = s.row > 0 && params.rows === 'flip';
    const px = flipX ? W - s.rect.x - s.rect.w : s.rect.x, py = flipY ? rowH - s.rowY - s.rect.h : s.rowY;
    let dx = (place.x - px + s.jx) / step, dy = (place.y - py + s.jy) / step;
    const dw = place.w / step, dh = place.h / step;
    if (g && g.kind === 'roll') dy += ((now - g.start) / 9) % ch;
    ctx.imageSmoothingEnabled = true;
    if (flipX || flipY) ctx.setTransform(flipX ? -1 : 1, 0, 0, flipY ? -1 : 1, flipX ? s.rect.w / step : 0, flipY ? s.rect.h / step : 0);
    ctx.drawImage(src, dx, dy, dw, dh);
    if (g && g.kind === 'roll') ctx.drawImage(src, dx, dy - ch, dw, dh);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (params.invert) { ctx.globalCompositeOperation = 'difference'; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cw, ch); ctx.globalCompositeOperation = 'source-over'; }
    if (s.gain < 1) { ctx.globalAlpha = 1 - s.gain; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cw, ch); ctx.globalAlpha = 1; }
    if (!g) return;
    const r = rand(Math.floor(g.seed * 1e9) + Math.floor((now - g.start) / 50));
    if (g.kind === 'tear') {
      for (let n = 0; n < 3; n++) {
        const y = (r() * ch) | 0, hh = Math.max(1, (r() * ch * 0.16) | 0), off = Math.round((r() - 0.5) * cw * 0.3);
        ctx.drawImage(low, 0, y, cw, hh, off, y, cw, hh);
      }
    } else if (g.kind === 'split') {                                 // a pink and a blue copy pushed apart
      tmp.width = cw; tmp.height = ch;
      for (const [col, off] of [['rgb(255 0 60)', -1 - (r() * 2 | 0)], ['rgb(0 90 255)', 1 + (r() * 2 | 0)]]) {
        tctx.globalCompositeOperation = 'source-over'; tctx.drawImage(low, 0, 0);
        tctx.globalCompositeOperation = 'multiply'; tctx.fillStyle = col; tctx.fillRect(0, 0, cw, ch);
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.8;
        ctx.drawImage(tmp, off, 0);
      }
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    } else if (g.kind === 'blocks') {
      const bw = Math.max(2, (cw / 5) | 0), bh = Math.max(2, (ch / 12) | 0);
      for (let n = 0; n < 5; n++) {
        const sx = (r() * (cw - bw)) | 0, sy = (r() * (ch - bh)) | 0;
        ctx.drawImage(low, sx, sy, bw, bh, (r() * (cw - bw)) | 0, Math.min(ch - bh, Math.max(0, sy + ((r() - 0.5) * bh * 3) | 0)), bw, bh);
      }
    }
  }

  /* 2) the dots: colour the low picture (brightness becomes opacity, then the palette) into the
     visible canvas; CSS scales it up and keeps only what falls inside the dots */
  function drawDots(s) {
    const { low, ctx, cctx } = s;
    const img = ctx.getImageData(0, 0, low.width, low.height), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const R = d[i], G = d[i + 1], B = d[i + 2];
      const v = R > G ? (R > B ? R : B) : (G > B ? G : B);
      if (v < 28) { d[i + 3] = 0; continue; }                       // dark: no dot, the screen shows through
      let c;
      if (R > B * 1.6 && R > G * 1.4) c = BLOOM;                      // colour split: pink and blue copies
      else if (B > R * 1.6) c = MOONLIGHT;
      else {
        const t = Math.min(1, (v - 28) / 160);                       // mid tones violet, bright ones moonlit white
        d[i] = KITSUNE[0] + (MOONLIT[0] - KITSUNE[0]) * t; d[i + 1] = KITSUNE[1] + (MOONLIT[1] - KITSUNE[1]) * t; d[i + 2] = KITSUNE[2] + (MOONLIT[2] - KITSUNE[2]) * t;
        d[i + 3] = v > 220 ? 255 : v * 1.16;
        continue;
      }
      d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = v > 220 ? 255 : v * 1.16;
    }
    cctx.putImageData(img, 0, 0);
  }

  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    if (now - last < frameMs || video.readyState < 2 || video.seeking) return;   // between frames (loop point, seek): keep the last picture
    last = now;
    if (place) sctx.drawImage(video, 0, 0, src.width, src.height);
    const rate = reduced ? 0 : 0.04 + params.glitch * 0.9;        // glitches per screen per second
    for (const s of screens) {
      if (!s.rect) continue;
      if (!s.glitch && rate && Math.random() < rate * frameMs / 1000) startGlitch(s, now);
      drawLow(s, now);
      drawDots(s);
    }
    if (!reduced && params.glitch > 0.2 && Math.random() < params.glitch * 0.006) for (const s of screens) if (!s.glitch) startGlitch(s, now);
  }

  const ro = new ResizeObserver(() => measure());
  ro.observe(host);
  video.addEventListener('loadedmetadata', rePlace);

  return {
    set(p) {
      if (p.fps) frameMs = Math.max(FRAME_MS, 1000 / p.fps);
      const stepChanged = p.pixel != null && p.pixel !== params.pixel;
      params = { ...params, ...p };
      stepChanged ? measure() : rePlace();
    },
    start() { if (running) return; running = true; if (!W) measure(); raf = requestAnimationFrame(frame); },
    stop() { running = false; cancelAnimationFrame(raf); },
    destroy() { this.stop(); ro.disconnect(); video.removeEventListener('loadedmetadata', rePlace); for (const s of screens) s.col.remove(); }
  };
}
