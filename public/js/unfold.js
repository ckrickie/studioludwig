/**
 * unfold.js: opening a side of the cube.
 *
 * Clicking a side turns it to the front, then the panel #unfold folds open
 * downwards under the stage and shows that project's <article>. The panel is
 * as long as the article needs, so the page simply keeps going down.
 *
 * A sticky bar at the top of the panel offers: fold back (to the cube),
 * back to the top, and a button per side to switch straight to another one.
 *
 * Without JavaScript the articles are just stacked sections (see .js rules in cube.css).
 */
import { wave, reducedMotion, scrollToY, scrollToEl } from './fx.js';

export function createUnfold({ panel, articles, cube, stage }) {
  let current = -1, busy = false;

  /* ---- sticky navigation bar ---- */
  const nav = document.createElement('nav');
  nav.className = 'unfold-nav';
  nav.setAttribute('aria-label', 'Opened side');
  nav.innerHTML = `<button data-act="fold">↑ Fold back</button><button data-act="top">Top</button><div class="sides"></div>`;
  const sides = nav.querySelector('.sides');
  articles.forEach((a, i) => {
    const b = document.createElement('button');
    b.textContent = a.dataset.title;
    b.addEventListener('click', () => open(i));
    sides.appendChild(b);
  });
  panel.prepend(nav);
  nav.querySelector('[data-act="fold"]').addEventListener('click', () => close(() => scrollToEl(stage, 'center')));
  nav.querySelector('[data-act="top"]').addEventListener('click', () => close(() => scrollToY(0)));

  const fold = (dir) => panel.animate(
    dir > 0
      ? [{ transform: 'perspective(1600px) rotateX(-88deg)', opacity: 0.2 }, { transform: 'perspective(1600px) rotateX(0deg)', opacity: 1 }]
      : [{ transform: 'perspective(1600px) rotateX(0deg)', opacity: 1 }, { transform: 'perspective(1600px) rotateX(-88deg)', opacity: 0 }],
    { duration: reducedMotion ? 1 : dir > 0 ? 850 : 450, easing: 'cubic-bezier(.7,0,.2,1)' }
  ).finished;

  function show(i) {
    articles.forEach((a, k) => a.classList.toggle('open', k === i));
    [...sides.children].forEach((b, k) => b.setAttribute('aria-current', String(k === i)));
    // on phones the side buttons are one scrollable row: bring the active one into view
    const btn = sides.children[i];
    if (btn && sides.scrollWidth > sides.clientWidth) sides.scrollTo({ left: btn.offsetLeft - sides.offsetLeft - sides.clientWidth / 2 + btn.offsetWidth / 2, behavior: reducedMotion ? 'instant' : 'smooth' });
    current = i;
    history.replaceState(null, '', '#' + articles[i].id);
  }

  async function open(i) {
    // a side whose article lives elsewhere on the page (contact, at the bottom): just go there
    if (!panel.contains(articles[i])) {
      close();
      articles[i].dispatchEvent(new CustomEvent('reveal'));   // e.g. opens the contact form
      history.replaceState(null, '', '#' + articles[i].id);
      scrollToEl(articles[i]);
      return;
    }
    if (busy || i === current) { scrollToEl(panel); return; }
    busy = true;
    if (current >= 0) await fold(-1);
    cube.goTo(i);
    panel.classList.add('open'); // measure the side buttons only after the bar is visible
    show(i);
    // The cube will be off screen. Let Tab continue into the chosen article.
    if (cube.el.contains(document.activeElement)) {
      const heading = articles[i].querySelector('h2');
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
    const c = cube.center(); cube.flash(); wave(c.x, c.y, 1.2);
    const top = panel.getBoundingClientRect().top + scrollY - 8;
    setTimeout(() => scrollToY(top), 250);   // far away (e.g. clicked at the top): a jump, so nothing on the way fires
    await fold(1);
    busy = false;
  }

  async function close(after) {
    if (current < 0 || busy) { after && after(); return; }
    busy = true;
    after && after();
    await fold(-1);
    panel.classList.remove('open');
    articles.forEach(a => a.classList.remove('open'));
    current = -1;
    history.replaceState(null, '', location.pathname);
    busy = false;
  }

  return { open, close };
}
