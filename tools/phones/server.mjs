/**
 * The website as a real phone browser gets to see it in the tests (.github/workflows/phones.yml): `wrangler dev` with a test script added to
 * the splitter's pages. The script (page.js) splits a song by itself and reports every step here.
 *
 *   node tools/phones/server.mjs results.jsonl        listens on 9000, expects `wrangler dev --port 8787`
 *
 * song.mp3 is the start of the demo song, "Alive (Doing It Right)" by Mise Darling, CC BY 4.0: https://creativecommons.org/licenses/by/4.0/
 */
import { createServer } from 'node:http';
import { appendFile, readFile } from 'node:fs/promises';

const here = new URL('.', import.meta.url), results = process.argv[2] || 'results.jsonl', SITE = 'http://127.0.0.1:8787';
const own = { 'page.js': 'text/javascript', 'song.mp3': 'audio/mpeg' };

createServer(async (ask, give) => {
  const u = new URL(ask.url, 'http://localhost:9000'), name = u.pathname.replace('/__phone/', '');
  try {
    if (u.pathname === '/__phone/report') {
      let text = '';
      for await (const part of ask) text += part;
      console.log(text);
      await appendFile(results, `${text}\n`);
      give.writeHead(204).end();
    } else if (own[name]) {
      give.writeHead(200, { 'content-type': own[name], 'cross-origin-resource-policy': 'same-origin' }).end(await readFile(new URL(name, here)));
    } else {
      const r = await fetch(SITE + ask.url, { method: ask.method, headers: { 'user-agent': ask.headers['user-agent'] || '' }, redirect: 'manual', ...(ask.method === 'POST' ? { body: ask, duplex: 'half' } : {}) });
      const headers = Object.fromEntries([...r.headers].filter(([k]) => !['content-encoding', 'content-length', 'transfer-encoding', 'connection'].includes(k)));
      let body = Buffer.from(await r.arrayBuffer());
      if (headers['content-security-policy']) headers['content-security-policy'] = headers['content-security-policy'].replace('; upgrade-insecure-requests', '');      // there is no https on this test server
      if (u.searchParams.has('phone') && headers['content-type']?.includes('text/html')) body = Buffer.from(body.toString().replace('</head>', '<script type="module" src="/__phone/page.js"></script></head>'));
      give.writeHead(r.status, { ...headers, 'content-length': body.length }).end(ask.method === 'HEAD' ? undefined : body);
    }
  } catch (e) { give.writeHead(502).end(String(e)); }
}).listen(9000, () => console.log('http://localhost:9000'));
