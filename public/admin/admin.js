/* The gate. Signs in, then loads the panel from /admin/_p/, which the server hands out only to a
   signed-in session. Nothing the server sends is put on the page as HTML. */
import { startGate, hurtGate } from './gate.js';

const $ = id => document.getElementById(id);
const HEADERS = { 'x-sl-admin': '1' };
const gate = $('signin'), form = $('signin-form'), pw = $('pw'), msg = $('signin-msg'), room = $('room');

/* JSON call to the admin API; never throws. */
async function api(path, { method = 'GET', body } = {}) {
  const init = { method, headers: { ...HEADERS }, credentials: 'same-origin', cache: 'no-store', redirect: 'error' };
  if (body !== undefined) { init.headers['content-type'] = 'application/json'; init.body = JSON.stringify(body); }
  let res;
  try { res = await fetch('/api/admin/' + path, init); } catch { return { status: 0, data: { error: 'No connection. Please try again.' }, headers: new Headers() }; }
  let data = {};
  try { data = await res.json(); } catch { /* empty or not JSON */ }
  if (res.status === 401 && path !== 'login') showGate(panel ? 'Your session ended.' : '');
  return { status: res.status, data: data && typeof data === 'object' ? data : {}, headers: res.headers };
}

/* File upload with progress (fetch cannot report upload progress). */
function upload(path, file, type, onProgress) {
  return new Promise(resolve => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', '/api/admin/' + path);
    xhr.setRequestHeader('x-sl-admin', '1');
    xhr.setRequestHeader('content-type', type);
    xhr.responseType = 'json';
    xhr.upload.addEventListener('progress', e => { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total); });
    xhr.addEventListener('load', () => {
      if (xhr.status === 401) showGate(panel ? 'Your session ended.' : '');
      resolve({ status: xhr.status, data: xhr.response && typeof xhr.response === 'object' ? xhr.response : {} });
    });
    xhr.addEventListener('error', () => resolve({ status: 0, data: { error: 'The upload broke off. Please try again.' } }));
    xhr.send(file);
  });
}

let panel = null, deadTimer = 0, busy = false;

function showGate(message) {
  if (panel) { panel.unmount(); panel = null; }
  room.hidden = true;
  document.body.classList.remove('in-room');
  gate.classList.remove('open', 'busy', 'hurt');
  gate.hidden = false;
  msg.textContent = message || '';
  pw.value = '';
  startGate();
  if (!pw.disabled) pw.focus();
}

function gateState(name, on) { gate.classList.toggle(name, on); }

function hurt() {
  gateState('hurt', false);
  void gate.offsetWidth;                       // restart the shake
  gateState('hurt', true);
  hurtGate();
  setTimeout(() => gateState('hurt', false), 700);
}

function lockFor(seconds) {
  clearTimeout(deadTimer);
  gateState('dead', true);
  pw.disabled = true;
  pw.blur();
  deadTimer = setTimeout(() => { gateState('dead', false); pw.disabled = false; pw.focus(); }, Math.min(seconds, 86400) * 1000);
}

function addStyle(href) {
  if (document.querySelector(`link[href="${href}"]`)) return Promise.resolve();
  return new Promise(resolve => {
    const l = document.createElement('link');
    l.rel = 'stylesheet'; l.href = href;
    l.addEventListener('load', resolve); l.addEventListener('error', resolve);
    document.head.append(l);
  });
}

async function enterRoom(state) {
  try {
    await addStyle('/admin/_p/panel.css');
    const [mod, { traffic }] = await Promise.all([import('/admin/_p/panel.js'), import('/admin/_p/traffic.js')]);
    gate.hidden = true;
    document.body.classList.add('in-room');
    room.hidden = false;
    const numbers = traffic({ api }), editor = mod.mount(room, { api, upload, state, signOut, top: numbers.el });
    panel = { unmount() { numbers.stop(); editor.unmount(); } };
  } catch {
    showGate('The panel could not be loaded.');
  }
}

async function signOut() {
  await api('logout', { method: 'POST' });
  showGate('Signed out. Every open session has ended.');
}

async function load() {
  const res = await api('state');
  if (res.status === 200) return enterRoom(res.data);
  if (res.status === 401) return;          // api() already showed the gate
  gate.hidden = true;
  $('global-msg').textContent = res.data.error || 'Not available.';
  startGate();
}

form.addEventListener('submit', async e => {
  e.preventDefault();
  const password = pw.value;
  if (busy || pw.disabled) return;
  if (!password) { hurt(); return; }
  busy = true;
  gateState('busy', true);
  msg.textContent = 'Signing in';
  const res = await api('login', { method: 'POST', body: { password } });
  pw.value = '';
  busy = false;
  gateState('busy', false);
  if (res.status === 200) {
    msg.textContent = 'Signed in';
    gateState('open', true);
    setTimeout(load, 480);
    return;
  }
  if (res.status === 429) { msg.textContent = 'Locked for now. Try again later.'; hurt(); lockFor(Number(res.headers.get('retry-after')) || 900); return; }
  msg.textContent = res.status === 401 ? 'Wrong password' : 'Sign-in failed';
  hurt();
  pw.focus();
});

load();
