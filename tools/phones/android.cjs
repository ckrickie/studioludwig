// Presses the buttons of the splitter in the emulator's Chrome, as a person would: choose a song, play it, mute the singer.
const { chromium } = require('playwright-core');
(async () => {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9222'), context = browser.contexts()[0], page = context.pages()[0];
  await page.goto('http://localhost:9000/stemrack/vocal-remover');
  await page.waitForTimeout(2500);
  const app = await page.evaluate(() => (document.getElementById('app').hidden ? 'no offer to install it' : document.getElementById('app').innerText));
  console.log('app:', app);
  await page.evaluate(async () => {
    const f = new File([await (await fetch('/__phone/song.mp3')).arrayBuffer()], 'My song.mp3', { type: 'audio/mpeg' }), d = new DataTransfer();
    d.items.add(f);
    document.getElementById('pick').files = d.files;
    document.getElementById('pick').dispatchEvent(new Event('change'));
  });
  await page.waitForSelector('#result:not([hidden])', { timeout: 600000 });
  await page.click('.sp-play');
  await page.waitForTimeout(4000);
  const at = await page.textContent('.sp-time');
  await page.click('.sp-controls >> text=Without the singer');
  await page.waitForTimeout(1500);
  const later = await page.textContent('.sp-time'), wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  console.log('playing:', at, 'then', later, 'too wide:', wide);
  const s = t => { const [m, x] = t.split(' /')[0].split(':'); return 60 * m + Number(x); };
  await browser.close();
  if (!(s(at) >= 2 && s(later) > s(at)) || wide) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
