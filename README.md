# studioludwig.de

Personal site of Christopher Ludwig. Plain HTML, CSS and JavaScript modules: no framework, no build step.
Cloudflare deploys it from this repo on every push to `main`.

Design rules (colours, type, motion, components) are in **DESIGN.md**.

## Where things are

```
public/                     everything the browser loads
  index.html                homepage: intro (name split around the cube), about, the cube stage with its side index, one <article> per cube side
  impressum.html            legal notice
  datenschutz.html          privacy policy
  404.html                  not-found page
  _headers, _redirects      Cloudflare headers and old-URL redirects
  assets/fox.svg            the fox mask: header icon and favicon only
  assets/moon-texture.webp  seamless moon surface; slides sideways behind a round window so the moon turns
  assets/haze.svg           night scene: stars, comet and mist
  assets/sea-*.svg          the sea, baked: still water (sea-base), six wave strips (sea-w0..5) and four reflection groups (sea-r0..3)
                            that the graphics card slides and fades; sea-still.svg is the whole sea as one picture for phones
  fonts/                    Unbounded (headings), Unbounded Line (merged-contour 700/800 for outline text) and Archivo (text), self-hosted, SIL Open Font License
  css/tokens.css            ALL colours, fonts and sizes. Change the look here.
  css/base.css              layout and typography
  css/cube.css              cube, unfold panel, loader, waves
  css/backdrop.css          the animated night scene behind the homepage
  css/sides.css             the screens behind the page (tube look fades in) and the side introduction on them
  js/main.js                wires the modules together (one line per gimmick)
  js/cube.js                3D cube: jumps hero / corner / stage, drag or flick to turn (keeps floating), click a side
  js/unfold.js              a clicked side folds open downwards into the full article
  js/loader.js              loading screen with the spinning, glowing cube
  js/fx.js                  shared effects (screen-wide wave), reduced-motion flag
  js/icons.js               the constellations on the cube's sides and the hidden sky behind them
  js/contact.js             sends the contact form in the background
  js/backdrop.js            darkens the night scene as you scroll
  js/sides.js               the screens behind the page and the side introduction: pinned, one side per scroll step (texts, speeds at the top)
  js/wipe.js                text uncovered line by line by a sliding block (elements with data-wipe)
  js/glow.js                soft light under the mouse
  js/bake.js                draws vector pictures once into images (halftone figures, the cube's sky) during loading
  js/glitch.js              the glitch title on first arrival (slices, split colour, scanlines)
  js/reveal.js              text comes in (rises and sharpens) as you scroll down
  js/instruments.js         interactive charts inside the articles
src/worker.js               tiny front door: www -> apex redirect, noindex on preview hosts
wrangler.jsonc              Cloudflare config; "name" must match the connected Worker
public/robots.txt, sitemap.xml, llms.txt   search engines and AI assistants: what to crawl and a plain-text profile
```

## Common edits

| I want to… | Do this |
|---|---|
| change colours or fonts | edit `public/css/tokens.css` |
| change the background | edit `public/assets/haze.svg`, the `sea-*.svg` files or the moon texture, or remove the `.backdrop` block in `index.html` |
| add a social link | in `index.html` un-comment the prepared `<li>` in `.socials` and put in the profile URL |
| show a video on the screens | put the file in `public/media/`, set `data-screen-video` (path) and, if the licence asks for it, `data-screen-video-credit` on the `#projects` section in `index.html`; empty = off |
| switch on the contact form | see the comment at the top of `src/worker.js` (Resend API key + receiving address) |
| add or edit a project | edit its `<article class="project">` in `index.html`. `data-title` and `data-tag` appear on the cube; order = cube order; max. 6 |
| turn off the loading screen | delete the `runLoader(...)` call in `js/main.js` (call `startInstruments()` directly), and the `#loader` div and the small loader `<script>` in `index.html` |
| turn off the cube | remove the cube/unfold lines in `js/main.js` and `css/cube.css`; the articles then show as normal sections |
| change what search engines / AI assistants read | `<head>` of `index.html` (title, description, JSON-LD profile) and `public/llms.txt` |

Everything also works without JavaScript: the articles are then shown one after another.

## Run locally

```
cd public && python3 -m http.server 8000
```
Open http://localhost:8000. (`_headers`, `_redirects` and the worker only apply on Cloudflare.)

## Data and privacy

No cookies, no tracking, no third-party requests: fonts, scripts and images are served from this domain.
The charts are computed in the browser; numbers in the articles come from the project reports.
