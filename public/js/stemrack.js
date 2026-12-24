/**
 * stemrack.js: the two small things on /stemrack that need a script.
 *   data-copy   puts the install line on the clipboard
 *   data-film   loads the karaoke clip when someone wants to see it, and plays it
 */
import { count } from '/js/count.js';

const line = document.querySelector('.st-install code').textContent.trim();

for (const b of document.querySelectorAll('[data-copy]')) {
  const label = b.textContent;
  b.addEventListener('click', async () => {
    count('copy-install');
    try {
      await navigator.clipboard.writeText(line);
      b.textContent = 'Copied';
    } catch {                                              // not allowed: select it, so that Ctrl+C is enough
      getSelection().selectAllChildren(document.querySelector('.st-install code'));
      b.textContent = 'Press Ctrl+C';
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
