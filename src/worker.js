/**
 * Front door for the static site in /public.
 * - www.studioludwig.de  -> studioludwig.de (301)
 * - POST /api/contact     -> sends the contact form to my inbox (see sendContact)
 * - preview hosts (*.workers.dev) get a noindex header so search engines skip them
 * Everything else is served straight from the static files.
 *
 * Contact form setup (Cloudflare dashboard -> Worker "studioludwig" -> Settings -> Variables and Secrets):
 *   RESEND_API_KEY  (secret)  API key from resend.com
 *   CONTACT_TO      (text)    address that receives the messages
 *   CONTACT_FROM    (text)    optional sender, e.g. "Studio Ludwig <form@studioludwig.de>" once the domain is verified at Resend;
 *                             without it Resend's test sender is used, which can only deliver to the Resend account's own address.
 */
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname === 'www.studioludwig.de') {
      url.hostname = 'studioludwig.de';
      return Response.redirect(url.toString(), 301);
    }
    if (url.pathname === '/api/contact') return sendContact(request, env);

    const res = await env.ASSETS.fetch(request);
    if (!url.hostname.endsWith('.workers.dev')) return res;
    const out = new Response(res.body, res);
    out.headers.set('x-robots-tag', 'noindex, nofollow');
    return out;
  }
};

async function sendContact(request, env) {
  const wantsJson = (request.headers.get('accept') || '').includes('application/json');
  const reply = (status, error) => wantsJson
    ? Response.json(error ? { error } : { ok: true }, { status })
    : Response.redirect(new URL(error ? '/?form=error#contact' : '/?form=sent#contact', request.url).toString(), 303);

  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  let form;
  try { form = await request.formData(); } catch { return reply(400, 'The form could not be read.'); }
  const get = k => String(form.get(k) || '').trim();
  const name = get('name').slice(0, 120), email = get('email').slice(0, 200), message = get('message').slice(0, 5000);

  // Spam checks: the hidden "website" field must stay empty, and nobody types a message in under 3 seconds.
  const started = Number(get('t'));
  if (get('website') || (started && Date.now() - started < 3000)) return reply(200);   // pretend success to bots
  if (!name || !message || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply(400, 'Please fill in your name, a valid email and a message.');

  if (!env.RESEND_API_KEY || !env.CONTACT_TO) return reply(503, 'The form is not switched on yet. Please email kontakt@studioludwig.de.');
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      from: env.CONTACT_FROM || 'Studio Ludwig <onboarding@resend.dev>',
      to: [env.CONTACT_TO],
      reply_to: email,
      subject: `studioludwig.de: message from ${name}`,
      text: `${message}\n\n— ${name} <${email}>`
    })
  });
  return res.ok ? reply(200) : reply(502, 'Sending failed. Please email kontakt@studioludwig.de.');
}
