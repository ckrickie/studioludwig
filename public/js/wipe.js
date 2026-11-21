/**
 * wipe.js: text that is uncovered by a sliding block, line by line.
 *
 * For every element with data-wipe: its text is split into the lines it actually wraps to.
 * When it comes into view, a block in the accent colour grows over each line from the left,
 * the text appears underneath, and the block slides away to the right. Lines follow each
 * other a moment apart. Runs once per element; with reduced motion the text is just there.
 * On resize the lines are measured again (already uncovered text stays uncovered).
 * Styles: .wl in css/base.css.
 *
 *   initWipe(start)  start: a Promise; elements already on screen wait for it (the loading screen)
 */
import { reducedMotion } from './fx.js';

const LINE_GAP_MS = 90;   // delay from one line to the next

// split el's content into lines: words (and inline elements such as links) are measured,
// grouped by their vertical position, and each group is wrapped in a line element
function split(el) {
  if (!el.dataset.wipeSrc) el.dataset.wipeSrc = el.innerHTML;
  el.innerHTML = el.dataset.wipeSrc;
  const tokens = [];
  [...el.childNodes].forEach(node => {
    if (node.nodeType === 3) {
      node.textContent.split(/(\s+)/).forEach(part => {
        if (!part) return;
        if (/^\s+$/.test(part)) tokens.push(document.createTextNode(' '));
        else { const s = document.createElement('span'); s.textContent = part; tokens.push(s); }
      });
    } else tokens.push(node.cloneNode(true));
  });
  el.replaceChildren(...tokens);
  const lines = [];
  let top = null;
  tokens.forEach(t => {
    if (t.nodeType === 3) { lines.length && lines[lines.length - 1].push(t); return; }
    const y = t.getBoundingClientRect().top;
    if (top === null || Math.abs(y - top) > 4) { lines.push([]); top = y; }
    lines[lines.length - 1].push(t);
  });
  el.classList.add('split');
  el.replaceChildren(...lines.map((words, i) => {
    const outer = document.createElement('span');
    outer.className = 'wl';
    const inner = document.createElement('span');
    inner.className = 'wl-in';                  // carries the block (::after)
    inner.style.setProperty('--wl-delay', `${i * LINE_GAP_MS}ms`);
    const text = document.createElement('span');
    text.className = 'wl-t';                    // the words, shown once the block covers them
    while (words.length && words[words.length - 1].nodeType === 3) words.pop();   // no trailing space
    text.append(...words);
    inner.append(text);
    outer.append(inner, ' ');
    return outer;
  }));
}

export function initWipe(start = Promise.resolve()) {
  const els = [...document.querySelectorAll('[data-wipe]')];
  if (!els.length || reducedMotion || !('IntersectionObserver' in window)) return;
  const prepare = () => els.forEach(el => { if (el.offsetParent) split(el); });
  document.fonts ? document.fonts.ready.then(prepare) : prepare();
  els.forEach(el => el.classList.add('wipe-ready'));   // text hidden until its block has passed

  start.then(() => {
    const io = new IntersectionObserver(entries => entries.forEach(e => {
      if (!e.isIntersecting) return;
      e.target.classList.add('wiped');
      io.unobserve(e.target);
    }), { rootMargin: '0px 0px -10% 0px' });
    els.forEach(el => io.observe(el));
  });

  let t;
  addEventListener('resize', () => { clearTimeout(t); t = setTimeout(prepare, 200); });
}
