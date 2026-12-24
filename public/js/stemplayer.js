/**
 * stemplayer.js: a small stem player. One song in its tracks, each with its own volume, mute and solo.
 * Used on /stemrack and inside the Stemrack project on the homepage: <div data-stem-player></div> plays the demo song.
 *
 * The outlines (assets/stemrack/alive.json, a few kB) are drawn right away. The sound, about 2 MB,
 * is only downloaded when someone presses Play. Track colours: css/stemplayer.css.
 */
import { count } from '/js/count.js';

export const TRACKS = ['Vocals', 'Drums', 'Bass', 'Guitar', 'Piano', 'Other'];
const DIR = '/assets/stemrack/';

const make = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  for (const k of ['aria-label', 'aria-pressed']) if (props[k] != null) e.setAttribute(k, props[k]);
  e.append(...kids);
  return e;
};
export const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

/**
 * song: { seconds, peaks: { vocals: [0..99, …], … }, tracks }. tracks: some of TRACKS, all six if left out.
 * The sound is either in song.samples, 16-bit samples of both channels in turn for each track, with song.rate and song.unit (the loudness of
 * a sample of 1), and mixer.js plays it from there. Or load(ctx, say) gets one AudioBuffer for each track at the first Play.
 * Gives back heard(): the volume of every track as it sounds right now, stop(), and close(), which lets go of the sound.
 */
export function createStemPlayer(box, song, load) {
  const names = song.tracks || TRACKS, mix = names.map(() => ({ gain: 1, mute: false, solo: false }));
  let ctx, buffers, mixer, nodes = [], gains = [], started = 0, at = 0, playing = false, frame = 0, width = 0;

  // ---- what you see
  const play = make('button', { className: 'go sp-play', type: 'button' }, 'Play');
  const time = make('span', { className: 'sp-time' }, `0:00 / ${clock(song.seconds)}`);
  const state = make('span', { className: 'sp-state' });
  state.setAttribute('role', 'status');
  const rows = names.map((name, i) => {
    const vol = make('input', { type: 'range', min: 0, max: 120, value: 100, 'aria-label': `${name} volume` });
    const mute = make('button', { type: 'button', title: 'Mute', 'aria-label': `Mute ${name}`, 'aria-pressed': false }, 'M');
    const solo = make('button', { type: 'button', title: 'Solo', 'aria-label': `Solo ${name}`, 'aria-pressed': false }, 'S');
    const canvas = make('canvas'), head = make('i');
    vol.addEventListener('input', () => { mix[i].gain = vol.value / 100; apply(); });
    mute.addEventListener('click', () => { mix[i].mute = !mix[i].mute; apply(); });
    solo.addEventListener('click', () => { mix[i].solo = !mix[i].solo; apply(); });
    canvas.addEventListener('click', e => seek(e.offsetX / canvas.clientWidth * song.seconds));
    const el = make('div', { className: `sp-row sp-${name.toLowerCase()}` },
      make('label', {}, make('span', {}, name), vol), make('div', { className: 'sp-ms' }, mute, solo), make('div', { className: 'sp-wave' }, canvas, head));
    return { el, mute, solo, canvas, head };
  });
  const lanes = make('div', { className: 'sp-lanes' }, ...rows.map(r => r.el));
  const only = (label, on) => make('button', { type: 'button', onclick: () => { mix.forEach((m, i) => { m.solo = false; m.mute = !on(names[i]); }); apply(); } }, label);
  box.append(lanes, make('div', { className: 'controls sp-controls' }, play, time,
    only('Everything', () => true), only('Without the singer', n => n !== 'Vocals'), names.includes('Drums') ? only('Drums and bass', n => n === 'Drums' || n === 'Bass') : only('Only the singer', n => n === 'Vocals'), state));

  // ---- what you hear
  const heard = i => mix[i].solo || (!mix[i].mute && !mix.some(m => m.solo));
  const volume = i => (heard(i) ? mix[i].gain : 0);
  function apply() {
    rows.forEach((r, i) => {
      r.mute.setAttribute('aria-pressed', mix[i].mute);
      r.solo.setAttribute('aria-pressed', mix[i].solo);
      r.el.classList.toggle('off', !heard(i));
      if (gains[i]) gains[i].gain.setTargetAtTime(volume(i), ctx.currentTime, 0.015);
    });
    mixer?.port.postMessage({ gains: names.map((_, i) => volume(i)) });
    draw();
  }
  const now = () => Math.min(song.seconds, playing ? at + Math.max(0, ctx.currentTime - started) : at);     // not before the start

  async function get() {
    const { samples, rate, unit } = song, Context = window.AudioContext || window.webkitAudioContext;
    if (navigator.audioSession) navigator.audioSession.type = 'playback';             // an iPhone set to silent plays music all the same, like in other music apps
    ctx = new Context(rate ? { sampleRate: rate } : {});
    ctx.resume().catch(() => {});                                                     // right here, while the press on Play still counts: iPhones insist on it
    if (samples) {
      try {
        await ctx.audioWorklet.addModule('/js/mixer.js');
        mixer = new AudioWorkletNode(ctx, 'stem-mixer', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { samples, rate, unit, gains: names.map((_, i) => volume(i)) } });
        mixer.connect(ctx.destination);
        return;
      } catch { mixer = null; }
      buffers = samples.map(x => { const n = x.length / 2, b = ctx.createBuffer(2, n, rate), l = b.getChannelData(0), r = b.getChannelData(1); for (let k = 0; k < n; k++) { l[k] = x[2 * k] * unit; r[k] = x[2 * k + 1] * unit; } return b; });
    } else buffers = await load(ctx, text => { state.textContent = text; });
    gains = names.map((_, i) => { const g = ctx.createGain(); g.gain.value = volume(i); g.connect(ctx.destination); return g; });
    state.textContent = '';
  }
  function start() {
    started = ctx.currentTime + 0.05;                 // all at the same moment, or they drift apart
    if (mixer) mixer.port.postMessage({ from: at, when: started });
    else nodes = buffers.map((b, i) => { const s = ctx.createBufferSource(); s.buffer = b; s.connect(gains[i]); s.start(started, at); return s; });
    playing = true;
    play.textContent = 'Pause';
    tick();
  }
  function stop() {
    at = now();
    mixer?.port.postMessage({ stop: true });
    nodes.forEach(s => s.stop());
    nodes = [];
    playing = false;
    play.textContent = 'Play';
    cancelAnimationFrame(frame);
  }
  function seek(t) {
    const on = playing;
    if (on) stop();
    at = Math.max(0, Math.min(song.seconds - 0.05, t));
    place();
    if (on) start();
  }
  play.addEventListener('click', async () => {
    if (playing) { stop(); return; }
    play.disabled = true;
    try {
      if (!buffers && !mixer) await get();
      await ctx.resume();
      if (at >= song.seconds - 0.1) at = 0;
      start();
    } catch { state.textContent = 'The sound did not load. Try again in a moment.'; buffers = null; }
    play.disabled = false;
  });

  // ---- pictures
  function draw() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    width = rows[0].canvas.clientWidth;               // read here, not in every frame
    rows.forEach((r, i) => {
      const w = r.canvas.clientWidth, h = r.canvas.clientHeight;
      if (!w) return;
      r.canvas.width = w * dpr; r.canvas.height = h * dpr;
      const c = r.canvas.getContext('2d'), p = song.peaks[names[i].toLowerCase()], n = Math.max(24, Math.floor(w / 3)), g = Math.sqrt(mix[i].gain);
      c.scale(dpr, dpr);
      c.fillStyle = getComputedStyle(r.el).color;
      for (let k = 0; k < n; k++) {
        const a = Math.floor(k * p.length / n), b = Math.max(a + 1, Math.floor((k + 1) * p.length / n));
        const y = Math.max(1, Math.min(1, Math.max(...p.slice(a, b)) / 99 * g) * (h - 4));
        c.fillRect(k * w / n, (h - y) / 2, Math.max(1, w / n - 1), y);
      }
    });
    place();
  }
  function place() {
    const t = now(), x = t / song.seconds * width;
    for (const r of rows) r.head.style.transform = `translateX(${x}px)`;
    time.textContent = `${clock(t)} / ${clock(song.seconds)}`;
  }
  function tick() {
    place();
    if (now() >= song.seconds) { stop(); at = 0; place(); return; }
    frame = requestAnimationFrame(tick);
  }
  new ResizeObserver(draw).observe(lanes);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) place(); });
  return {
    heard: () => names.map((_, i) => volume(i)),
    stop: () => { if (playing) stop(); },
    close: () => { if (playing) stop(); mixer?.port.postMessage({ close: true }); ctx?.close(); buffers = mixer = ctx = song.samples = null; },
  };
}

/** The demo song on this server. */
async function demo(box) {
  let song;
  try { song = await (await fetch(`${DIR}alive.json`)).json(); } catch { box.hidden = true; return; }
  createStemPlayer(box, song, (ctx, say) => {
    let done = 0;
    count('play-demo');
    say('Loading the tracks');
    return Promise.all(song.tracks.map(async n => {
      const r = await fetch(`${DIR}alive-${n.toLowerCase()}.m4a`);
      if (!r.ok) throw new Error(r.status);
      const b = await ctx.decodeAudioData(await r.arrayBuffer());
      say(`Loading the tracks: ${++done} of ${song.tracks.length}`);
      return b;
    }));
  });
}
for (const box of document.querySelectorAll('[data-stem-player]')) demo(box);
