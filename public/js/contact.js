/**
 * contact.js: sends the contact form in the background and shows the result.
 * The form also works without JavaScript (plain POST to /api/contact).
 * The sending itself happens in src/worker.js.
 */
export function initContactForm(form) {
  if (!form) return;
  // At the bottom of the page the form stays closed behind a button until someone asks for it:
  // the button, or "Contact" anywhere on the page (the article then gets a 'reveal' event).
  const article = form.closest('.project');
  if (form.closest('.finale')) {
    const opener = document.createElement('button');
    opener.type = 'button';
    opener.className = 'btn go contact-opener';
    opener.textContent = 'Write a message';
    form.before(opener);
    form.classList.add('collapsed');
    const reveal = focus => {
      if (!form.classList.contains('collapsed')) return;
      form.classList.remove('collapsed');
      opener.remove();
      if (focus) form.elements.name.focus({ preventScroll: true });
    };
    opener.addEventListener('click', () => reveal(true));
    article && article.addEventListener('reveal', () => reveal(false));
  }
  const status = form.querySelector('.form-status');
  const button = form.querySelector('button[type="submit"]');
  form.elements.t.value = Date.now();          // bots usually submit instantly; the worker checks this

  form.addEventListener('submit', async e => {
    e.preventDefault();
    button.disabled = true;
    status.textContent = 'Sending…';
    try {
      const res = await fetch(form.action, { method: 'POST', body: new FormData(form), headers: { accept: 'application/json' } });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        form.reset();
        form.elements.t.value = Date.now();
        status.textContent = 'Thanks, your message is on its way. I’ll reply by email.';
      } else {
        status.textContent = data.error || 'That did not work. Please email kontakt@studioludwig.de instead.';
      }
    } catch {
      status.textContent = 'No connection. Please try again or email kontakt@studioludwig.de.';
    }
    button.disabled = false;
  });
}
