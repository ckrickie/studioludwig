/**
 * icons.js: the simple line logos printed on the cube's sides.
 * Each article in index.html picks one with data-icon="…".
 * All are drawn on a 100 × 100 grid with round neon strokes; colour comes from CSS.
 * To add a logo, add an entry here and use its name in data-icon.
 */
const svg = body => `<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">${body}</svg>`;

export const ICONS = {
  // Backtest Lab: a curve that climbs, then breaks down past a dashed "today" line
  chart: svg(`
    <path d="M10 84 H90 M10 84 V12" class="dim"/>
    <path d="M14 74 L26 66 L34 70 L44 52 L52 56 L60 38" />
    <path d="M60 38 L68 50 L74 46 L82 68 L88 64" class="b"/>
    <path d="M60 16 V84" class="dash"/>`),

  // Racing model: horse head in profile, mane flowing back
  horse: svg(`
    <path d="M30 90 C31 78 32 70 35 62 C29 55 26 46 29 37 C32 27 41 19 52 16 L55 6 L61 15 C70 18 78 27 81 37 L86 50 C87 56 82 59 77 56 L67 50 C62 52 59 57 60 63 C61 72 64 82 66 90"/>
    <path d="M44 22 C38 30 34 40 33 52 M50 20 C44 30 41 42 41 54" class="b"/>
    <circle cx="63" cy="31" r="2.6" class="fill"/>
    <path d="M78 47 L80 50" />`),

  // Plasma probe: a small sphere on a shaft, glowing in the discharge
  plasma: svg(`
    <circle cx="50" cy="40" r="10"/>
    <circle cx="50" cy="40" r="20" class="b"/>
    <circle cx="50" cy="40" r="31" class="dim"/>
    <path d="M50 50 V92 M44 92 H56"/>
    <path d="M22 18 L26 22 M80 16 L76 21 M84 58 L79 56 M16 60 L21 57" class="b"/>`),

  // Experience: a timeline with three stops
  timeline: svg(`
    <path d="M28 14 V86" class="dim"/>
    <circle cx="28" cy="22" r="6" class="fill"/><path d="M42 22 H84"/>
    <circle cx="28" cy="50" r="6"/><path d="M42 50 H74"/>
    <circle cx="28" cy="78" r="6"/><path d="M42 78 H66" class="b"/>`),

  // Skills: code brackets around a spark
  code: svg(`
    <path d="M34 26 L12 50 L34 74 M66 26 L88 50 L66 74"/>
    <path d="M56 22 L44 78" class="b"/>`),

  // Contact: an envelope with a wave leaving it
  mail: svg(`
    <rect x="12" y="28" width="62" height="44" rx="4"/>
    <path d="M12 32 L43 54 L74 32"/>
    <path d="M80 38 C86 44 86 56 80 62 M86 30 C96 42 96 58 86 70" class="b"/>`),
};
