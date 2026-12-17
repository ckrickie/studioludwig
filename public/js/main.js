/**
 * main.js: wires the homepage together. Each gimmick is one line here,
 * so it can be switched off by deleting that line.
 *
 *   cube.js         the 3D cube (hero / corner / stage, drag, click a side); logos in icons.js
 *   cue.js          a first-visit hint for the cube
 *   contact.js      sends the contact form without leaving the page
 *   backdrop.js     darkens the night scene as you scroll
 *   unfold.js       a clicked side folds open into the full project below
 *   loader.js       loading screen with the spinning cube
 *   instruments.js  the interactive charts inside the projects
 *   sides.js        the side introduction: pinned purple screen, one side per scroll step
 *   reveal.js       text comes in as you scroll down
 *   wipe.js         some text is uncovered by a sliding block, line by line
 *   glow.js         the background lights up a little under the mouse
 *   perf.js         measures the device during loading; fewer effects where it lags or the connection is slow
 *   home.js         the fox pinned top left once you scroll: back to the start from anywhere
 */
import { createCube } from './cube.js';
import { initCubeCue } from './cue.js';
import { createUnfold } from './unfold.js';
import { runLoader } from './loader.js';
import { startInstruments } from './instruments.js';
import { initContactForm } from './contact.js';
import { initBackdrop } from './backdrop.js';
import { initReveal } from './reveal.js';
import { initSides } from './sides.js';
import { scrollToEl, isJumping } from './fx.js';
import { startWatchdog } from './perf.js';
import { initHome } from './home.js';
import { initWipe } from './wipe.js';
import { initPointerGlow } from './glow.js';

document.documentElement.classList.add('js');

const slot = document.querySelector('.stage-slot');
const panel = document.getElementById('unfold');
const articles = [...document.querySelectorAll('.project')];   // unfolding ones, then contact at the bottom

// The cube's sides are generated from the articles: one side per <article>.
const faces = articles.map(a => ({ title: a.dataset.title, icon: a.dataset.icon }));

let unfold;
const cube = createCube({ faces, slot, heroSlot: document.querySelector('.hero-slot'), onOpen: i => unfold.open(i) });
unfold = createUnfold({ panel, articles, cube, stage: slot });
initHome(unfold);           // the fox top left, back to the start once you have scrolled

const sides = initSides({ section: document.getElementById('projects'), articles, cube, open: i => unfold.open(i) });

initContactForm(document.getElementById('contact-form'));
initReveal();
const backdrop = initBackdrop(document.querySelector('.backdrop'));

const booting = document.documentElement.classList.contains('booting');
initCubeCue(cube);         // a brief note after the cube lands, first arrival only
const loaded = runLoader(cube, booting && sides ? sides.tasks : []);
initWipe(loaded);          // text uncovered by a sliding block, once the loading screen is gone
initPointerGlow();          // the background lights up a little under the mouse
loaded.then(() => {
  if (sides && !booting) sides.bakeWhenIdle();   // no loading screen this visit: bake when the browser is idle
  backdrop && backdrop.settle();   // dim the scene over the first seconds
  startInstruments();
  startWatchdog(isJumping);   // keeps lagging? switch effects off step by step (js/perf.js)
  const i = articles.findIndex(a => '#' + a.id === location.hash);
  if (i >= 0) unfold.open(i);
});

// Header links like #contact open the matching side.
addEventListener('hashchange', () => {
  const i = articles.findIndex(a => '#' + a.id === location.hash);
  if (i >= 0) unfold.open(i);
});

// In-page links (menu, "See the projects") jump instead of gliding across the whole page,
// so the scroll effects on the way (screens, flash, glitch) stay quiet. See fx.js.
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]');
  if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
  const id = a.getAttribute('href').slice(1), target = id && document.getElementById(id);
  if (!target) return;
  e.preventDefault();
  history.pushState(null, '', '#' + id);
  const i = articles.findIndex(x => x.id === id);
  i >= 0 ? unfold.open(i) : scrollToEl(target);
});
