/**
 * songstats.js: tempo and key of a song, from its separated tracks. Used by the browser splitter (js/splitter.js).
 * One value each for the whole song; Stemrack itself does this per part and with a trained beat tracker.
 */

/** Fast Fourier transform in place, length a power of two. */
export function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1, step = -2 * Math.PI / len;
    const cos = new Float64Array(half), sin = new Float64Array(half);
    for (let k = 0; k < half; k++) { cos[k] = Math.cos(step * k); sin[k] = Math.sin(step * k); }
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < half; k++) {
        const a = i + k, b = a + half, xr = re[b] * cos[k] - im[b] * sin[k], xi = re[b] * sin[k] + im[b] * cos[k];
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
      }
    }
  }
}

/** Calls each(magnitudes, frame) for windows of `size` samples, `hop` apart. */
function spectra(x, size, hop, each) {
  const win = Float64Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / size));
  const re = new Float64Array(size), im = new Float64Array(size), mag = new Float64Array(size / 2);
  for (let t = 0, f = 0; t + size <= x.length; t += hop, f++) {
    for (let i = 0; i < size; i++) { re[i] = x[t + i] * win[i]; im[i] = 0; }
    fft(re, im);
    for (let i = 0; i < size / 2; i++) mag[i] = Math.hypot(re[i], im[i]);
    each(mag, f);
  }
}

/** How strongly something sets in, 100 times a second. */
function onsets(x, rate) {
  const hop = Math.round(rate / 100), out = [], bands = 24, size = 1024;
  let last = null;
  const edge = Array.from({ length: bands + 1 }, (_, b) => Math.round(2 * (size / 4) ** (b / bands)));
  spectra(x, size, hop, m => {
    const now = new Float64Array(bands);
    for (let b = 0; b < bands; b++) { let s = 0; for (let i = edge[b]; i <= Math.max(edge[b], edge[b + 1] - 1); i++) s += m[i]; now[b] = Math.log1p(40 * s); }
    out.push(last ? now.reduce((s, v, b) => s + Math.max(0, v - last[b]), 0) : 0);
    last = now;
  });
  const env = Float64Array.from(out), flat = new Float64Array(env.length);
  let sum = 0;
  const w = 40;
  for (let i = 0; i < env.length + w; i++) {               // minus what is normal around it
    if (i < env.length) sum += env[i];
    if (i >= 2 * w) sum -= env[i - 2 * w];
    if (i >= w) flat[i - w] = Math.max(0, env[i - w] - sum / (2 * w));
  }
  return flat;
}

/**
 * Tempo in BPM, or null if nothing repeats. A steady song has sharp lines in the spectrum of its onsets, at the beat and its multiples,
 * and the whole song together makes them exact to a few hundredths.
 */
export function tempo(drums, rate) {
  const env = onsets(drums, rate), n = 1 << 20, re = new Float64Array(n), im = new Float64Array(n);
  if (env.length < 600) return null;
  const len = Math.min(env.length, n), mean = env.reduce((a, b) => a + b, 0) / env.length;
  if (!(mean > 1e-6)) return null;
  for (let i = 0; i < len; i++) re[i] = (env[i] - mean) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / len));
  fft(re, im);
  const at = hz => { const k = Math.round(hz / 100 * n); return Math.hypot(re[k], im[k]); };
  let best = 0, bpm = 0, total = 0, count = 0;
  for (let b = 62; b <= 208; b += 0.01) {
    const f = b / 60, likely = Math.exp(-0.5 * (Math.log2(b / 122) / 0.62) ** 2);
    const s = (at(f) + 0.7 * at(2 * f) + 0.5 * at(4 * f) + 0.35 * at(f / 2) + 0.35 * at(f / 4)) * likely;
    total += s; count++;
    if (s > best) { best = s; bpm = b; }
  }
  if (best < Math.min(6, 1.5 + env.length / 2000) * total / count) return null;      // the shorter the song, the broader its lines
  // Twice as fast fits almost as well for slow songs. Where kick and snare also repeat every two and four of these beats, it is half of it.
  if (bpm > 140 && at(bpm / 120) > 0.5 * at(bpm / 60) && at(bpm / 240) > 0.3 * at(bpm / 60)) bpm /= 2;
  const round = Math.round(bpm);
  return Math.abs(bpm - round) < 0.04 ? round : Math.round(bpm * 100) / 100;
}

const NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
// how often each note is heard in songs of a major and a minor key (Albrecht and Shanahan 2013)
const MAJOR = [0.238, 0.006, 0.111, 0.006, 0.137, 0.094, 0.016, 0.214, 0.009, 0.080, 0.008, 0.081];
const MINOR = [0.220, 0.006, 0.104, 0.123, 0.019, 0.103, 0.012, 0.214, 0.062, 0.022, 0.061, 0.052];

function fits(profile, c, root) {
  const n = 12, x = profile, y = c.map((_, i) => c[(i + root) % 12]), mx = x.reduce((a, b) => a + b) / n, my = y.reduce((a, b) => a + b) / n;
  let xy = 0, xx = 0, yy = 0;
  for (let i = 0; i < n; i++) { xy += (x[i] - mx) * (y[i] - my); xx += (x[i] - mx) ** 2; yy += (y[i] - my) ** 2; }
  return xy / Math.sqrt(xx * yy || 1);
}

/** Key as "A minor". chords: everything with a pitch but no singer; bass: counts for the root. */
export function key(chords, bass, rate) {
  const size = 8192, c = new Array(12).fill(0);
  const add = (x, weight, top) => spectra(x, size, size, m => {
    const frame = new Array(12).fill(0);
    let sum = 0;
    for (let i = Math.ceil(50 * size / rate); i < top * size / rate; i++) {
      if (m[i] <= m[i - 1] || m[i] < m[i + 1] || m[i] < 0.02) continue;
      const d = 0.5 * (m[i - 1] - m[i + 1]) / (m[i - 1] - 2 * m[i] + m[i + 1] || 1), p = 69 + 12 * Math.log2((i + d) * rate / size / 440), v = Math.sqrt(m[i]);
      frame[((Math.round(p) % 12) + 12) % 12] += v * (1 - Math.abs(p - Math.round(p)));
      sum += v;
    }
    if (sum > 0) frame.forEach((v, i) => { c[i] += weight * v / sum * Math.min(1, sum); });
  });
  add(chords, 1, 2200);
  add(bass, 0.6, 330);
  if (!c.some(Boolean)) return null;
  let best = -2, name = null;
  for (let r = 0; r < 12; r++) for (const [mode, prof] of [['major', MAJOR], ['minor', MINOR]]) { const s = fits(prof, c, r); if (s > best) { best = s; name = `${NAMES[r]} ${mode}`; } }
  return name;
}
