<p align="center">
  <img src="public/assets/fox.svg" width="44" height="61" alt="">
</p>
<h1 align="center">Studio Ludwig</h1>
<p align="center">
  <a href="https://studioludwig.de/"><strong>Explore the live site</strong></a> ·
  <a href="#run-locally">Run locally</a> ·
  <a href="DESIGN.md">Design guide</a>
</p>

A portfolio built around a six-sided cube above a moonlit sea. Click or tap a visible face to open it immediately. Drag the cube to turn it, or scroll through the project introductions.

## Try the experiments

Each of the three case studies includes an interactive chart. The simulations run in your browser and use illustrative data. The articles describe the underlying research separately.

| Project | What to try |
| --- | --- |
| [Backtest Lab](https://studioludwig.de/#backtest-lab) | The chart picks the best of 1,000 rules on random prices. Test the winner on two unseen years, then try a new market. |
| [Racing model](https://studioludwig.de/#racing-model) | Change the number of bets per season. Watch how often a bettor with no edge still finishes ahead. |
| [Plasma probe](https://studioludwig.de/#plasma-probe) | Increase electron density to move the resonance dip. Raise the collision rate to broaden it in the idealised model. |

## Run locally

The front end uses HTML, CSS and native JavaScript modules. With Git and Python 3.7 or newer, you can serve it directly without installing packages or running a build.

```sh
git clone https://github.com/ckrickie/studioludwig.git
cd studioludwig
python3 -m http.server 8000 --bind 127.0.0.1 --directory public
```

Open [127.0.0.1:8000](http://127.0.0.1:8000/) in a modern browser. Press **Ctrl+C** in the terminal to stop the server.

This preview serves static files only. Cloudflare handles optional screen video, redirects and response headers in production.

## How the site fits together

| Area | Where to start |
| --- | --- |
| Content | [`public/index.html`](public/index.html) contains one `article.project` per face. With JavaScript disabled, the articles appear in sequence. |
| Navigation | [`main.js`](public/js/main.js) reads the articles in document order. [`cube.js`](public/js/cube.js) builds the face buttons, and [`unfold.js`](public/js/unfold.js) opens the chosen article and updates the URL fragment. Contact stays at the bottom of the page. |
| Scrolling | [`sides.js`](public/js/sides.js) keeps the screen wall, introductions and cube in sync as you scroll. |
| Charts | [`instruments.js`](public/js/instruments.js) connects the `data-instrument` elements to the canvas plots, controls and readouts. |
| Stemrack | [`public/stemrack.html`](public/stemrack.html) is the page at `/stemrack`. [`stemplayer.js`](public/js/stemplayer.js) builds the stem player there and in the Stemrack project; song, pictures and clip are in `public/assets/stemrack/`. |
| Browser stem splitter | [`public/stemrack/web.html`](public/stemrack/web.html) and [`vocal-remover.html`](public/stemrack/vocal-remover.html) with [`splitter.js`](public/js/splitter.js) split a song on the visitor’s own computer or phone, and can be installed as an app. [`tools/phones`](tools/phones) tries them in an iPhone simulator and an Android emulator. [`docs/stemrack-web.md`](docs/stemrack-web.md) says how it works, what others charge and what has to be settled before it may cost money. |
| Visual design | [`tokens.css`](public/css/tokens.css) defines colours and type. [`base.css`](public/css/base.css) handles page layout, [`cube.css`](public/css/cube.css) the cube and folding panel, and [`backdrop.css`](public/css/backdrop.css) the night sky and water. |
| Hosting | [`src/worker.js`](src/worker.js) handles incoming requests and serves assets from `public/`. **Pushes to `main` trigger production deployment.** |

### Edit a project

Keep the article’s `id` stable so existing links keep working. All six faces are in use. Update the matching article and check its introduction in both the cube and the scrolling view.

- `data-title` supplies the face label. `data-icon` selects a constellation from [`icons.js`](public/js/icons.js).
- `data-intro` supplies the second line on the screen wall, with `data-tag` as a fallback. `data-cta` labels the button.
- Keep the article heading and [plain-text overview](public/llms.txt) consistent with the new copy.

## Check a change

1. Open the home page at desktop and phone widths. Click or tap a visible project face. Check that the matching article opens and the address ends with its ID, such as `#backtest-lab`.
2. Choose **Test it on unseen data**. The second Sharpe readout should replace the question mark with a number. A new random market can give a different result.
3. Switch to **Racing model** and change **Bets per season**. Open **Plasma probe** and use the arrow keys on **Electron density**. Check that the readouts update and fit the screen.
4. Reload with `#plasma-probe` in the address, then use **Fold back**. Repeat with reduced motion enabled. Disable JavaScript and reload to check the reading order.

For a syntax check with a current Node.js release and a POSIX shell, run this from the repository root.

```sh
for file in public/js/*.js; do
  node --input-type=module --check < "$file" || exit 1
done
```

### Troubleshooting

| Symptom | What to check |
| --- | --- |
| Missing styles or an inactive cube | Serve `public/` as the HTTP root. Opening the HTML file directly can block module imports. |
| A 404 for `/api/screen-video` | The static server has no video endpoint. The project articles and charts still work. |
| Different effects across devices | [`perf.js`](public/js/perf.js) adapts to the device. Compare `/?perf=full`, `/?perf=lite` and `/?perf=min`. Use `/?perf=auto` to clear the session override. |

## Admin panel

The panel shows how many people visit the site and what they do there, and has an optional video editor for the screen wall. Both require the hosted service and are outside the static preview.

Visits are counted by the Worker ([`stats.js`](src/stats.js)): sums per day, no cookies, no third party, nothing kept about a person. Pages report events such as a split song with one word ([`count.js`](public/js/count.js)).

## Credits

The demo song on the Stemrack pages is [“Alive (Doing It Right)” by Mise Darling](https://freemusicarchive.org/music/Mise/Alive_Doing_It_Right/MISE_-_Alive_Doing_It_Right_-_Single_-_01_Alive_Doing_It_Right/), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), cut and split into its tracks.

The site self-hosts Archivo, Unbounded and Unbounded Line under the SIL Open Font License. The video editor bundles Vanilagy’s `mp4-muxer` and `webm-muxer` under the MIT License. Their licence files are distributed alongside the libraries.
