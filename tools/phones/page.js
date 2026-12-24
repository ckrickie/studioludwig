// Runs inside the splitter's page on a phone: splits a song by itself, checks that the tracks add up to it, and reports. See server.mjs.
const began = performance.now(), $ = id => document.getElementById(id), wait = ms => new Promise(r => setTimeout(r, ms));
const say = (step, more = {}) => fetch('/__phone/report', { method: 'POST', body: JSON.stringify({ step, s: Math.round((performance.now() - began) / 100) / 10, ...more }) }).catch(() => {});
addEventListener('error', e => say('error', { text: String(e.message) }));
addEventListener('unhandledrejection', e => say('error', { text: String(e.reason) }));

/** A song of this many seconds, made by repeating the test song. As a WAV file, unless it is the test song itself. */
async function song(seconds) {
  const mp3 = await (await fetch('/__phone/song.mp3')).arrayBuffer();
  if (!seconds) return new File([mp3], 'song.mp3', { type: 'audio/mpeg' });
  const s = await new OfflineAudioContext(2, 1, 44100).decodeAudioData(mp3), n = Math.round(seconds * 44100), pcm = new Int16Array(22 + 2 * n), v = new DataView(pcm.buffer), l = s.getChannelData(0), r = s.getChannelData(1);
  [0x46464952, 36 + 4 * n, 0x45564157, 0x20746d66, 16, 0x20001, 44100, 176400, 0x100004, 0x61746164, 4 * n].forEach((x, i) => v.setUint32(4 * i, x, true));
  for (let i = 0; i < n; i++) { const k = i % s.length; pcm[22 + 2 * i] = l[k] * 32767; pcm[23 + 2 * i] = r[k] * 32767; }
  return new File([pcm], 'long.wav', { type: 'audio/wav' });
}

/** The tracks inside the ZIP file that "download everything" makes, added up, against the song. */
async function check(zip, file) {
  const b = await zip.arrayBuffer(), v = new DataView(b), sum = [], names = [];
  let at = 0, tracks = 0;
  while (v.getUint32(at, true) === 0x04034b50) {
    const size = v.getUint32(at + 18, true), name = new TextDecoder().decode(new Uint8Array(b, at + 30, v.getUint16(at + 26, true))), from = at + 30 + v.getUint16(at + 26, true);
    if (name.endsWith('.wav')) {
      const x = new Int16Array(b.slice(from + 44, from + size));
      let p = 0;
      for (let i = 0; i < x.length; i++) { p += x[i] * x[i]; if (!tracks) sum[i] = x[i]; else sum[i] += x[i]; }
      names.push(`${name} ${Math.round(10 * Math.log10(p / x.length / 32767 ** 2 + 1e-9))} dB`);
      tracks++;
    }
    at = from + size;
  }
  const s = await new OfflineAudioContext(2, 1, 44100).decodeAudioData(await file.arrayBuffer()), l = s.getChannelData(0), r = s.getChannelData(s.numberOfChannels > 1 ? 1 : 0);
  let gr = 0, rr = 0, d = 0;
  for (let i = 0; i < l.length; i++) { gr += sum[2 * i] * l[i] + sum[2 * i + 1] * r[i]; rr += l[i] ** 2 + r[i] ** 2; }
  const g = gr / rr;
  for (let i = 0; i < l.length; i++) d += (sum[2 * i] - g * l[i]) ** 2 + (sum[2 * i + 1] - g * r[i]) ** 2;
  return { names, difference: Math.round(10 * Math.log10(d / (g * g * rr))) };
}

async function run(seconds) {
  const file = await song(seconds), data = new DataTransfer(), t = performance.now();
  data.items.add(file);
  $('pick').files = data.files;
  $('pick').dispatchEvent(new Event('change'));
  let last = '', told = performance.now();
  for (;;) {
    await wait(250);
    const text = $('step').textContent.replace(/[\d,].*/, '');
    if (!$('work').hidden && (text !== last || performance.now() - told > 30000)) say('at', { text: $('step').textContent, bar: $('bar').style.width, seen: document.visibilityState }), last = text, told = performance.now();
    if (!$('result').hidden) break;
    if (!$('note').hidden && $('note').textContent) { await say('failed', { text: $('note').textContent, long: seconds }); return false; }
  }
  const took = Math.round((performance.now() - t) / 1000), make = URL.createObjectURL;
  const zip = await new Promise(done => { URL.createObjectURL = b => { done(b); return make.call(URL, b); }; HTMLAnchorElement.prototype.click = () => {}; $('all').click(); });
  URL.createObjectURL = make;
  await say('split', { long: $('length').textContent, took, bpm: $('bpm').textContent, key: $('key').textContent, zip: zip.size, ...(seconds ? {} : await check(zip, file)) });
  $('again').click();
  return true;
}

const q = new URLSearchParams(location.search);
await wait(1500);
await say('open', { page: location.pathname, isolated: crossOriginIsolated, shared: typeof SharedArrayBuffer, threads: navigator.hardwareConcurrency, minutes: $('limit').textContent, six: document.querySelector('[value="6"]')?.disabled, tab: !$('tab').parentElement.hidden, app: $('app').hidden ? '' : $('app').innerText, busy: $('note').textContent, wake: 'wakeLock' in navigator, share: 'canShare' in navigator, wide: document.documentElement.scrollWidth > innerWidth, agent: navigator.userAgent });
if (q.get('phone') !== 'look') { let ok = await run(0); if (ok && Number(q.get('phone'))) ok = await run(Number(q.get('phone'))); await say('end', { ok }); }
