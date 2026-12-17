/**
 * instruments.js: the interactive charts inside the project articles.
 * Everything is computed live in the browser; no data is loaded from anywhere.
 *
 * Each chart is switched on by a data-instrument attribute in index.html:
 *   data-instrument="hero"     the curve that lies (best of 1,000 rules on random prices)
 *   data-instrument="overfit"  scatter: in-sample vs out-of-sample Sharpe
 *   data-instrument="luck"     racing: how much luck 125 bets contain
 *   data-instrument="probe"    plasma: resonance dip vs electron density
 * Colours come from css/tokens.css.
 */
let startInstruments;
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const C = {};
function readColours() {
  Object.assign(C, {
    void: css('--bg'), haze: css('--surface'), text: css('--text'), dim: css('--muted'),
    rule: 'rgba(255,255,255,0.12)', claim: css('--neon-b'), test: css('--neon-a')
  });
}
{
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const MINUS = '−';
  const fmt = (x, d = 2) => (x < 0 ? MINUS : x > 0 ? '+' : '') + Math.abs(x).toFixed(d);
  const pct = (x, d = 1) => (x < 0 ? MINUS : x > 0 ? '+' : '') + Math.abs(x * 100).toFixed(d) + ' %';

  /* ---------- randomness ---------- */
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function gauss(r) {
    let u = 0;
    while (!u) u = r();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
  }
  const newSeed = () => (Math.random() * 2 ** 31) | 0;

  /* ---------- canvas ---------- */
  function setup(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }
  function onResize(canvas, fn) {
    let last = canvas.clientWidth;
    new ResizeObserver(() => {
      if (Math.abs(canvas.clientWidth - last) < 2) return;
      last = canvas.clientWidth;
      fn();
    }).observe(canvas);
  }
  function label(ctx, text, x, y, color = C.dim, align = 'left', size = 12) {
    ctx.font = `500 ${size}px Archivo, system-ui, sans-serif`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(text, x, y);
  }

  /* ---------- a market with nothing in it, and a strategy search ---------- */
  const DAYS = 1260, SPLIT = 756;       // five years of trading days; the last two are unseen
  const COST = 0.0002;                   // 2 bp per position change

  function market(seed) {
    const r = rng(seed);
    const ret = new Float64Array(DAYS);
    const p = new Float64Array(DAYS + 1);
    p[0] = 100;
    for (let i = 0; i < DAYS; i++) { ret[i] = 0.011 * gauss(r); p[i + 1] = p[i] * Math.exp(ret[i]); }
    const S = new Float64Array(DAYS + 2);
    for (let i = 0; i <= DAYS; i++) S[i + 1] = S[i] + p[i];
    return { seed, ret, p, S };
  }
  function configs(seed, n) {
    const r = rng(seed ^ 0x5bd1e995);
    const out = [];
    for (let k = 0; k < n; k++) {
      const fast = 2 + Math.floor(r() * 48);
      let mask = 0;
      while (!mask) mask = Math.floor(r() * 32);   // which weekdays the rule may hold a position
      out.push({ fast, slow: fast + 5 + Math.floor(r() * 190), flip: r() < 0.5, mask });
    }
    return out;
  }
  // Moving-average rule on chosen weekdays, long or flat. The position for day i only uses prices known before day i.
  function run(m, cfg, keepCurve) {
    const { ret, S } = m;
    let pos = 0, eq = 0;
    let n1 = 0, s1 = 0, q1 = 0, n2 = 0, s2 = 0, q2 = 0;
    const curve = keepCurve ? new Float64Array(DAYS + 1) : null;
    for (let i = 0; i < DAYS; i++) {
      let want = 0;
      if (i + 1 >= cfg.slow) {
        const f = (S[i + 1] - S[i + 1 - cfg.fast]) / cfg.fast;
        const s = (S[i + 1] - S[i + 1 - cfg.slow]) / cfg.slow;
        want = (f > s) !== cfg.flip && (cfg.mask >> (i % 5)) & 1 ? 1 : 0;
      }
      const x = want * ret[i] - (want !== pos ? COST : 0);
      pos = want;
      eq += x;
      if (curve) curve[i + 1] = eq;
      if (i < SPLIT) { n1++; s1 += x; q1 += x * x; } else { n2++; s2 += x; q2 += x * x; }
    }
    const sh = (n, s, q) => { const mu = s / n, v = q / n - mu * mu; return v > 1e-12 ? (mu / Math.sqrt(v)) * Math.sqrt(252) : 0; };
    return { is: sh(n1, s1, q1), oos: sh(n2, s2, q2), curve };
  }
  function search(m, cfgs) {
    const res = cfgs.map(c => run(m, c, false));
    let best = 0;
    for (let k = 1; k < res.length; k++) if (res[k].is > res[best].is) best = k;
    return { res, best };
  }

  /* ---------- 1. Hero: the curve that lies ---------- */
  function hero(root) {
    const canvas = root.querySelector('canvas');
    const btn = root.querySelector('[data-run]');
    const again = root.querySelector('[data-new]');
    const isOut = root.querySelector('[data-is]');
    const oosOut = root.querySelector('[data-oos]');
    const oosBox = root.querySelector('[data-oos-box]');
    const live = root.querySelector('[data-live]');
    const N = 1000;
    let state, phase = 0, anim = 0;

    function compute(seed) {
      const m = market(seed);
      const cfgs = configs(seed, N);
      const { res, best } = search(m, cfgs);
      const fan = [];
      for (let k = 0; k < N; k += 5) fan.push(run(m, cfgs[k], true).curve);
      const bestRun = run(m, cfgs[best], true);
      state = { m, res, best, fan, curve: bestRun.curve, is: bestRun.is, oos: bestRun.oos };
    }

    function draw(tIs, tOos) {
      const { ctx, w, h } = setup(canvas);
      ctx.fillStyle = C.void; ctx.fillRect(0, 0, w, h);
      const top = +(root.dataset.top || 118), bottom = h - (root.dataset.fade === 'off' ? 18 : w < 700 ? 40 : 90);
      const left = 0, right = w;
      const cv = state.curve;
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i <= DAYS; i++) { lo = Math.min(lo, cv[i]); hi = Math.max(hi, cv[i]); }
      const pad = (hi - lo) * 0.18 || 0.1; lo -= pad; hi += pad;
      const X = i => left + (i / DAYS) * (right - left);
      const Y = v => bottom - ((v - lo) / (hi - lo)) * (bottom - top);
      const sx = X(SPLIT);

      // unseen region
      ctx.fillStyle = C.test + '0D';
      ctx.fillRect(sx, 0, w - sx, h);
      ctx.strokeStyle = C.test + '59'; ctx.setLineDash([4, 6]); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(sx + 0.5, top - 30); ctx.lineTo(sx + 0.5, bottom + 20); ctx.stroke(); ctx.setLineDash([]);
      label(ctx, w < 420 ? 'Selection' : 'Data it was picked on', sx - 12, top - 26, C.dim, 'right', 13);
      label(ctx, w < 420 ? 'Unseen' : 'Data it has never seen', sx + 12, top - 26, C.test, 'left', 13);

      // zero line
      ctx.strokeStyle = C.rule; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, Y(0)); ctx.lineTo(w, Y(0)); ctx.stroke();

      // the other strategies
      ctx.save();
      ctx.beginPath(); ctx.rect(0, top - 10, w, bottom - top + 20); ctx.clip();
      ctx.strokeStyle = `rgba(155,155,174,${0.13 * Math.min(1, tIs * 1.6)})`;
      ctx.lineWidth = 1;
      const endIs = Math.floor(SPLIT * tIs);
      const step = Math.max(2, Math.round(DAYS / w));
      for (const c of state.fan) {
        ctx.beginPath(); ctx.moveTo(X(0), Y(c[0]));
        for (let i = step; i <= endIs; i += step) ctx.lineTo(X(i), Y(c[i]));
        ctx.stroke();
      }
      ctx.restore();

      // the winner, in-sample
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      const path = (from, to) => { ctx.beginPath(); ctx.moveTo(X(from), Y(cv[from])); for (let i = from + 1; i <= to; i++) ctx.lineTo(X(i), Y(cv[i])); };
      ctx.shadowColor = C.claim; ctx.shadowBlur = 22; ctx.strokeStyle = C.claim; ctx.lineWidth = 3;
      path(0, endIs); ctx.stroke();
      // out of sample
      if (tOos > 0) {
        const endO = SPLIT + Math.floor((DAYS - SPLIT) * tOos);
        ctx.shadowColor = C.test; ctx.strokeStyle = C.test;
        path(SPLIT, endO); ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.fillStyle = C.test; ctx.beginPath(); ctx.arc(X(endO), Y(cv[endO]), 5, 0, 7); ctx.fill();
      } else if (tIs >= 1) {
        ctx.shadowBlur = 0;
        ctx.fillStyle = C.claim; ctx.beginPath(); ctx.arc(X(SPLIT), Y(cv[SPLIT]), 5, 0, 7); ctx.fill();
      }
      ctx.shadowBlur = 0;
      if (root.dataset.fade === 'off') return;
      const fade = ctx.createLinearGradient(0, h * 0.62, 0, h);
      fade.addColorStop(0, C.void + '00'); fade.addColorStop(1, C.void);
      ctx.fillStyle = fade; ctx.fillRect(0, h * 0.62, w, h * 0.38);
    }

    function animate(dur, fn, done) {
      cancelAnimationFrame(anim);
      if (reduce) { fn(1); done && done(); return; }
      const t0 = performance.now();
      const tick = now => {
        const t = Math.min(1, (now - t0) / dur);
        fn(1 - Math.pow(1 - t, 3));
        if (t < 1) anim = requestAnimationFrame(tick); else done && done();
      };
      anim = requestAnimationFrame(tick);
    }

    function fresh(seed) {
      compute(seed);
      phase = 0;
      isOut.textContent = fmt(state.is);
      oosOut.textContent = '?';
      oosBox.className = 'stat pending';
      btn.disabled = false;
      live.textContent = `Best of ${N} strategies: Sharpe ${fmt(state.is)} on the data it was picked on.`;
      animate(1400, t => draw(t, 0));
    }
    btn.addEventListener('click', () => {
      if (phase) return;
      phase = 1; btn.disabled = true;
      animate(1700, t => draw(1, t), () => {
        oosOut.textContent = fmt(state.oos);
        oosBox.className = 'stat test';
        live.textContent = `On unseen data the same strategy has a Sharpe of ${fmt(state.oos)}.`;
      });
    });
    again.addEventListener('click', () => fresh(newSeed()));
    onResize(canvas, () => { cancelAnimationFrame(anim); draw(1, phase ? 1 : 0); });
    fresh(20261119);
  }

  /* ---------- 2. Overfitting scatter (Backtest Lab) ---------- */
  function scatterChart(canvas, res, best, opts = {}) {
    const { ctx, w, h } = setup(canvas);
    const mini = !!opts.mini;
    ctx.fillStyle = mini ? C.haze : C.void; ctx.fillRect(0, 0, w, h);
    const L = mini ? 14 : 56, R = mini ? 14 : 20, T = mini ? 14 : 24, B = mini ? 14 : 46;
    const lim = 2.4;
    const X = v => L + ((Math.max(-lim, Math.min(lim, v)) + lim) / (2 * lim)) * (w - L - R);
    const Y = v => T + (1 - (Math.max(-lim, Math.min(lim, v)) + lim) / (2 * lim)) * (h - T - B);
    ctx.strokeStyle = C.rule; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(X(0), T); ctx.lineTo(X(0), h - B); ctx.moveTo(L, Y(0)); ctx.lineTo(w - R, Y(0)); ctx.stroke();
    // the line a truthful backtest would sit on
    ctx.setLineDash([5, 6]); ctx.strokeStyle = C.claim + '73';
    ctx.beginPath(); ctx.moveTo(X(-lim), Y(-lim)); ctx.lineTo(X(lim), Y(lim)); ctx.stroke(); ctx.setLineDash([]);
    if (!mini) {
      for (const v of [-2, -1, 1, 2]) {
        label(ctx, fmt(v, 0), X(v), h - B + 18, C.dim, 'center');
        label(ctx, fmt(v, 0), L - 10, Y(v) + 4, C.dim, 'right');
      }
      label(ctx, 'Sharpe on the data it was picked on', w - R, h - 8, C.text, 'right', 13);
      ctx.save(); ctx.translate(16, T); ctx.rotate(-Math.PI / 2);
      label(ctx, 'Sharpe on unseen data', 0, 0, C.text, 'right', 13); ctx.restore();
      label(ctx, 'If backtests told the truth', X(1.05), Y(1.55), C.claim, 'right', 13);
    }
    const r = mini ? 2 : Math.max(1.6, 3.2 - Math.log10(res.length));
    ctx.fillStyle = 'rgba(200,200,215,0.5)';
    for (let k = 0; k < res.length; k++) {
      if (k === best) continue;
      ctx.beginPath(); ctx.arc(X(res[k].is), Y(res[k].oos), r, 0, 7); ctx.fill();
    }
    const b = res[best];
    ctx.shadowColor = C.claim; ctx.shadowBlur = 18; ctx.fillStyle = C.claim;
    ctx.beginPath(); ctx.arc(X(b.is), Y(b.oos), mini ? 5 : 8, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
    if (!mini) {
      ctx.strokeStyle = C.claim; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(X(b.is), Y(b.oos)); ctx.lineTo(X(b.is), Y(b.is)); ctx.stroke();
      label(ctx, 'the one you would have picked', X(b.is) - 12, Y(b.oos) + 26, C.claim, X(b.is) > w / 2 ? 'right' : 'left', 13);
    }
  }

  function overfit(root) {
    const canvas = root.querySelector('canvas');
    const slider = root.querySelector('input');
    const out = root.querySelector('output');
    const live = root.querySelector('[data-live]');
    const MAX = 2000;
    let m, cfgs, all;
    const nFrom = v => Math.max(1, Math.round(Math.pow(MAX, v / 100)));
    function load(seed) {
      m = market(seed); cfgs = configs(seed, MAX);
      all = cfgs.map(c => run(m, c, false));
      render();
    }
    function render() {
      const n = nFrom(+slider.value);
      out.textContent = n.toLocaleString('en');
      const res = all.slice(0, n);
      let best = 0, avg = 0;
      for (let k = 0; k < n; k++) { if (res[k].is > res[best].is) best = k; avg += res[k].oos; }
      avg /= n;
      root.querySelector('[data-is]').textContent = fmt(res[best].is);
      root.querySelector('[data-oos]').textContent = fmt(res[best].oos);
      root.querySelector('[data-avg]').textContent = fmt(avg);
      live.textContent = `${n} strategies tried. Best on the data it was picked on: ${fmt(res[best].is)}. Same strategy on unseen data: ${fmt(res[best].oos)}.`;
      scatterChart(canvas, res, best);
    }
    let raf = 0;
    slider.addEventListener('input', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(render); });
    root.querySelector('[data-new]').addEventListener('click', () => load(newSeed()));
    onResize(canvas, render);
    load(7);
  }

  /* ---------- 3. Luck test (racing model) ---------- */
  const OVERROUND = 1.19;   // median tote win-book overround in the 2,465-race dataset
  function seasons(nBets, nSeasons, seed) {
    const r = rng(seed);
    const lo = Math.log(2.5), hi = Math.log(25);
    const out = new Float64Array(nSeasons);
    for (let s = 0; s < nSeasons; s++) {
      let pay = 0;
      for (let b = 0; b < nBets; b++) {
        const odds = Math.exp(lo + r() * (hi - lo));
        if (r() < 1 / (odds * OVERROUND)) pay += odds;
      }
      out[s] = pay / nBets - 1;
    }
    return out;
  }
  function histChart(canvas, roi, opts = {}) {
    const { ctx, w, h } = setup(canvas);
    const mini = !!opts.mini;
    ctx.fillStyle = mini ? C.haze : C.void; ctx.fillRect(0, 0, w, h);
    const narrow = w < 460;
    const L = mini ? 14 : 20, R = mini ? 14 : 20, T = mini ? 18 : narrow ? 72 : 36, B = mini ? 14 : 46;
    const lo = -1, hi = 1.2, bins = mini ? 44 : 88;
    const counts = new Array(bins).fill(0);
    for (const v of roi) counts[Math.min(bins - 1, Math.max(0, Math.floor(((v - lo) / (hi - lo)) * bins)))]++;
    const maxC = Math.max(...counts);
    const X = v => L + ((v - lo) / (hi - lo)) * (w - L - R);
    const bw = (w - L - R) / bins;
    for (let i = 0; i < bins; i++) {
      const x0 = L + i * bw, bh = (counts[i] / maxC) * (h - T - B);
      const mid = lo + (i + 0.5) * (hi - lo) / bins;
      ctx.fillStyle = mid > 0 ? C.claim : 'rgba(200,200,215,0.4)';
      ctx.fillRect(x0 + 1, h - B - bh, Math.max(1, bw - 2), bh);
    }
    ctx.strokeStyle = C.rule; ctx.beginPath(); ctx.moveTo(L, h - B + 0.5); ctx.lineTo(w - R, h - B + 0.5); ctx.stroke();
    const mark = (v, color, text, row) => {
      ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.setLineDash([4, 5]);
      ctx.beginPath(); ctx.moveTo(X(v), T - 6); ctx.lineTo(X(v), h - B); ctx.stroke(); ctx.setLineDash([]);
      // On phones, reserve three lines above the bars so the comparison fits.
      if (!mini) label(ctx, text, narrow ? L : X(v) + 8, (narrow ? 17 : T + 6) + row * 18, color, 'left', 13);
    };
    mark(1 / OVERROUND - 1, C.dim, `Fair price after the cut: ${pct(1 / OVERROUND - 1, 0)}`, 0);
    mark(0, C.text, 'Break-even', 1);
    if (opts.observed != null) mark(opts.observed, C.test, `My holdout result, 125 bets: ${pct(opts.observed)}`, 2);
    if (!mini) for (const v of [-1, -0.5, 0, 0.5, 1]) label(ctx, pct(v, 0), X(v), h - B + 20, C.dim, 'center');
  }
  function luck(root) {
    const canvas = root.querySelector('canvas');
    const slider = root.querySelector('input');
    const out = root.querySelector('output');
    const live = root.querySelector('[data-live]');
    const nFrom = v => Math.round(25 * Math.pow(200, v / 100));
    function render() {
      const n = nFrom(+slider.value);
      out.textContent = n.toLocaleString('en');
      slider.setAttribute('aria-valuetext', out.textContent + ' bets');
      const roi = seasons(n, 3000, 99 + n);
      const sorted = Float64Array.from(roi).sort();
      const win = roi.filter(v => v > 0).length / roi.length;
      root.querySelector('[data-win]').textContent = (win * 100).toFixed(1) + ' %';
      root.querySelector('[data-band]').textContent = `${pct(sorted[Math.floor(0.05 * roi.length)], 0)} to ${pct(sorted[Math.floor(0.95 * roi.length)], 0)}`;
      live.textContent = `With ${n} bets and no edge at all, ${(win * 100).toFixed(1)} percent of seasons still end in profit.`;
      histChart(canvas, roi, { observed: -0.206 });
    }
    let raf = 0;
    slider.addEventListener('input', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(render); });
    onResize(canvas, render);
    render();
  }

  /* ---------- 4. Resonance probe (plasma) ---------- */
  const fpe = ne => 8980 * Math.sqrt(ne);        // Hz, ne in cm^-3
  const fres = ne => fpe(ne) / Math.sqrt(3);      // ideal spherical probe, dipole mode, no sheath
  function spectrumChart(canvas, ne, damp, opts = {}) {
    const { ctx, w, h } = setup(canvas);
    const mini = !!opts.mini;
    ctx.fillStyle = mini ? C.haze : C.void; ctx.fillRect(0, 0, w, h);
    const L = mini ? 14 : 20, R = mini ? 14 : 20, T = mini ? 20 : w < 460 ? 54 : 30, B = mini ? 16 : 46;
    const f0 = fres(ne), g = damp * f0, depth = 0.92 / (1 + 2.5 * damp);
    const lf0 = Math.log10(1e8), lf1 = Math.log10(1e10);
    const X = f => L + ((Math.log10(f) - lf0) / (lf1 - lf0)) * (w - L - R);
    const Y = v => T + (1 - v) * (h - T - B);
    if (!mini) {
      ctx.strokeStyle = C.rule; ctx.lineWidth = 1;
      for (const [f, t] of [[1e8, '0.1 GHz'], [1e9, '1 GHz'], [1e10, '10 GHz']]) {
        ctx.beginPath(); ctx.moveTo(X(f), T); ctx.lineTo(X(f), h - B); ctx.stroke();
        label(ctx, t, X(f), h - B + 20, C.dim, f === 1e8 ? 'left' : f === 1e10 ? 'right' : 'center');
      }
      label(ctx, 'Reflected signal', L + 6, w < 460 ? 18 : T - 10, C.dim);
    }
    const pts = [];
    for (let i = 0; i <= 600; i++) {
      const f = Math.pow(10, lf0 + (i / 600) * (lf1 - lf0));
      pts.push([X(f), Y(1 - depth * (g * g) / ((f - f0) ** 2 + g * g))]);
    }
    const grad = ctx.createLinearGradient(0, T, 0, h - B);
    grad.addColorStop(0, C.claim + '38'); grad.addColorStop(1, C.claim + '00');
    ctx.beginPath(); ctx.moveTo(pts[0][0], h - B);
    for (const p of pts) ctx.lineTo(p[0], p[1]);
    ctx.lineTo(pts[pts.length - 1][0], h - B); ctx.closePath(); ctx.fillStyle = grad; ctx.fill();
    ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.shadowColor = C.claim; ctx.shadowBlur = 16; ctx.strokeStyle = C.claim; ctx.lineWidth = mini ? 2 : 2.5; ctx.stroke(); ctx.shadowBlur = 0;
    ctx.strokeStyle = C.test; ctx.lineWidth = 1.5; ctx.setLineDash([4, 5]);
    ctx.beginPath(); ctx.moveTo(X(f0), T); ctx.lineTo(X(f0), h - B); ctx.stroke(); ctx.setLineDash([]);
    if (!mini) {
      const right = w >= 460 && X(f0) > w * 0.6;
      label(ctx, `Resonance ${(f0 / 1e9).toFixed(2)} GHz`, w < 460 ? L + 6 : X(f0) + (right ? -10 : 10), w < 460 ? 38 : T + 14, C.test, right ? 'right' : 'left', 13);
    }
  }
  const sup = n => String(n).split('').map(c => '⁰¹²³⁴⁵⁶⁷⁸⁹'['0123456789'.indexOf(c)] || (c === '-' ? '⁻' : c)).join('');
  const sci = x => { const e = Math.floor(Math.log10(x)); return `${(x / 10 ** e).toFixed(1)} × 10${sup(e)} cm⁻³`; };
  const ghz = f => f >= 1e9 ? (f / 1e9).toFixed(2) + ' GHz' : (f / 1e6).toFixed(0) + ' MHz';
  function probe(root) {
    const canvas = root.querySelector('canvas');
    const [dens, coll] = root.querySelectorAll('input');
    const [oD, oC] = root.querySelectorAll('output');
    const live = root.querySelector('[data-live]');
    function render() {
      const ne = Math.pow(10, +dens.value), damp = +coll.value;
      oD.textContent = sci(ne);
      oC.textContent = damp < 0.08 ? 'low' : damp < 0.2 ? 'medium' : 'high';
      dens.setAttribute('aria-valuetext', oD.textContent);
      coll.setAttribute('aria-valuetext', oC.textContent);
      root.querySelector('[data-fpe]').textContent = ghz(fpe(ne));
      root.querySelector('[data-fres]').textContent = ghz(fres(ne));
      live.textContent = `Electron density ${sci(ne)} puts the resonance at ${ghz(fres(ne))}.`;
      spectrumChart(canvas, ne, damp);
    }
    let raf = 0;
    for (const s of [dens, coll]) s.addEventListener('input', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(render); });
    onResize(canvas, render);
    render();
  }

  /* ---------- small previews on the homepage ---------- */
  function minis() {
    const a = document.querySelector('[data-mini="backtest"]');
    if (a) {
      const draw = () => { const m = market(11), cf = configs(11, 500); const { res, best } = search(m, cf); scatterChart(a, res, best, { mini: true }); };
      draw(); onResize(a, draw);
    }
    const b = document.querySelector('[data-mini="racing"]');
    if (b) { const roi = seasons(125, 2500, 5); const draw = () => histChart(b, roi, { mini: true, observed: -0.206 }); draw(); onResize(b, draw); }
    const c = document.querySelector('[data-mini="plasma"]');
    if (c) { const draw = () => spectrumChart(c, 3e10, 0.07, { mini: true }); draw(); onResize(c, draw); }
  }

    startInstruments = () => {
    readColours();
    document.querySelectorAll('[data-instrument="hero"]').forEach(hero);
    document.querySelectorAll('[data-instrument="overfit"]').forEach(overfit);
    document.querySelectorAll('[data-instrument="luck"]').forEach(luck);
    document.querySelectorAll('[data-instrument="probe"]').forEach(probe);
    minis();
  };
}
export { startInstruments };
