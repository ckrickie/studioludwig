/**
 * main.js: wires the homepage together. Each gimmick is one line here,
 * so it can be switched off by deleting that line.
 *
 *   cube.js         the 3D cube (corner -> stage, drag, click a side)
 *   unfold.js       a clicked side folds open into the full project below
 *   loader.js       loading screen with the spinning cube
 *   instruments.js  the interactive charts inside the projects
 */
import { createCube } from './cube.js';
import { createUnfold } from './unfold.js';
import { runLoader } from './loader.js';
import { startInstruments } from './instruments.js';

document.documentElement.classList.add('js');

const slot = document.querySelector('.stage-slot');
const panel = document.getElementById('unfold');
const articles = [...panel.querySelectorAll('.project')];

// The cube's sides are generated from the articles: one side per <article>.
const faces = articles.map((a, i) => ({ num: String(i + 1).padStart(2, '0'), title: a.dataset.title, tag: a.dataset.tag }));

let unfold;
const cube = createCube({ faces, slot, onOpen: i => unfold.open(i) });
unfold = createUnfold({ panel, articles, cube, stage: slot });

runLoader(cube).then(() => {
  startInstruments();
  const i = articles.findIndex(a => '#' + a.id === location.hash);
  if (i >= 0) unfold.open(i);
});

// Header links like #contact open the matching side.
addEventListener('hashchange', () => {
  const i = articles.findIndex(a => '#' + a.id === location.hash);
  if (i >= 0) unfold.open(i);
});
