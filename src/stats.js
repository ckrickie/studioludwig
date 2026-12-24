/**
 * Counts visits for the admin panel, without cookies, without scripts from others, and without keeping anything about a person.
 *
 * What is kept, for good: sums per day. How often each page was opened, how many visitors there were, which website and country they came
 * from, phone or computer, how often a song was split and the like, and which search engines and AI crawlers came by.
 *
 * What a visitor is: the first page of the day from the same address and browser. To notice the second one, both are turned into a keyed
 * hash. The key is random and new every day; key and hashes are deleted when the day (Berlin time) is over. After that nobody can tell who
 * came, or whether somebody came back. Browsers that ask not to be tracked (DNT, GPC) are counted as a page view only, without a hash.
 *
 * Everything is in one Durable Object in the EU (binding STATS). Without the binding, as in previews, nothing is counted.
 * The privacy page describes this (datenschutz.html#zaehlung). Change both together.
 */
import { DurableObject } from 'cloudflare:workers';
import { visitor } from './accounts.js';

const SKIP = '__Host-sl_skip';                 // set by the panel's button "Don't count this browser"
const EVENTS_A_DAY = 200;                      // per visitor, so that nobody can fill the numbers by holding down a key
/** What pages may report with js/count.js. Everything else is ignored. */
const EVENTS = ['split-2', 'split-4', 'split-6', 'split-error', 'split-memory', 'install', 'from-file', 'from-tab', 'from-link', 'download', 'copy-install', 'play-demo'];
/** [name in the panel, how it calls itself] */
const CRAWLERS = [['Google', /googlebot|google-inspectiontool|googleother|storebot-google/i], ['Bing', /bingbot|adidxbot|bingpreview/i], ['DuckDuckGo', /duckduckbot/i], ['Apple', /applebot/i], ['Yandex', /yandex/i], ['Baidu', /baiduspider/i],
  ['ChatGPT', /gptbot|oai-searchbot|chatgpt-user/i], ['Claude', /claudebot|claude-user|claude-searchbot|anthropic-ai/i], ['Perplexity', /perplexity/i], ['Meta', /meta-external|facebookbot/i], ['Common Crawl', /ccbot/i], ['Amazon', /amazonbot/i], ['TikTok', /bytespider/i],
  ['Link preview', /facebookexternalhit|twitterbot|discordbot|whatsapp|telegrambot|slackbot|linkedinbot|redditbot|pinterest|embedly|skypeuripreview|iframely/i]];
const ROBOT = /bot\b|crawl|spider|scrap|headless|lighthouse|pagespeed|preview|monitor|uptime|curl|wget|python|java\/|go-http|okhttp|axios|node-fetch|undici|httpclient|phantom|selenium|playwright|puppeteer|scan|probe|archiv|feed/i;

const enc = new TextEncoder();
const hex = bytes => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
const berlin = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' });
export const dayOf = t => berlin.format(new Date(t));

/* ---------- storage ---------- */

export class Stats extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS sums (day TEXT NOT NULL, kind TEXT NOT NULL, name TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, kind, name)) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS seen (hash TEXT PRIMARY KEY, events INTEGER NOT NULL) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS today (id INTEGER PRIMARY KEY CHECK (id = 1), day TEXT NOT NULL, key TEXT NOT NULL);
    `);
  }

  /** A new day: yesterday's key and hashes go. */
  async turn() {
    const day = dayOf(Date.now()), row = this.sql.exec('SELECT day, key FROM today').toArray()[0];
    if (row && row.day === day) return row;
    const key = hex(crypto.getRandomValues(new Uint8Array(32)));
    this.sql.exec('DELETE FROM seen');
    this.sql.exec('INSERT OR REPLACE INTO today VALUES (1, ?, ?)', day, key);
    if (await this.ctx.storage.getAlarm() === null) await this.ctx.storage.setAlarm(Date.now() + 3600e3);
    return { day, key };
  }
  /** Once an hour as long as there are hashes, so that they also go when nobody comes any more. */
  async alarm() {
    const row = this.sql.exec('SELECT day FROM today').toArray()[0];
    if (!row) return;
    if (row.day !== dayOf(Date.now())) { this.sql.exec('DELETE FROM seen'); this.sql.exec('DELETE FROM today'); } else await this.ctx.storage.setAlarm(Date.now() + 3600e3);
  }

  async hash(key, who) {
    const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return hex(await crypto.subtle.sign('HMAC', k, enc.encode(who))).slice(0, 32);
  }
  add(day, kind, name) { this.sql.exec('INSERT INTO sums VALUES (?, ?, ?, 1) ON CONFLICT DO UPDATE SET n = n + 1', day, kind, name); }

  /** who: '' if this browser asks not to be tracked. */
  async view({ who, page, from, country, device }) {
    const { day, key } = await this.turn();
    this.add(day, 'page', page);
    if (!who) return;
    const hash = await this.hash(key, who);
    if (this.sql.exec('SELECT 1 FROM seen WHERE hash = ?', hash).toArray().length) return;
    this.sql.exec('INSERT INTO seen VALUES (?, 0)', hash);
    this.add(day, 'visitor', '');
    if (from) this.add(day, 'from', from);
    if (country) this.add(day, 'country', country);
    this.add(day, 'device', device);
  }
  async event(who, name) {
    const { day, key } = await this.turn();
    if (who) {
      const row = this.sql.exec('INSERT INTO seen VALUES (?, 1) ON CONFLICT DO UPDATE SET events = events + 1 RETURNING events', await this.hash(key, 'event\u0000' + who)).one();
      if (row.events > EVENTS_A_DAY) return;
    }
    this.add(day, 'event', name);
  }
  async crawler(name) { const { day } = await this.turn(); this.add(day, 'crawler', name); }

  /** Everything of the last so many days, for the panel. */
  read(days) {
    const today = dayOf(Date.now()), first = dayOf(Date.now() - (days - 1) * 864e5), of = kind => this.sql.exec('SELECT name, SUM(n) AS n FROM sums WHERE kind = ? AND day >= ? GROUP BY name ORDER BY n DESC, name LIMIT 100', kind, first).toArray();
    const perDay = kind => Object.fromEntries(this.sql.exec('SELECT day, SUM(n) AS n FROM sums WHERE kind = ? AND day >= ? GROUP BY day', kind, first).toArray().map(r => [r.day, r.n]));
    const visitors = perDay('visitor'), views = perDay('page'), list = [];
    for (let i = days - 1; i >= 0; i--) { const d = dayOf(Date.now() - i * 864e5); if (list.at(-1)?.day !== d) list.push({ day: d, visitors: visitors[d] || 0, views: views[d] || 0 }); }
    const since = this.sql.exec('SELECT MIN(day) AS d FROM sums').one().d;
    return { today, since, days: list, pages: of('page'), from: of('from'), countries: of('country'), devices: of('device'), events: of('event'), crawlers: of('crawler') };
  }
}

/* ---------- counting ---------- */

const cookie = (request, name) => (request.headers.get('cookie') || '').split(';').some(p => p.trim().startsWith(name + '='));
// The EU rule is missing in the local runtime (wrangler dev). Everywhere else it must hold, or nothing is stored at all.
const store = (env, host) => { const ns = ['127.0.0.1', 'localhost'].includes(host) ? env.STATS : env.STATS.jurisdiction('eu'); return ns.get(ns.idFromName('stats')); };
const quiet = request => request.headers.get('dnt') === '1' || request.headers.get('sec-gpc') === '1';
const who = request => (quiet(request) ? '' : `${visitor(request)}\u0000${request.headers.get('user-agent') || ''}`);

/** Where somebody came from: ?from=tiktok in a shared link, else the website (host only). '' for this site itself, 'Direct' if the browser does not say. */
function origin(request, url) {
  const mark = url.searchParams.get('from') || url.searchParams.get('utm_source') || '';
  if (/^[a-z0-9][a-z0-9._-]{0,39}$/i.test(mark)) return mark.toLowerCase();
  const ref = request.headers.get('referer');
  if (!ref) return 'Direct';
  try {
    const h = new URL(ref).hostname.replace(/^(www|m|l|lm|out)\./, '').toLowerCase();
    if (h === url.hostname) return '';
    return /^[a-z0-9.-]{3,80}$/.test(h) ? h : 'Direct';
  } catch { return 'Direct'; }
}

/** Called for every page that went out. Never slows the page down and never breaks it. */
export function countPage(request, env, ctx, url, status) {
  if (!env.STATS || request.method !== 'GET' || (status !== 200 && status !== 304)) return;
  const path = url.pathname.replace(/\/+$/, '') || '/', agent = request.headers.get('user-agent') || '';
  if (/\.[a-z0-9]{1,8}$/i.test(path) || path.length > 80) return;                         // pictures, scripts, fonts
  const run = p => ctx.waitUntil(p.catch(e => console.log('stats', String(e?.message || e).slice(0, 80))));
  const crawler = CRAWLERS.find(([, re]) => re.test(agent));
  if (crawler) return run(store(env, url.hostname).crawler(crawler[0]));
  if (!agent || ROBOT.test(agent)) return;
  if (request.headers.get('sec-fetch-dest') !== 'document' || /prefetch|prerender/.test(`${request.headers.get('sec-purpose')} ${request.headers.get('purpose')}`)) return;
  if (cookie(request, SKIP)) return;
  const country = request.cf?.country;
  run(store(env, url.hostname).view({ who: who(request), page: path, from: origin(request, url), country: /^[A-Z]{2}$/.test(country || '') ? country : '', device: /mobi|android|iphone|ipad/i.test(agent) ? 'Phone or tablet' : 'Computer' }));
}

/** POST /api/count, sent by js/count.js: the name of one event. Always answers 204, there is nothing to find out here. */
export async function countEvent(request, env, ctx, url) {
  const done = () => new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
  if (request.method !== 'POST' || !env.STATS || request.headers.get('origin') !== url.origin || Number(request.headers.get('content-length') || 99) > 40) return done();
  const name = (await request.text()).slice(0, 40), agent = request.headers.get('user-agent') || '';
  if (!EVENTS.includes(name) || !agent || ROBOT.test(agent) || cookie(request, SKIP)) return done();
  ctx.waitUntil(store(env, url.hostname).event(who(request), name).catch(() => {}));
  return done();
}

/* ---------- for the admin panel (admin.js checks who is asking) ---------- */

export async function readStats(request, env, url) {
  if (!env.STATS) return null;
  const days = Number(url.searchParams.get('days'));
  return { ...await store(env, url.hostname).read([7, 30, 90, 365].includes(days) ? days : 30), skipped: cookie(request, SKIP) };
}
export const skipCookie = on => `${SKIP}=1; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${on ? 400 * 86400 : 0}`;
