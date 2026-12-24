/**
 * Contact form -> my own mailbox, sent through my own mail server (SMTP), no third party in between.
 *
 * Setup: one entry in the Cloudflare dashboard -> Worker "studioludwig" -> Settings -> Variables and Secrets:
 *   SMTP_PASS   the password of the mailbox, as type "Secret". As plain text everybody with access to the Cloudflare
 *               account can read it, and a deploy after a change in the dashboard writes it into the build log.
 * Only if something else than the mailbox below is meant:
 *   SMTP_HOST   the mail server for sending
 *   SMTP_PORT   465 (TLS from the start, default) or 587 (STARTTLS)
 *   SMTP_USER   the login, if it is not the address
 *   CONTACT_TO  where messages go
 * The message is sent from the mailbox to CONTACT_TO; the visitor's address is only the Reply-To.
 *
 * Safety: visitor input never reaches an SMTP command or a raw header. The Reply-To address must pass
 * a strict pattern (no spaces, brackets, commas, quotes, line breaks); name and subject are cleaned of
 * control characters and sent as encoded words; the body is base64. So nobody can add recipients or
 * headers through the form. Only posts from this site count; 5 messages an hour per address and 50 a
 * day in total, so the form can't be used to flood the inbox.
 *
 * accounts.js sends its sign-in codes through here as well, with limits of its own.
 */
import { connect } from 'cloudflare:sockets';

const SITE = 'https://studioludwig.de';
const enc = new TextEncoder(), dec = new TextDecoder();
export const EMAIL = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
const PER_IP_HOUR = 5, PER_DAY = 50;

const b64 = bytes => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); };
const clean = (v, max) => String(v || '').normalize('NFC').replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, max);
const oneLine = (v, max) => clean(v, max).replace(/\s+/g, ' ');
const word = text => `=?UTF-8?B?${b64(enc.encode(text))}?=`;            // RFC 2047: any characters, no header tricks
const wrap76 = s => s.replace(/.{1,76}/g, '$&\r\n');

/* ---------- SMTP ---------- */

/** The mailbox, at checkdomain. Its password is not here, and empty entries in the dashboard do not count. */
export const mailbox = env => {
  const user = env.SMTP_USER || 'kontakt@studioludwig.de';
  return { host: env.SMTP_HOST || 'mail.studioludwig.de', port: Number(env.SMTP_PORT || 465), user, address: EMAIL.test(user) ? user : 'kontakt@studioludwig.de', pass: env.SMTP_PASS || '' };
};
export const mailReady = env => !!env.SMTP_PASS;

/** Sends one plain text mail. Gives up after 15 seconds. Errors have .step: 'login', 'sending', or 'recipient' if only that address is the problem. */
export async function smtpSend(env, mail) {
  const line = {};
  let clock;
  try {
    return await Promise.race([deliver(env, mail, line), new Promise((_, no) => { clock = setTimeout(() => no(new Error('timeout')), 15000); })]);
  } finally {
    clearTimeout(clock);
    line.socket?.close().catch(() => { /* already closed */ });
  }
}
/** Would the mail server take a mail from us? Signs in, says who it would be from, and leaves without sending anything. Without a password: is it there at all? */
export const smtpCheck = env => smtpSend(env, null);

async function deliver(env, mail, line) {
  const { host, port, user, address, pass } = mailbox(env);
  const implicit = port !== 587;
  let socket = line.socket = connect({ hostname: host, port }, { secureTransport: implicit ? 'on' : 'starttls' });
  let reader = socket.readable.getReader(), writer = socket.writable.getWriter(), buf = '';

  const reply = async () => {                                         // one full reply ("250-..." lines, then "250 ...")
    for (;;) {
      const lines = buf.split('\r\n');
      for (let i = 0; i < lines.length - 1; i++) {
        if (/^\d{3} /.test(lines[i])) { buf = lines.slice(i + 1).join('\r\n'); return Number(lines[i].slice(0, 3)); }
      }
      const { value, done } = await reader.read();
      if (done) throw new Error('connection closed');
      buf += dec.decode(value, { stream: true });
    }
  };
  const say = line => writer.write(enc.encode(line + '\r\n'));
  const want = async (codes, step) => { const c = await reply(); if (![].concat(codes).includes(c)) throw Object.assign(new Error('smtp ' + c), step ? { step } : {}); };

  await want(220);
  await say('EHLO studioludwig.de'); await want(250);
  if (!implicit) {
    await say('STARTTLS'); await want(220);
    reader.releaseLock(); writer.releaseLock();
    socket = line.socket = socket.startTls();
    reader = socket.readable.getReader(); writer = socket.writable.getWriter(); buf = '';
    await say('EHLO studioludwig.de'); await want(250);
  }
  if (!pass) { await say('QUIT'); return; }
  await say('AUTH PLAIN ' + b64(enc.encode('\u0000' + user + '\u0000' + pass))); await want(235, 'login');
  await say(`MAIL FROM:<${address}>`); await want(250, 'sending');
  if (!mail) { await say(`RCPT TO:<${address}>`); await want([250, 251], 'sending'); await say('QUIT'); return; }  // many servers judge the sender only now
  const { to, from = 'Studio Ludwig website', replyTo, subject, text } = mail;
  await say(`RCPT TO:<${to}>`); await want([250, 251], 'recipient');
  await say('DATA'); await want(354, 'sending');
  const id = `<${crypto.randomUUID()}@studioludwig.de>`;
  const msg = [
    `From: ${word(from)} <${address}>`,
    `To: <${to}>`,
    ...(replyTo ? [`Reply-To: <${replyTo}>`] : []),
    `Subject: ${word(subject)}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: ${id}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    '',
    wrap76(b64(enc.encode(text))) + '.'                               // base64 never starts a line with "."
  ].join('\r\n');
  await writer.write(enc.encode(msg + '\r\n')); await want(250, 'sending');
  await say('QUIT');
}

/* ---------- limits (in the R2 bucket the admin panel uses; skipped if it is missing) ---------- */

async function overLimit(request, env) {
  if (!env.MEDIA) return false;
  const now = Date.now(), hour = Math.floor(now / 3600e3), day = Math.floor(now / 864e5);
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode('contact\u0000' + ip + '\u0000' + (env.SMTP_PASS || ''))));
  const ipKey = `_contact/${hour}/${[...h.slice(0, 16)].map(b => b.toString(16).padStart(2, '0')).join('')}`, dayKey = `_contact/day/${day}`;
  const read = async k => { const o = await env.MEDIA.get(k); return o ? Number(await o.text()) || 0 : 0; };
  const [n, d] = await Promise.all([read(ipKey), read(dayKey)]);
  if (n >= PER_IP_HOUR || d >= PER_DAY) return true;
  await Promise.all([env.MEDIA.put(ipKey, String(n + 1)), env.MEDIA.put(dayKey, String(d + 1))]);
  return false;
}

/* ---------- the form ---------- */

export async function sendContact(request, env) {
  const wantsJson = (request.headers.get('accept') || '').includes('application/json');
  const reply = (status, error) => wantsJson
    ? Response.json(error ? { error } : { ok: true }, { status, headers: { 'cache-control': 'no-store' } })
    : Response.redirect(new URL(error ? '/?form=error#contact' : '/?form=sent#contact', SITE).toString(), 303);

  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const origin = request.headers.get('origin');
  if (origin && origin !== SITE) return reply(403, 'Please use the form on studioludwig.de.');
  if (Number(request.headers.get('content-length') || 0) > 20000) return reply(413, 'The message is too long.');

  let form;
  try { form = await request.formData(); } catch { return reply(400, 'The form could not be read.'); }
  const get = k => (typeof form.get(k) === 'string' ? form.get(k) : '');
  const name = oneLine(get('name'), 120), email = oneLine(get('email'), 200), message = clean(get('message'), 5000);

  // Spam checks: the hidden "website" field must stay empty, and nobody types a message in under 3 seconds.
  const started = Number(get('t'));
  if (get('website') || (started && Date.now() - started < 3000)) return reply(200);   // pretend success to bots
  if (!name || !message || !EMAIL.test(email)) return reply(400, 'Please fill in your name, a valid email and a message.');

  if (!mailReady(env)) return reply(503, 'The form is not switched on yet. Please email kontakt@studioludwig.de.');
  if (await overLimit(request, env)) return reply(429, 'Too many messages for now. Please email kontakt@studioludwig.de.');

  const to = EMAIL.test(env.CONTACT_TO || '') ? env.CONTACT_TO : mailbox(env).address;
  try {
    await smtpSend(env, {
      to, replyTo: email,
      subject: `studioludwig.de: message from ${name}`,
      text: `${message}\n\n-- \n${name} <${email}>\nsent with the form on studioludwig.de`
    });
  } catch (err) {
    console.log('contact form: sending failed', String(err && err.message || err).slice(0, 80));
    return reply(502, 'Sending failed. Please email kontakt@studioludwig.de.');
  }
  return reply(200);
}
