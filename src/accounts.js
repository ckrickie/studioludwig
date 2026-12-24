/**
 * Accounts for the browser stem splitter: an email address, nothing else. No passwords: whoever can read the mail gets in.
 *
 *   GET  /api/account          -> { email } or { email: null }. While nobody can sign in: { email: null, off: why }
 *   POST /api/account/code     { email }        sends a six-digit code
 *   POST /api/account/login    { email, code }  signs in, and makes the account the first time
 *   POST /api/account/logout
 *   POST /api/account/delete   removes the account and everything about it
 *
 * Needs the mail login (SMTP_*, see mail.js). It is tried out before anybody is asked to sign in: with a wrong password no code
 * would ever arrive, and visitors would be stuck. "off" says what is wrong: 'unset' (no mail login), 'login' (refused by the mail
 * server), 'server' (no answer from it) or 'sending' (it took no mail). Then everybody may go on without an account.
 * Everything is kept in one Durable Object in the EU (binding ACCOUNTS).
 *
 * Security model, in short:
 * - A code works for 10 minutes and for 5 tries, and only the newest one counts. It is stored as a keyed hash.
 * - Mails are limited per address, per visitor and in total, so nobody can use the site to flood a mailbox or the mail server.
 * - The answer to /code is the same whether an account exists or not.
 * - A session is 32 random bytes in an HttpOnly, Secure, SameSite=Lax cookie (__Host- prefix). Only its hash is stored.
 * - Every change has to come from this site: same Origin, and a JSON body, which a foreign form cannot send.
 */
import { DurableObject } from 'cloudflare:workers';
import { EMAIL, mailbox, mailReady, smtpCheck, smtpSend } from './mail.js';

const COOKIE = '__Host-stemrack';
const MINUTE = 60, HOUR = 3600, DAY = 86400;
const CODE_S = 10 * MINUTE, TRIES = 5, SESSION_S = 90 * DAY, UNUSED_S = 730 * DAY;
// [how many, in how many seconds]
const LIMITS = { mail: [3, 15 * MINUTE], mailDay: [8, DAY], visitor: [10, HOUR], login: [30, HOUR], all: [300, DAY] };

const enc = new TextEncoder();
const hex = bytes => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
const random = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const seconds = () => Math.floor(Date.now() / 1000);

/* ---------- storage ---------- */

export class Accounts extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, created INTEGER NOT NULL, seen INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS codes (email TEXT PRIMARY KEY, hash TEXT NOT NULL, until INTEGER NOT NULL, tries INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, user TEXT NOT NULL, until INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user);
      CREATE TABLE IF NOT EXISTS hits (key TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS keys (name TEXT PRIMARY KEY, value TEXT NOT NULL);
      INSERT OR IGNORE INTO keys VALUES ('hash', '${random(32)}');
    `);
    this.secret = this.sql.exec("SELECT value FROM keys WHERE name = 'hash'").one().value;
  }

  async hash(...parts) {
    const key = await crypto.subtle.importKey('raw', enc.encode(this.secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return hex(await crypto.subtle.sign('HMAC', key, enc.encode(parts.join('\u0000'))));
  }

  /** Counts one more and says whether that is still allowed. */
  hit(kind, who) {
    const [most, span] = LIMITS[kind], now = seconds(), key = `${kind}:${who}`;
    const row = this.sql.exec('SELECT n, until FROM hits WHERE key = ?', key).toArray()[0];
    const n = row && row.until > now ? row.n + 1 : 1;
    this.sql.exec('INSERT OR REPLACE INTO hits VALUES (?, ?, ?)', key, n, n > 1 ? row.until : now + span);
    return n <= most;
  }

  /** '' if the site can send mail, otherwise what is wrong. Tried every six hours, after an error once an hour, and at once when the login changes. */
  async mail() {
    if (!mailReady(this.env)) return 'unset';
    const login = await this.fingerprint(), now = seconds(), row = this.sql.exec("SELECT value FROM keys WHERE name = 'mail'").toArray()[0], old = row && JSON.parse(row.value);
    if (old && old.login === login && old.until > now) return old.off;
    return this.trying ??= smtpCheck(this.env).then(() => '', e => e.step || 'server').then(off => this.mailIs(off)).finally(() => { this.trying = null; });
  }
  async mailIs(off) {
    this.sql.exec("INSERT OR REPLACE INTO keys VALUES ('mail', ?)", JSON.stringify({ login: await this.fingerprint(), off, until: seconds() + (off ? 1 : 6) * HOUR }));
    return off;
  }
  /** The mail server refused an address. '' if that is the address's own problem. It is ours if it refuses our own address too, or three in a row. */
  async refused() {
    this.refusals = (this.refusals || 0) + 1;
    const off = this.refusals >= 3 ? 'sending' : await smtpCheck(this.env).then(() => '', e => e.step || 'server');
    if (off) { this.refusals = 0; await this.mailIs(off); }
    return off;
  }
  fingerprint() { return this.hash('login', ...Object.values(mailbox(this.env))); }

  /** A new code for this address, or null if there were too many. */
  async code(email, visitor) {
    const who = await this.hash('visitor', visitor), mail = await this.hash('mail', email);
    if (!this.hit('visitor', who) || !this.hit('mail', mail) || !this.hit('mailDay', mail) || !this.hit('all', '')) return null;
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1e6).padStart(6, '0');
    this.sql.exec('INSERT OR REPLACE INTO codes VALUES (?, ?, ?, 0)', email, await this.hash('code', email, code), seconds() + CODE_S);
    await this.tidyLater();
    return code;
  }

  /** The token of a new session, or { error }. */
  async login(email, code, visitor) {
    if (!this.hit('login', await this.hash('visitor', visitor))) return { error: 'Too many tries. Please wait an hour.' };
    const given = await this.hash('code', email, code), now = seconds();
    const row = this.sql.exec('SELECT hash, until, tries FROM codes WHERE email = ?', email).toArray()[0];
    if (!row || row.until <= now || row.tries >= TRIES) return { error: 'This code no longer works. Please get a new one.' };
    if (row.hash !== given) {
      this.sql.exec('UPDATE codes SET tries = tries + 1 WHERE email = ?', email);
      return { error: row.tries + 1 >= TRIES ? 'That was wrong five times. Please get a new code.' : 'That is not the code from the email.' };
    }
    this.refusals = 0;                                       // a code has arrived, so mails do go out
    this.sql.exec('DELETE FROM codes WHERE email = ?', email);
    this.sql.exec('INSERT INTO users VALUES (?, ?, ?, ?) ON CONFLICT (email) DO UPDATE SET seen = excluded.seen', random(16), email, now, now);
    const token = random(32), user = this.sql.exec('SELECT id FROM users WHERE email = ?', email).one().id;
    this.sql.exec('INSERT INTO sessions VALUES (?, ?, ?)', await this.hash('session', token), user, now + SESSION_S);
    await this.tidyLater();
    return { token };
  }

  async who(token) {
    const now = seconds(), row = this.sql.exec('SELECT u.id, u.email, u.seen FROM sessions s JOIN users u ON u.id = s.user WHERE s.hash = ? AND s.until > ?', await this.hash('session', token), now).toArray()[0];
    if (row && now - row.seen > DAY) this.sql.exec('UPDATE users SET seen = ? WHERE id = ?', now, row.id);
    return row ? { id: row.id, email: row.email } : null;
  }

  async logout(token) {
    this.sql.exec('DELETE FROM sessions WHERE hash = ?', await this.hash('session', token));
  }

  async remove(token) {
    const user = await this.who(token);
    if (!user) return false;
    this.sql.exec('DELETE FROM sessions WHERE user = ?', user.id);
    this.sql.exec('DELETE FROM codes WHERE email = ?', user.email);
    this.sql.exec('DELETE FROM users WHERE id = ?', user.id);
    return true;
  }

  /** Once a day: old codes, sessions and counters, and accounts nobody has used for two years. */
  async tidyLater() {
    if (await this.ctx.storage.getAlarm() == null) await this.ctx.storage.setAlarm(Date.now() + DAY * 1000);
  }
  async alarm() {
    const now = seconds();
    for (const table of ['codes', 'sessions', 'hits']) this.sql.exec(`DELETE FROM ${table} WHERE until <= ?`, now);
    this.sql.exec('DELETE FROM sessions WHERE user IN (SELECT id FROM users WHERE seen <= ?)', now - UNUSED_S);
    this.sql.exec('DELETE FROM users WHERE seen <= ?', now - UNUSED_S);
    if (this.sql.exec('SELECT (SELECT COUNT(*) FROM users) + (SELECT COUNT(*) FROM hits) AS n').one().n) await this.tidyLater();
  }
}

/* ---------- requests ---------- */

const json = (status, body, extra = {}) => new Response(JSON.stringify(body), { status, headers: {
  'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff',
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'", 'cross-origin-resource-policy': 'same-origin', ...extra } });
const cookie = (value, age) => ({ 'set-cookie': `${COOKIE}=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax` });
const session = request => (new RegExp(`(?:^|;\\s*)${COOKIE}=([0-9a-f]{64})(?:;|$)`).exec(request.headers.get('cookie') || '') || [])[1];

/** Who asks, for the limits here and for counting visitors (stats.js): the address, or the network (/64) of an IPv6 address, because one visitor owns all of that. */
export function visitor(request) {
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  if (!ip.includes(':')) return ip;
  const [a, b = ''] = ip.split('::'), head = a.split(':').filter(Boolean), tail = b.split(':').filter(Boolean);
  return [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail].slice(0, 4).map(x => parseInt(x, 16).toString(16)).join(':');
}

const letter = (code, origin) => `Your code for signing in to Stemrack: ${code}

It works for 10 minutes. If you did not ask for it, ignore this mail: without the code nobody gets in.

${origin}/stemrack/web
Christopher Ludwig, ${origin}/impressum`;

export async function account(request, env, url) {
  const action = url.pathname.slice('/api/account'.length).replace(/^\//, ''), token = session(request);
  const on = !!env.ACCOUNTS && mailReady(env);           // whether that login works is asked where it matters: store().mail()
  // The EU rule is missing in the local runtime (wrangler dev). Everywhere else it must hold, or nothing is stored at all.
  const store = () => { const ns = ['127.0.0.1', 'localhost'].includes(url.hostname) ? env.ACCOUNTS : env.ACCOUNTS.jurisdiction('eu'); return ns.get(ns.idFromName('accounts')); };

  if (request.method === 'GET') {
    if (action) return json(404, { error: 'Not found' });
    const user = on && token ? await store().who(token) : null;
    const off = user ? '' : on ? await store().mail() : 'unset';
    return json(200, { email: user ? user.email : null, ...(off ? { off } : {}) });
  }
  if (request.method !== 'POST') return json(405, { error: 'Method not allowed' });
  if (!['code', 'login', 'logout', 'delete'].includes(action)) return json(404, { error: 'Not found' });
  if (request.headers.get('origin') !== url.origin || !(request.headers.get('content-type') || '').startsWith('application/json')) return json(403, { error: 'Please use the page on this site.' });
  if (!on) return json(503, { error: 'Signing in is not switched on yet.', off: 'unset' });

  const text = await request.text();
  let body = {};
  try { if (text.length <= 1000) body = JSON.parse(text || '{}') || {}; } catch { /* stays empty */ }

  if (action === 'logout') { if (token) await store().logout(token); return json(200, { ok: true }, cookie('', 0)); }
  if (action === 'delete') return token && await store().remove(token) ? json(200, { ok: true }, cookie('', 0)) : json(401, { error: 'Please sign in first.' });

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (email.length > 200 || !EMAIL.test(email)) return json(400, { error: 'This does not look like an email address.' });
  if (action === 'code') {
    const broken = off => json(503, { error: 'Signing in does not work right now.', off });
    const off = await store().mail();
    if (off) return broken(off);
    const code = await store().code(email, visitor(request));
    if (!code) return json(429, { error: 'Too many codes for now. Please try again later.' });
    try {
      await smtpSend(env, { to: email, from: 'Stemrack', subject: `${code} is your code for Stemrack`, text: letter(code, url.origin) });
    } catch (e) {
      console.log('account: sending failed', String(e && e.message || e).slice(0, 80));
      const ours = e.step === 'recipient' ? await store().refused() : await store().mailIs(e.step || 'sending');
      return ours ? broken(ours) : json(400, { error: 'This address takes no mail. Is it spelled correctly?' });
    }
    return json(200, { ok: true });
  }
  const code = typeof body.code === 'string' ? body.code.replace(/\D/g, '') : '';
  if (code.length !== 6) return json(400, { error: 'The code has six digits.' });
  const got = await store().login(email, code, visitor(request));
  return got.token ? json(200, { email }, cookie(got.token, SESSION_S)) : json(401, { error: got.error });
}
