# The stem splitter in the browser

`/stemrack/web` splits a song into six tracks on the visitor's own computer. Nothing is uploaded, there is no account, and it
costs nothing to run: Cloudflare serves static files, Hugging Face serves the model.

It is free for now. This page says what others charge, what a price could look like, and what is in the way.

## What others charge

Looked up on 23 December 2026. Euro amounts use the ECB rate of the day before, 1 € = $1.0690.

| | Per month | Per year | Free |
| --- | --- | --- | --- |
| [Moises Premium](https://apps.apple.com/US/app/id1515796612) (US App Store) | $5.99 (≈ 5.60 €) | $39.99 (≈ 37.41 €) | 5 songs a month |
| [LALAL.AI Lite](https://www.lalal.ai/pricing/) | $7.50 (≈ 7.02 €), billed yearly | $90 (≈ 84.19 €) | 10 minutes |
| [Fadr Plus](https://fadr.com/plus) | $10 (≈ 9.35 €) | $100 (≈ 93.55 €) | not stated on the page |
| [LALAL.AI Pro](https://www.lalal.ai/pricing/) | $15 (≈ 14.03 €), billed yearly | $180 (≈ 168.38 €) | |
| **Stemrack in the browser** | **0 €** | **0 €** | everything |

Moises shows different prices in different stores; other sites still quote $3.99. Check again before setting a price.

Free splitters that run in the browser exist, too: [Kitmul](https://dev.to/aralroca/i-ran-a-neural-network-in-a-browser-tab-to-split-a-song-into-stems-10mk),
[demucs-rs](https://github.com/nikhilunni/demucs-rs), [openDAW](https://buttondown.com/opendaw/archive/ai-demuxer-stem-separation/).
So a price only works for something they don't have.

**If it is ever to cost money:** 4.99 € a month or 34.99 € a year is a little below the cheapest of the three. The free part would
be `FREE_PER_DAY` in [`splitter.js`](../public/js/splitter.js). That counter sits in the visitor's browser and anyone can reset it;
a real limit needs accounts or licence keys, and with them a server.

## What is in the way

1. **The model may not be sold.** The author of Demucs writes that the
   [licence of the weights is not clear](https://github.com/adefossez/demucs#license), and that the six-track model is probably
   non-commercial. Seven people have [asked whether they may use them in their products](https://huggingface.co/adefossez/HTDemucs/discussions/1)
   since August; there is no answer. The better model, BS-RoFormer SW, is
   [labelled non-commercial](https://huggingface.co/Ryan5453/unblend).
2. **The best candidate is disputed.** Kimberley Jensen's model for vocals and instrumental says
   [MIT](https://huggingface.co/KimberleyJSN/melbandroformer) on its own page, but a converted copy is
   [labelled non-commercial](https://huggingface.co/Ryan5453/unblend). Ask her, and keep the answer in writing. It makes two tracks, not six:
   enough for "remove the singer" and karaoke.
3. **The clean one is old.** Deezer publishes Spleeter's code *and* trained models under
   [MIT](https://joss.theoj.org/papers/10.21105/joss.02154.pdf), and [paid software uses it](https://github.com/deezer/spleeter):
   iZotope RX, VirtualDJ, djay. It makes up to five tracks (no guitar) and is from 2019.

How far apart they are, measured on one song, the demo, because its real tracks are known (signal-to-distortion ratio, higher is
better):

| | Vocals | Song without the singer | Guitar | Piano |
| --- | --- | --- | --- | --- |
| Spleeter, 2 tracks | 8.4 dB | 9.4 dB | | |
| This page (htdemucs_6s) | 13.7 dB | 14.7 dB | 6.2 dB | 0.4 dB |
| "Best" in the Windows program | 18.2 dB | 19.1 dB | 12.3 dB | 7.2 dB |

### Before the first euro (Germany)

Not legal advice, just the list to work through:

- a model whose licence allows it, in writing
- trade registration (Gewerbeanmeldung) and the tax office's questionnaire
- terms, withdrawal notice, an order button that says it costs money, the
  [withdrawal button](https://www.ihk.de/osnabrueck/recht-und-fair-play/recht/internetrecht/widerrufsbutton-ab-juni-2026-6975440)
  required since 19 June 2026, and a cancellation button for a subscription
- a payment provider that sells in its own name, so that it handles VAT in other countries
- accounts or licence keys, and an updated privacy page

## How it works

| Part | Where |
| --- | --- |
| Page | [`public/stemrack/web.html`](../public/stemrack/web.html), [`splitter.css`](../public/css/splitter.css) |
| Splitting, downloads | [`splitter.js`](../public/js/splitter.js) |
| Tempo and key | [`songstats.js`](../public/js/songstats.js) |
| Player | [`stemplayer.js`](../public/js/stemplayer.js), the same as on `/stemrack` |
| Runtime and model code | `public/vendor/unblend/`, built from npm by [`tools/web-splitter`](../tools/web-splitter/build.mjs) |
| Model | `htdemucs_6s`, 56 MB, from Hugging Face, fixed to one commit |

- The page needs its own headers in [`_headers`](../public/_headers): it compiles WebAssembly, talks to Hugging Face, and is isolated
  (`Cross-Origin-Embedder-Policy`) so that threads can share memory. The other pages keep the strict policy. `python3 -m http.server`
  does not send headers; use `npx wrangler dev`.
- With WebGPU the graphics card does the work, otherwise the processor, which takes several times the length of the song.
- Six tracks need about 170 MB of memory per minute of music, hence the limit of 8 minutes.
- The model is linked, not copied here, because nobody knows whether it may be passed on.
- The preview of a pull request shows the page but cannot split: Hugging Face answers 404 when the page asking is on `workers.dev`.
  `studioludwig.de` is served normally (tried on 23 December 2026). If that ever changes, the page stops working, and the model needs
  another home and a licence that allows it.

To update the vendored code: `cd tools/web-splitter && npm install && npm run build`, then split a song on both paths.
