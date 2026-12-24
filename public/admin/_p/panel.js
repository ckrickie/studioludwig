/* The room behind the gate: the screen-video editor. Served only to a signed-in session.
   All DOM is built with createElement/textContent; nothing from the server is parsed as HTML. */
import { bake, canBake, MAX_BOUNCE_S } from './bake.js';
import { createScreenFx } from '/js/screenfx.js';

const MAX_BYTES = 95 * 1024 * 1024;
const DEVICES = { desktop: { w: 1440, h: 900, panes: 4, rows: 1, maxH: 620 }, phone: { w: 390, h: 844, panes: 8, rows: 2, maxH: 620 } };
const ROWS = ['Selected work', 'Studio Ludwig', 'Research and engineering'];   // same rows as ROWS in /js/sides.js
const SRC_OK = /^\/media\/screen\/[a-f0-9]{32}\.(mp4|webm)$/;

/* tiny element helper: h('div.cls#id', { attr }, children) */
export function h(spec, attrs = {}, kids = []) {
  const [, tag, rest] = /^([a-z0-9]+)(.*)$/.exec(spec);
  const el = document.createElement(tag);
  for (const part of rest.match(/[.#][^.#]+/g) || []) part[0] === '.' ? el.classList.add(part.slice(1)) : (el.id = part.slice(1));
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of [].concat(kids)) if (kid) el.append(kid);
  return el;
}

const fmt = t => {
  if (!Number.isFinite(t)) return '0:00.0';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
};
const mb = b => (b / 1048576).toFixed(1) + ' MB';
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/* top: something to show above the editor (traffic.js) */
export function mount(root, { api, upload, state: first, signOut, top }) {
  let state = first;
  let edit = { ...first.edit };            // what is on screen
  let saved = { ...first.edit };           // what the site shows
  let duration = 0, dir = 1, stepping = false, dragging = null, raf = 0, alive = true, baking = null;

  /* ---------- build ---------- */
  const video = h('video.r-video', { muted: true, loop: false, playsinline: true, preload: 'auto', 'aria-label': 'Preview' });
  video.muted = true;
  /* The preview is the real wall at real size (desktop 1440 x 900 with four screens, phone 390 x 844
     with eight), scaled down to fit: purple screens with their dot screen and tube, the outline rows
     and the projects' opening lines, so what you place here is what the devices show. */
  const empty = h('p.r-empty', { text: 'Empty. Load a source below.' });
  const prism = h('div.r-prism');
  const l1 = h('p.r-l1', { text: 'Three projects' }), l2 = h('p.r-l2', { text: 'Methods, results and limits' });
  const stage = h('div.r-stage.desktop', { tabindex: '0', 'aria-label': 'Preview. Drag or use the arrow keys to move the figure.' }, [
    prism,
    h('div.r-marquee', { 'aria-hidden': 'true' }, ROWS.map(t => h('div.r-mrow', {}, [0, 1, 2, 3].map(() => h('span', { text: t }))))),
    l1, l2, video
  ]);
  const fit = h('div.r-fit', {}, [stage, empty]);
  const devDesk = h('button.r-seg', { type: 'button', 'aria-pressed': 'true', text: 'Desktop' });
  const devPhone = h('button.r-seg', { type: 'button', 'aria-pressed': 'false', text: 'Phone' });
  // phones have two rows of screens; each shows the video, the lower one as chosen here
  const ROWMODES = [['mirror', 'Mirrored'], ['same', 'Same'], ['flip', 'Upside down']];
  const rowBtns = ROWMODES.map(([v, t]) => h('button.r-seg', { type: 'button', 'aria-pressed': 'false', text: t, 'data-v': v }));
  const fill = h('div.r-fill'), head = h('div.r-head');
  const hStart = h('button.r-h.r-h-start', { type: 'button', role: 'slider', 'aria-label': 'Start' });
  const hEnd = h('button.r-h.r-h-end', { type: 'button', role: 'slider', 'aria-label': 'End' });
  const track = h('div.r-track', {}, [fill, head, hStart, hEnd]);
  const tStart = h('span.r-t'), tEnd = h('span.r-t'), tLen = h('span.r-t.r-len');

  const modeLoop = h('button.r-seg', { type: 'button', 'aria-pressed': 'true', text: 'Loop' });
  const modeBounce = h('button.r-seg', { type: 'button', 'aria-pressed': 'false', text: 'Back and forth' });
  const zoom = h('input.r-zoom#r-zoom', { type: 'range', min: '0.3', max: '4', step: '0.01' });
  const zoomVal = h('output.r-t', { for: 'r-zoom' });
  const resetPos = h('button.r-link', { type: 'button', text: 'Reset size and position' });
  const pixel = h('input.r-zoom#r-pixel', { type: 'range', min: '4', max: '16', step: '1' });
  const pixelVal = h('output.r-t', { for: 'r-pixel' });
  const glitch = h('input.r-zoom#r-glitch', { type: 'range', min: '0', max: '1', step: '0.01' });
  const glitchVal = h('output.r-t', { for: 'r-glitch' });
  const clear = h('input.r-zoom#r-clear', { type: 'range', min: '0', max: '0.95', step: '0.01' });
  const clearVal = h('output.r-t', { for: 'r-clear' });

  const go = h('button.r-go', { type: 'button', text: 'Put it live' });
  const bar = h('progress.r-bar', { max: '100', value: '0', hidden: true });
  const goMsg = h('p.r-msg', { role: 'status' });
  const dirty = h('span.r-dirty', { text: 'Unsaved changes', hidden: true });

  const file = h('input.r-file', { type: 'file', accept: 'video/mp4,video/webm', 'aria-label': 'Source video' });
  const srcBar = h('progress.r-bar', { max: '100', value: '0', hidden: true });
  const srcMsg = h('p.r-msg', { role: 'status' });
  const srcMeta = h('p.r-meta');

  const flip = h('input', { type: 'checkbox', id: 'r-flip' });
  const credit = h('input.r-text#r-credit', { type: 'text', maxlength: '160', autocomplete: 'off', spellcheck: 'false' });
  const saveLook = h('button.r-btn', { type: 'button', text: 'Save' });
  const lookMsg = h('p.r-msg', { role: 'status' });

  const wipe = h('button.r-btn.r-danger', { type: 'button', text: 'Remove everything' });
  const wipeMsg = h('p.r-msg', { role: 'status' });

  const editBox = h('section.r-edit', { 'aria-label': 'Edit' }, [
    h('div.r-times', {}, [tStart, tLen, tEnd]),
    track,
    h('div.r-row', {}, [
      h('div.r-segs', { role: 'group', 'aria-label': 'Playback' }, [modeLoop, modeBounce]),
      h('label.r-zoomwrap', { for: 'r-zoom' }, [h('span', { text: 'Size' }), zoom, zoomVal]),
      resetPos
    ]),
    h('div.r-row', {}, [
      h('label.r-zoomwrap', { for: 'r-pixel' }, [h('span', { text: 'Dots' }), pixel, pixelVal]),
      h('label.r-zoomwrap', { for: 'r-glitch' }, [h('span', { text: 'Glitches' }), glitch, glitchVal]),
      h('label.r-zoomwrap', { for: 'r-clear' }, [h('span', { text: 'Transparency' }), clear, clearVal])
    ]),
    h('div.r-row.r-actions', {}, [go, dirty, bar]),
    goMsg
  ]);

  const view = h('div.room', {}, [
    h('header.r-top', {}, [
      h('img.r-mark', { src: '/assets/fox.svg', alt: '', width: '22', height: '30' }),
      h('button.r-link', { type: 'button', text: 'Leave', onclick: () => signOut() })
    ]),
    top || null,
    h('section.r-screen', {}, [
      h('div.r-row.r-devices', {}, [
        h('div.r-segs', { role: 'group', 'aria-label': 'Preview size' }, [devDesk, devPhone]),
        h('span.r-t', { text: 'Bottom row on phones' }),
        h('div.r-segs', { role: 'group', 'aria-label': 'Bottom row on phones' }, rowBtns)
      ]),
      fit,
      h('p.r-hint', { text: 'Drag the figure to place it. Dark parts get no dots, so the screens show through.' })
    ]),
    editBox,
    h('div.r-grid', {}, [
      h('section.r-box', { 'aria-label': 'Source' }, [
        h('h2', { text: 'Source' }),
        h('p.r-help', { text: 'MP4 or WebM, up to 95 MB. A white silhouette on black works best.' }),
        file, srcBar, srcMeta, srcMsg
      ]),
      h('section.r-box', { 'aria-label': 'Look' }, [
        h('h2', { text: 'Look' }),
        h('label.r-check', { for: 'r-flip' }, [flip, h('span', { text: 'Dark figure on light ground (flip it)' })]),
        h('label.r-label', { for: 'r-credit', text: 'Credit in the footer' }), credit,
        h('div.r-row', {}, [saveLook]), lookMsg
      ])
    ]),
    h('section.r-box.r-end', { 'aria-label': 'Remove' }, [wipe, wipeMsg])
  ]);
  root.replaceChildren(view);

  /* ---------- helpers ---------- */
  const say = (el, text, bad = false) => { el.textContent = text || ''; el.classList.toggle('bad', !!bad); };
  const endOf = e => (e.end == null ? duration : Math.min(e.end, duration || e.end));
  const sameCut = (a, b) => a.mode === b.mode && Math.abs(a.start - b.start) < 0.01 &&
    ((a.end == null && b.end == null) || (a.end != null && b.end != null && Math.abs(a.end - b.end) < 0.01));
  const sameLook = (a, b) => Math.abs(a.scale - b.scale) < 0.001 && Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01 &&
    a.pixel === b.pixel && Math.abs(a.glitch - b.glitch) < 0.001 && Math.abs(a.opacity - b.opacity) < 0.001 && a.rows === b.rows;

  /* the preview runs through the same screen filter as the site */
  let device = 'desktop', fx = null, k = 1;
  function buildWall() {
    if (fx) fx.destroy();
    prism.replaceChildren(...Array.from({ length: DEVICES[device].panes }, () => h('div.r-pane')));
    fx = createScreenFx({ video, panes: [...prism.children], host: stage, canvasClass: 'r-vc' });
    applyTransform();
    if (state.original) fx.start();
  }
  function fitStage() {
    const d = DEVICES[device];
    const avail = fit.parentElement ? fit.parentElement.clientWidth : 900;
    k = Math.min(avail / d.w, d.maxH / d.h);
    stage.style.transform = `scale(${k})`;
    fit.style.width = Math.round(d.w * k) + 'px';
    fit.style.height = Math.round(d.h * k) + 'px';
  }
  function setDevice(name) {
    device = name;
    stage.classList.toggle('desktop', name === 'desktop');
    stage.classList.toggle('phone', name === 'phone');
    devDesk.setAttribute('aria-pressed', String(name === 'desktop'));
    devPhone.setAttribute('aria-pressed', String(name === 'phone'));
    fitStage();
    buildWall();
  }
  for (const b of rowBtns) b.addEventListener('click', () => {
    edit.rows = b.getAttribute('data-v');
    if (device !== 'phone') setDevice('phone');            // show where it matters
    applyTransform(); drawTimeline();
  });
  devDesk.addEventListener('click', () => setDevice('desktop'));
  devPhone.addEventListener('click', () => setDevice('phone'));
  const fitRo = new ResizeObserver(fitStage);
  // the opening lines, read from the homepage's data-opener so they always match it; only this one
  // attribute is picked out of the text (no HTML is parsed or inserted), and shown as plain text
  fetch('/', { credentials: 'omit', cache: 'no-store' }).then(r => r.text()).then(html => {
    const m = /<section[^>]*\bid="projects"[^>]*>/.exec(html);
    const a = m && /\bdata-opener="([^"]{1,240})"/.exec(m[0]);
    if (!a) return;
    const txt = a[1].replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
    const [one, two] = txt.split('|');
    if (one) l1.textContent = one.slice(0, 80);
    if (two) l2.textContent = two.slice(0, 120);
  }).catch(() => {});

  /* size of the video's box in wall pixels (same rule as js/screenfx.js: one row of screens high), to turn a drag into % */
  function boxSize() {
    const H = stage.offsetHeight / DEVICES[device].rows;
    const aspect = video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 16 / 9;
    return { w: H * aspect || 1, h: H || 1 };
  }

  function applyTransform() {
    if (fx) fx.set({ scale: edit.scale, x: edit.x, y: edit.y, pixel: edit.pixel, glitch: edit.glitch, invert: flip.checked, rows: edit.rows });
    for (const b of rowBtns) b.setAttribute('aria-pressed', String(b.getAttribute('data-v') === edit.rows));
    zoom.value = String(edit.scale);
    zoomVal.textContent = Math.round(edit.scale * 100) + '%';
    pixel.value = String(edit.pixel);
    pixelVal.textContent = edit.pixel + ' px';
    glitch.value = String(edit.glitch);
    glitchVal.textContent = Math.round(edit.glitch * 100) + '%';
    clear.value = String(1 - edit.opacity);
    clearVal.textContent = Math.round((1 - edit.opacity) * 100) + '%';
    stage.style.setProperty('--vc-op', String(edit.opacity));   // preview at the same strength as the site
  }

  function drawTimeline() {
    if (!duration) return;
    const s = edit.start / duration * 100, e = endOf(edit) / duration * 100;
    hStart.style.left = s + '%'; hEnd.style.left = e + '%';
    fill.style.left = s + '%'; fill.style.width = Math.max(0, e - s) + '%';
    tStart.textContent = fmt(edit.start);
    tEnd.textContent = fmt(endOf(edit));
    tLen.textContent = edit.mode === 'bounce' ? `${fmt(endOf(edit) - edit.start)} there and back` : fmt(endOf(edit) - edit.start);
    for (const [el, v] of [[hStart, edit.start], [hEnd, endOf(edit)]]) {
      el.setAttribute('aria-valuemin', '0'); el.setAttribute('aria-valuemax', duration.toFixed(1));
      el.setAttribute('aria-valuenow', v.toFixed(1)); el.setAttribute('aria-valuetext', fmt(v));
    }
    modeLoop.setAttribute('aria-pressed', String(edit.mode === 'loop'));
    modeBounce.setAttribute('aria-pressed', String(edit.mode === 'bounce'));
    dirty.hidden = sameCut(edit, saved) && sameLook(edit, saved);
  }

  function render() {
    const orig = state.original;
    const src = orig && SRC_OK.test(orig.src) ? orig.src : null;
    empty.hidden = !!src;
    video.hidden = !src;
    editBox.hidden = !src;
    wipe.disabled = !src;
    if (src && video.getAttribute('src') !== src) { duration = 0; video.src = src; }
    if (!src) { video.removeAttribute('src'); video.load(); fx && fx.stop(); } else fx && fx.start();
    flip.checked = state.invert === true;
    credit.value = typeof state.credit === 'string' ? state.credit : '';
    srcMeta.textContent = src
      ? `${orig.type === 'video/webm' ? 'WebM' : 'MP4'}, ${mb(Number(orig.size) || 0)}` + (state.clip ? `. Live: edited clip, ${mb(Number(state.clip.size) || 0)}.` : '. Live: as uploaded.')
      : '';
    applyTransform();
    drawTimeline();
  }

  /* ---------- preview playback: loop or back and forth ---------- */
  video.addEventListener('loadedmetadata', () => {
    duration = video.duration || 0;
    edit.start = clamp(edit.start, 0, Math.max(0, duration - 0.3));
    if (edit.end != null && edit.end >= duration - 0.05) edit.end = null;
    video.currentTime = edit.start;
    drawTimeline();
    video.play().catch(() => {});
  });

  function tick() {
    if (!alive) return;
    raf = requestAnimationFrame(tick);
    if (!duration) return;
    head.style.left = (video.currentTime / duration * 100) + '%';
    if (dragging || baking) return;
    const end = endOf(edit);
    if (dir > 0) {
      if (video.currentTime >= end - 0.04 || video.ended) {
        if (edit.mode === 'loop') { video.currentTime = edit.start; video.play().catch(() => {}); }
        else { dir = -1; video.pause(); }
      } else if (video.paused) video.play().catch(() => {});
    } else if (!stepping) {
      // stepping backwards by seeking: rough in the preview, smooth in the baked clip
      if (video.currentTime <= edit.start + 0.05) { dir = 1; video.play().catch(() => {}); return; }
      stepping = true;
      video.addEventListener('seeked', () => { setTimeout(() => { stepping = false; }, 30); }, { once: true });
      video.currentTime = Math.max(edit.start, video.currentTime - 1 / 15);
    }
  }
  raf = requestAnimationFrame(tick);

  /* ---------- timeline handles ---------- */
  function timeAt(clientX) {
    const r = track.getBoundingClientRect();
    return clamp((clientX - r.left) / r.width, 0, 1) * duration;
  }
  function setHandle(which, t) {
    if (which === 'start') edit.start = clamp(t, 0, endOf(edit) - 0.25);
    else { const v = clamp(t, edit.start + 0.25, duration); edit.end = v >= duration - 0.05 ? null : v; }
    if (edit.mode === 'bounce' && endOf(edit) - edit.start > MAX_BOUNCE_S) {
      if (which === 'start') edit.end = edit.start + MAX_BOUNCE_S; else edit.start = endOf(edit) - MAX_BOUNCE_S;
    }
    video.pause();
    video.currentTime = which === 'start' ? edit.start : endOf(edit);
    drawTimeline();
  }
  for (const [el, which] of [[hStart, 'start'], [hEnd, 'end']]) {
    el.addEventListener('pointerdown', e => { e.preventDefault(); el.setPointerCapture(e.pointerId); dragging = which; el.focus(); });
    el.addEventListener('pointermove', e => { if (dragging === which) setHandle(which, timeAt(e.clientX)); });
    const up = () => { if (dragging === which) { dragging = null; dir = 1; video.currentTime = edit.start; } };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('keydown', e => {
      const step = e.shiftKey ? 1 : 0.1;
      const cur = which === 'start' ? edit.start : endOf(edit);
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); setHandle(which, cur - step); }
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); setHandle(which, cur + step); }
    });
    el.addEventListener('keyup', () => { dir = 1; video.currentTime = edit.start; });
  }
  track.addEventListener('pointerdown', e => {
    if (e.target !== track && e.target !== fill && e.target !== head) return;
    video.currentTime = clamp(timeAt(e.clientX), edit.start, endOf(edit));
  });

  /* ---------- mode, size, position ---------- */
  function setMode(m) {
    edit.mode = m;
    if (m === 'bounce' && endOf(edit) - edit.start > MAX_BOUNCE_S) edit.end = edit.start + MAX_BOUNCE_S;
    dir = 1; video.currentTime = edit.start;
    drawTimeline();
  }
  modeLoop.addEventListener('click', () => setMode('loop'));
  modeBounce.addEventListener('click', () => setMode('bounce'));
  zoom.addEventListener('input', () => { edit.scale = clamp(Number(zoom.value), 0.3, 4); applyTransform(); drawTimeline(); });
  resetPos.addEventListener('click', () => { edit.scale = 1; edit.x = 0; edit.y = 0; applyTransform(); drawTimeline(); });
  pixel.addEventListener('input', () => { edit.pixel = clamp(Math.round(Number(pixel.value)), 4, 24); applyTransform(); drawTimeline(); });
  glitch.addEventListener('input', () => { edit.glitch = clamp(Number(glitch.value), 0, 1); applyTransform(); drawTimeline(); });
  clear.addEventListener('input', () => { edit.opacity = clamp(Math.round((1 - Number(clear.value)) * 100) / 100, 0.05, 1); applyTransform(); drawTimeline(); });

  let pan = null;
  stage.addEventListener('pointerdown', e => {
    if (video.hidden) return;
    stage.setPointerCapture(e.pointerId);
    const box = boxSize();
    pan = { x: e.clientX, y: e.clientY, ox: edit.x, oy: edit.y, w: box.w, h: box.h };
    stage.classList.add('panning');
  });
  stage.addEventListener('pointermove', e => {
    if (!pan) return;
    edit.x = clamp(pan.ox + (e.clientX - pan.x) / k / pan.w * 100, -100, 100);   // the stage is shown at scale k
    edit.y = clamp(pan.oy + (e.clientY - pan.y) / k / pan.h * 100, -100, 100);
    applyTransform(); drawTimeline();
  });
  const endPan = () => { pan = null; stage.classList.remove('panning'); };
  stage.addEventListener('pointerup', endPan); stage.addEventListener('pointercancel', endPan);
  stage.addEventListener('keydown', e => {
    const d = e.shiftKey ? 5 : 1;
    const map = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] };
    if (!map[e.key]) return;
    e.preventDefault();
    edit.x = clamp(edit.x + map[e.key][0], -100, 100); edit.y = clamp(edit.y + map[e.key][1], -100, 100);
    applyTransform(); drawTimeline();
  });

  /* ---------- put it live ---------- */
  go.addEventListener('click', async () => {
    if (baking || !state.original) return;
    const wanted = { ...edit };
    const whole = wanted.mode === 'loop' && wanted.start < 0.01 && wanted.end == null;
    go.disabled = true; say(goMsg, '');
    try {
      if (!sameCut(wanted, saved) || (!whole && !state.clip)) {
        if (whole) {
          if (state.clip) { const r = await api('clip', { method: 'DELETE' }); if (r.status !== 200) throw new Error(r.data.error || 'Could not switch to the full video.'); }
        } else {
          if (!canBake()) throw new Error('This browser cannot bake video. Please use a current Chrome, Edge or Safari.');
          baking = new AbortController();
          bar.hidden = false; bar.value = 0;
          video.pause();
          say(goMsg, 'Baking…');
          const t0 = performance.now();
          const { blob, type } = await bake({
            src: state.original.src, start: wanted.start, end: endOf(wanted), mode: wanted.mode, signal: baking.signal,
            onProgress: f => {
              bar.value = Math.round(f * 100);
              const left = f > 0.03 ? (performance.now() - t0) / f * (1 - f) / 1000 : 0;
              say(goMsg, `Baking… ${Math.round(f * 100)}%` + (left ? `, about ${Math.ceil(left)} s left` : ''));
            }
          });
          if (blob.size > MAX_BYTES) throw new Error(`The baked clip is ${mb(blob.size)}, over the 95 MB limit. Choose a shorter stretch.`);
          say(goMsg, 'Uploading…'); bar.value = 0;
          const up = await upload('clip', blob, type, f => { bar.value = Math.round(f * 100); });
          if (up.status !== 200) throw new Error(up.data.error || 'The upload failed.');
        }
      }
      const res = await api('settings', { method: 'POST', body: { edit: wanted } });
      if (res.status !== 200) throw new Error(res.data.error || 'Could not save.');
      state = res.data; saved = { ...state.edit }; edit = { ...edit, ...state.edit };
      render();
      say(goMsg, 'Live. Visitors see it within a minute.');
    } catch (err) {
      say(goMsg, err && err.message ? err.message : 'Something went wrong.', true);
    } finally {
      baking = null; bar.hidden = true; go.disabled = false; dir = 1;
      if (duration) { video.currentTime = edit.start; video.play().catch(() => {}); }
    }
  });

  /* ---------- source ---------- */
  file.addEventListener('change', async () => {
    const f = file.files[0];
    if (!f) return;
    const type = f.type === 'video/mp4' || f.type === 'video/webm' ? f.type : /\.mp4$/i.test(f.name) ? 'video/mp4' : /\.webm$/i.test(f.name) ? 'video/webm' : null;
    if (!type) { file.value = ''; return say(srcMsg, 'Please choose an MP4 or WebM video.', true); }
    if (f.size > MAX_BYTES) { file.value = ''; return say(srcMsg, 'Over 95 MB. Please compress it first.', true); }
    file.disabled = true; srcBar.hidden = false; srcBar.value = 0; say(srcMsg, 'Uploading…');
    const res = await upload('video', f, type, p => { srcBar.value = Math.round(p * 100); });
    file.disabled = false; srcBar.hidden = true; file.value = '';
    if (res.status !== 200) return say(srcMsg, res.data.error || 'The upload failed.', true);
    state = res.data; edit = { ...state.edit }; saved = { ...state.edit };
    render();
    say(srcMsg, 'Loaded. It is live as uploaded; cut it above.');
  });

  /* ---------- look ---------- */
  flip.addEventListener('change', applyTransform);
  saveLook.addEventListener('click', async () => {
    saveLook.disabled = true;
    const res = await api('settings', { method: 'POST', body: { credit: credit.value, invert: flip.checked } });
    saveLook.disabled = false;
    if (res.status !== 200) return say(lookMsg, res.data.error || 'Could not save.', true);
    state = { ...state, credit: res.data.credit, invert: res.data.invert };
    credit.value = res.data.credit;
    say(lookMsg, 'Saved.');
  });

  /* ---------- remove: two clicks ---------- */
  let armTimer = 0;
  wipe.addEventListener('click', async () => {
    if (!wipe.classList.contains('armed')) {
      wipe.classList.add('armed'); wipe.textContent = 'Click again to remove';
      clearTimeout(armTimer);
      armTimer = setTimeout(() => { wipe.classList.remove('armed'); wipe.textContent = 'Remove everything'; }, 4000);
      return;
    }
    clearTimeout(armTimer); wipe.classList.remove('armed'); wipe.textContent = 'Remove everything';
    wipe.disabled = true;
    const res = await api('video', { method: 'DELETE' });
    if (res.status !== 200) { wipe.disabled = false; return say(wipeMsg, res.data.error || 'Could not remove.', true); }
    state = res.data; edit = { ...state.edit }; saved = { ...state.edit };
    render();
    say(wipeMsg, 'Removed. The screens show text and figures only.');
  });

  if (edit.pixel < 4) edit.pixel = 4;
  if (!edit.rows) edit.rows = 'mirror';
  fitRo.observe(root);
  setDevice('desktop');
  render();

  return {
    unmount() {
      alive = false;
      cancelAnimationFrame(raf);
      fx && fx.destroy();
      fitRo.disconnect();
      if (baking) baking.abort();
      video.pause(); video.removeAttribute('src'); video.load();
      root.replaceChildren();
    }
  };
}
