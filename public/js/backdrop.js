/**
 * backdrop.js: the living parts of the night scene.
 *  - twinkling stars: each fades in and out, then reappears somewhere else
 *  - darkens the scene as you scroll down (--bd-dim 0..1 on .backdrop),
 *    so it is vivid at the top and calm behind the projects
 *  - settle(): after the page has loaded, dims the scene over SETTLE_MS even
 *    without scrolling, so it shows off once and then stops pulling attention
 */
const SETTLE_MS = 3000, SETTLE_TO = 0.6;   // how long, and how dark (0..1) the resting landing view gets
const STARS = innerWidth < 720 ? 16 : 48;   // each one is its own animated layer: fewer on phones   // fewer on phones: cheaper to animate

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
  let settled = 0;   // 0..1, grows during the first seconds after loading
  const update = () => {
    let dim = Math.max(settled * SETTLE_TO, Math.min(1, scrollY / (innerHeight * 0.9)));
    if (panel && panel.classList.contains('open') && panel.getBoundingClientRect().top < innerHeight * 0.5) dim = 1;
    el.style.setProperty('--bd-dim', dim.toFixed(3));
  };
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update);
  update();

  return {
    settle() {
      const t0 = performance.now();
      const tick = now => {
        const t = Math.min(1, (now - t0) / SETTLE_MS);
        settled = t * t * (3 - 2 * t);
        update();
        if (t < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
  };
}
