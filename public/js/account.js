/**
 * account.js: signing in on /stemrack/web with an email address and a code (src/accounts.js). No password.
 */
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
let known = null, box = null;

async function ask(action, body) {
  const r = await fetch(`/api/account/${action}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
  const a = await r.json().catch(() => ({}));
  if (a.off) known = { email: null, off: a.off };
  if (!r.ok) throw Object.assign(new Error(a.error || 'That did not work. Please try again.'), { off: a.off });
  return a;
}

/** { email } when signed in, { email: null } when not. off: nobody can sign in right now. */
export async function account() {
  if (known) return known;
  try { const r = await fetch('/api/account'); known = r.ok ? await r.json() : { email: null, off: true }; } catch { return { email: null, off: true }; }
  return known;
}

/** Asks for the address, then for the code. True as soon as someone is signed in, or if it turns out that nobody can right now. False if the window is closed. */
export function signIn(why) {
  return new Promise(done => {
    let email = '';
    const say = el('p', { className: 'sw-error', hidden: true }), body = el('div'), d = el('dialog', { className: 'sw-sign' }, body, say);
    say.setAttribute('role', 'alert');
    d.setAttribute('aria-labelledby', 'sign-title');
    const form = (kids, run) => {
      const f = el('form', { onsubmit: async e => {
        e.preventDefault();
        const b = f.querySelector('.go');
        say.hidden = true; b.disabled = true;
        try { await run(); } catch (x) { if (x.off) return d.close('in'); say.textContent = x.message; say.hidden = false; }
        b.disabled = false;
      } }, ...kids);
      body.replaceChildren(f);
      f.querySelector('input').focus();
    };
    const no = () => el('button', { type: 'button', onclick: () => d.close() }, 'Not now');
    const address = () => {
      const input = el('input', { type: 'email', name: 'email', autocomplete: 'email', required: true, maxLength: 200, value: email });
      form([el('h2', { id: 'sign-title' }, 'Sign in'), el('p', {}, why), el('label', {}, el('span', {}, 'Email'), input), el('div', { className: 'controls' }, el('button', { className: 'go' }, 'Send me a code'), no()),
        el('p', { className: 'note' }, 'No password, no newsletter. Your address is only used for signing in. ', el('a', { href: '/datenschutz#konto', target: '_blank' }, 'Privacy, in German'))],
      async () => { email = input.value.trim(); await ask('code', { email }); code(); });
    };
    const code = () => {
      const input = el('input', { name: 'code', inputMode: 'numeric', autocomplete: 'one-time-code', required: true, maxLength: 9, className: 'sw-code' });
      form([el('h2', { id: 'sign-title' }, 'Enter the code'), el('p', {}, 'It is in the mail to ', el('b', {}, email), ' and works for 10 minutes. Nothing there? Look in the spam folder.'), el('label', {}, el('span', {}, 'Code'), input),
        el('div', { className: 'controls' }, el('button', { className: 'go' }, 'Sign in'), el('button', { type: 'button', onclick: () => { say.hidden = true; address(); } }, 'Other address or new code'))],
      async () => { known = await ask('login', { email, code: input.value }); show(); d.close('in'); });
    };
    d.addEventListener('close', () => { d.remove(); done(d.returnValue === 'in'); });
    document.body.append(d);
    d.showModal();
    address();
  });
}

function show() {
  if (!box) return;
  const run = (action, text) => async () => {
    if (text && !confirm(text)) return;
    try { await ask(action); known = { email: null }; show(); } catch (e) { box.append(` ${e.message}`); }
  };
  box.hidden = !known?.email;
  if (known?.email) box.replaceChildren('Signed in as ', el('b', {}, known.email), '. ', el('button', { type: 'button', onclick: run('logout') }, 'Sign out'), ' ', el('button', { type: 'button', onclick: run('delete', 'Delete your account and your address? This cannot be undone.') }, 'Delete my account'));
}
/** Shows in this element who is signed in, with the ways out. */
export function showAccount(where) { box = where; account().then(show); }
