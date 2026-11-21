/* Runs before the page paints (plain script in <head>, not a module): on the first visit of a tab
   the loading screen covers the page until js/loader.js is done, so the homepage never flashes.
   Kept as a file, not inline, so the Content-Security-Policy can forbid inline scripts entirely. */
try {
  if (sessionStorage.getItem('sl-seen') !== '1') {
    document.documentElement.classList.add('booting');
    setTimeout(function () { document.documentElement.classList.remove('booting'); }, 12000);
  }
} catch (e) { /* storage blocked: no loading screen */ }
