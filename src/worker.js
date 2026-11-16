/**
 * Tiny front door for the static site in /public.
 * - www.studioludwig.de  -> studioludwig.de (301)
 * - preview hosts (*.workers.dev) get a noindex header so search engines skip them
 * Everything else is served straight from the static files.
 */
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname === 'www.studioludwig.de') {
      url.hostname = 'studioludwig.de';
      return Response.redirect(url.toString(), 301);
    }
    const res = await env.ASSETS.fetch(request);
    if (!url.hostname.endsWith('.workers.dev')) return res;
    const out = new Response(res.body, res);
    out.headers.set('x-robots-tag', 'noindex, nofollow');
    return out;
  }
};
