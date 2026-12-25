import { mediaSources, workDetails } from '../catalogue.js';
import { setupShareLink, previewFallback } from './dom.js';
import { diptychLink } from './projectBrief.js';
import { updateVisit } from './history.js';
import { closeOnBackdrop } from './dialog.js';

// Use the same uncropped previews as the printed board, including stills
// for films. Trying a different pairing never edits the board or the URL.
function display(figure, work) {
  const frame = figure.querySelector('.diptych-frame');
  const img = document.createElement('img');
  const { preview, thumbnail } = mediaSources(work);
  img.alt = work.description;
  previewFallback(img, thumbnail, () => img.replaceWith(work.description));
  img.src = preview;
  frame.replaceChildren(img);
  const type = work.video ? 'Vidéo · image fixe' : 'Photo';
  const title = document.createElement('span');
  title.className = 'sr-only';
  title.lang = 'en';
  title.textContent = work.title + ' · ';
  figure.querySelector('figcaption').replaceChildren(title, type + ' · ' + workDetails(work));
}

export function setupDiptych(trigger, selection) {
  const dialog = document.getElementById('diptych');
  dialog.querySelector('#diptych-print').addEventListener('click', () => window.print());
  const figures = [...dialog.querySelectorAll('figure')];
  const choices = figures.map(figure => figure.querySelector('select'));
  let items = [];
  let positions = [];
  const field = dialog.querySelector('#diptych-link');
  const setPairLink = setupShareLink(field);
  function sharePair() {
    setPairLink(diptychLink(positions.map(index => items[index]), location.href));
  }

  function choose(side, next) {
    const other = 1 - side;
    // Selecting the opposite image swaps the two, including with just two works.
    if (positions[other] === next) {
      positions[other] = positions[side];
      choices[other].selectedIndex = positions[other];
      display(figures[other], items[positions[other]]);
    }
    positions[side] = next;
    display(figures[side], items[next]);
    sharePair();
  }

  choices.forEach((select, side) => {
    select.addEventListener('change', () => choose(side, select.selectedIndex));
  });

  trigger.addEventListener('click', () => {
    items = selection();
    dialog.querySelector('.diptych-credit').textContent = document.querySelector('.profile-title').textContent;
    positions = [0, 1];
    choices.forEach((select, side) => {
      select.replaceChildren(...items.map((item, index) =>
        new Option((index + 1) + ' / ' + item.title, String(item.id))));
      select.selectedIndex = side;
      display(figures[side], items[side]);
    });
    sharePair();
    trigger.focus({ preventScroll: true });
    dialog.showModal();
    dialog.scrollTop = 0;
  });
  closeOnBackdrop(dialog);
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    items = [];
    field.closest('details').open = false;
    setPairLink('');
    const url = new URL(location.href);
    if (url.searchParams.get('vue') === 'diptyque') {
      url.searchParams.delete('vue');
      updateVisit(url);
    }
    for (const figure of figures) figure.querySelector('.diptych-frame').replaceChildren();
  });
}
