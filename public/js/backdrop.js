/**
 * backdrop.js: the living parts of the night scene.
 *  - twinkling stars: each fades in and out, then reappears somewhere else
 *  - darkens the scene as you scroll down (--bd-dim 0..1 on .backdrop),
 *    so it is vivid at the top and calm behind the projects
 */
const STARS = 70;

export function initBackdrop(el) {
  if (!el) return;
  const layer = el.querySelector('.bd-stars');
  if (layer) {
    const placeStar = s => { s.style.left = Math.random() * 100 + '%'; s.style.top = Math.random() * 82 + '%'; };
    for (let i = 0; i < STARS; i++) {
      const s = document.createElement('span');
      s.className = 'tw' + (Math.random() < 0.12 ? ' big' : '');
      s.style.setProperty('--d', (3 + Math.random() * 6).toFixed(2) + 's');
      s.style.setProperty('--delay', (-Math.random() * 9).toFixed(2) + 's');
      placeStar(s);
      s.addEventListener('animationiteration', () => placeStar(s));
      layer.appendChild(s);
    }
  }
  const panel = document.getElementById('unfold');
  const update = () => {
    let dim = Math.min(1, scrollY / (innerHeight * 0.9));
    if (panel && panel.classList.contains('open') && panel.getBoundingClientRect().top < innerHeight * 0.5) dim = 1;
    el.style.setProperty('--bd-dim', dim.toFixed(3));
  };
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update);
  update();
}
