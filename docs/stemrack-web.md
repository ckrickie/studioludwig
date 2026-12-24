# Stemrack in the browser

`/stemrack/web` splits a song on the visitor's own device, and `/stemrack/vocal-remover` does the same with two tracks: the singer, and
everything else. The file is never uploaded. Cloudflare serves the page, the model for four
tracks and the accounts; the model for six comes from Hugging Face.

## Who gets what

| | Price | State |
| --- | --- | --- |
| Browser | free, any number of songs, no account | **this is live** |
| Browser, first song (later) | free, with an ad next to it | built, switched off |
| Browser, more songs (later) | free, with an account: email and a six-digit code | built, switched off, needs the [mail login](#switching-the-accounts-on) |
| Program for Windows, Mac and Linux | free: four and six tracks, MIDI, karaoke | released |
| Premium for the program, paid once | small extras such as exports in 24 and 32 bit | not built |
| Subscription | Premium plus cloud storage | not built |

One rule holds for all of it: **six tracks are never next to an ad and never part of anything paid.** The reason is the next table.

## What the licences allow

| Model | Tracks | Licence of the trained model | Used for |
| --- | --- | --- | --- |
| [SCNet](https://github.com/starrytong/SCNet) | 4 | MIT, [confirmed by its author in July 2026](https://github.com/starrytong/SCNet/issues/35), also for copies in other formats | browser, the program's four tracks, anything paid |
| HTDemucs 6s | 6 | [not clear, probably non-commercial](https://github.com/adefossez/demucs#license) says the author; [the question for products](https://huggingface.co/adefossez/HTDemucs/discussions/1) is open | "6 tracks, experimental" |
| BS-RoFormer SW | 6 | [none anywhere in the chain](https://huggingface.co/Ryan5453/unblend) | "6 tracks, best quality", only in the program |
| [Mel-Band RoFormer](https://huggingface.co/KimberleyJSN/melbandroformer) by Kimberley Jensen | singer and the rest | MIT | not used yet, could make a better instrumental for Premium |

One question stays open for SCNet: it was trained on MUSDB18-HQ, songs that are only meant for research and teaching. Nobody has settled
whether that reaches through to a trained model.

How far the tracks are from the real ones, measured on a song generated for this, because its real tracks are known (signal-to-distortion
ratio in dB, higher is better):

| | Vocals | Drums | Bass | Song without the singer | Guitar | Piano |
| --- | --- | --- | --- | --- | --- | --- |
| 4 tracks, this page | 14.8 | 12.0 | 9.8 | 15.7 | | |
| 6 tracks, experimental | 13.7 | 11.0 | 10.6 | 14.7 | 6.2 | 0.4 |
| 6 tracks, best quality (program) | 18.2 | 15.2 | 15.6 | 19.2 | 12.3 | 7.2 |

One song proves little, so there was a second test: 13 seconds of 12 real songs, compared with the best quality because their real tracks
are not known. The vocals of the four tracks were closer to it in 10 of 12 songs (median 14.0 dB against 12.1 dB for the experimental
six). In an electronic song it was the other way round for the drums, and synths leaked into the vocals.

The author of SCNet has a [larger model](https://github.com/starrytong/SCNet) under the same licence. It is 1 to 2 dB better and takes four
times as long, too long for a browser. It would suit Premium.

## Ads

[`ads.js`](../public/js/ads.js) holds a list, one entry is shown at random. Right now it is one ad for the program.

- **Partner links** fit best: plain links, no cookies, no consent banner. [Plugin Boutique has a programme](https://help.pluginboutique.com/hc/en-us/articles/6232502500756-Do-you-have-an-affiliate-program).
  Image-Line [closed its own in 2016](https://www.image-line.com/affiliate-discount); directories say FL Studio is on impact.com now, so
  look there. Add an entry with `by: 'Advertisement'`, paid links have to be marked.
- **An ad network** such as AdSense needs an account, approval and a consent banner. Its frames also do not load here: the page is
  isolated (`Cross-Origin-Embedder-Policy: require-corp`), and without that the splitter has only one thread.

## Premium, paid once

Small things that people who work with stems want, all on top of SCNet:

- exports in 24 and 32 bit (the library has to keep 24 bit for that, which takes about twice the disk space)
- the four tracks as one stem file for DJ software
- karaoke videos in 4K
- a whole folder of songs in one go

**As an add-on of its own**, like Karaoke, from a private repository and only after the licence key was checked. The program is open
source under the MIT licence, so a lock inside it could be taken out by anyone.

**Payment** through a provider that sells in its own name and takes care of VAT: [Polar](https://polar.sh/resources/why) or Paddle, both
5 % + 50 ¢ (≈ 0.47 €) a sale without a monthly fee. Polar also makes and checks licence keys. It looks at the program and its page before
it lets anybody sell, and its [rules](https://polar.sh/docs/merchant-of-record/acceptable-use) forbid downloaders for YouTube and the
like. So Premium cannot be sold there while Stemrack offers that.

**Price:** 19 € once would be about half of what the cheapest of the others takes per year. After VAT and fees, about 14.50 € of it stay.

## Subscription with cloud storage

Storage is cheap: R2 costs [$0.0185 (≈ 0.017 €) per GB and month from 2027](https://developers.cloudflare.com/r2/pricing/), the first 10 GB
and all downloads are free. A hundred songs are about 10 GB, so about 0.17 € a month.

What costs is everything around it: storing other people's recordings needs a contact for complaints, deleting on notice, no links for
sharing, backups and support. A cheaper first step is to let people put their Stemrack library into the OneDrive, Google Drive or
Dropbox folder they already have.

## What others charge

Looked up on 23 December 2026. Euro amounts use the ECB rate of the day before, 1 € = $1.0690. Check again before setting a price.

| | Per month | Per year | Free |
| --- | --- | --- | --- |
| [Moises Premium](https://apps.apple.com/US/app/id1515796612) (US App Store) | $5.99 (≈ 5.60 €) | $39.99 (≈ 37.41 €) | 5 songs a month |
| [LALAL.AI Lite](https://www.lalal.ai/pricing/) | $7.50 (≈ 7.02 €), billed yearly | $90 (≈ 84.19 €) | 10 minutes |
| [Fadr Plus](https://fadr.com/plus) | $10 (≈ 9.35 €) | $100 (≈ 93.55 €) | not stated on the page |
| [LALAL.AI Pro](https://www.lalal.ai/pricing/) | $15 (≈ 14.03 €), billed yearly | $180 (≈ 168.38 €) | |

Free splitters that run in the browser exist, too: [Kitmul](https://dev.to/aralroca/i-ran-a-neural-network-in-a-browser-tab-to-split-a-song-into-stems-10mk),
[demucs-rs](https://github.com/nikhilunni/demucs-rs), [openDAW](https://buttondown.com/opendaw/archive/ai-demuxer-stem-separation/).

### Before the first euro (Germany)

Not legal advice, just the list to work through:

- trade registration (Gewerbeanmeldung) and the tax office's questionnaire, when the first paid ad or sale starts. In Aachen
  [one online form](https://serviceportal.aachen.de/suche/-/vr-bis-detail/dienstleistung/9702011/show) covers both
- terms, withdrawal notice, an order button that says it costs money, the
  [withdrawal button](https://www.ihk.de/osnabrueck/recht-und-fair-play/recht/internetrecht/widerrufsbutton-ab-juni-2026-6975440)
  required since 19 June 2026, and a cancellation button for a subscription. A provider that sells in its own name takes over part of this
- an updated privacy page for whatever is added

## Switching the accounts on

For now everything is free and nobody signs in, even with a working mail login. To bring the accounts back: set `FREE_SONGS` in
`splitter.js` to 1, put the old sentence back into `web.html`, and put this section back into `datenschutz.html`, together with the
sentence on the last five files:

```html
<h2 id="konto">Konto für Stemrack</h2>
  <p>Für weitere Songs brauchen Sie ein kostenloses Konto. Dafür speichere ich Ihre E-Mail-Adresse und wann Sie das Konto angelegt und zuletzt benutzt haben. Ein Passwort gibt es nicht: Sie erhalten bei jeder Anmeldung einen Code per E-Mail, der 10 Minuten gilt. Welche Songs Sie zerlegen, erfahre ich nicht. Werbung schicke ich Ihnen nicht.</p>
  <p>Damit Sie angemeldet bleiben, setzt die Website ein technisch notwendiges Cookie (<code>__Host-stemrack</code>). Es gilt 90 Tage oder bis Sie sich abmelden (§ 25 Abs. 2 Nr. 2 TDDDG). Gegen Missbrauch zähle ich höchstens zwei Tage lang, wie viele Codes für eine Adresse und von einem Anschluss angefordert wurden; E-Mail- und IP-Adresse werden dafür nur als Prüfsumme gespeichert.</p>
  <p>Rechtsgrundlage ist die Bereitstellung des Kontos (Art. 6 Abs. 1 lit. b DSGVO), für den Schutz vor Missbrauch mein berechtigtes Interesse daran (Art. 6 Abs. 1 lit. f DSGVO). Die Daten liegen bei Cloudflare auf Servern in der EU (siehe oben), der Code wird über mein E-Mail-Postfach bei … verschickt. Mit „Delete my account“ auf der Seite löschen Sie Ihr Konto sofort und vollständig. Konten, die zwei Jahre lang niemand benutzt, werden gelöscht.</p>
```

Accounts send a code by email, which needs a real mailbox: kontakt@studioludwig.de only forwards. In Cloudflare, Worker `studioludwig`,
*Settings > Variables and Secrets*, add `SMTP_HOST`, `SMTP_USER` (the address) and `SMTP_PASS` with the type **Secret**, and
`SMTP_PORT` if it is not 465. As plain text the password can be read by everybody with access to the Cloudflare account. Name the
provider of the mailbox in the section above.

The site tries the login before it asks anybody to sign in. As long as it does not work, accounts stay off and everybody can split as
many songs as they like. <https://studioludwig.de/api/account> says what is wrong:

| Answer | Meaning |
| --- | --- |
| `{"email":null}` | it works |
| `"off":"unset"` | one of the three is missing |
| `"off":"login"` | the mail server refuses the user name or the password |
| `"off":"server"` | the mail server does not answer, or its certificate is not valid |
| `"off":"sending"` | the login works, but it takes no mail from this address |

A new login is tried at once, a broken one again after an hour.

## How it works

| Part | Where |
| --- | --- |
| Pages | [`web.html`](../public/stemrack/web.html) and [`vocal-remover.html`](../public/stemrack/vocal-remover.html) in `public/stemrack`, [`splitter.css`](../public/css/splitter.css). Same script; `data-tracks="2"` makes the second one |
| Splitting, links, downloads | [`splitter.js`](../public/js/splitter.js) |
| Recording another tab | [`tabsound.js`](../public/js/tabsound.js) |
| Four tracks | `public/vendor/scnet/`: model (13 MB) and ONNX Runtime, built from [`scnet-worker.js`](../tools/web-splitter/src/scnet-worker.js) |
| Six tracks | `public/vendor/unblend/`; the model (`htdemucs_6s`, 56 MB) comes from Hugging Face, fixed to one commit |
| Tempo and key | [`songstats.js`](../public/js/songstats.js) |
| Player | [`stemplayer.js`](../public/js/stemplayer.js), the same as on `/stemrack`, and [`mixer.js`](../public/js/mixer.js), which plays the tracks from shared memory |
| The app | [`app.webmanifest`](../public/stemrack/app.webmanifest) and [`sw.js`](../public/stemrack/sw.js), which keeps the files for days without internet |
| Sign-in dialog | [`account.js`](../public/js/account.js) |
| Accounts | [`src/accounts.js`](../src/accounts.js), a Durable Object in the EU that keeps the address and the dates of the first and last visit |

- **Four tracks** run on the processor, with all its threads. "Other" is what vocals, drums and bass leave of the song, so the four always
  add up to it. Songs are cut into pieces of 11 seconds that overlap by a quarter; more overlap takes longer and sounds the same.
- **Six tracks** use the graphics card through WebGPU, otherwise the processor, which takes several times the length of the song.
- The first song is counted in the visitor's browser. Clearing its data starts over. That is fine for a free page: the limit costs
  nothing to get around, but nothing is lost either.
- **Memory.** The four-track model takes 0.6 GB while it runs. It took 1.3 GB until the runtime was told to work in its "parallel" mode:
  that one does not keep every buffer for later. The tracks are kept once, in 16 bits, about 65 MB per minute together with the song, and
  the player and the downloads both read them. Songs can be 8 minutes long, on phones 6.
- **Phones** split into two or four tracks. Six need too much memory, and the runtime for them
  [makes Safari on iPhones run out of memory](https://bugs.webkit.org/show_bug.cgi?id=304810). If a browser closes the page all the same,
  the page says so when it is back.
- **Links.** Browsers do not let a page read the sound of another website, so a link only works if it leads to a sound file and that website
  allows it. For everything else the page records a tab, which the visitor chooses in a window of the browser: Chrome and Edge on a computer.
  Nothing is ever fetched through this server, and the page names no service as something to record. Keep both that way.
- **As an app.** Chrome and Edge offer to install the page, iPhones have "Add to Home Screen". Files are only stored on the device of
  people who do that. The helper that answers without internet is registered twice, for the pages and for `/vendor/scnet/`: to a browser,
  the workers that split are clients of their own, and without the second one the app opens offline but cannot split. There is no way to share a song to the app from another one: the browser would send it to this server if the app's
  own files were missing.
- The page needs its own headers in [`_headers`](../public/_headers): it compiles WebAssembly and is isolated so that threads can share
  memory. `python3 -m http.server` does not send them; use `npx wrangler dev`.
- The preview of a pull request splits into four tracks. Six fail there, because Hugging Face answers 404 when the page asking is on
  `workers.dev`. `studioludwig.de` is served normally (tried on 23 December 2026). If that ever changes, six tracks stop working and four
  go on.

To update the vendored code: `cd tools/web-splitter && npm install && npm run build`, then split a song into four and into six.
