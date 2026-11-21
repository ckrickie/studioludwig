/**
 * perf.js: how much this device and connection can take, and switching effects off when they can't.
 *
 * Levels: 2 full, 1 lite (no screen video, no mouse light), 0 min (also a still sea, no twinkling,
 * no screen flicker). html gets .perf-lite / .perf-min; JS modules ask videoAllowed() / perfLevel()
 * and listen with onPerfChange().
 *
 * Where the level comes from:
 * - the loading screen: once everything is in, it measures frame times while its last spin plays
 *   (measureFrames), and reads the connection from what it just downloaded (networkSlow);
 * - a watchdog while browsing: if frames keep coming late, it steps down one level (never up);
 * - a returning visitor without the loading screen starts from the last result (kept a week);
 * - ?perf=full|lite|min in the address forces a level for the session (for testing).
 */

const KEY = 'sl-perf', FORCE = 'sl-perf-force';
const NAMES = ['min', 'lite', 'full'];
const listeners = new Set();
let level = 2, slowNet = false, forced = false;

try {
  const q = new URLSearchParams(location.search).get('perf');
  if (q && NAMES.includes(q)) sessionStorage.setItem(FORCE, q);
  if (q === 'auto') sessionStorage.removeItem(FORCE);
  const f = sessionStorage.getItem(FORCE);
  if (f && NAMES.includes(f)) { level = NAMES.indexOf(f); forced = true; }
  else {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && Date.now() - saved.at < 7 * 864e5 && [0, 1, 2].includes(saved.level)) { level = saved.level; slowNet = !!saved.slowNet; }
  }
} catch (e) { /* storage blocked: full */ }
apply();

function apply() {
  const root = document.documentElement;
  root.classList.toggle('perf-lite', level < 2);
  root.classList.toggle('perf-min', level < 1);
}
function save() {
  if (forced) return;
  try { localStorage.setItem(KEY, JSON.stringify({ level, slowNet, at: Date.now() })); } catch (e) { /* ignore */ }
}
function set(next, why) {
  if (forced || next === level) return;
  level = next;
  apply(); save();
  console.info(`[studioludwig] effects: ${NAMES[level]} (${why})`);
  listeners.forEach(cb => cb(level));
}

export const perfLevel = () => level;
export const videoAllowed = () => level >= 2 && !slowNet;
export function onPerfChange(cb) { listeners.add(cb); return () => listeners.delete(cb); }

/* Frame times over a short window: resolves with { median, long } (long = share of frames over 34 ms). */
export function measureFrames(ms = 600) {
  return new Promise(resolve => {
    const d = [];
    let prev = 0;
    const t0 = performance.now();
    const step = now => {
      if (prev) d.push(now - prev);
      prev = now;
      if (now - t0 < ms || d.length < 12) return requestAnimationFrame(step);
      d.sort((a, b) => a - b);
      resolve({ median: d[d.length >> 1], long: d.filter(x => x > 34).length / d.length, n: d.length });
    };
    requestAnimationFrame(step);
  });
}

/* Connection: the browser's own hints where it has them, else the speed of what actually downloaded. */
export function networkSlow() {
  const c = navigator.connection || {};
  if (c.saveData) return true;
  if (/(^|-)2g|3g/.test(c.effectiveType || '')) return true;
  if (typeof c.downlink === 'number' && c.downlink > 0 && c.downlink < 1.5) return true;
  let bytes = 0, ms = 0;
  for (const e of performance.getEntriesByType('resource')) {
    if (!e.transferSize || e.transferSize < 8000 || !e.responseEnd || !e.responseStart) continue;   // cached or tiny: says nothing
    bytes += e.transferSize; ms += Math.max(1, e.responseEnd - e.responseStart);
  }
  if (bytes < 60000) return false;                         // too little came over the wire to judge
  return (bytes * 8) / (ms / 1000) / 1e6 < 1.5;          // under 1.5 Mbit/s while downloading
}

/* Called by the loading screen with its measurements. */
export function decide(frames) {
  if (forced) return level;
  slowNet = networkSlow();
  const mem = navigator.deviceMemory, cores = navigator.hardwareConcurrency;
  let next = 2;
  if (frames.median > 34 || frames.long > 0.5) next = 0;
  else if (frames.median > 21 || frames.long > 0.2) next = 1;
  if ((mem && mem <= 2) || (cores && cores <= 2)) next = Math.min(next, 1);
  level = next;
  apply(); save();
  console.info(`[studioludwig] effects: ${NAMES[level]} (frames ${frames.median.toFixed(1)} ms median, ${Math.round(frames.long * 100)} % late${slowNet ? ', slow connection: no video' : ''})`);
  listeners.forEach(cb => cb(level));
  return level;
}

/* While browsing: two 3-second windows in a row with mostly late frames step down one level. */
export function startWatchdog(isBusy = () => false) {
  if (forced) return;
  let d = [], prev = 0, t0 = performance.now(), bad = 0;
  const step = now => {
    if (level === 0) return;                                 // nothing left to switch off
    requestAnimationFrame(step);
    if (document.hidden || isBusy()) { prev = 0; return; }
    if (prev) d.push(now - prev);
    prev = now;
    if (now - t0 < 3000) return;
    t0 = now;
    if (d.length >= 20) {
      d.sort((a, b) => a - b);
      const median = d[d.length >> 1], long = d.filter(x => x > 34).length / d.length;
      bad = median > 28 || long > 0.4 ? bad + 1 : 0;
      if (bad >= 2) { bad = 0; set(level - 1, `lag while browsing: ${median.toFixed(0)} ms median`); }
    }
    d = [];
  };
  requestAnimationFrame(step);
}
