/**
 * bake.js: draw a vector picture once into a bitmap, so the browser never has to render it again.
 *
 * The halftone figures on the screens (thousands of pattern dots) and the cube's far sky
 * (hundreds of stars) are expensive to draw as SVG, and the browser redraws them whenever a
 * screen switches figure. Baked into an image they cost one decode, then only moving pixels.
 * The loading screen bakes them (js/loader.js lists them as tasks); visitors who skip the
 * loader get them baked in the background when the browser is idle.
 *
 *   bake(svgMarkup, size) -> Promise<url>   a blob: URL of a PNG, size x size pixels
 *   colour(name)          -> '#rrggbb'       a palette colour from css/tokens.css, for inline SVG styles
 */
export function colour(name) {
  return getComputedStyle(document.documentElement).getPropertyValue('--' + name).trim();
}

export function bake(svg, size) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = c.height = size;
      c.getContext('2d').drawImage(img, 0, 0, size, size);
      c.toBlob(b => (b ? resolve(URL.createObjectURL(b)) : reject(new Error('bake failed'))), 'image/png');
    };
    img.onerror = reject;
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
}

// run a function when the browser has nothing else to do (or soon, where that is not supported)
export const whenIdle = fn => ('requestIdleCallback' in window ? requestIdleCallback(fn, { timeout: 3000 }) : setTimeout(fn, 800));
