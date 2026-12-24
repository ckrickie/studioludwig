/**
 * Front door for the static site in /public.
 * - www.studioludwig.de  -> studioludwig.de (301)
 * - POST /api/contact     -> sends the contact form to my inbox through my own mail server (src/mail.js)
 * - preview hosts (*.workers.dev) get a noindex header so search engines skip them
 * - /api/account, /api/account/* -> accounts of the browser stem splitter (see src/accounts.js)
 * - /admin, /api/admin/*  -> admin panel for the screen video (see src/admin.js), real domain only
 * - /api/screen-video     -> which video the screen wall shows (public, read only)
 * - /media/screen/*       -> the uploaded video itself, from R2
 * Everything else is served straight from the static files.
 *
 * Contact form setup: see src/mail.js (sent through my own mail server, SMTP_* variables).
 */
import { adminApi, screenVideo, media, panelAllowed, ADMIN_PAGE_HEADERS } from './admin.js';
import { sendContact } from './mail.js';
import { account, Accounts } from './accounts.js';

export { Accounts };

const SITE = 'https://studioludwig.de';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname === 'www.studioludwig.de') {
      url.hostname = 'studioludwig.de';
      return Response.redirect(url.toString(), 301);
    }
    if (url.pathname === '/api/contact') return sendContact(request, env);
    if (url.pathname === '/api/screen-video') return screenVideo(request, env);
    if (url.pathname === '/api/account' || url.pathname.startsWith('/api/account/')) return account(request, env, url);
    if (url.pathname.startsWith('/api/admin/')) return adminApi(request, env, url);
    if (url.pathname.startsWith('/media/')) return media(request, env, url);

    // Decide on the decoded path: an encoded spelling (/%61dmin/%5Fp/…) must not slip past the admin rules.
    let path;
    try { path = decodeURIComponent(url.pathname).replace(/\/{2,}/g, '/').toLowerCase(); } catch { return new Response('Bad request', { status: 400 }); }
    if (path !== url.pathname.toLowerCase() && path.startsWith('/admin')) return new Response('Not found', { status: 404 });

    if (path === '/admin' || path.startsWith('/admin/')) {
      // The panel exists only on the real domain: preview hosts and look-alike hosts get a plain 404.
      if (url.origin !== SITE) return new Response('Not found', { status: 404 });
      // the panel itself (/admin/_p/) only exists for a signed-in session; the gate is all anyone else gets
      if (path.startsWith('/admin/_p') && !(await panelAllowed(request, env, url))) return new Response('Not found', { status: 404 });
      const res = await env.ASSETS.fetch(request);
      const out = new Response(res.body, res);
      for (const [k, v] of Object.entries(ADMIN_PAGE_HEADERS)) out.headers.set(k, v);
      return out;
    }

    const res = await env.ASSETS.fetch(request);
    if (!url.hostname.endsWith('.workers.dev')) return res;
    const out = new Response(res.body, res);
    out.headers.set('x-robots-tag', 'noindex, nofollow');
    return out;
  }
};
