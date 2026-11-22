/**
 * home.js: a way back up from anywhere. Once the header (with its fox) has scrolled away, the fox
 * stays pinned at the top left; a click closes an open project and jumps straight to the landing
 * screen (an instant jump when far, so the effects in between don't all replay; see fx.js).
 */
import { scrollToY, view } from './fx.js';

export function initHome({ close }) {
  const a = document.createElement('a');
  a.className = 'home-fox';
  a.href = '#top';
  a.setAttribute('aria-label', 'Back to the start');
  a.setAttribute('translate', 'no');
  const img = document.createElement('img');
  img.src = '/assets/fox.svg'; img.alt = ''; img.width = 22; img.height = 30;
  a.append(img);
  document.body.append(a);

  let shown = false;
  const update = () => {
    const show = view.y > 140;
    if (show === shown) return;
    shown = show;
    a.classList.toggle('on', show);
    a.tabIndex = show ? 0 : -1;
    document.documentElement.classList.toggle('home-on', show);   // makes room for the fox (see sides.css)
  };
  addEventListener('scroll', update, { passive: true });
  update();

  a.addEventListener('click', e => {
    e.preventDefault();
    if (location.hash) history.pushState(null, '', location.pathname + location.search);
    close(() => scrollToY(0));
  });
}
