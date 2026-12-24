/**
 * sw.js: keeps the browser splitter working without internet, for people who installed it as an app (keep() in js/splitter.js starts it).
 *
 * It only ever stores files of this website, never a song. With internet everything comes from the server as usual, so nobody works with an
 * old version. The model is the exception: its name changes with its content.
 */
const CACHE = 'stemrack-app';
addEventListener('install', () => skipWaiting());
addEventListener('activate', e => e.waitUntil(clients.claim()));
addEventListener('message', e => { if (e.data?.keep) e.waitUntil(keep(e.data.keep)); });

async function keep(files) {
  const c = await caches.open(CACHE);
  for (const f of files) try { if (!await c.match(f)) await c.add(f); } catch { /* with the next start */ }
}

addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method === 'GET' && u.origin === location.origin && !u.pathname.startsWith('/api/')) e.respondWith(answer(e.request, u.pathname));
});
async function answer(request, path) {
  const c = await caches.open(CACHE), kept = await c.match(path);
  if (kept && path.startsWith('/vendor/scnet/scnet-')) return kept;
  try {
    const fresh = await fetch(request);
    if (kept && fresh.status === 200) await c.put(path, fresh.clone());
    return fresh;
  } catch (e) {
    if (kept) return kept;
    throw e;
  }
}
