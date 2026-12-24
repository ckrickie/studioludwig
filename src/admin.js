/**
 * Admin panel back end: see how many people visit the site, and swap the video on the screen wall without touching code.
 *
 * Needs (Cloudflare dashboard -> Worker "studioludwig" -> Settings):
 *   ADMIN_PASSWORD  (secret)   at least 16 characters; changing it signs every session out
 *   MEDIA           (R2 binding, see wrangler.jsonc) bucket that holds the video and its settings
 * Without either one the admin routes answer 503 and the public site simply shows no video.
 *
 * Security model, in short:
 * - Admin routes answer only on the real domain (never on preview hosts) and never set CORS headers.
 * - Sign-in compares the password in constant time; failed attempts lock the address (5 tries,
 *   then 15 minutes, doubling) and the whole sign-in (200 failures an hour, then 1 hour).
 * - A session is a signed, HttpOnly, Secure, SameSite=Strict cookie (__Host- prefix) that lasts 4 hours,
 *   signed with a random key from storage. Signing out (or changing the password) ends every session.
 * - Every change needs the session, an Origin of exactly this site, and the X-SL-Admin header
 *   (which a cross-site form or image tag cannot send).
 * - Uploads are checked by their first bytes (MP4 or WebM), size-limited, stored under a random
 *   name the server picks. Nothing the browser sends is used as a file name or path.
 * - The credit line is plain text: control and direction-override characters are removed and the
 *   site only ever inserts it with textContent.
 */

import { readStats, skipCookie } from './stats.js';

const ORIGIN = 'https://studioludwig.de';
const COOKIE = '__Host-sl_admin';
const SESSION_S = 4 * 3600;
const MAX_VIDEO = 95 * 1024 * 1024;          // Workers accept request bodies up to 100 MB
const MIN_VIDEO = 1024;
const CONFIG_KEY = '_admin/config.json';
const STATE_KEY = '_admin/state.json';
const FAIL_PREFIX = '_admin/fail/';
const IP_TRIES = 5, IP_LOCK_S = 15 * 60, IP_LOCK_MAX_S = 24 * 3600;
const GLOBAL_TRIES = 200, GLOBAL_WINDOW_S = 3600;
const MEDIA_PATH = /^\/media\/(screen\/[a-f0-9]{32}\.(?:mp4|webm))$/;

const enc = new TextEncoder();

/* ---------- small helpers ---------- */

function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
      ...extra
    }
  });
}
const fail = (status, error) => json({ error }, status);

function b64url(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unb64url(str) {
  if (!/^[A-Za-z0-9_-]*$/.test(str)) return null;
  const s = atob(str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4));
  return Uint8Array.from(s, c => c.charCodeAt(0));
}
const hex = bytes => [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
const randomHex = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha256 = async text => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(text)));
const now = () => Math.floor(Date.now() / 1000);

function passwordOk(env) {
  return typeof env.ADMIN_PASSWORD === 'string' && env.ADMIN_PASSWORD.length >= 16;
}

async function readJson(request, limit = 4096) {
  if (!(request.headers.get('content-type') || '').startsWith('application/json')) return null;
  const len = Number(request.headers.get('content-length') || 0);
  if (len > limit) return null;
  const text = await request.text();
  if (text.length > limit) return null;
  try {
    const v = JSON.parse(text);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch { return null; }
}

async function getJson(env, key, fallback) {
  const obj = await env.MEDIA.get(key);
  if (!obj) return fallback;
  try { return await obj.json(); } catch { return fallback; }
}
const putJson = (env, key, value) =>
  env.MEDIA.put(key, JSON.stringify(value), { httpMetadata: { contentType: 'application/json' } });

/* Characters removed from the credit: control characters, soft hyphen, zero-width and
   direction-override characters (the ones used to make text read differently than it is). */
const STRIP = new RegExp('[' + [
  [0x00, 0x1f], [0x7f, 0x9f], [0xad, 0xad], [0x61c, 0x61c], [0x180e, 0x180e], [0x200b, 0x200f],
  [0x2028, 0x202e], [0x2060, 0x206f], [0xfeff, 0xfeff], [0xfff9, 0xfffb]
].map(([a, b]) => u(a) + (b > a ? '-' + u(b) : '')).join('') + ']', 'gu');
function u(n) { return String.fromCharCode(92) + 'u' + n.toString(16).padStart(4, '0'); }

/* Plain text only: drop control characters, zero-width and bidi-override characters (used for spoofing). */
function cleanText(v, max) {
  if (typeof v !== 'string') return '';
  return v.normalize('NFC')
    .replace(STRIP, '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

/* ---------- sessions ---------- */
/* The signing key is 32 random bytes kept in storage (not derived from the password), so a stolen
   cookie gives nothing to guess the password with. Signing out replaces the key, which ends every
   session. A fingerprint of the current password, keyed with that random key, ends them too when
   the password is changed in the dashboard. */

async function authState(env) {
  let state = await getJson(env, STATE_KEY, null);
  if (!state || typeof state.key !== 'string' || !/^[a-f0-9]{64}$/.test(state.key)) {
    state = { key: randomHex(32) };
    await putJson(env, STATE_KEY, state);
  }
  return state;
}
async function rotateKey(env) { await putJson(env, STATE_KEY, { key: randomHex(32) }); }

async function hmac(state, data) {
  const key = await crypto.subtle.importKey('raw', Uint8Array.from(state.key.match(/../g), h => parseInt(h, 16)),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, typeof data === 'string' ? enc.encode(data) : data));
}
const fingerprint = async (state, env) => hex(await hmac(state, 'pw\u0000' + env.ADMIN_PASSWORD)).slice(0, 32);

async function makeToken(env) {
  const state = await authState(env);
  const payload = enc.encode(JSON.stringify({ v: 2, exp: now() + SESSION_S, pw: await fingerprint(state, env), n: randomHex(16) }));
  return b64url(payload) + '.' + b64url(await hmac(state, payload));
}

function readCookie(request) {
  const header = request.headers.get('cookie') || '';
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === COOKIE) return part.slice(i + 1).trim();
  }
  return null;
}

async function session(request, env) {
  const token = readCookie(request);
  if (!token || token.length > 512) return false;
  const [p, s, extra] = token.split('.');
  if (extra !== undefined) return false;
  const payload = p && unb64url(p), sig = s && unb64url(s);
  if (!payload || !sig || sig.length !== 32) return false;
  const state = await authState(env);
  if (!crypto.subtle.timingSafeEqual(sig, await hmac(state, payload))) return false;
  let data;
  try { data = JSON.parse(new TextDecoder().decode(payload)); } catch { return false; }
  if (!data || data.v !== 2 || typeof data.exp !== 'number' || data.exp < now()) return false;
  return data.pw === await fingerprint(state, env);
}

const cookieHeader = (value, maxAge) =>
  `${COOKIE}=${value}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${maxAge}`;

/* ---------- sign-in throttling ---------- */

async function ipKey(request, env) {
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  return FAIL_PREFIX + hex(await sha256('ip\u0000' + ip + '\u0000' + env.ADMIN_PASSWORD)).slice(0, 40);
}

async function lockedFor(request, env) {
  const t = now();
  const [ip, all] = await Promise.all([
    getJson(env, await ipKey(request, env), null),
    getJson(env, FAIL_PREFIX + 'all', null)
  ]);
  const ipWait = ip && ip.until > t ? ip.until - t : 0;
  const allWait = all && all.until > t ? all.until - t : 0;
  return Math.max(ipWait, allWait);
}

async function noteFailure(request, env) {
  const t = now();
  const key = await ipKey(request, env);
  const ip = await getJson(env, key, { n: 0, strikes: 0, until: 0 });
  ip.n += 1;
  if (ip.n >= IP_TRIES) {
    ip.strikes += 1;
    ip.until = t + Math.min(IP_LOCK_S * 2 ** (ip.strikes - 1), IP_LOCK_MAX_S);
    ip.n = 0;
  }
  const all = await getJson(env, FAIL_PREFIX + 'all', { n: 0, since: t, until: 0 });
  if (t - all.since > GLOBAL_WINDOW_S) { all.n = 0; all.since = t; }
  all.n += 1;
  if (all.n >= GLOBAL_TRIES) { all.until = t + GLOBAL_WINDOW_S; all.n = 0; all.since = t; }
  await Promise.all([putJson(env, key, ip), putJson(env, FAIL_PREFIX + 'all', all)]);
}

async function passwordMatches(env, given) {
  // Hash both sides first so the comparison takes the same time whatever the length.
  const [a, b] = await Promise.all([sha256('pw\u0000' + given), sha256('pw\u0000' + env.ADMIN_PASSWORD)]);
  return crypto.subtle.timingSafeEqual(a, b);
}

/* ---------- uploads ---------- */

function detectVideo(head) {
  if (head.length >= 12 && head[4] === 0x66 && head[5] === 0x74 && head[6] === 0x79 && head[7] === 0x70) return 'video/mp4';   // ....ftyp
  if (head.length >= 4 && head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) return 'video/webm';   // EBML
  return null;
}

async function storeUpload(request, env, kind) {
  const declared = (request.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (declared !== 'video/mp4' && declared !== 'video/webm') return fail(415, 'Only MP4 or WebM videos can be used.');
  const len = Number(request.headers.get('content-length'));
  if (!Number.isInteger(len) || len < MIN_VIDEO) return fail(411, 'The upload size is missing or too small.');
  if (len > MAX_VIDEO) return fail(413, 'The video is larger than 95 MB. Please compress it first.');
  if (!request.body) return fail(400, 'No file was sent.');

  const reader = request.body.getReader();
  let head = new Uint8Array(0);
  while (head.length < 16) {
    const { done, value } = await reader.read();
    if (done) break;
    const next = new Uint8Array(head.length + value.length);
    next.set(head); next.set(value, head.length);
    head = next;
  }
  const type = detectVideo(head);
  if (!type || type !== declared) {
    reader.cancel().catch(() => {});
    return fail(415, 'This file is not a real MP4 or WebM video.');
  }

  const key = `screen/${randomHex(16)}.${type === 'video/mp4' ? 'mp4' : 'webm'}`;
  const stream = new FixedLengthStream(len);          // the upload must be exactly the declared size
  const writer = stream.writable.getWriter();
  const pump = (async () => {
    await writer.write(head);
    writer.releaseLock();
    reader.releaseLock();
    await request.body.pipeTo(stream.writable);       // the rest streams natively, no JS per chunk
  })();
  try {
    await Promise.all([
      pump,
      env.MEDIA.put(key, stream.readable, {
        httpMetadata: { contentType: type, cacheControl: 'public, max-age=31536000, immutable' }
      })
    ]);
  } catch {
    await env.MEDIA.delete(key).catch(() => {});
    return fail(400, 'The upload broke off. Please try again.');
  }

  const config = await loadConfig(env);
  const entry = { key, type, size: len, uploaded: new Date().toISOString() };
  const gone = [];
  if (kind === 'original') {
    // a new original makes the old one and any clip baked from it obsolete; the edit starts fresh
    if (config.original) gone.push(config.original.key);
    if (config.clip) gone.push(config.clip.key);
    config.original = entry;
    delete config.clip;
    config.edit = { ...DEFAULT_EDIT };
  } else {
    if (!config.original) { await env.MEDIA.delete(key).catch(() => {}); return fail(409, 'Upload a video first.'); }
    if (config.clip) gone.push(config.clip.key);
    config.clip = entry;
  }
  await putJson(env, CONFIG_KEY, config);
  await Promise.all(gone.filter(k => k !== key).map(k => env.MEDIA.delete(k).catch(() => {})));
  return json(publicState(config, true));
}

/* ---------- state ---------- */

const DEFAULT_EDIT = { v: 2, start: 0, end: null, mode: 'loop', scale: 1, x: 0, y: 0, pixel: 6, glitch: 0.35, opacity: 0.5, rows: 'mirror' };

/* Placement v1 (first version): the video sat at the left, at most 60 % of the wall wide. v2: it stands
   centred, as tall as the wall. Old size/position are converted so a 1440 x 900 screen looks the same. */
function migrateEdit(e) {
  if (e.v === 2) return e;
  const W = 1440, H = 900, a = 16 / 9, s = e.scale || 1;
  const bw = Math.min(H * 0.92 * a, W * 0.6), bh = H * 0.92, cw = bw, ch = cw / a;
  const bx = W * 0.02, by = H - bh, ox = bx + bw / 2, oy = by + bh;
  const left = ox + (bx + (bw - cw) / 2 - ox) * s + bw * (e.x || 0) / 100;
  const top = oy + (by + (bh - ch) / 2 - oy) * s + bh * (e.y || 0) / 100;
  const w = cw * s, h = ch * s;
  const clampTo = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const scale = clampTo(h / H, 0.3, 4);
  return { ...e, v: 2, scale: Math.round(scale * 1000) / 1000,
    x: Math.round(clampTo((left + w / 2 - W / 2) / (H * a) * 100, -100, 100) * 1000) / 1000,
    y: Math.round(clampTo((top - H + H * scale) / H * 100, -100, 100) * 1000) / 1000 };
}

async function loadConfig(env) {
  const config = await getJson(env, CONFIG_KEY, {});
  if (config.video && !config.original) { config.original = config.video; delete config.video; }   // first version stored it as "video"
  config.edit = config.edit ? migrateEdit({ ...DEFAULT_EDIT, v: undefined, ...config.edit }) : { ...DEFAULT_EDIT };
  return config;
}

/* Edit values from the browser: numbers in fixed ranges, the mode from a fixed list. Anything else is refused. */
function cleanEdit(e) {
  if (!e || typeof e !== 'object' || Array.isArray(e)) return null;
  const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? Math.round(v * 1000) / 1000 : NaN);
  const out = {
    v: 2,
    start: num(e.start, 0, 36000),
    end: e.end === null ? null : num(e.end, 0, 36000),
    mode: e.mode === 'loop' || e.mode === 'bounce' ? e.mode : null,
    scale: num(e.scale, 0.3, 4),
    x: num(e.x, -100, 100),
    y: num(e.y, -100, 100),
    pixel: num(e.pixel, 1, 24),
    glitch: num(e.glitch, 0, 1),
    opacity: num(e.opacity, 0.05, 1),
    rows: e.rows === undefined ? 'mirror' : ['mirror', 'same', 'flip'].includes(e.rows) ? e.rows : null
  };
  if (!out.rows) return null;
  if ([out.start, out.scale, out.x, out.y, out.pixel, out.glitch, out.opacity].some(Number.isNaN) || Number.isNaN(out.end) || !out.mode) return null;
  if (out.end !== null && out.end <= out.start + 0.2) return null;
  return out;
}

const mediaSrc = entry => (entry ? '/media/' + entry.key : null);

function publicState(config, admin = false) {
  const live = config.clip || config.original;
  const edit = config.edit || DEFAULT_EDIT;
  const out = {
    src: mediaSrc(live),
    credit: config.credit || '',
    invert: config.invert === true,
    scale: edit.scale, x: edit.x, y: edit.y, pixel: edit.pixel, glitch: edit.glitch, opacity: edit.opacity, rows: edit.rows
  };
  if (admin) {
    const info = v => (v ? { src: mediaSrc(v), type: v.type, size: v.size, uploaded: v.uploaded } : null);
    Object.assign(out, { original: info(config.original), clip: info(config.clip), edit });
  }
  return out;
}

/* ---------- public routes ---------- */

export async function screenVideo(request, env) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return fail(405, 'Method not allowed.');
  if (!env.MEDIA) return json({ src: null, credit: '', invert: false }, 200, { 'cache-control': 'public, max-age=60' });
  return json(publicState(await loadConfig(env)), 200, { 'cache-control': 'public, max-age=30' });
}

export async function media(request, env, url) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
  const m = MEDIA_PATH.exec(url.pathname);
  if (!m || !env.MEDIA) return new Response('Not found', { status: 404 });
  const obj = request.method === 'HEAD'
    ? await env.MEDIA.head(m[1])
    : await env.MEDIA.get(m[1], { range: request.headers, onlyIf: request.headers });
  if (!obj) return new Response('Not found', { status: 404 });

  const h = new Headers();
  obj.writeHttpMetadata(h);
  h.set('etag', obj.httpEtag);
  h.set('accept-ranges', 'bytes');
  h.set('x-content-type-options', 'nosniff');
  h.set('content-security-policy', "default-src 'none'; sandbox");
  h.set('cross-origin-resource-policy', 'same-origin');
  if (request.method === 'HEAD') { h.set('content-length', String(obj.size)); return new Response(null, { headers: h }); }
  if (!('body' in obj) || !obj.body) return new Response(null, { status: 304, headers: h });

  if (request.headers.has('range') && obj.range) {
    let start, end;
    const r = obj.range;
    if (typeof r.suffix === 'number') { start = Math.max(0, obj.size - r.suffix); end = obj.size - 1; }
    else {
      start = typeof r.offset === 'number' ? r.offset : 0;
      end = typeof r.length === 'number' ? Math.min(start + r.length, obj.size) - 1 : obj.size - 1;
    }
    h.set('content-range', `bytes ${start}-${end}/${obj.size}`);
    h.set('content-length', String(end - start + 1));
    return new Response(obj.body, { status: 206, headers: h });
  }
  h.set('content-length', String(obj.size));
  return new Response(obj.body, { headers: h });
}

/* ---------- admin API ---------- */

export async function adminApi(request, env, url) {
  if (url.origin !== ORIGIN) return fail(404, 'Not found.');
  if (!passwordOk(env) || !env.MEDIA) return fail(503, 'The admin panel is not switched on yet.');

  const route = url.pathname.slice('/api/admin/'.length);
  const method = request.method;

  // Every call, reads included, must come from this site's own page via fetch.
  const origin = request.headers.get('origin');
  const site = request.headers.get('sec-fetch-site');
  if (request.headers.get('x-sl-admin') !== '1') return fail(403, 'Forbidden.');
  if (method !== 'GET' && origin !== ORIGIN) return fail(403, 'Forbidden.');
  if (site && site !== 'same-origin') return fail(403, 'Forbidden.');

  if (route === 'login' && method === 'POST') {
    const wait = await lockedFor(request, env);
    if (wait) return json({ error: `Too many attempts. Try again in ${Math.ceil(wait / 60)} minutes.` }, 429, { 'retry-after': String(wait) });
    const body = await readJson(request, 1024);
    const given = body && typeof body.password === 'string' ? body.password : '';
    if (!given || given.length > 256 || !(await passwordMatches(env, given))) {
      await noteFailure(request, env);
      return fail(401, 'Wrong password.');
    }
    await env.MEDIA.delete(await ipKey(request, env)).catch(() => {});
    return json({ ok: true }, 200, { 'set-cookie': cookieHeader(await makeToken(env), SESSION_S) });
  }

  if (!(await session(request, env))) return json({ error: 'Please sign in.' }, 401, { 'set-cookie': cookieHeader('', 0) });

  if (route === 'logout' && method === 'POST') {
    await rotateKey(env);                                              // ends every open session
    return json({ ok: true }, 200, { 'set-cookie': cookieHeader('', 0) });
  }

  if (route === 'state' && method === 'GET') {
    return json(publicState(await loadConfig(env), true));
  }

  if (route === 'traffic' && method === 'GET') {
    const stats = await readStats(request, env, url);
    return stats ? json(stats) : fail(503, 'Counting is not switched on.');
  }
  if (route === 'skip' && method === 'POST') {                        // count this browser, or not
    const body = await readJson(request);
    if (!body || typeof body.on !== 'boolean') return fail(400, 'Could not read that.');
    return json({ skipped: body.on }, 200, { 'set-cookie': skipCookie(body.on) });
  }

  if (route === 'settings' && method === 'POST') {
    const body = await readJson(request);
    if (!body) return fail(400, 'Could not read the settings.');
    const config = await loadConfig(env);
    if ('credit' in body) config.credit = cleanText(body.credit, 160);
    if ('invert' in body) {
      if (typeof body.invert !== 'boolean') return fail(400, 'Could not read the settings.');
      config.invert = body.invert;
    }
    if ('edit' in body) {
      const edit = cleanEdit(body.edit);
      if (!edit) return fail(400, 'Could not read the edit.');
      config.edit = edit;
    }
    await putJson(env, CONFIG_KEY, config);
    return json(publicState(config, true));
  }

  if (route === 'video' && method === 'PUT') return storeUpload(request, env, 'original');
  if (route === 'clip' && method === 'PUT') return storeUpload(request, env, 'clip');

  if (route === 'clip' && method === 'DELETE') {
    const config = await loadConfig(env);
    if (config.clip) await env.MEDIA.delete(config.clip.key).catch(() => {});
    delete config.clip;
    await putJson(env, CONFIG_KEY, config);
    return json(publicState(config, true));
  }

  if (route === 'video' && method === 'DELETE') {
    const config = await loadConfig(env);
    await Promise.all([config.original, config.clip].filter(Boolean).map(v => env.MEDIA.delete(v.key).catch(() => {})));
    delete config.original; delete config.clip;
    config.edit = { ...DEFAULT_EDIT };
    await putJson(env, CONFIG_KEY, config);
    return json(publicState(config, true));
  }

  return fail(404, 'Not found.');
}

/* The panel's own files (/admin/_p/*) are only handed out with a valid session: without one the
   panel does not exist as far as the outside can tell (404, same as any missing file). */
export async function panelAllowed(request, env, url) {
  if (url.origin !== ORIGIN || !passwordOk(env) || !env.MEDIA) return false;
  if (request.method !== 'GET' && request.method !== 'HEAD') return false;
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin') return false;
  return session(request, env);
}

/* Headers for the admin page itself (served from /public/admin). */
export const ADMIN_PAGE_HEADERS = {
  'content-security-policy': [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "font-src 'self'",
    "img-src 'self'",
    "media-src 'self' blob:",
    "connect-src 'self'",
    "form-action 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'"
  ].join('; '),
  'cache-control': 'no-store',
  'x-robots-tag': 'noindex, nofollow, noarchive',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-resource-policy': 'same-origin',
  'strict-transport-security': 'max-age=31536000'
};
