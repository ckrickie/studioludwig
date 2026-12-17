/**
 * A margin note for the first arrival at the hero. The real six buttons keep
 * their labels and take all input, even while the note is on screen.
 */
import { reducedMotion } from './fx.js';

export function initCubeCue(cube) {
  // Share the loader's once-per-tab gate. It also opts out if storage is blocked.
  if (!document.documentElement.classList.contains('booting') || reducedMotion ||
      location.hash || scrollY || document.hidden || document.activeElement !== document.body) return;

  const events = new AbortController();
  const cue = document.createElement('span');
  let timer;
  function dismiss() {
    events.abort();
    clearTimeout(timer);
    cue.remove();
  }
  // Start listening during loading too. Don't offer help after an early interaction.
  for (const type of ['pointerdown', 'click', 'keydown', 'focusin', 'wheel', 'scroll',
                      'hashchange', 'pagehide', 'visibilitychange']) {
    addEventListener(type, dismiss, { capture: true, passive: true, signal: events.signal });
  }
  cube.el.addEventListener('introend', () => {
    if (cube.el.dataset.spot !== 'hero' || scrollY || location.hash || document.hidden) return dismiss();
    cue.className = 'cube-cue';
    cue.setAttribute('aria-hidden', 'true');
    cue.innerHTML = note;
    document.querySelector('.hero-slot').append(cue);
    timer = setTimeout(dismiss, 4000);
  }, { once: true, signal: events.signal });
}

// Hand-lettered “Click the cube for projects” (“Tap” on touch screens).
// The two arrow strokes land on the cube's upper edge in the two title layouts.
const note = `
<svg viewBox="0 0 350 150" fill="none" stroke="currentColor" stroke-width="3.3"
     stroke-linecap="round" stroke-linejoin="round" focusable="false">
  <g transform="translate(15 22) rotate(-7 105 40) skewX(-8)">
    <path class="cue-click" d="
      M29 10 C37 -3 13 -1 5 17 S14 39 29 24
      M31 28 C44 13 43 -5 38 1 S24 46 47 26
      M50 16 Q44 43 61 24 M51.5 8 l.6 -1.6
      M71 18 C72 10 57 16 59 28 Q61 37 77 24
      M77 31 Q78 12 82 0 M79 24 L93 14 M82 22 Q88 34 96 30"/>
    <path class="cue-tap" d="
      M18 6 Q36 1 54 3 M38 4 Q32 17 31 33
      M61 20 C61 7 42 17 44 29 Q47 39 61 16 Q56 40 72 24
      M74 15 L68 44 M73 22 C90 2 96 30 74 31"/>
    <path transform="translate(7 0)" d="
      M110 5 Q99 47 118 26 M100 16 L119 13
      M118 32 L123 0 M119 28 C136 0 129 27 133 30 Q137 34 141 26
      M141 24 C153 22 154 12 147 15 C136 19 138 42 158 25"/>
    <path transform="translate(13 0)" d="
      M181 19 C179 8 163 21 168 30 Q172 36 183 26
      M185 16 Q179 47 199 16 Q194 40 207 24
      M207 28 C214 -2 212 -2 211 0 C209 7 201 43 217 28 C229 16 218 9 208 23
      M225 25 C238 24 239 12 231 16 C220 21 223 42 243 25"/>
    <path transform="translate(23 43)" d="
      M6 39 C7 20 9 -3 19 -3 Q25 -3 19 8 M0 18 L21 14
      M32 16 C26 9 14 29 23 32 C32 35 40 14 31 15 Q32 24 42 20
      M42 15 L41 31 Q46 10 55 17
      M74 15 L69 46 M73 23 C92 0 95 33 74 31
      M95 15 L94 31 Q99 10 107 16
      M120 14 C111 11 103 34 114 32 C124 30 126 11 119 14 Q120 22 133 19
      M134 14 C134 25 133 52 122 45 Q116 41 133 32 M135 6 L135.5 4.5
      M142 24 C154 21 154 12 148 15 C137 20 139 40 158 24
      M169 17 C167 10 153 20 158 29 Q162 36 174 25
      M182 3 Q169 44 190 26 M172 14 L192 11
      M209 17 C201 8 187 20 199 23 S204 36 191 31"/>
    <path class="cue-ink" stroke-width="2.6" d="M93 95 Q151 88 231 84 Q206 84 179 90"/>
  </g>
  <g class="cue-ink" stroke-width="3.4">
    <path class="cue-wide" d="M280 47 C315 31 322 91 302 86 C278 80 305 47 327 84 Q341 107 339 141 M322 127 L339 143 L347 120"/>
    <path class="cue-narrow" d="M282 39 C328 35 330 90 302 84 C275 78 310 51 310 90 Q309 119 243 144 M260 124 L241 145 L269 146"/>
  </g>
</svg>`;
