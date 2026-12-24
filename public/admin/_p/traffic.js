/* Traffic: how many people came, from where, and what they did. The numbers are sums per day (src/stats.js); there is
   nothing about single visitors to show. */
import { h } from './panel.js';

const EVENTS = { 'split-2': 'Vocals removed', 'split-4': 'Song split into 4 tracks', 'split-6': 'Song split into 6 tracks', 'split-error': 'Splitting failed', 'split-memory': 'Browser ran out of memory', 'install': 'Installed as an app', 'from-file': 'Song came from a file', 'from-tab': 'Song recorded from a tab', 'from-link': 'Song came from a link',
  download: 'Tracks downloaded', 'copy-install': 'Install line copied', 'play-demo': 'Demo song played' };
const RANGES = [[7, '7 days'], [30, '30 days'], [90, '90 days'], [365, 'A year']];
const number = n => n.toLocaleString('en-GB');
const many = (n, one, more = one + 's') => `${number(n)} ${n === 1 ? one : more}`;
const date = (d, long) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: long ? 'short' : undefined, day: 'numeric', month: 'short', year: long ? 'numeric' : undefined });
let regions; try { regions = new Intl.DisplayNames(['en'], { type: 'region' }); } catch { /* old browser: the codes will do */ }
const country = c => { try { return (c === 'T1' ? 'Tor' : regions.of(c)) || c; } catch { return c; } };
const S = 'http://www.w3.org/2000/svg';
const svg = (tag, a = {}, kids = []) => { const e = document.createElementNS(S, tag); for (const k in a) e.setAttribute(k, a[k]); e.append(...kids); return e; };

export function traffic({ api }) {
  let range = 30, alive = true, timer = 0;
  const buttons = RANGES.map(([d, text]) => h('button.r-seg', { type: 'button', text, 'aria-pressed': String(d === range), onclick: () => { range = d; for (const [i, [x]] of RANGES.entries()) buttons[i].setAttribute('aria-pressed', String(x === d)); load(); } }));
  const tiles = h('div.t-tiles'), chart = h('div.t-chart'), read = h('p.t-read', { role: 'status' }), lists = h('div.t-lists'), foot = h('p.r-help'), skip = h('button.r-link', { type: 'button' }), msg = h('p.r-msg.bad', { role: 'alert' });
  const el = h('section.r-box.t', { 'aria-label': 'Traffic' }, [
    h('div.r-row.t-head', {}, [h('h2', { text: 'Traffic' }), h('div.r-segs', { role: 'group', 'aria-label': 'Time' }, buttons)]),
    msg, tiles, read, chart, lists, h('div.r-row', {}, [foot, skip])
  ]);

  function draw(s) {
    const sum = (l, f = () => true) => l.filter(f).reduce((n, r) => n + r.n, 0), last = s.days.at(-1);
    const visitors = s.days.reduce((n, d) => n + d.visitors, 0), views = s.days.reduce((n, d) => n + d.views, 0);
    const tile = (n, label, today) => h('div', {}, [h('b', { text: number(n) }), h('span', { text: label }), today === undefined ? null : h('small', { text: `${number(today)} today` })]);
    tiles.replaceChildren(tile(visitors, 'Visitors', last.visitors), tile(views, 'Pages opened', last.views), tile(sum(s.events, e => /^split-\d$/.test(e.name)), 'Songs split'), tile(sum(s.events, e => e.name === 'copy-install'), 'Install lines copied'));

    // one bar per day, or per week when there are too many days for that
    const step = s.days.length > 120 ? 7 : 1, bars = [];
    for (let i = s.days.length % step; i < s.days.length; i += step) { const d = s.days.slice(i, i + step); bars.push({ day: d[0].day, visitors: d.reduce((n, x) => n + x.visitors, 0), views: d.reduce((n, x) => n + x.views, 0) }); }
    const top = Math.max(1, ...bars.map(b => b.visitors)), W = 940, H = 150, w = W / bars.length;
    const rest = () => { read.textContent = `Most: ${many(top, 'visitor')} in one ${step > 1 ? 'week' : 'day'}`; };
    const tell = b => { read.textContent = `${step > 1 ? 'Week of ' : ''}${date(b.day, true)}: ${many(b.visitors, 'visitor')}, ${many(b.views, 'page')} opened`; };
    const picture = svg('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': `Visitors per ${step > 1 ? 'week' : 'day'}, ${date(bars[0].day)} to ${date(last.day)}. The table below has the numbers.` },
      bars.map((b, i) => {
        const t = b.visitors ? Math.max(3, b.visitors / top * (H - 6)) : 1, g = svg('g', { class: 't-bar' }, [svg('rect', { class: 't-hit', x: i * w, y: 0, width: w, height: H }), svg('rect', { class: b.visitors ? 't-fill' : 't-zero', x: i * w + Math.min(1, w / 8), y: H - t, width: Math.max(1, w - Math.min(2, w / 4)), height: t })]);
        g.addEventListener('pointerenter', () => tell(b)); g.addEventListener('pointerdown', () => tell(b));
        return g;
      }));
    picture.addEventListener('pointerleave', rest);
    rest();
    chart.replaceChildren(picture, h('div.t-axis', { 'aria-hidden': 'true' }, [h('span', { text: date(bars[0].day) }), h('span', { text: date(last.day) })]),
      h('details', {}, [h('summary', { text: 'As a table' }), h('table', {}, [h('thead', {}, h('tr', {}, ['Day', 'Visitors', 'Pages'].map(text => h('th', { text })))), h('tbody', {}, [...s.days].reverse().filter(d => d.visitors || d.views).map(d => h('tr', {}, [h('td', { text: date(d.day, true) }), h('td', { text: number(d.visitors) }), h('td', { text: number(d.views) })])))])]));

    const list = (title, rows, name = x => x, none = 'Nothing yet') => {
      const high = Math.max(1, ...rows.map(r => r.n));
      return h('section', { 'aria-label': title }, [h('h3', { text: title }), rows.length ? h('ul', {}, rows.slice(0, 12).map(r => { const bar = h('i'); bar.style.width = `${(r.n / high * 100).toFixed(1)}%`; return h('li', {}, [bar, h('span', { text: name(r.name) }), h('b', { text: number(r.n) })]); })) : h('p.r-help', { text: none })]);
    };
    lists.replaceChildren(
      list('Pages', s.pages), list('Came from', s.from, x => x, 'Nobody yet'), list('What they did', s.events, x => EVENTS[x] || x),
      list('Countries', s.countries, country), list('Device', s.devices), list('Search engines and AI', s.crawlers, x => x, 'None came by yet'));
    foot.textContent = s.since ? `Counted since ${date(s.since, true)}. Bots are left out. “Direct” means the browser does not say where it came from. Put ?from=tiktok behind a link you share, and it shows up as tiktok.` : 'Nothing counted yet.';
    mark(s.skipped);
  }
  function mark(on) { skip.textContent = on ? 'This browser is not counted. Count it again' : 'Don’t count this browser'; skip.onclick = async () => { const r = await api('skip', { method: 'POST', body: { on: !on } }); if (r.status === 200) mark(!on); }; }

  async function load() {
    clearTimeout(timer);
    const want = range, r = await api(`traffic?days=${want}`);
    if (!alive || want !== range) return;
    msg.textContent = r.status === 200 ? '' : r.data.error || 'The numbers could not be loaded.';
    if (r.status === 200) draw(r.data);
    timer = setTimeout(() => { if (!document.hidden) load(); }, 60000);
  }
  load();
  return { el, stop() { alive = false; clearTimeout(timer); } };
}
