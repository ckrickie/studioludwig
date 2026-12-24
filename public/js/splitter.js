/**
 * splitter.js: /stemrack/web, a stem splitter that runs in the visitor's browser, and /stemrack/vocal-remover, the same with two tracks.
 * Nothing is uploaded.
 *
 *   a file, a link to one, or the sound of another tab (tabsound.js) -> samples at 44.1 kHz -> tracks -> player, tempo, key, downloads
 *
 * Everything stays in this device's memory and is gone when the page is closed. Only the tracks can be downloaded, never the song.
 * The tracks are 16-bit samples, both channels in turn; times `unit` they are the sound. One copy serves the player and the downloads, because
 * phones close a page that takes too much memory.
 *
 *   4 tracks   SCNet (public/vendor/scnet), on the processor. Its licence allows ads and paid offers.
 *   2 tracks   the same model: vocals, and the other three as one track
 *   6 tracks   htdemucs_6s (public/vendor/unblend), experimental, on the graphics card if the browser can. The model comes from
 *              Hugging Face. Nobody has allowed anyone to earn money with it, so there are no ads next to it.
 *
 * The first song is free, a second one needs an account (js/account.js). Prices, licences, plans: docs/stemrack-web.md.
 */
import { createStemPlayer, TRACKS, clock } from '/js/stemplayer.js';
import { tempo, key } from '/js/songstats.js';
import { account, signIn, showAccount } from '/js/account.js';
import { showAd } from '/js/ads.js';
import { count as tell } from '/js/count.js';
import { canRecord, recordTab } from '/js/tabsound.js';

const PHONE = navigator.userAgentData?.mobile ?? (/iPhone|iPad|iPod|Android/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));      // an iPad says it is a Mac
const MAX_MINUTES = PHONE ? 6 : 8;        // four tracks need about 65 MB of memory per minute, and the model 600 MB on top
const RECORD = !PHONE && canRecord();      // phones cannot record another tab, even where the browser has the function
const HOME = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;      // opened from the home screen, as an app
const FREE_SONGS = Infinity;      // without an account. Everything is free for now; 1 brings the accounts back (docs/stemrack-web.md)
const RATE = 44100;
const MODEL = '/vendor/scnet/scnet-e71bcdb.onnx';
const NAMES = { 2: ['Vocals', 'Instrumental'], 4: TRACKS.filter(t => t !== 'Guitar' && t !== 'Piano'), 6: TRACKS };
const NUMBER = { 2: 'Both', 4: 'All four', 6: 'All six' };

const $ = id => document.getElementById(id);
const other = $('other'), form = $('link-form'), link = $('link'), tab = $('tab'), rec = $('rec'), drop = $('drop'), pick = $('pick'), work = $('work'), bar = $('bar'), step = $('step'), result = $('result'), note = $('note'), modes = $('mode');
let abort = null, urls = [], gpu = null;
const mode = () => Number(document.body.dataset.tracks || modes.querySelector(':checked').value);

const wait = s => (s < 90 ? `about ${Math.max(5, Math.round(s / 5) * 5)} seconds left` : `about ${Math.round(s / 60)} minutes left`);
const show = (text, share) => { step.textContent = text; bar.style.width = `${(share * 100).toFixed(1)}%`; bar.parentElement.setAttribute('aria-valuenow', Math.round(share * 100)); };
const choose = on => {                                                                                        // the way in, with its notices
  drop.hidden = other.hidden = $('free').hidden = !on;
  modes.hidden = !on || !!document.body.dataset.tracks;
  rec.hidden = true;
  $('model').hidden = !on || mode() !== 6;
  $('slow').hidden = !on || mode() !== 6 || gpu !== false;
  showAd($('ad'), mode() !== 6);
};
const say = text => { note.textContent = text; note.hidden = !text; };
/** While a song is split: keeps a phone's screen on, and remembers it, so that the page knows if the browser had to close it. */
let awake = null;
const stayAwake = async () => { try { awake = await navigator.wakeLock?.request('screen'); } catch { /* it may still go dark */ } };
const working = on => {
  try { if (on) sessionStorage.setItem('stemrack-busy', '1'); else sessionStorage.removeItem('stemrack-busy'); } catch { /* private window */ }
  if (on) stayAwake(); else { awake?.release().catch(() => {}); awake = null; }
};
document.addEventListener('visibilitychange', () => { if (abort && !document.hidden) stayAwake(); });
addEventListener('pagehide', () => working(false));

// ---- songs so far in this browser. The same file again, with more or fewer tracks, is still the same song
const songs = () => { try { const s = JSON.parse(localStorage.getItem('stemrack-songs')); return Array.isArray(s) ? s : []; } catch { return []; } };
const sign = f => `${f.size}-${f.lastModified}`;
const count = mark => { if (FREE_SONGS === Infinity) return; try { localStorage.setItem('stemrack-songs', JSON.stringify([...new Set([...songs(), mark])].slice(-5))); } catch { /* private window */ } };
/** May this song be split? Without an account the first one may. If nobody can sign in right now, every one may. */
async function allowed(mark) {
  const s = songs();
  if (s.length < FREE_SONGS || s.includes(mark)) return true;
  const a = await account();
  if (a.off || a.email) return true;
  const ok = await signIn('Your first song was free. For the next ones, sign in with your email. That is free, too.');
  if (ok && (await account()).off) say('Signing in does not work right now, so this song is free, too.');
  return ok;
}

async function graphics() {
  try { return !!(navigator.gpu && await navigator.gpu.requestAdapter()); } catch { return false; }
}

const threads = () => (self.crossOriginIsolated ? Math.min(PHONE ? 4 : 8, navigator.hardwareConcurrency || 4) : 1);
const left = (began, share) => (share > 0.04 ? `, ${wait((performance.now() - began) / 1000 * (1 - share) / share)}` : '');

/** Four tracks: vocals, drums, bass, and what they leave of the song. */
function four(sound, signal) {
  const l = sound.getChannelData(0).slice(), r = sound.getChannelData(sound.numberOfChannels > 1 ? 1 : 0).slice();
  sound = null;
  return new Promise((done, fail) => {
    const w = new Worker('/vendor/scnet/worker.js', { type: 'module' });
    const end = (f, v) => { w.terminate(); f(v); };
    let began;
    signal.addEventListener('abort', () => end(fail, new Error('cancelled')));
    w.onerror = e => end(fail, new Error(e.message || 'the worker did not start'));
    w.onmessage = ({ data: m }) => {
      if (m.error) end(fail, new Error(m.error));
      else if (m.tracks) end(done, m);
      else if (m.step === 'model') show(`Getting the model: ${Math.round(m.got / 1e6)} of ${Math.round((m.all || 12.9e6) / 1e6)} MB`, 0.08 * m.got / (m.all || 12.9e6));
      else if (m.step === 'start') show('Starting the model', 0.09);
      else { began ??= performance.now(); show(`Splitting on your processor${left(began, m.done / m.all)}`, 0.12 + 0.86 * m.done / m.all); }
    };
    w.postMessage({ left: l, right: r, model: MODEL, wasm: '/vendor/scnet/ort/', threads: threads(), pages: PHONE ? 12288 : 65536 }, [l.buffer, r.buffer]);
  });
}

/** Six tracks, experimental. */
async function six(sound, signal) {
  const { Separator } = await import('/vendor/unblend/index.js');
  gpu = await graphics();
  let separator;
  try {
    separator = await Separator.load('htdemucs_6s', {
      backend: gpu ? 'webgpu' : 'wasm', precision: 'fp16', wasmPaths: '/vendor/unblend/ort/', signal, numThreads: threads(),
      onProgress: (phase, got, all, from) => (phase === 'download' ? show(from === 'cache' ? 'Opening the model' : `Getting the model, once: ${Math.round(got / 1e6)} of ${Math.round(all / 1e6)} MB`, 0.12 * got / all) : show('Starting the model', 0.13)),
    });
    const on = separator.backend === 'webgpu' ? 'on your graphics card' : 'on your processor, because this browser cannot use the graphics card';
    const began = performance.now();
    show(`Splitting ${on}`, 0.15);
    const { stems } = await separator.separate(sound, { shifts: 0, signal, onProgress: p => show(`Splitting ${on}${left(began, p.fraction)}`, 0.15 + 0.83 * p.fraction) });
    const tracks = TRACKS.map(t => stems[t.toLowerCase()]), a = sound.getChannelData(0), b = sound.getChannelData(sound.numberOfChannels > 1 ? 1 : 0), last = tracks[5];
    let peak = 1e-4;
    // the model leaves some of the sound in none of the six. It belongs to "Other", or the song without its singer has holes
    for (let k = 0; k < sound.length; k++) {
      let l = a[k], r = b[k];
      for (const x of tracks) { l -= x[2 * k]; r -= x[2 * k + 1]; }
      last[2 * k] += l; last[2 * k + 1] += r;
      peak = Math.max(peak, Math.abs(a[k]), Math.abs(b[k]));
    }
    const unit = 2 * peak / 32767, room = self.crossOriginIsolated && self.SharedArrayBuffer || ArrayBuffer;               // the same as in the worker for four
    tracks.forEach((x, i) => {
      const y = tracks[i] = new Int16Array(new room(2 * x.length));
      for (let k = 0; k < x.length; k++) y[k] = Math.max(-32768, Math.min(32767, Math.round(x[k] / unit)));
      stems[TRACKS[i].toLowerCase()] = null;
    });
    return { tracks, unit };
  } finally {
    separator?.unload().catch(() => {});
  }
}

const read = async data => { try { return await new OfflineAudioContext(2, 1, RATE).decodeAudioData(data); } catch { throw new Error('Your browser cannot read this file. MP3, WAV, FLAC and M4A work best.'); } };
const splitFile = file => split({ name: file.name.replace(/\.[^.]+$/, ''), mark: sign(file), from: 'file', get: async () => read(await file.arrayBuffer()) });

/** name: for the files. mark: what tells this song from others. get(signal): its samples. from: file, link or tab. */
async function split({ name, mark, from, get }) {
  if (abort) return;
  say('');
  if (!await allowed(mark)) return;
  abort = new AbortController();
  const { signal } = abort, many = mode();
  choose(false); result.hidden = true; work.hidden = false;
  working(true);
  try {
    show('Reading the song', 0);
    let sound = await get(signal);
    if (sound.duration > MAX_MINUTES * 60 + 1) throw new Error(`Songs up to ${MAX_MINUTES} minutes work here, this one has ${clock(sound.duration)}. The Stemrack program takes longer ones.`);
    if (sound.duration < 5) throw new Error('This song is shorter than five seconds.');
    show('Getting the model', 0);
    const job = (many === 6 ? six : four)(sound, signal);
    sound = null;
    const { tracks, unit } = await job;
    show('Finding tempo and key', 0.98);
    await new Promise(r => setTimeout(r, 30));
    count(mark);
    finish(name, tracks, unit, NAMES[many]);
    tell(`split-${many}`); tell(`from-${from}`);
  } catch (e) {
    choose(true);
    if (!signal.aborted) tell('split-error');
    const why = e.message || String(e);
    if (signal.aborted) { /* cancelled */ }
    else if (/failed to fetch|networkerror|load failed|http \d/i.test(why)) say(many !== 6 ? 'The model could not be downloaded. Check your connection and try again.' : 'The model could not be downloaded from Hugging Face. Check your connection, or whether an ad blocker stops huggingface.co, and try again. Four tracks work without Hugging Face.');
    else say(/^\[|worker|session/i.test(why) ? `It did not work: ${why}. A shorter song or another browser may help.` : why);
  }
  working(false);
  work.hidden = true;
  abort = null;
}

// ---------------------------------------------------------------- what comes out
/** Tempo and key, from the four or six tracks: vocals, drums, bass, and everything with chords. */
function info(tracks, unit) {
  const length = tracks[0].length / 2, half = unit / 2, mono = (i, y = new Float32Array(length)) => { const x = tracks[i]; for (let k = 0; k < length; k++) y[k] += half * (x[2 * k] + x[2 * k + 1]); return y; };
  const chords = mono(3);
  for (let i = 4; i < tracks.length; i++) mono(i, chords);
  return { bpm: tempo(mono(1), RATE), tone: key(chords, mono(2), RATE) };
}

function finish(name, tracks, unit, names) {
  const length = tracks[0].length / 2;
  let { bpm, tone } = info(tracks, unit);                                                // before the tracks are joined: they need the drums and the bass on their own
  if (names.length === 2) {
    const [voice, drums, bass, other] = tracks;
    for (let k = 0; k < drums.length; k++) drums[k] = Math.max(-32768, Math.min(32767, drums[k] + bass[k] + other[k]));
    tracks = [voice, drums];
  }
  $('title').textContent = name;
  const write = () => { $('bpm').textContent = bpm ? String(Math.round(bpm * 100) / 100) : 'not steady'; };
  write();
  $('key').textContent = tone || 'unclear';
  $('length').textContent = clock(length / RATE);
  $('twice').hidden = $('half').hidden = !bpm;
  $('twice').onclick = () => { bpm *= 2; write(); };
  $('half').onclick = () => { bpm /= 2; write(); };

  // outlines on the same scale for all tracks, like in the program
  const cells = 480, peaks = {}, high = [];
  tracks.forEach((x, i) => {
    const p = new Array(cells).fill(0);
    for (let c = 0; c < cells; c++) { const a = Math.floor(c * length / cells) * 2, b = Math.floor((c + 1) * length / cells) * 2; for (let k = a; k < b; k += 3) { const v = Math.abs(x[k]); if (v > p[c]) p[c] = v; } }
    peaks[names[i].toLowerCase()] = p;
    high.push(Math.max(...p));
  });
  const top = Math.max(...high, 1);
  for (const n in peaks) peaks[n] = peaks[n].map(v => Math.round((v / top) ** 0.7 * 99));

  $('player').replaceChildren();
  const player = createStemPlayer($('player'), { seconds: length / RATE, peaks, tracks: names, samples: tracks, unit, rate: RATE });

  // downloads: written when asked for
  for (const u of urls) URL.revokeObjectURL(u);
  urls = [];
  const loud = unit * tracks.reduce((m, x) => { for (let k = 0; k < x.length; k++) { const v = Math.abs(x[k]); if (v > m) m = v; } return m; }, 0), gain = unit * (loud > 0.99 ? 0.99 / loud : 1);      // the same for all, so that they still add up to the song
  const safe = name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Song';
  let saved = false;
  const save = async (blob, file) => {
    if (!saved) tell('download');
    saved = true;
    if (HOME && navigator.standalone && navigator.canShare) {                       // an app on an iPhone's home screen has no downloads, but it can pass files on: "Save to Files"
      const f = new File([blob], file, { type: blob.type });
      if (navigator.canShare({ files: [f] })) try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const u = URL.createObjectURL(blob);
    urls.push(u);
    Object.assign(document.createElement('a'), { href: u, download: file }).click();
  };
  const busy = (b, run) => async () => { const label = b.textContent; b.disabled = true; b.textContent = 'Writing'; await new Promise(r => setTimeout(r, 30)); try { await run(); } finally { b.disabled = false; b.textContent = label; } };
  const sheet = `${name}\r\n\r\nTempo   ${bpm || 'not steady'} BPM\r\nKey     ${tone || 'unclear'}\r\nLength  ${clock(length / RATE)}\r\n\r\nSplit in the browser with Stemrack, https://studioludwig.de/stemrack\r\n`;
  $('all').onclick = busy($('all'), () => save(zip([...tracks.map((x, i) => [`${i + 1} ${names[i]}.wav`, () => wav([[x, gain]])]), ['Song info.txt', () => new TextEncoder().encode(sheet)]]), `${safe} (stems).zip`));
  $('mix').onclick = busy($('mix'), () => {
    const g = player.heard(), on = g.map(v => v > 0), what = !on[0] && on.slice(1).every(Boolean) ? 'instrumental' : on[0] && !on.slice(1).some(Boolean) ? 'acapella' : 'mix';
    if (!on.some(Boolean)) { say('Every track is muted.'); return undefined; }
    return save(new Blob([wav(tracks.map((x, i) => [x, g[i] * unit]))], { type: 'audio/wav' }), `${safe} (${what}).wav`);
  });
  $('all').textContent = `${NUMBER[names.length]} tracks, ZIP`;
  $('each').replaceChildren(...names.map((t, i) => { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: t }); b.onclick = busy(b, () => save(new Blob([wav([[tracks[i], gain]])], { type: 'audio/wav' }), `${safe} (${t.toLowerCase()}).wav`)); return b; }));
  $('again').onclick = () => { player.close(); result.hidden = true; choose(true); drop.scrollIntoView({ block: 'center' }); $('player').replaceChildren(); for (const b of ['all', 'mix']) $(b).onclick = null; $('each').replaceChildren(); };      // nothing holds the tracks any more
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
/** A ZIP file without compression: sound hardly gets smaller, and this takes a second instead of a minute. files: [[name, () => bytes], …] */
function zip(files) {
  const parts = [], list = [], enc = new TextEncoder();
  let offset = 0;
  const d = new Date(), time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const [name, make] of files) {
    const data = make();
    let crc = 0xffffffff;
    for (let i = 0; i < data.length; i++) crc = CRC[(crc ^ data[i]) & 255] ^ (crc >>> 8);
    crc = (crc ^ 0xffffffff) >>> 0;
    const n = enc.encode(name), head = new DataView(new ArrayBuffer(30)), entry = new DataView(new ArrayBuffer(46));
    head.setUint32(0, 0x04034b50, true); entry.setUint32(0, 0x02014b50, true); entry.setUint16(4, 20, true);
    for (const [h, o] of [[head, 4], [entry, 6]]) { h.setUint16(o, 20, true); h.setUint16(o + 2, 0x0800, true); h.setUint16(o + 6, time, true); h.setUint16(o + 8, date, true); h.setUint32(o + 10, crc, true); h.setUint32(o + 14, data.length, true); h.setUint32(o + 18, data.length, true); h.setUint16(o + 22, n.length, true); }
    entry.setUint32(42, offset, true);
    parts.push(head, n, new Blob([data]));                                          // out of the page's memory before the next one is written
    list.push(entry, n);
    offset += 30 + n.length + data.length;
  }
  const size = list.reduce((s, x) => s + x.byteLength, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, offset, true);
  return new Blob([...parts, ...list, end], { type: 'application/zip' });
}

// ---------------------------------------------------------------- choosing a song
pick.addEventListener('change', () => { if (pick.files[0]) splitFile(pick.files[0]); pick.value = ''; });
for (const e of ['dragenter', 'dragover']) addEventListener(e, q => { q.preventDefault(); drop.classList.add('over'); });
for (const e of ['dragleave', 'drop']) addEventListener(e, q => { q.preventDefault(); if (e === 'drop' || !q.relatedTarget) drop.classList.remove('over'); });
addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f && !drop.hidden) splitFile(f); });
$('cancel').addEventListener('click', () => abort?.abort());

// ---------------------------------------------------------------- a link, or another tab
const SOUND = /\.(mp3|wav|flac|m4a|aac|ogg|oga|opus)$/i, MAX_FILE = 200e6;

/** The song behind a link that leads straight to a sound file, if that website lets other pages read it. */
async function fetchSong(url, signal) {
  if (url.hostname === 'www.dropbox.com') url.hostname = 'dl.dropboxusercontent.com';                          // the file itself instead of the page around it
  show('Getting the song from the link', 0);
  const r = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!r.ok || Number(r.headers.get('content-length')) > MAX_FILE) throw new Error('no');
  return r.arrayBuffer();
}
/** Everything else plays in a tab of its own, and that is recorded. */
function askForTab(url) {
  if (PHONE) { say('On a phone, only links to sound files work. For this one, use Chrome or Edge on a computer.'); return; }
  say('');
  choose(false);
  rec.hidden = false; rec.classList.remove('on');
  $('rec-open').hidden = !url;
  if (url) $('rec-link').href = url;
  $('rec-can').hidden = !RECORD; $('rec-cannot').hidden = RECORD;
  (url ? $('rec-link') : $('rec-start')).focus({ preventScroll: true });
}
form.addEventListener('submit', async e => {
  e.preventDefault();
  let url;
  try { url = new URL(/^[a-z]+:\/\//i.test(link.value.trim()) ? link.value.trim() : `https://${link.value.trim()}`); } catch { /* not a link */ }
  if (!url || !/^https?:$/.test(url.protocol) || !url.hostname.includes('.')) { say('That does not look like a link.'); return; }
  url.protocol = 'https:';
  if (!SOUND.test(url.pathname)) { askForTab(url.href); return; }
  let closed = false;
  await split({ name: decodeURIComponent(url.pathname.split('/').pop()).replace(SOUND, ''), mark: url.href, from: 'link', get: async signal => {
    let data;
    try { data = await fetchSong(new URL(url), signal); } catch { closed = !signal.aborted; throw new Error('That website does not let other pages read the file. Download it and choose it here.'); }
    return read(data);
  } });
  if (closed) link.focus();
});
tab.addEventListener('click', () => askForTab(''));
$('rec-back').addEventListener('click', () => choose(true));

let running = null;
$('rec-start').addEventListener('click', async () => {
  say('');
  try {
    running = await recordTab({ rate: RATE, max: MAX_MINUTES * 60, on: (s, level) => {
      $('rec-time').textContent = s ? clock(Math.floor(s)) : 'Waiting for the music. Press play in the other tab.';
      $('rec-level').style.width = `${Math.min(100, Math.sqrt(level) * 100).toFixed(0)}%`;
    } });
    if (!running) return;
    rec.classList.add('on');
    $('rec-time').textContent = 'Waiting for the music. Press play in the other tab.';
    const sound = await running.sound;
    if (!sound) { choose(true); return; }
    const now = new Date(), two = n => String(n).padStart(2, '0');
    split({ name: $('rec-name').value.trim() || `Recording ${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())} ${two(now.getHours())}.${two(now.getMinutes())}`, mark: `tab-${+now}`, from: 'tab', get: async () => sound });
  } catch (e) { say(e.message); }
  finally { running = null; rec.classList.remove('on'); }
});
$('rec-stop').addEventListener('click', () => running?.stop());
$('rec-cancel').addEventListener('click', () => running?.cancel());
addEventListener('beforeunload', e => { if (abort || running) e.preventDefault(); });
modes.addEventListener('change', () => choose(true));

// ---------------------------------------------------------------- phones, and the page as an app
if (PHONE) {
  $('limit').textContent = MAX_MINUTES;
  tab.parentElement.hidden = !RECORD;
  const six = modes.querySelector('[value="6"]');
  if (six) { six.disabled = true; six.closest('label').querySelector('span').textContent = 'Only on a computer: a phone has too little memory for it.'; }
}
/** The files of the app, for days without internet. Only for those who have it as an app: nobody else gets anything stored. */
async function keep() {
  try {
    for (const scope of ['/vendor/scnet/', '/stemrack/']) await navigator.serviceWorker.register('/stemrack/sw.js', { scope });      // the workers that split, and the pages
    const own = performance.getEntriesByType('resource').map(e => new URL(e.name)).filter(u => u.origin === location.origin && !/^\/(api|vendor)\//.test(u.pathname)).map(u => u.pathname);
    (await navigator.serviceWorker.ready).active.postMessage({ keep: [...new Set(['/stemrack/web', '/stemrack/vocal-remover', '/js/mixer.js', '/vendor/scnet/worker.js', '/vendor/scnet/ort/ort-wasm-simd-threaded.mjs', '/vendor/scnet/ort/ort-wasm-simd-threaded.wasm', MODEL, ...own])] });
  } catch { /* it still works with internet */ }
}
let ask = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; $('app').hidden = $('install').hidden = false; $('app-how').textContent = 'Its own icon, and it works without internet, too.'; });
$('install').addEventListener('click', async () => { if (!ask) return; ask.prompt(); if ((await ask.userChoice).outcome === 'accepted') $('app').hidden = true; });
addEventListener('appinstalled', () => { $('app').hidden = true; tell('install'); keep(); });
if (HOME) keep();
else if (PHONE && 'standalone' in navigator) { $('app').hidden = false; $('app-how').textContent = 'Keep it as an app: tap Share, then “Add to Home Screen”. It works without internet, too.'; }
window.launchQueue?.setConsumer(async start => { const f = start.files?.[0]; if (f) splitFile(await f.getFile()); });         // "Open with" on a computer

choose(true);
try { if (sessionStorage.getItem('stemrack-busy')) { say(PHONE ? 'The last song was too much for the memory of this phone, and the browser closed the page. Close other apps and tabs, take a shorter song, or use a computer.' : 'The browser ran out of memory with the last song and closed the page. Close other tabs or take a shorter song.'); tell('split-memory'); working(false); } } catch { /* private window */ }
graphics().then(on => { gpu = on; if (!drop.hidden) choose(true); });
if (FREE_SONGS < Infinity) showAccount($('who'));
if (FREE_SONGS < Infinity) account().then(a => { if (a.off) $('free').textContent = 'Free, without an account.'; });
