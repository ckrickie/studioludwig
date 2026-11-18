/**
 * main.js: wires the homepage together. Each gimmick is one line here,
 * so it can be switched off by deleting that line.
 *
 *   cube.js         the 3D cube (hero / corner / stage, drag, click a side); logos in icons.js
 *   contact.js      sends the contact form without leaving the page
 *   backdrop.js     darkens the night scene as you scroll
 *   unfold.js       a clicked side folds open into the full project below
 *   loader.js       loading screen with the spinning cube
 *   instruments.js  the interactive charts inside the projects
 *   side index      the list of sides next to the stage (below)
 *   reveal.js       text comes in as you scroll down
 */
import { createCube } from './cube.js';
import { createUnfold } from './unfold.js';
import { runLoader } from './loader.js';
import { startInstruments } from './instruments.js';
import { initContactForm } from './contact.js';
import { initBackdrop } from './backdrop.js';
import { initReveal } from './reveal.js';

document.documentElement.classList.add('js');

const slot = document.querySelector('.stage-slot');
const panel = document.getElementById('unfold');
const articles = [...panel.querySelectorAll('.project')];

// The cube's sides are generated from the articles: one side per <article>.
const faces = articles.map(a => ({ title: a.dataset.title, icon: a.dataset.icon }));

let unfold;
const cube = createCube({ faces, slot, heroSlot: document.querySelector('.hero-slot'), onOpen: i => unfold.open(i) });
unfold = createUnfold({ panel, articles, cube, stage: slot });

// Side index next to the stage: pointing at an entry turns the cube to it, clicking opens it.
// The entry for the side facing you is highlighted while you turn the cube.
const index = document.querySelector('.side-index');
if (index) {
  index.innerHTML = articles.map((a, i) =>
    `<button type="button" data-i="${i}"><b>${a.dataset.title}</b><span>${a.dataset.tag}</span></button>`).join('');
  const rows = [...index.children];
  rows.forEach((row, i) => {
    row.addEventListener('pointerenter', e => e.pointerType === 'mouse' && cube.goTo(i));
    row.addEventListener('focus', () => cube.goTo(i));
    row.addEventListener('click', () => unfold.open(i));
  });
  cube.el.addEventListener('frontchange', e => rows.forEach((r, i) => r.setAttribute('aria-current', String(i === e.detail))));
}

initContactForm(document.getElementById('contact-form'));
initReveal();
const backdrop = initBackdrop(document.querySelector('.backdrop'));

runLoader(cube).then(() => {
  backdrop && backdrop.settle();   // dim the scene over the first seconds
  startInstruments();
  const i = articles.findIndex(a => '#' + a.id === location.hash);
  if (i >= 0) unfold.open(i);
});

// Header links like #contact open the matching side.
addEventListener('hashchange', () => {
  const i = articles.findIndex(a => '#' + a.id === location.hash);
  if (i >= 0) unfold.open(i);
});
