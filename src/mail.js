/**
 * Sends the sign-in codes of the accounts (accounts.js) through a mail server (SMTP), no third party in between. Switched off for now:
 * nobody signs in, and kontakt@studioludwig.de only forwards, it has no mailbox to send from.
 *
 * Setup: Cloudflare dashboard -> Worker "studioludwig" -> Settings -> Variables and Secrets:
 *   SMTP_HOST   the mail server for sending
 *   SMTP_PORT   465 (TLS from the start, default) or 587 (STARTTLS)
 *   SMTP_USER   the address of the mailbox, which is also its login
 *   SMTP_PASS   its password, as type "Secret". As plain text everybody with access to the Cloudflare account can read it.
 *
 * Safety: the address must pass a strict pattern (no spaces, brackets, commas, quotes, line breaks); names and subject are sent as
 * encoded words and the text as base64, so nothing can add recipients or headers.
 */
import { connect } from 'cloudflare:sockets';

const enc = new TextEncoder(), dec = new TextDecoder();
export const EMAIL = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;

const b64 = bytes => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); };
const word = text => `=?UTF-8?B?${b64(enc.encode(text))}?=`;            // RFC 2047: any characters, no header tricks
const wrap76 = s => s.replace(/.{1,76}/g, '$&\r\n');

/* ---------- SMTP ---------- */

export const mailbox = env => ({ host: env.SMTP_HOST, port: Number(env.SMTP_PORT || 465), user: env.SMTP_USER, pass: env.SMTP_PASS });
export const mailReady = env => !!(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS);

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
/** Would the mail server take a mail from us? Signs in, says who it would be from, and leaves without sending anything. */
export const smtpCheck = env => smtpSend(env, null);

async function deliver(env, mail, line) {
  const { host, port, user, pass } = mailbox(env);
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
  await say('AUTH PLAIN ' + b64(enc.encode('\u0000' + user + '\u0000' + pass))); await want(235, 'login');
  await say(`MAIL FROM:<${user}>`); await want(250, 'sending');
  if (!mail) { await say(`RCPT TO:<${user}>`); await want([250, 251], 'sending'); await say('QUIT'); return; }  // many servers judge the sender only now
  const { to, from, subject, text } = mail;
  await say(`RCPT TO:<${to}>`); await want([250, 251], 'recipient');
  await say('DATA'); await want(354, 'sending');
  const id = `<${crypto.randomUUID()}@studioludwig.de>`;
  const msg = [
    `From: ${word(from)} <${user}>`,
    `To: <${to}>`,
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
