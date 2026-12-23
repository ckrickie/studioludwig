# Studio Ludwig design language: "Kitsune Moon"

The look of studioludwig.de, written down so it can be reused for other things
(CV, slides, a new page) and stays recognisably mine instead of a template.
The values live in `public/css/tokens.css`; this file explains them.

## Idea

A night scene: a huge moon over dark water, mist, stars. Inside it, one object
that glows: the star cube. Everything else stays quiet so the cube and the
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
| Matte | `#3A2E68` | the side introduction's screen: flat purple, no gradient |
| Matte deep | `#241C45` | seams between its prism panels |
| Bloom | `#E8A3D8` | rare third accent: the one brightest star of each constellation |

Rules:
- Accents are pale and cool, then made to glow with a soft shadow, not saturated fills.
- Never more than two accents in one component. Bloom is reserved for the brightest star.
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
- Outline text (text-stroke) uses **Unbounded Line**: fixed 700/800 instances with merged contours (`--display-line`). The variable Unbounded draws inner seams when only its outline shows.

## Space and shape

- Side margin 16–48 px (`--gutter`), content width max. 1180 px.
- Radius 18 px for panels, 12 px for small tiles, round (999 px) for buttons. The cube has square edges.
- Tap targets at least 44 px tall on phones.

## Components

- **Cube**: six faces with Moonlight edges. Every face is a window, not a label: only the name sits on the glass. Big on the intro and the projects stage, small in the top-right corner in between; it jumps between these spots, it never drifts across content. Flicked, it keeps turning for a few seconds and calms down to a slow drift; grabbing it stops it.
- **Dial**: a faint grey ring with gauge ticks around the big cube (Moonlit at 5–30 % opacity, never a glow). Dragging along it rolls the cube in the screen plane; the ticks turn with it and a small grip marks the top. It brightens only while pointed at.
- **Through the window**, two layers: the side's own constellation floats a little behind the glass, always facing you, and slides towards the frame as the face turns away (the frame cuts it off). Far behind it lies one shared star map with real constellations (Orion, Big Dipper, Cassiopeia, Cygnus, Lyra) that stays still on screen, so the faces pass over it like masks. The far sky is kept dim so the side's constellation stays the loudest.
- **Constellations** (the logos, `js/icons.js`): 100 × 100 grid, 5–12 stars in three sizes, Moonlit stars, thin Kitsune lines that stop short of each star, exactly one Bloom star, a few faint dust stars. No rings, no badges. The lines draw in from star to star when the cube arrives. Each figure is one simple metaphor: three faders of a mixer (Stemrack), a rising run that breaks (backtest), a horse's head, a sphere in a ring of glow (plasma probe), a staircase (experience), an envelope (contact); Circinus the drafting compass is spare.
- **Panels** (charts, socials, form): Night at 82 %, 1 px Kitsune line, radius 18 px. Blur behind them only on desktop.
- **Stem player** (`js/stemplayer.js`): six tracks in Stemrack's own six colours, the only place on the site where more than two accents meet, because each colour is the name of a track. Outlines are drawn at once, the sound loads on Play.
- **Buttons**: primary = Moonlight fill with Abyss text and a soft glow; secondary = outline only.
- **Stat**: big Unbounded number, small Haze caption under it; colour only when it carries meaning (A or B), never a glow.
- **Call to action**: one primary button per screen (Moonlight fill), at most one outline button next to it.
- **Intro**: the name is split around the cube, "Studio [cube] Ludwig" on one centred line wider than the text column; on phones the cube drops below the name.
- **The screens** (the idea behind the whole page): the page has always been four tall screens side by side (phones: eight, a top and a bottom row of four, so they are not too slim), fixed behind everything. At the top they show the night scene and nothing gives them away; as you scroll down their tube look fades in (a vignette dimming every corner of each screen, scanlines, a faint pixel grille), so it slowly becomes obvious they are screens. While an article is open the wall steps back (35 %) so the text reads calmly.
- **Side introduction** (the projects stage, after a concert's band-member introduction): the screens switch program from the night scene to the showcase, one after another with a flicker, and the section pins. Each screen: matte purple with a fine dot screen, showing the side's constellation blown up in halftone from its own angle, following the cube's turn with its own strength. Each scroll step introduces one side: the outline rows only in the middle band, behind the cube; the side's name in huge caps (top band) rushing in from the right and, from the left, one line on what came out of it (bottom band), solid everywhere but outline-only where it crosses the cube, so no two texts ever overlap. In front: the cube, swaying slowly. On top, like an on-screen display: a small how-to label (only at the start), a rail of the six sides, and one button that says what it does (data-cta: "Read the full project", "See the timeline", "Write a message"), never the name again. Caps are allowed here and only here: it is the one loud moment after the intro.
- **The way in**: scrolling back switches the screens back to the night scene. When everything locks in place the wall flashes. On the first arrival "Selected work" glitches in front of the cube: slices jumping independently, split Bloom/Moonlight copies, scanlines, blocks, a screen shake. Then it turns into an outline and is pulled apart into the rows, which say "Selected work", "Studio Ludwig", "Research and engineering". The contact area at the bottom continues in the same purple.
- **Bottom of the page**: contact and the legal links sit on the same matte purple, directly after the side introduction. The form stays closed behind "Write a message" until someone asks for it; "Contact" anywhere on the page (cube side, rail, menu) scrolls there and opens it.
- **Unfold bar**: sticky, one row; on phones the side buttons scroll sideways.

## Motion

- The loading screen is the one big moment: wild cube spins, a wave across the screen after each spin, edges that brighten with real loading progress. No logos while loading. It is in the HTML and decided before the first paint, so the page never flashes before it; the percentage counts real files (typefaces, night scene, page), weighted by size, and it ends as soon as they are in.
- After that: slow and ambient. The moon turns once in 20 minutes, stars twinkle, the sea rolls, the backdrop dims over 3 seconds and further on scroll.
- The side introduction: names rush in over the first 20 % of a step, drift for 60 %, rush out over the last 20 %; outline rows move with the scroll plus a slow drift.
- Wipe: the intro line, the about text and the contact headline are uncovered line by line by a Moonlight block that grows over the line and slides away to the right (0.9 s per line, 90 ms between lines).
- Light: with a mouse, a soft disc of moonlight follows the pointer behind the page.
- Text comes in as you scroll: each block rises 18 px and sharpens out of a soft blur (0.9 s), neighbours follow 80 ms apart; once only, never on the first screen.
- Effects tied to scrolling only fire when you actually scroll there. A click that goes far (a cube side at the top, a menu link, Top, Fold back) jumps instead of gliding, and nothing fires on the way; a reload in the middle of the page restores the state quietly. The glitch title plays once, when you first scroll past the threshold.
- Interactions answer quickly: cube jumps 450 ms, unfold 850 ms, fold 450 ms; easing `cubic-bezier(.7, 0, .2, 1)`.
- `prefers-reduced-motion` turns all of it off except instant state changes.
- Phones get the cheaper version: no blur filters on the cube, a still sea, fewer stars.
- Performance rules (the reasons are in the code comments):
  - Animate with transforms and opacity only, on separate layers; never animate inside an SVG that is shown as an image (the old sea redrew itself every frame). The sea is baked into strips that slide and groups that fade.
  - Expensive vector pictures (the halftone figures, the cube's far sky) are baked into images while the loading screen shows, or when the browser is idle.
  - Animation loops never read layout (getBoundingClientRect, offsetHeight, innerWidth/innerHeight, scrollY): positions are read on scroll and resize, everything else is computed from them (fx.js `view`).
  - Loops only run while their part of the page is on screen.
  - The device decides how much runs (js/perf.js): at the end of the loading screen ("Calibrating") frame times are
    measured while the cube spins, and the connection is read from what just downloaded. Three levels: full;
    lite (no mouse light, the screen video drawn 15 instead of 30 times a second; median frame over 24 ms or 30 %
    late frames, or a 1 GB device); min (no screen video, still sea, still stars, no tube flicker; median over 40 ms
    or 60 % late). The video is the last thing to go. A really slow connection (data saver, 2G, under 0.8 Mbit/s
    measured on files over 50 kB) means no video on any level.
    While browsing, a watchdog steps down a level after ~9 s of mostly late frames, never back up in that visit.
    `?perf=full|lite|min` forces a level for the session, `?perf=auto` lets it decide again.
- Screen video (js/screenfx.js): never laid over the wall, shown *by* the screens in the wall's own halftone.
  Like the figures, it becomes a dot screen turned 28 degrees (dots of one size, each as strong as the video
  under it; mid tones kitsune violet, bright parts moonlit white; black has no dots, so the matte shows through).
  It stands on the bottom edge, as tall as the wall, centred, the way the figures fill the wall; size and position
  from the admin panel. On phones the wall has two rows of screens: each row shows the video, placed the same way,
  the lower one mirrored by default (or the same, or upside down: admin setting). Every screen draws its own part under its scanlines and vignette and sits a little off its
  neighbours (a pixel or two, its own brightness), so the picture breaks at the seams like a real video wall.
  Glitches hit one screen at a time (tear, colour split in bloom and moonlight, freeze, dropout to static, block
  shift, vertical roll), rarely all at once; their rate, the dot spacing and the transparency are admin settings.
  Phones draw it 20 times a second, others 30.

## Imagery

- Drawn, not photographed: SVG and generated textures only.
- Night palette only; the brightest pixel on screen should be the moon's rim or the cube.
- No stock photos, no emoji, no third-party embeds on page load.
- The admin gate (/admin) is the one place the night turns hostile: near-black, a weathered fox mark, a breathing
  dot field, one field that shows nothing of what is typed. Wrong: it shakes and flares pink. Locked: it goes dead.

## Words

- English on the site, German in legal pages.
- Plain verbs, short sentences, first person. Say what something is, then what came out of it.
- Every project states its result, including "not profitable" or "no edge after costs".

## Checklist before shipping

1. No filler badges or "coming soon" tiles: show what exists.
2. No label that repeats what is already on screen (the name appears once).
3. No italics or colour on random single words.
4. No monospace for decoration; Unbounded and Archivo only.
5. Every value comes from `tokens.css`; no raw hex in components.
6. Show the real thing (live charts, real numbers) instead of describing it.
7. The main feature (the cube) is the biggest object on the screen.
8. Group with space, not boxes: related things close, sections far apart.
9. Headlines say something specific ("Four projects and what came out of them", not "Projects").
10. One clear primary action per screen.
11. Accents only from the palette, and with a job.
12. All logos in one style: constellations, same star sizes, same line weight.
13. Remove decoration that carries no information.
14. Nested corners: inner radius = outer radius − padding.
15. Text contrast at least 4.5 : 1 over the darkest *and* brightest part of the backdrop behind it.
16. Headings use `text-wrap: balance`, paragraphs `text-wrap: pretty`; no lonely last words.
17. Align by eye: big type is nudged so its edge lines up visually, not by bounding box.

## Reusing it elsewhere

Copy `public/css/tokens.css`, `public/fonts/` and this file. Build with the role
variables (`--bg`, `--text`, `--neon-a` …), not raw hex values, and the new thing
will match.
