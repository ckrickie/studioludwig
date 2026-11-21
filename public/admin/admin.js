/* Admin panel front end. Everything the server sends is put on the page with textContent only. */

const $ = id => document.getElementById(id);
const HEADERS = { 'x-sl-admin': '1' };
const MAX_BYTES = 95 * 1024 * 1024;

const ui = {
  signin: $('signin'), panel: $('panel'), signout: $('signout'),
  form: $('signin-form'), pw: $('pw'), signinMsg: $('signin-msg'),
  preview: $('preview'), empty: $('empty'), meta: $('meta'),
  file: $('file'), upload: $('upload'), progress: $('progress'), uploadMsg: $('upload-msg'),
  invert: $('invert'), credit: $('credit'), save: $('save'), saveMsg: $('save-msg'),
  remove: $('remove'), removeMsg: $('remove-msg'), globalMsg: $('global-msg')
};

let localUrl = null;

function say(el, text, bad = false) {
  el.textContent = text || '';
  el.classList.toggle('bad', !!bad);
}

async function api(path, { method = 'GET', body } = {}) {
  const init = { method, headers: { ...HEADERS }, credentials: 'same-origin', cache: 'no-store', redirect: 'error' };
  if (body !== undefined) { init.headers['content-type'] = 'application/json'; init.body = JSON.stringify(body); }
  let res;
  try { res = await fetch('/api/admin/' + path, init); } catch { return { status: 0, data: { error: 'No connection. Please try again.' } }; }
  let data = {};
  try { data = await res.json(); } catch { /* empty or not JSON */ }
  return { status: res.status, data: data && typeof data === 'object' ? data : {} };
}

function showSignin(message) {
  ui.panel.hidden = true; ui.signout.hidden = true; ui.signin.hidden = false;
  say(ui.signinMsg, message || '');
  ui.pw.value = '';
  ui.pw.focus();
}

function formatSize(bytes) {
  return bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + ' MB' : Math.round(bytes / 1024) + ' KB';
}

function render(state) {
  ui.signin.hidden = true; ui.panel.hidden = false; ui.signout.hidden = false;
  ui.invert.checked = state.invert === true;
  ui.credit.value = typeof state.credit === 'string' ? state.credit : '';
  ui.preview.classList.toggle('inv', ui.invert.checked);
  const src = typeof state.src === 'string' && /^\/media\/screen\/[a-f0-9]{32}\.(mp4|webm)$/.test(state.src) ? state.src : null;
  if (!localUrl) showVideo(src);
  if (src) {
    const kind = state.type === 'video/webm' ? 'WebM' : 'MP4';
    const when = state.uploaded ? new Date(state.uploaded).toLocaleString() : '';
    say(ui.meta, `Live now: ${kind}, ${formatSize(Number(state.size) || 0)}${when ? ', uploaded ' + when : ''}.`);
  } else {
    say(ui.meta, 'Nothing is live yet.');
  }
  ui.remove.disabled = !src;
}

function showVideo(src) {
  ui.empty.hidden = !!src;
  if (!src) { ui.preview.removeAttribute('src'); ui.preview.load(); ui.preview.hidden = true; return; }
  ui.preview.hidden = false;
  if (ui.preview.getAttribute('src') !== src) { ui.preview.src = src; }
  ui.preview.play().catch(() => {});
}

function handle(res, msgEl) {
  if (res.status === 401) { showSignin('Your session ended. Please sign in again.'); return false; }
  if (res.status === 200) return true;
  say(msgEl, res.data.error || 'Something went wrong. Please try again.', true);
  return false;
}

async function load() {
  const res = await api('state');
  if (res.status === 401) return showSignin();
  if (res.status === 200) return render(res.data);
  ui.signin.hidden = true; ui.panel.hidden = true;
  say(ui.globalMsg, res.data.error || 'The admin panel is not available right now.', true);
}

/* ---- sign in / out ---- */

ui.form.addEventListener('submit', async e => {
  e.preventDefault();
  const password = ui.pw.value;
  if (!password) return say(ui.signinMsg, 'Please enter the password.', true);
  const btn = ui.form.querySelector('button');
  btn.disabled = true;
  say(ui.signinMsg, 'Signing in…');
  const res = await api('login', { method: 'POST', body: { password } });
  btn.disabled = false;
  ui.pw.value = '';
  if (res.status === 200) { say(ui.signinMsg, ''); return load(); }
  say(ui.signinMsg, res.data.error || 'Sign-in failed.', true);
  ui.pw.focus();
});

ui.signout.addEventListener('click', async () => {
  await api('logout', { method: 'POST' });
  showSignin('Signed out. Every open session has ended.');
});

/* ---- upload ---- */

function typeOf(file) {
  if (file.type === 'video/mp4' || file.type === 'video/webm') return file.type;
  if (/\.mp4$/i.test(file.name)) return 'video/mp4';
  if (/\.webm$/i.test(file.name)) return 'video/webm';
  return null;
}

ui.file.addEventListener('change', () => {
  say(ui.uploadMsg, '');
  if (localUrl) { URL.revokeObjectURL(localUrl); localUrl = null; }
  const file = ui.file.files[0];
  ui.upload.disabled = true;
  if (!file) return load();
  if (!typeOf(file)) return say(ui.uploadMsg, 'Please choose an MP4 or WebM video.', true);
  if (file.size > MAX_BYTES) return say(ui.uploadMsg, 'This video is larger than 95 MB. Please compress it first.', true);
  localUrl = URL.createObjectURL(file);
  showVideo(localUrl);
  say(ui.uploadMsg, 'Preview only. Upload it to put it live.');
  ui.upload.disabled = false;
});

ui.upload.addEventListener('click', () => {
  const file = ui.file.files[0];
  const type = file && typeOf(file);
  if (!type) return;
  ui.upload.disabled = true; ui.file.disabled = true;
  ui.progress.hidden = false; ui.progress.value = 0;
  say(ui.uploadMsg, 'Uploading…');

  const xhr = new XMLHttpRequest();
  xhr.open('PUT', '/api/admin/video');
  xhr.setRequestHeader('x-sl-admin', '1');
  xhr.setRequestHeader('content-type', type);
  xhr.responseType = 'json';
  xhr.upload.addEventListener('progress', e => { if (e.lengthComputable) ui.progress.value = Math.round(e.loaded / e.total * 100); });
  const done = () => { ui.file.disabled = false; ui.progress.hidden = true; };
  xhr.addEventListener('load', () => {
    done();
    const data = xhr.response && typeof xhr.response === 'object' ? xhr.response : {};
    if (!handle({ status: xhr.status, data }, ui.uploadMsg)) { ui.upload.disabled = false; return; }
    if (localUrl) { URL.revokeObjectURL(localUrl); localUrl = null; }
    ui.file.value = '';
    render(data);
    say(ui.uploadMsg, 'Uploaded. The site shows it within a minute.');
  });
  xhr.addEventListener('error', () => { done(); ui.upload.disabled = false; say(ui.uploadMsg, 'The upload broke off. Please try again.', true); });
  xhr.send(file);
});

/* ---- settings ---- */

ui.invert.addEventListener('change', () => ui.preview.classList.toggle('inv', ui.invert.checked));

ui.save.addEventListener('click', async () => {
  ui.save.disabled = true;
  const res = await api('settings', { method: 'POST', body: { credit: ui.credit.value, invert: ui.invert.checked } });
  ui.save.disabled = false;
  if (!handle(res, ui.saveMsg)) return;
  render(res.data);
  say(ui.saveMsg, 'Saved.');
});

/* ---- remove: two clicks, no browser dialog ---- */

let armTimer = 0;
ui.remove.addEventListener('click', async () => {
  if (!ui.remove.classList.contains('armed')) {
    ui.remove.classList.add('armed');
    ui.remove.textContent = 'Click again to remove';
    clearTimeout(armTimer);
    armTimer = setTimeout(() => { ui.remove.classList.remove('armed'); ui.remove.textContent = 'Remove video'; }, 4000);
    return;
  }
  clearTimeout(armTimer);
  ui.remove.classList.remove('armed');
  ui.remove.textContent = 'Remove video';
  ui.remove.disabled = true;
  const res = await api('video', { method: 'DELETE' });
  if (!handle(res, ui.removeMsg)) { ui.remove.disabled = false; return; }
  render(res.data);
  say(ui.removeMsg, 'Removed.');
});

load();
