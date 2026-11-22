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
  admin/                    admin gate (studioludwig.de/admin): sign-in only; gate.js draws the dark backdrop and the mark
  admin/_p/                 the panel itself (editor, baking): the server hands these out only to a signed-in session
  admin/_p/vendor/          mp4-muxer and webm-muxer by Vanilagy (MIT, licence files next to them), unchanged
  media/                    fallback place for a screen video if the admin panel is not used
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
  js/boot.js                runs before the first paint: covers the page with the loading screen on a first visit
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
  js/screenfx.js            shows the screen video through the wall's screens in halftone dots, with seams and glitches (also the editor preview)
  assets/dotmask.svg        the 28-degree dot screen the video is cut into (one tile, repeats every 17 dots)
  js/perf.js                measures the device and connection while loading; switches effects off where it lags
  js/home.js                the fox pinned top left once you scroll: closes an open project, back to the start
  js/bake.js                draws vector pictures once into images (halftone figures, the cube's sky) during loading
  js/glitch.js              the glitch title on first arrival (slices, split colour, scanlines)
  js/reveal.js              text comes in (rises and sharpens) as you scroll down
  js/instruments.js         interactive charts inside the articles
src/worker.js               front door: www -> apex redirect, noindex on preview hosts, contact form, routes below
src/admin.js                admin panel back end: sign-in, video upload to R2, /api/screen-video, /media/screen/*
src/mail.js                 contact form: sends through my own mail server (SMTP over TLS), header-safe, rate-limited
wrangler.jsonc              Cloudflare config; "name" must match the connected Worker
public/robots.txt, sitemap.xml, llms.txt   search engines and AI assistants: what to crawl and a plain-text profile
```

## Common edits

| I want to… | Do this |
|---|---|
| change colours or fonts | edit `public/css/tokens.css` |
| change the background | edit `public/assets/haze.svg`, the `sea-*.svg` files or the moon texture, or remove the `.backdrop` block in `index.html` |
| add a social link | in `index.html` un-comment the prepared `<li>` in `.socials` and put in the profile URL |
| show a video on the screens | studioludwig.de/admin: upload, credit, flip for dark silhouettes (setup below). Without the panel: file in `public/media/` + `data-screen-video` on `#projects` |
| switch on the contact form | add SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASS as Secrets on the Worker (see the top of `src/mail.js`); it sends through my own mail server |
| add or edit a project | edit its `<article class="project">` in `index.html`. `data-title` and `data-tag` appear on the cube; order = cube order; max. 6 |
| force or test the effect level | add `?perf=full`, `?perf=lite` or `?perf=min` to the address (`?perf=auto` to measure again); see js/perf.js |
| turn off the loading screen | delete the `runLoader(...)` call in `js/main.js` (call `startInstruments()` directly), and the `#loader` div and `js/boot.js` in `index.html` |
| turn off the cube | remove the cube/unfold lines in `js/main.js` and `css/cube.css`; the articles then show as normal sections |
| change what search engines / AI assistants read | `<head>` of `index.html` (title, description, JSON-LD profile) and `public/llms.txt` |

Everything also works without JavaScript: the articles are then shown one after another.

## Admin panel

studioludwig.de/admin changes the video on the screen wall without touching code: load a source, cut it (start, end),
choose Loop or Back and forth, set size, position (drag the figure), dot spacing, glitches, transparency and how the
bottom row of screens on phones shows it (mirrored, same, upside down), then
"Put it live". The preview is the real wall at real size (Desktop or Phone), with the screens, the outline rows and
the projects' opening lines, so placement there matches the devices.
A cut is baked in your browser into a new clip (forward, and for Back and forth the same frames reversed, max. 30 s),
so visitors only ever play a plain loop; the source stays stored for re-cutting. Size, position, pixels, glitches and
transparency are applied live on the site and need no baking. Baking needs a current Chrome, Edge or Safari.

One-time setup in the Cloudflare dashboard (done):

1. **R2** (left menu: R2 Object Storage) → enable it (free tier: 10 GB). Done: bucket `studioludwig-media`, EU jurisdiction,
   private (no public r2.dev link), bound as `MEDIA` in `wrangler.jsonc`.
2. **Workers → studioludwig → Settings → Variables and Secrets** → add a **Secret** `ADMIN_PASSWORD`, at least 16 characters
   (a password-manager password). Changing it later signs every session out.

Until both exist, /admin says it is not set up and the site shows no video. What protects it:

- /admin itself is only the gate. The panel's code (/admin/_p/) is served only to a signed-in session; to anyone else
  it does not exist (404), also under encoded or differently cased paths.
- No secret ever reaches the browser; the page is static HTML with no inline script, under a strict Content-Security-Policy
  (only files from this domain run, nothing can frame it, no form can post elsewhere). Search engines are told to skip it.
- Panel and API answer only on studioludwig.de (preview hosts get 404) and never allow other sites to call them (no CORS).
- Sign-in: constant-time password check; 5 wrong tries lock that address for 15 minutes (doubling up to a day),
  200 wrong tries an hour lock the sign-in for everyone for an hour.
- Session: HttpOnly, Secure, SameSite=Strict cookie (`__Host-` prefix), signed with a random key from storage, 4 hours.
  Signing out replaces the key, which ends every session everywhere.
- Every change needs the session plus this site's exact Origin plus a custom header that cross-site forms and images cannot send.
- Uploads: only MP4/WebM, checked by their first bytes, not the file name; exact declared size, max 95 MB; stored under a random
  name the server picks. Videos are served with `nosniff` and a sandboxing CSP, so even a disguised file cannot run as a page.
- Edit values (start, end, mode, size, position, dots, glitches, transparency, bottom row) are accepted only as numbers in fixed ranges and a mode
  from a fixed list; anything else is refused.
- The credit is stored as plain text (control, zero-width, direction-override characters and `<` `>` removed) and the site
  only inserts it as text.

## Run locally

```
cd public && python3 -m http.server 8000
```
Open http://localhost:8000. (`_headers`, `_redirects` and the worker only apply on Cloudflare.)
To try the worker and the admin panel too: `npx wrangler dev` with a `.dev.vars` file holding `ADMIN_PASSWORD="…"`
(never committed) and the R2 lines in `wrangler.jsonc` switched on; wrangler simulates R2 locally. The admin routes only
answer on the real domain, so for a local test change `SITE` in `src/worker.js` and `ORIGIN` in `src/admin.js` to `http://localhost:8787`.

## Data and privacy

No cookies for visitors, no tracking, no third-party requests: fonts, scripts and images are served from this domain.
The only cookie is the admin session, set on /admin sign-in and never for visitors.
The charts are computed in the browser; numbers in the articles come from the project reports.
