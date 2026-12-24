/**
 * stemrack.js: the two small things on /stemrack that need a script.
 *   data-copy   puts the install line next to it on the clipboard
 *   data-film   loads the karaoke clip when someone wants to see it, and plays it
 */
import { count } from '/js/count.js';

for (const b of document.querySelectorAll('[data-copy]')) {
  const label = b.textContent, code = b.parentElement.querySelector('code');
  b.addEventListener('click', async () => {
    count('copy-install');
    try {
      await navigator.clipboard.writeText(code.textContent.trim());
      b.textContent = 'Copied';
    } catch {                                              // not allowed: select it, so that the keys are enough
      getSelection().selectAllChildren(code);
      b.textContent = /Mac/.test(navigator.platform) ? 'Press ⌘C' : 'Press Ctrl+C';
    }
    setTimeout(() => { b.textContent = label; }, 2400);
  });
}

for (const b of document.querySelectorAll('[data-film]')) {
  b.addEventListener('click', async () => {
    const label = b.querySelector('.btn');
    label.textContent = 'Loading';
    b.disabled = true;
    try {
      const r = await fetch(b.dataset.film);
      if (!r.ok) throw new Error(r.status);
      // the whole clip at once: Safari only plays from servers that hand out files in pieces, and this one does not
      const video = document.createElement('video');
      video.src = URL.createObjectURL(await r.blob());
      video.controls = video.playsInline = true;
      video.setAttribute('aria-label', b.querySelector('img').alt);
      b.replaceWith(video);
      await video.play();
    } catch {
      label.textContent = 'It did not load. Try again';
      b.disabled = false;
    }
  });
}
