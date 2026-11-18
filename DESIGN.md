# Studio Ludwig design language: "Kitsune Moon"

The look of studioludwig.de, written down so it can be reused for other things
(CV, slides, a new page) and stays recognisably mine instead of a template.
The values live in `public/css/tokens.css`; this file explains them.

## Idea

A night scene: a huge moon over dark water, mist, stars. Inside it, one object
that glows: the cracked cube. Everything else stays quiet so the cube and the
content can be loud. The fox mask is the signature and appears only as the icon.

Three rules:
1. **One loud thing per screen.** Usually the cube. Text, panels and the backdrop stay calm.
2. **Glow means "alive or clickable".** Static text never glows; interactive and highlighted things do.
3. **Honest numbers.** Results are stated plainly, including the ones that failed.

## Colour

Own colours, picked from the moon scene and the fox logo, not from a framework scale.

| Name | Value | Role |
|---|---|---|
| Abyss | `#07060F` | page background, the sky at the zenith |
| Night | `#110E22` | panels (used at ~82 % opacity over the backdrop) |
| Dusk | `#1A1630` | raised panels |
| Moonlit | `#ECE8F4` | main text, paper in moonlight, faintly violet |
| Haze | `#A49EB9` | secondary text, captions, placeholders |
| Moonlight | `#BFD9EE` | accent A: links, buttons, "tested" values, the cube's edges |
| Kitsune | `#C4A8FD` | accent B: the fox mask's lavender; highlights, "claimed" values |
| Bloom | `#E8A3D8` | rare third accent: the glowing cracks only |

Rules:
- Accents are pale and cool, then made to glow with a soft shadow, not saturated fills.
- Never more than two accents in one component. Bloom is reserved for the cracks.
- Lines and borders are Kitsune at 16 % opacity, never grey.
- In charts: Kitsune = what a model claims, Moonlight = what the test shows.

## Type

| Use | Face | Notes |
|---|---|---|
| Display: titles, numbers, cube labels | **Unbounded** 600–800 | wide and round; tight letter-spacing (−0.01 to −0.03 em) |
| Text: everything else | **Archivo** 400–600 | 17 px base, line-height 1.6, tabular figures |

- The title "Studio Ludwig" is one solid weight; no outline or per-word effects.
- Body text is max. 64 characters per line.
- Both fonts are self-hosted (SIL Open Font License); no font CDNs.

## Space and shape

- Side margin 16–48 px (`--gutter`), content width max. 1180 px.
- Radius 18 px for panels, 12 px for small tiles, round (999 px) for buttons. The cube has square edges.
- Tap targets at least 44 px tall on phones.

## Components

- **Cube**: six HTML faces, Moonlight edges, Bloom cracks, a line logo per side in a thin double ring (`js/icons.js`). Big on the intro and the projects stage, small in the top-right corner in between; it jumps between these spots, it never drifts across content.
- **Line logos**: 100 × 100 grid, 3.2 px round strokes, Moonlight with one Kitsune detail, inside two thin rings. Simple shapes a child could redraw.
- **Panels** (charts, socials, form): Night at 82 %, 1 px Kitsune line, radius 18 px. Blur behind them only on desktop.
- **Buttons**: primary = Moonlight fill with Abyss text and a soft glow; secondary = outline only.
- **Stat**: big Unbounded number, small Haze caption under it; colour only when it carries meaning (A or B).
- **Unfold bar**: sticky, one row; on phones the side buttons scroll sideways.

## Motion

- The loading screen is the one big moment: wild cube spins, a wave across the screen after each spin, cracks that brighten with real loading progress.
- After that: slow and ambient. The moon turns once in 20 minutes, stars twinkle, the sea rolls, the backdrop dims over 3 seconds and further on scroll.
- Interactions answer quickly: cube jumps 450 ms, unfold 850 ms, fold 450 ms; easing `cubic-bezier(.7, 0, .2, 1)`.
- `prefers-reduced-motion` turns all of it off except instant state changes.
- Phones get the cheaper version: no blur filters on the cube, a still sea, fewer stars.

## Imagery

- Drawn, not photographed: SVG and generated textures only.
- Night palette only; the brightest pixel on screen should be the moon's rim or the cube.
- No stock photos, no emoji, no third-party embeds on page load.

## Words

- English on the site, German in legal pages.
- Plain verbs, short sentences, first person. Say what something is, then what came out of it.
- Every project states its result, including "not profitable" or "no edge after costs".

## Reusing it elsewhere

Copy `public/css/tokens.css`, `public/fonts/` and this file. Build with the role
variables (`--bg`, `--text`, `--neon-a` …), not raw hex values, and the new thing
will match.
