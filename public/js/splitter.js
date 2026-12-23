/**
 * splitter.js: /stemrack/web, a stem splitter that runs in the visitor's browser. Nothing is uploaded.
 *
 *   file -> samples at 44.1 kHz -> six tracks (htdemucs_6s through public/vendor/unblend) -> player, tempo, key, downloads
 *
 * The model (56 MB) comes from Hugging Face the first time and stays in the browser's cache. With WebGPU the graphics card does
 * the work, otherwise the processor, which is slow. Prices, licences and what has to be settled before asking for money:
 * docs/stemrack-web.md.
 */
import { Separator } from '/vendor/unblend/index.js';
import { createStemPlayer, TRACKS } from '/js/stemplayer.js';
import { tempo, key } from '/js/songstats.js';

const MAX_MINUTES = 8;            // six tracks need about 170 MB of memory per minute
const FREE_PER_DAY = 0;           // 0: no limit. Anything else is the number of songs a day (docs/stemrack-web.md)
const RATE = 44100;

const $ = id => document.getElementById(id);
const drop = $('drop'), pick = $('pick'), work = $('work'), bar = $('bar'), step = $('step'), result = $('result'), note = $('note');
let abort = null, urls = [], gpu = null;

const clock = t => `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, '0')}`;
const wait = s => (s < 90 ? `about ${Math.max(5, Math.round(s / 5) * 5)} seconds left` : `about ${Math.round(s / 60)} minutes left`);
const show = (text, share) => { step.textContent = text; bar.style.width = `${(share * 100).toFixed(1)}%`; bar.parentElement.setAttribute('aria-valuenow', Math.round(share * 100)); };
const choose = on => { drop.hidden = $('model').hidden = !on; $('slow').hidden = !on || gpu !== false; };      // the way in, with its notices
const say = text => { note.textContent = text; note.hidden = !text; };

// ---- today's songs, only if there is a limit
const today = () => new Date().toISOString().slice(0, 10);
const used = () => { try { const u = JSON.parse(localStorage.getItem('splits') || '{}'); return u.day === today() ? u.n : 0; } catch { return 0; } };
const count = () => { try { localStorage.setItem('splits', JSON.stringify({ day: today(), n: used() + 1 })); } catch { /* private window */ } };

async function graphics() {
  try { return !!(navigator.gpu && await navigator.gpu.requestAdapter()); } catch { return false; }
}

async function split(file) {
  if (abort) return;
  say('');
  if (FREE_PER_DAY && used() >= FREE_PER_DAY) { say(`${FREE_PER_DAY} songs a day are free here. The Windows program has no limit.`); return; }
  abort = new AbortController();
  const { signal } = abort;
  choose(false); result.hidden = true; work.hidden = false;
  let separator;
  try {
    show('Reading the song', 0);
    let sound;
    try { sound = await new OfflineAudioContext(2, 1, RATE).decodeAudioData(await file.arrayBuffer()); } catch { throw new Error('Your browser cannot read this file. MP3, WAV, FLAC and M4A work best.'); }
    if (sound.duration > MAX_MINUTES * 60) throw new Error(`Songs up to ${MAX_MINUTES} minutes work here, this one has ${clock(sound.duration)}. The Windows program takes longer ones.`);
    if (sound.duration < 5) throw new Error('This file is shorter than five seconds.');
    gpu = await graphics();
    show('Getting the model', 0);
    separator = await Separator.load('htdemucs_6s', {
      backend: gpu ? 'webgpu' : 'wasm', precision: 'fp16', wasmPaths: '/vendor/unblend/ort/', signal,
      numThreads: self.crossOriginIsolated ? Math.min(8, navigator.hardwareConcurrency || 4) : 1,
      onProgress: (phase, got, all, from) => (phase === 'download' ? show(from === 'cache' ? 'Opening the model' : `Getting the model, once: ${Math.round(got / 1e6)} of ${Math.round(all / 1e6)} MB`, 0.12 * got / all) : show('Starting the model', 0.13)),
    });
    const on = separator.backend === 'webgpu' ? 'on your graphics card' : 'on your processor, because this browser cannot use the graphics card';
    const began = performance.now();
    show(`Splitting ${on}`, 0.15);
    const { stems } = await separator.separate(sound, {
      shifts: 0, signal,
      onProgress: p => show(`Splitting ${on}${p.fraction > 0.04 ? `, ${wait((performance.now() - began) / 1000 * (1 - p.fraction) / p.fraction)}` : ''}`, 0.15 + 0.83 * p.fraction),
    });
    show('Finding tempo and key', 0.98);
    await new Promise(r => setTimeout(r, 30));
    count();
    finish(file.name.replace(/\.[^.]+$/, ''), stems, sound);
  } catch (e) {
    choose(true);
    const why = e.message || String(e);
    if (signal.aborted) { /* cancelled */ }
    else if (/failed to fetch|networkerror|load failed|http \d/i.test(why)) say('The model could not be downloaded from Hugging Face. Check your connection, or whether an ad blocker stops huggingface.co, and try again.');
    else say(/^\[|worker|session/i.test(why) ? `It did not work: ${why}. A shorter song or another browser may help.` : why);
  }
  separator?.unload().catch(() => {});
  work.hidden = true;
  abort = null;
}

// ---------------------------------------------------------------- what comes out
function finish(name, stems, sound) {
  const tracks = TRACKS.map(t => stems[t.toLowerCase()]), length = sound.length;
  // the model leaves some of the sound in none of the six. It belongs to "Other", or the song without its singer has holes
  const left = sound.getChannelData(0), right = sound.getChannelData(sound.numberOfChannels > 1 ? 1 : 0), last = tracks[5];
  for (let k = 0; k < length; k++) {
    let l = left[k], r = right[k];
    for (const x of tracks) { l -= x[2 * k]; r -= x[2 * k + 1]; }
    last[2 * k] += l; last[2 * k + 1] += r;
  }
  const mono = i => { const x = tracks[i], y = new Float32Array(length); for (let k = 0; k < length; k++) y[k] = 0.5 * (x[2 * k] + x[2 * k + 1]); return y; };
  const chords = mono(3), piano = mono(4), other = mono(5);
  for (let k = 0; k < length; k++) chords[k] += piano[k] + other[k];
  let bpm = tempo(mono(1), RATE);
  const tone = key(chords, mono(2), RATE);
  $('title').textContent = name;
  const tell = () => { $('bpm').textContent = bpm ? String(Math.round(bpm * 100) / 100) : 'not steady'; };
  tell();
  $('key').textContent = tone || 'unclear';
  $('length').textContent = clock(length / RATE);
  $('twice').hidden = $('half').hidden = !bpm;
  $('twice').onclick = () => { bpm *= 2; tell(); };
  $('half').onclick = () => { bpm /= 2; tell(); };

  // outlines on the same scale for all six, like in the program
  const cells = 480, peaks = {}, high = [];
  tracks.forEach((x, i) => {
    const p = new Array(cells).fill(0);
    for (let c = 0; c < cells; c++) { const a = Math.floor(c * length / cells) * 2, b = Math.floor((c + 1) * length / cells) * 2; for (let k = a; k < b; k += 3) { const v = Math.abs(x[k]); if (v > p[c]) p[c] = v; } }
    peaks[TRACKS[i].toLowerCase()] = p;
    high.push(Math.max(...p));
  });
  const top = Math.max(...high, 1e-6);
  for (const n in peaks) peaks[n] = peaks[n].map(v => Math.round((v / top) ** 0.7 * 99));

  $('player').replaceChildren();
  const player = createStemPlayer($('player'), { seconds: length / RATE, peaks }, async ctx => tracks.map(x => {
    const b = ctx.createBuffer(2, length, RATE), l = b.getChannelData(0), r = b.getChannelData(1);
    for (let k = 0; k < length; k++) { l[k] = x[2 * k]; r[k] = x[2 * k + 1]; }
    return b;
  }));

  // downloads: written when asked for
  for (const u of urls) URL.revokeObjectURL(u);
  urls = [];
  const loud = tracks.reduce((m, x) => { for (let k = 0; k < x.length; k += 7) m = Math.max(m, Math.abs(x[k])); return m; }, 0), gain = loud > 0.99 ? 0.99 / loud : 1;      // the same for all, so that they still add up to the song
  const safe = name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Song';
  const save = (blob, file) => { const u = URL.createObjectURL(blob), a = Object.assign(document.createElement('a'), { href: u, download: file }); urls.push(u); a.click(); };
  const busy = (b, run) => async () => { const label = b.textContent; b.disabled = true; b.textContent = 'Writing'; await new Promise(r => setTimeout(r, 30)); try { run(); } finally { b.disabled = false; b.textContent = label; } };
  const facts = `${name}\r\n\r\nTempo   ${bpm || 'not steady'} BPM\r\nKey     ${tone || 'unclear'}\r\nLength  ${clock(length / RATE)}\r\n\r\nSplit in the browser with Stemrack, https://studioludwig.de/stemrack\r\n`;
  $('all').onclick = busy($('all'), () => save(zip([...tracks.map((x, i) => [`${i + 1} ${TRACKS[i]}.wav`, wav([[x, gain]])]), ['Song info.txt', new TextEncoder().encode(facts)]]), `${safe} (stems).zip`));
  $('mix').onclick = busy($('mix'), () => {
    const g = player.heard(), on = g.map(v => v > 0), what = !on[0] && on.slice(1).every(Boolean) ? 'instrumental' : on[0] && !on.slice(1).some(Boolean) ? 'acapella' : 'mix';
    if (!on.some(Boolean)) { say('Every track is muted.'); return; }
    save(new Blob([wav(tracks.map((x, i) => [x, g[i]]))], { type: 'audio/wav' }), `${safe} (${what}).wav`);
  });
  $('each').replaceChildren(...TRACKS.map((t, i) => { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: t }); b.onclick = busy(b, () => save(new Blob([wav([[tracks[i], gain]])], { type: 'audio/wav' }), `${safe} (${t.toLowerCase()}).wav`)); return b; }));
  $('again').onclick = () => { player.stop(); result.hidden = true; choose(true); $('player').replaceChildren(); };
  result.hidden = false;
  result.scrollIntoView({ block: 'start' });
}

/** 16-bit stereo WAV of [[interleaved samples, volume], …] added together, turned down as a whole if it would be too loud. */
function wav(parts) {
  const on = parts.filter(([, g]) => g > 0), n = on[0][0].length, out = new Uint8Array(44 + 2 * n), v = new DataView(out.buffer), pcm = new Int16Array(out.buffer, 44);
  const at = k => { let s = 0; for (const [x, g] of on) s += x[k] * g; return s; };
  let top = 0;
  if (on.length > 1) for (let k = 0; k < n; k++) top = Math.max(top, Math.abs(at(k)));
  const scale = 32767 * (top > 0.99 ? 0.99 / top : 1);
  const text = (p, t) => { for (let i = 0; i < t.length; i++) out[p + i] = t.charCodeAt(i); };
  text(0, 'RIFF'); v.setUint32(4, 36 + 2 * n, true); text(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); text(36, 'data'); v.setUint32(40, 2 * n, true);
  for (let k = 0; k < n; k++) pcm[k] = Math.max(-32768, Math.min(32767, Math.round(at(k) * scale)));
  return out;
}

const CRC = Uint32Array.from({ length: 256 }, (_, i) => { for (let k = 0; k < 8; k++) i = i & 1 ? 0xedb88320 ^ (i >>> 1) : i >>> 1; return i >>> 0; });
/** A ZIP file without compression: sound hardly gets smaller, and this takes a second instead of a minute. */
function zip(files) {
  const parts = [], list = [], enc = new TextEncoder();
  let offset = 0;
  const d = new Date(), time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const [name, data] of files) {
    let crc = 0xffffffff;
    for (let i = 0; i < data.length; i++) crc = CRC[(crc ^ data[i]) & 255] ^ (crc >>> 8);
    crc = (crc ^ 0xffffffff) >>> 0;
    const n = enc.encode(name), head = new DataView(new ArrayBuffer(30)), entry = new DataView(new ArrayBuffer(46));
    head.setUint32(0, 0x04034b50, true); entry.setUint32(0, 0x02014b50, true); entry.setUint16(4, 20, true);
    for (const [h, o] of [[head, 4], [entry, 6]]) { h.setUint16(o, 20, true); h.setUint16(o + 2, 0x0800, true); h.setUint16(o + 6, time, true); h.setUint16(o + 8, date, true); h.setUint32(o + 10, crc, true); h.setUint32(o + 14, data.length, true); h.setUint32(o + 18, data.length, true); h.setUint16(o + 22, n.length, true); }
    entry.setUint32(42, offset, true);
    parts.push(head, n, data);
    list.push(entry, n);
    offset += 30 + n.length + data.length;
  }
  const size = list.reduce((s, x) => s + x.byteLength, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, offset, true);
  return new Blob([...parts, ...list, end], { type: 'application/zip' });
}

// ---------------------------------------------------------------- choosing a song
pick.addEventListener('change', () => { if (pick.files[0]) split(pick.files[0]); pick.value = ''; });
for (const e of ['dragenter', 'dragover']) addEventListener(e, q => { q.preventDefault(); drop.classList.add('over'); });
for (const e of ['dragleave', 'drop']) addEventListener(e, q => { q.preventDefault(); if (e === 'drop' || !q.relatedTarget) drop.classList.remove('over'); });
addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f && !drop.hidden) split(f); });
$('cancel').addEventListener('click', () => abort?.abort());
addEventListener('beforeunload', e => { if (abort) e.preventDefault(); });
graphics().then(on => { gpu = on; choose(!drop.hidden); });
