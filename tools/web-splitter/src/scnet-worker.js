/**
 * Four tracks with SCNet (Tong et al., 2024), in a worker of the pages /stemrack/web and /stemrack/vocal-remover.
 *
 *   in   { left, right, model, wasm, threads, pages }      one song at 44.1 kHz, addresses of the model and the runtime, and how much memory
 *                                                          the runtime may take, in pages of 64 kB
 *   out  { step: 'model', got, all } … { step: 'start' } … { step: 'split', done, all } … { tracks: [vocals, drums, bass, other], unit }
 *
 * The tracks are 16-bit samples, both channels in turn, and times `unit` they are the sound. They leave room for tracks twice as loud as
 * the song. 32 bits would take twice the memory, and phones do not have it.
 *
 * The way a song is cut into overlapping pieces follows demix() of Music-Source-Separation-Training (MIT, Roman Solovyev) and
 * its JavaScript version in @audio/neural-separate (MIT, Dmitry Iv.). Here a stretch of the song is finished as soon as no
 * later piece reaches it, so only eleven seconds are ever kept in full, and "other" is what the three others leave of the song, so the
 * four always add up to it.
 */
import * as ort from 'onnxruntime-web/wasm';
import FFT from 'fft.js';

const N = 4096, HOP = 1024, BINS = N / 2 + 1, FRAMES = 476, PIECE = 485100;      // what the model was made for: 11 s
const STEP = PIECE * 3 / 4, FADE = PIECE / 10, SCALE = 1 / Math.sqrt(N);           // a quarter of overlap: more takes longer and sounds the same
const FROM = [3, 0, 1];                                                         // vocals, drums, bass in the model's own order

const fft = new FFT(N), time = fft.createComplexArray(), freq = fft.createComplexArray();
const mirror = (i, n) => { const p = 2 * (n - 1); i = ((i % p) + p) % p; return i < n ? i : p - i; };

/** Both channels of a piece as [4, BINS, FRAMES]: left real, left imaginary, right real, right imaginary. */
function spectrum(l, r, out) {
  const size = (FRAMES - 1) * HOP, plane = BINS * FRAMES;
  for (let t = 0; t < FRAMES; t++) {
    for (let i = 0; i < N; i++) { const k = mirror(t * HOP - N / 2 + i, size); time[2 * i] = k < PIECE ? l[k] : 0; time[2 * i + 1] = k < PIECE ? r[k] : 0; }
    fft.transform(freq, time);                                                  // left is the real part, right the imaginary one
    for (let f = 0, k = t; f < BINS; f++, k += FRAMES) {
      const g = f ? N - f : 0, a = freq[2 * f], b = freq[2 * f + 1], c = freq[2 * g], d = freq[2 * g + 1];
      out[k] = (a + c) * 0.5 * SCALE; out[k + plane] = (b - d) * 0.5 * SCALE;
      out[k + 2 * plane] = (b + d) * 0.5 * SCALE; out[k + 3 * plane] = (c - a) * 0.5 * SCALE;
    }
  }
}

/** One source back into sound, both channels interleaved. */
const covered = new Float32Array(PIECE);
for (let t = 0; t < FRAMES; t++) for (let i = Math.max(0, t * HOP - N / 2), e = Math.min(PIECE, t * HOP + N / 2); i < e; i++) covered[i]++;
function sound(z, source, out) {
  const plane = BINS * FRAMES, at = 4 * source * plane;
  out.fill(0);
  for (let t = 0; t < FRAMES; t++) {
    for (let f = 0, k = at + t; f < BINS; f++, k += FRAMES) {
      const edge = f === 0 || f === N / 2, a = z[k], b = edge ? 0 : z[k + plane], c = z[k + 2 * plane], d = edge ? 0 : z[k + 3 * plane];
      freq[2 * f] = a - d; freq[2 * f + 1] = b + c;
      if (!edge) { freq[2 * (N - f)] = a + d; freq[2 * (N - f) + 1] = c - b; }
    }
    fft.inverseTransform(time, freq);
    const from = t * HOP - N / 2;
    for (let i = Math.max(0, -from), e = Math.min(N, PIECE - from); i < e; i++) { const k = 2 * (from + i); out[k] += time[2 * i]; out[k + 1] += time[2 * i + 1]; }
  }
  for (let i = 0; i < PIECE; i++) { const g = 1 / (covered[i] * SCALE); out[2 * i] *= g; out[2 * i + 1] *= g; }
}

async function download(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const all = Number(r.headers.get('x-size') || r.headers.get('content-length')) || 0, parts = [], reader = r.body.getReader();
  let got = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; postMessage({ step: 'model', got, all }); }
  const out = new Uint8Array(got);
  got = 0;
  for (const p of parts) { out.set(p, got); got += p.length; }
  return out;
}

onmessage = async ({ data: { left, right, model, wasm, threads, pages } }) => {
  try {
    const bytes = await download(model);
    postMessage({ step: 'start' });
    ort.env.wasm.wasmPaths = wasm;
    ort.env.wasm.numThreads = threads;
    globalThis.ortPages = pages;                                                // build.mjs puts this into the runtime
    // "parallel" only sounds like speed: it stops the runtime from keeping every buffer for later. 0.6 GB instead of 1.3 GB, just as fast, same result
    const session = await ort.InferenceSession.create(bytes, { executionProviders: ['wasm'], graphOptimizationLevel: 'all', executionMode: 'parallel' });
    const n = left.length;
    // the model expects loudness around 1
    let mean = 0, power = 0, peak = 1e-4;
    for (let i = 0; i < n; i++) { mean += (left[i] + right[i]) / 2; peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i])); }
    mean /= n;
    for (let i = 0; i < n; i++) power += ((left[i] + right[i]) / 2 - mean) ** 2;
    const loud = Math.sqrt(power / n) || 1;

    const lead = n > PIECE ? PIECE - STEP : 0, all = Math.max(1, Math.ceil((n + 2 * lead - PIECE) / STEP) + 1);
    const unit = 2 * peak / 32767, per = 1 / unit, room = globalThis.crossOriginIsolated && globalThis.SharedArrayBuffer || ArrayBuffer;     // shared: the player reads the same memory
    const tracks = [...FROM, 0].map(() => new Int16Array(new room(4 * n))), other = tracks[3], open = FROM.map(() => new Float32Array(2 * PIECE)), weight = new Float32Array(PIECE);
    const whole = v => { v = Math.round(v * per); return v > 32767 ? 32767 : v < -32768 ? -32768 : v; };
    const l = new Float32Array(PIECE), r = new Float32Array(PIECE), spec = new Float32Array(4 * BINS * FRAMES), wave = new Float32Array(2 * PIECE);
    for (let p = 0; p < all; p++) {
      postMessage({ step: 'split', done: p, all });
      const at = p * STEP - lead, within = n + lead - at;                       // the piece starts here in the song, and has so much of it
      for (let i = 0; i < PIECE; i++) {
        const j = i < within ? i : within > PIECE / 2 ? mirror(i, within) : -1, k = j < 0 ? -1 : mirror(at + j, n);      // past both ends: mirrored
        l[i] = k < 0 ? 0 : (left[k] - mean) / loud; r[i] = k < 0 ? 0 : (right[k] - mean) / loud;
      }
      spectrum(l, r, spec);
      const out = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', spec, [1, 4, BINS, FRAMES]) }), z = out[session.outputNames[0]];
      FROM.forEach((source, j) => {
        sound(z.data, source, wave);
        const x = open[j];
        for (let i = Math.max(0, -at), e = Math.min(PIECE, n - at); i < e; i++) {
          let w = p > 0 && i < FADE ? i / (FADE - 1) : 1;
          if (p < all - 1 && i >= PIECE - FADE) w = Math.min(w, (PIECE - 1 - i) / (FADE - 1));
          w *= loud;
          x[2 * i] += wave[2 * i] * w; x[2 * i + 1] += wave[2 * i + 1] * w;
          if (!j) weight[i] += w / loud;
        }
      });
      z.dispose();
      // no later piece reaches this far back: done
      for (let i = Math.max(0, -at), e = Math.min(p < all - 1 ? STEP : PIECE, n - at); i < e; i++) {
        const k = 2 * (at + i), g = weight[i] > 0 ? 1 / weight[i] : 0;
        let a = left[at + i], b = right[at + i];
        for (let j = 0; j < 3; j++) { const u = open[j][2 * i] * g, v = open[j][2 * i + 1] * g; tracks[j][k] = whole(u); tracks[j][k + 1] = whole(v); a -= u; b -= v; }
        other[k] = whole(a); other[k + 1] = whole(b);
      }
      for (const x of open) { x.copyWithin(0, 2 * STEP); x.fill(0, 2 * (PIECE - STEP)); }
      weight.copyWithin(0, STEP); weight.fill(0, PIECE - STEP);
    }
    postMessage({ tracks, unit }, room === ArrayBuffer ? tracks.map(x => x.buffer) : []);
  } catch (e) {
    postMessage({ error: e.message || String(e) });
  }
};
