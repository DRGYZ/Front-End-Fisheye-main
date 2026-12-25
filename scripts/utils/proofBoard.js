import { updateVisit } from './history.js';
import { mediaSources, selectionPrice, workDetails } from '../catalogue.js';
import { setupShareLink, previewFallback, textElement } from './dom.js';
import { restoreReferences, selectionLink } from './projectBrief.js';
import { openLightbox } from './lightbox.js';
import { setupDiptych } from './diptych.js';
import { openContactModal } from './contactForm.js';

const mediaFilters = document.getElementById('media-filters');
const gallery = document.getElementById('media-gallery');
let references = new Set();

// Keep one undo snapshot in memory. Selecting a removed work again in
// the viewer also restores its place in the printed contact sheet.
const undo = document.getElementById('proof-undo');
let removal;
function clearRemoval() {
  removal = undefined;
  undo.hidden = true;
  undo.textContent = '';
}

function toggleReference(item) {
  if (references.has(item)) {
    removal = { item, previous: new Set(references) };
    references.delete(item);
    undo.textContent = 'Annuler le retrait de «\u00a0' + item.title + '\u00a0»';
    undo.hidden = false;
  } else {
    if (removal?.item === item) references = removal.previous;
    else references.add(item);
    clearRemoval();
  }
  saveBoard();
  return references.has(item);
}

undo.addEventListener('click', () => {
  if (!removal) return;
  const { item, previous } = removal;
  references = previous;
  clearRemoval();
  saveBoard();
  if (item) document.querySelector('#proof-strip [data-id="' + item.id + '"]').focus();
  else focusBoard();
});

document.getElementById('proof-clear').addEventListener('click', () => {
  removal = { previous: references };
  undo.textContent = 'Restaurer la planche · ' + references.size + ' références';
  undo.hidden = false;
  references = new Set();
  saveBoard();
  undo.focus();
});

const panel = document.querySelector('.proofs');
const returnToWork = document.getElementById('proof-return');
let origin;
returnToWork.addEventListener('click', () => {
  if (!origin?.isConnected) return;
  returnToWork.hidden = true;
  origin.focus({ preventScroll: true });
  origin.scrollIntoView({ block: 'center', behavior: 'instant' });
  origin = null;
});

const boardLink = document.getElementById('proof-link');
const setBoardLink = setupShareLink(boardLink);

document.getElementById('proof-print').addEventListener('click', () => window.print());
const review = document.getElementById('proof-review');
const pair = document.getElementById('proof-pair');
setupDiptych(pair, () => [...references]);
// Keep this viewing order stable so a removed work can be restored before closing.
review.addEventListener('click', () => showWork(0, review, [...references]));

export function showWork(index, trigger, items) {
  openLightbox(index, items, {
    isSelected: item => references.has(item),
    toggle: toggleReference,
    returnFocus: () => trigger === review && !references.size
      ? mediaFilters.querySelector('[aria-pressed="true"]')
      : trigger,
  });
}

export function contactArtist(person, trigger) {
  openContactModal(person.name, trigger, [...references]);
}

const order = document.getElementById('proof-order');
const orderStatus = order.querySelector('[role="status"]');

// Holding Enter must not undo the move when focus changes at either end.
order.addEventListener('keydown', event => {
  if (event.repeat && event.key === 'Enter' && event.target.closest('.order-actions')) event.preventDefault();
});

function reorder(index, shift) {
  clearRemoval();
  const items = [...references];
  const [moved] = items.splice(index, 1);
  const position = index + shift;
  items.splice(position, 0, moved);
  references = new Set(items);

  // Move the existing thumbnail so its loaded preview survives the edit.
  const strip = document.getElementById('proof-strip');
  const sibling = strip.children[position];
  sibling[shift < 0 ? 'before' : 'after'](strip.children[index]);
  saveBoard();
  orderStatus.textContent = moved.title + ' · position ' + (position + 1) + ' sur ' + items.length;
  const row = order.querySelector('ol').children[position];
  const target = row.querySelector(shift < 0 ? '.move-up' : '.move-down');
  (target.disabled ? row.querySelector('.move-up:enabled, .move-down:enabled') : target).focus();
}

function syncOrder() {
  pair.hidden = references.size < 2;
  order.hidden = references.size < 2;
  if (order.hidden) order.open = false;
  orderStatus.textContent = '';
  const rows = Array.from(references, (item, index) => {
    const row = document.createElement('li');
    const title = textElement('span', '', item.title);
    title.lang = 'en';
    const line = document.createElement('div');
    const thumbnail = document.createElement('img');
    thumbnail.alt = '';
    thumbnail.loading = 'lazy';
    const sources = mediaSources(item);
    previewFallback(thumbnail, sources.thumbnail, () => thumbnail.remove());
    thumbnail.src = sources.preview;
    line.append(thumbnail, title);
    row.append(line);
    const actions = document.createElement('div');
    actions.className = 'order-actions';
    line.append(actions);
    function move(shift, label, name, className) {
      const button = textElement('button', 'filter-pill ' + className, label);
      button.type = 'button';
      button.setAttribute('aria-label', name + ' ' + item.title);
      button.disabled = index + shift < 0 || index + shift >= references.size;
      button.addEventListener('click', () => reorder(index, shift));
      actions.append(button);
    }
    if (index >= 2) move(-index, 'En tête', 'En tête de planche ·', 'move-first');
    move(-1, '↑', 'Monter', 'move-up');
    move(1, '↓', 'Descendre', 'move-down');
    return row;
  });
  order.querySelector('ol').replaceChildren(...rows);
}

function saveBoard() {
  // Persist only IDs in this visit. An explicit empty list must override
  // a shared selection after the visitor removes its last reference.
  const referenceIds = Array.from(references, item => item.id);
  updateVisit(location.href, { ...history.state, referenceIds });
  syncProofs();
}

function syncProofs() {
  syncOrder();
  panel.hidden = !references.size;
  setBoardLink(selectionLink([...references], location.href));
  if (!references.size) boardLink.closest('details').open = false;
  document.getElementById('proof-count').textContent =
    references.size + (references.size === 1 ? ' référence' : ' références') + ' · ' + selectionPrice(references);
  const strip = document.getElementById('proof-strip');
  // The set keeps insertion order. Retain the other thumbnails on removal.
  document.getElementById('proof-notice').hidden = true;
  review.setAttribute('aria-describedby', 'proof-count proof-artist');
  const toAdd = new Set(Array.from(references, item => String(item.id)));
  for (const button of strip.querySelectorAll('button')) {
    if (!toAdd.delete(button.dataset.id)) button.remove();
  }
  for (const [index, item] of [...references].entries()) {
    if (!toAdd.has(String(item.id))) continue;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.dataset.id = item.id;
    remove.setAttribute('aria-label', 'Retirer ' + item.title);
    const thumbnail = document.createElement('img');
    const sources = mediaSources(item);
    previewFallback(thumbnail, sources.thumbnail, () => thumbnail.remove());
    thumbnail.src = sources.preview;
    thumbnail.alt = '';
    const title = textElement('strong', '', item.title);
    title.lang = 'en';
    const meta = textElement('small', '', (item.video ? 'Vidéo' : 'Photo') + ' · ' + workDetails(item));
    remove.append(thumbnail, textElement('span', '', '×'), title, meta);
    remove.addEventListener('click', () => {
      const next = remove.nextElementSibling || remove.previousElementSibling;
      toggleReference(item);
      (next || undo).focus();
    });
    strip.insertBefore(remove, strip.children[index] ?? null);
  }

  syncProofButtons();
}

export function syncProofButtons() {
  if (!references.size || !origin?.isConnected) {
    origin = null;
    returnToWork.hidden = true;
  }
  const selectedIds = new Set(Array.from(references, item => String(item.id)));
  for (const button of gallery.querySelectorAll('.proof-toggle')) {
    const selected = selectedIds.has(button.dataset.id);
    if (button.getAttribute('aria-pressed') === String(selected)) continue;
    button.setAttribute('aria-pressed', String(selected));
    button.textContent = selected ? '✓ Dans mon projet' : '+ Ajouter au projet';
  }
}

export function restoreBoard(value, items, focusReview) {
  references = new Set(restoreReferences(value, items));
  if (!references.size) return false;
  syncProofs();
  if (references.size !== value.split(',').length) {
    const notice = document.getElementById('proof-notice');
    notice.textContent = 'Sélection partielle. Les doublons et les œuvres absentes de ce portfolio ont été écartés.';
    notice.hidden = false;
    review.setAttribute('aria-describedby', 'proof-count proof-artist ' + notice.id);
  }
  if (focusReview) focusBoard();
  return true;
}

function focusBoard() {
  review.focus({ preventScroll: true });
  panel.scrollIntoView({ block: 'start', behavior: 'instant' });
  if (review.getBoundingClientRect().bottom > window.innerHeight) {
    review.scrollIntoView({ block: 'center', behavior: 'instant' });
  }
}

export function createProofActions(media, titleId) {
  const choose = document.createElement('button');
  choose.type = 'button';
  choose.className = 'proof-toggle';
  choose.dataset.id = media.id;
  choose.id = 'project-' + media.id;
  choose.setAttribute('aria-labelledby', choose.id + ' ' + titleId);
  choose.addEventListener('click', () => {
    // The reference board expands above the gallery, sometimes by a full
    // phone screen. Leave the active work under the visitor's finger.
    const top = choose.getBoundingClientRect().top;
    toggleReference(media);
    const shift = choose.getBoundingClientRect().top - top;
    if (shift) window.scrollBy({ top: shift, behavior: 'instant' });
  });
  const jump = textElement('button', 'proof-jump', 'Ma planche ↑');
  jump.type = 'button';
  jump.setAttribute('aria-describedby', 'proof-count');
  jump.addEventListener('click', () => {
    origin = choose;
    returnToWork.textContent = 'Retour à « ' + media.title + ' » ↓';
    returnToWork.hidden = false;
    focusBoard();
  });
  const actions = document.createElement('div');
  actions.className = 'proof-actions';
  actions.append(choose, jump);
  return actions;
}
