/**
 * ads.js: the ad space on /stemrack/web. One ad at random from this list, as plain text and a link.
 *
 * Everything comes from this site: no ad network, no cookies, nothing that needs consent. To sell the space or to use a partner
 * link, add an entry with by: 'Advertisement' and the partner's link; German law wants paid links to be marked. An ad network
 * such as AdSense needs more than an entry: docs/stemrack-web.md.
 */
const ADS = [
  { by: 'From the maker of this page', title: 'Stemrack for Windows, Mac and Linux', text: 'YouTube links, key and BPM for every part, MIDI for FL Studio, and karaoke timed to the word. Free.', link: '/stemrack', button: 'Take a look' },
];
let chosen = null;

/** Shows the ad in this element, or nothing: next to the six-track model nobody may earn money. */
export function showAd(where, on) {
  where.hidden = !on || !ADS.length;
  if (where.hidden || chosen) return;
  chosen = ADS[Math.floor(Math.random() * ADS.length)];
  const add = (tag, text, more = {}) => { const e = Object.assign(document.createElement(tag), { textContent: text }, more); where.append(e); return e; };
  add('small', chosen.by); add('b', chosen.title); add('p', chosen.text);
  add('a', chosen.button, { href: chosen.link, className: 'btn', ...(chosen.link.startsWith('/') ? {} : { target: '_blank', rel: 'sponsored noopener' }) });
}
