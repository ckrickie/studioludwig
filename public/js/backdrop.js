/**
 * backdrop.js: darkens the night scene as you scroll down, so it is vivid at
 * the top and calm behind the projects. Sets --bd-dim (0..1) on .backdrop.
 */
export function initBackdrop(el) {
  if (!el) return;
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
