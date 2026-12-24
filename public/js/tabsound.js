/**
 * tabsound.js: records the sound of another browser tab into this computer's memory. Nothing is written to a disk or sent anywhere.
 *
 * A page can never read the sound of another website by itself. The visitor picks the tab in a window of the browser, and has to leave
 * "Also share tab audio" on there. Only Chrome, Edge and their relatives can do that, and only on a computer.
 *
 * The samples come from a MediaStreamTrackProcessor, exactly as they were played. An AudioContext would do as well, but it keeps two clocks
 * in step by stretching the sound a little here and there.
 */
const SILENT = 0.0015;         // about -56 dB
const PAUSE_S = 6;             // this long nothing, after there was something: the song is over

export const canRecord = () => !!navigator.mediaDevices?.getDisplayMedia && !!navigator.mediaDevices.getSupportedConstraints?.().suppressLocalAudioPlayback && typeof MediaStreamTrackProcessor === 'function';

/**
 * Asks for a tab and records it until stop(), until the song is over, until the visitor ends the sharing, or for max seconds.
 * on(seconds, level): several times a second. Gives back { stop, cancel, sound }, or null if no tab was chosen. sound is a promise of an
 * AudioBuffer with this sample rate, or of null after cancel().
 */
export async function recordTab({ rate, max, on }) {
  let stream;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: 1 },                                                             // browsers insist on a picture; nobody looks at it
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: false },
      selfBrowserSurface: 'exclude', surfaceSwitching: 'exclude', systemAudio: 'include',
    });
  } catch (e) {
    if (e.name === 'NotAllowedError') return null;                                          // the window was closed
    throw new Error('Your browser did not start the recording.');
  }
  const end = () => stream.getTracks().forEach(t => t.stop());
  const [track] = stream.getAudioTracks();
  if (!track) { end(); throw new Error('The tab came without its sound. Choose a tab, not a window, and leave “Also share tab audio” on.'); }

  // blocks of samples, from the first sound on. Before that, only the last few are kept
  const left = [], right = [], reader = new MediaStreamTrackProcessor({ track, maxBufferSize: 200 }).readable.getReader();
  let from = 0, samples = 0, heard = 0, level = 0, last = 0, over, cancelled = false;        // samples: so far. heard: up to the last sound
  const finished = new Promise(r => { over = r; });
  const timer = setInterval(() => {
    on(heard ? samples / from : 0, level);
    level = 0;
    if (heard && (samples / from >= max || performance.now() - last > PAUSE_S * 1000)) over();
  }, 100);
  stream.getTracks().forEach(t => t.addEventListener('ended', () => over()));
  (async () => {
    for (;;) {
      const { done, value: d } = await reader.read();
      if (done) break;
      const n = d.numberOfFrames, l = new Float32Array(n), r = d.numberOfChannels > 1 ? new Float32Array(n) : l;
      from = d.sampleRate;
      d.copyTo(l, { planeIndex: 0, format: 'f32-planar' });
      if (r !== l) d.copyTo(r, { planeIndex: 1, format: 'f32-planar' });
      d.close();
      let top = 0;
      for (let k = 0; k < n; k += 3) top = Math.max(top, Math.abs(l[k]), Math.abs(r[k]));
      level = Math.max(level, top);
      left.push(l); right.push(r); samples += n;
      if (top > SILENT) { heard = samples; last = performance.now(); }
      else if (!heard) while (samples - left[0].length > from * 0.1) { samples -= left.shift().length; right.shift(); }
    }
  })().catch(() => {}).finally(() => over());

  const sound = finished.then(async () => {
    clearInterval(timer);
    end();
    reader.cancel().catch(() => {});
    if (cancelled) return null;
    if (!heard) throw new Error('There was nothing to hear in that tab. Press play there, and check that it is not muted.');
    const length = Math.min(samples, heard + Math.round(from * 0.3)), raw = new AudioBuffer({ numberOfChannels: 2, length, sampleRate: from });
    [left, right].forEach((blocks, side) => { const out = raw.getChannelData(side); let at = 0; for (const b of blocks) { if (at >= length) break; out.set(at + b.length > length ? b.subarray(0, length - at) : b, at); at += b.length; } });
    if (from === rate) return raw;
    const ctx = new OfflineAudioContext(2, Math.ceil(length * rate / from), rate), s = ctx.createBufferSource();
    s.buffer = raw; s.connect(ctx.destination); s.start();
    return ctx.startRendering();
  });
  return { stop: () => over(), cancel: () => { cancelled = true; over(); }, sound };
}
