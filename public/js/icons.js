/**
 * icons.js: the line logos printed on the cube's sides.
 * Each article in index.html picks one with data-icon="…".
 * Every logo sits in the same thin ring, drawn on a 100 × 100 grid with round strokes.
 * Classes: (none) = neon A, "b" = neon B, "dim" = quiet guide line, "dash" = dashed, "fill" = solid dot.
 * To add a logo, add an entry here and use its name in data-icon.
 */
const ring = `<circle cx="50" cy="50" r="45" class="dim"/><circle cx="50" cy="50" r="40.5" class="dim thin"/>`;
const svg = body => `<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">${ring}${body}</svg>`;

export const ICONS = {
  // Backtest Lab: three candles, a curve that climbs, then breaks after the dashed "unseen data" line
  chart: svg(`
    <path d="M30 34 V60 M40 30 V56 M50 38 V62" class="dim"/>
    <rect x="27" y="40" width="6" height="12" rx="1" class="dim"/><rect x="37" y="36" width="6" height="12" rx="1" class="dim"/><rect x="47" y="44" width="6" height="10" rx="1" class="dim"/>
    <path d="M24 66 L33 60 L41 62 L49 50 L57 42"/>
    <path d="M57 42 L63 54 L69 50 L76 68" class="b"/>
    <path d="M57 24 V76" class="dash"/>`),

  // Racing model: a horse's head in profile with a flowing mane
  horse: svg(`
    <path d="M36 80 C37 72 38 66 41 60 C36 54 34 47 36 40 C38 32 45 26 53 24 L56 15 L60 24 C67 26 72 32 74 39 L78 49 C79 53 75 55 72 53 L64 49 C61 51 59 55 60 60 C61 67 63 74 64 80"/>
    <path d="M48 28 C43 34 40 42 40 51 M53 27 C48 34 46 42 46 51" class="b"/>
    <circle cx="61" cy="35" r="2.2" class="fill"/>`),

  // Plasma probe: a small sphere on a shaft inside the glowing discharge
  plasma: svg(`
    <circle cx="50" cy="44" r="7"/>
    <ellipse cx="50" cy="44" rx="23" ry="8" class="b" transform="rotate(-24 50 44)"/>
    <ellipse cx="50" cy="44" rx="23" ry="8" class="b" transform="rotate(24 50 44)"/>
    <path d="M50 51 V76 M43 76 H57"/>`),

  // Experience: a timeline with three stops
  timeline: svg(`
    <path d="M34 26 V74" class="dim"/>
    <circle cx="34" cy="30" r="4.5" class="fill"/><path d="M45 30 H72"/>
    <circle cx="34" cy="50" r="4.5"/><path d="M45 50 H66"/>
    <circle cx="34" cy="70" r="4.5"/><path d="M45 70 H60" class="b"/>`),

  // Skills: code brackets around a slash
  code: svg(`
    <path d="M40 32 L24 50 L40 68 M60 32 L76 50 L60 68"/>
    <path d="M55 28 L45 72" class="b"/>`),

  // Contact: an envelope with a signal leaving it
  mail: svg(`
    <rect x="24" y="34" width="44" height="32" rx="3"/>
    <path d="M24 37 L46 53 L68 37"/>
    <path d="M73 42 C77 46 77 54 73 58" class="b"/>`),
};
