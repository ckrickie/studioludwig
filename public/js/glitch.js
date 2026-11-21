/**
 * glitch.js: a title that glitches in, holds, then breaks apart and sinks away as outline text.
 *
 * The title is drawn several times on top of itself:
 *   - horizontal slices of the same text, each jumping sideways on its own
 *   - two coloured copies (Bloom and Moonlight) for the split-colour look
 *   - a scanline layer and a few blocky artefacts
 * The noise changes in steps (every TICK ms), not smoothly, which is what makes it read as a
 * glitch rather than an animation. Everything moves with transforms, so it stays cheap.
 * Styles: #sx-glitch in css/sides.css.
 *
 *   playGlitch(host, ['Build it', 'break it'], { duration, onSink, shake }) -> Promise
 *     onSink: called when the title starts to break apart (e.g. to light up the rows behind)
 *     shake:  elements nudged sideways during the heavy bursts
 */
const SLICES = 7;      // slices per line
const BLOCKS = 4;      // blocky artefacts
const TICK = 50;       // ms between noise changes
const SINK_AT = 0.7;   // share of the duration after which the title breaks apart

const rnd = (a, b) => a + Math.random() * (b - a);

export function playGlitch(host, lines, { duration = 1800, onSink, shake = [] } = {}) {
  // build: per line a base (gives the size, invisible), slices and two coloured copies
  host.innerHTML = lines.map(t => {
    const cuts = [0, ...Array.from({ length: SLICES - 1 }, () => rnd(0.06, 0.94)).sort(), 1];
    const slices = cuts.slice(0, -1).map((c, i) =>
      `<span class="gl-s" style="clip-path: inset(${(c * 100).toFixed(1)}% -20% ${((1 - cuts[i + 1]) * 100).toFixed(1)}% -20%)">${t}</span>`).join('');
    return `<div class="gl-line"><span class="gl-base">${t}</span>${slices}<span class="gl-c gl-a">${t}</span><span class="gl-c gl-b">${t}</span></div>`;
  }).join('') + `<div class="gl-scan"></div>` + Array.from({ length: BLOCKS }, () => '<i class="gl-blk"></i>').join('');
  host.classList.remove('outline');
  host.classList.add('go');

  const sl = [...host.querySelectorAll('.gl-s')];
  const ca = [...host.querySelectorAll('.gl-a')], cb = [...host.querySelectorAll('.gl-b')];
  const scan = host.querySelector('.gl-scan'), blocks = [...host.querySelectorAll('.gl-blk')];
  const dir = sl.map((_, i) => (i % 2 ? 1 : -1) * rnd(0.6, 1.4));   // where each slice flies when the title breaks apart

  // how strong the glitch is over time: a hard entry, a calm hold with small bursts, a hard break-up
  const strength = t => {
    if (t < 0.12) return 1 - t / 0.24;
    if (t < 0.5) return Math.random() < 0.18 ? rnd(0.35, 0.7) : 0;
    return Math.min(1, (t - 0.5) / 0.2);
  };

  return new Promise(done => {
    const t0 = performance.now();
    let lastTick = -1, sunk = false;
    function frame(now) {
      const t = (now - t0) / duration;
      if (t >= 1) {
        host.classList.remove('go', 'outline');
        host.innerHTML = '';
        shake.forEach(e => (e.style.translate = ''));
        return done();
      }
      const tick = Math.floor((now - t0) / TICK);
      if (tick !== lastTick) {
        lastTick = tick;
        const s = strength(t);
        const sink = t > SINK_AT ? (t - SINK_AT) / (1 - SINK_AT) : 0;
        if (sink && !sunk) { sunk = true; host.classList.add('outline'); onSink && onSink(); }

        // slices jump sideways; while sinking they are pulled apart like the streaming rows
        sl.forEach((e, i) => {
          const jump = Math.random() < 0.55 ? rnd(-1, 1) * s * 70 : 0;
          const pull = sink ? dir[i] * Math.pow(sink, 2) * innerWidth * 0.5 : 0;
          e.style.transform = `translate3d(${(jump + pull).toFixed(1)}px, 0, 0)`;
        });
        // split colour: coloured copies offset in opposite directions, only during bursts
        const split = s > 0.15 ? s * rnd(6, 18) : 0;
        ca.forEach(e => { e.style.opacity = split ? 0.85 : 0; e.style.transform = `translate3d(${-split}px, ${rnd(-2, 2) * s}px, 0)`; });
        cb.forEach(e => { e.style.opacity = split ? 0.85 : 0; e.style.transform = `translate3d(${split}px, ${rnd(-2, 2) * s}px, 0)`; });
        // flicker, scanlines, blocks, shake
        host.style.opacity = sink ? (1 - sink) * (Math.random() < s * 0.5 ? 0.3 : 1) : s > 0.6 && Math.random() < 0.25 ? 0.15 : 1;
        scan.style.opacity = (0.15 + s * 0.6).toFixed(2);
        blocks.forEach(b => {
          const on = Math.random() < s * 0.6;
          b.style.opacity = on ? 1 : 0;
          if (on) { b.style.left = rnd(5, 85) + '%'; b.style.top = rnd(25, 72) + '%'; b.style.width = rnd(4, 22) + 'vw'; b.style.height = rnd(0.4, 3) + 'vh'; }
        });
        const nudge = s > 0.5 ? rnd(-1, 1) * s * 8 : 0;
        shake.forEach(e => (e.style.translate = `${nudge.toFixed(1)}px 0`));
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
}
