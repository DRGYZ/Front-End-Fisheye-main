import { hasContent, mediaSources, selectionPrice, workPrice } from '../catalogue.js';
import { loadThumbnail, textElement } from './dom.js';
import { projectBrief } from './projectBrief.js';
import { closeOnBackdrop } from './dialog.js';

const dialog = document.getElementById('contact-modal');
const title = document.getElementById('contact-title');
const form = document.getElementById('contact-form');
const review = document.getElementById('contact-review');
const preview = document.getElementById('contact-preview');
const exportHint = document.getElementById('contact-export');
const controls = Array.from(form.querySelectorAll('[required]'));
const notes = document.getElementById('work-notes');
const fields = document.getElementById('work-fields');
const all = document.querySelector('#include-all input');

function setIncluded(box, checked) {
  box.checked = checked;
  const note = box.closest('div').querySelector('textarea');
  note.disabled = note.hidden = !checked;
}

all.addEventListener('change', () => {
  for (const box of fields.querySelectorAll('input')) setIncluded(box, all.checked);
  showReferences();
});

function noteField(work) {
  const row = document.createElement('div');
  const label = document.createElement('label');
  const include = document.createElement('input');
  include.type = 'checkbox';
  include.autocomplete = 'off';
  include.checked = true;
  include.dataset.work = work.id;
  include.setAttribute('aria-label', 'Joindre ' + work.title);
  const image = document.createElement('img');
  image.alt = '';
  loadThumbnail(image, mediaSources(work));
  const name = textElement('span', '', work.title);
  name.lang = 'en';
  name.append(textElement('small', '', workPrice(work)));
  const input = document.createElement('textarea');
  input.rows = 2;
  input.dir = 'auto';
  input.autocomplete = 'off';
  input.name = 'note-' + work.id;
  input.setAttribute('aria-label', 'Note sur ' + work.title);
  label.append(include, image, name);
  row.append(label, input);
  include.addEventListener('change', () => {
    setIncluded(include, include.checked);
    showReferences();
  });
  return row;
}
const prompts = {
  firstName: 'Indiquez votre prénom.',
  lastName: 'Indiquez votre nom.',
  email: 'Indiquez votre adresse e-mail.',
  message: 'Décrivez votre projet.',
};
const issues = document.getElementById('contact-issues');
let attempted = false;
let selectedWorks = [];
let opener;
let currentRecipient = '';

// The contact draft may use a subset without changing the public board.
function includedWorks() {
  const ids = new Set(Array.from(fields.querySelectorAll('input:checked'), box => Number(box.dataset.work)));
  return selectedWorks.filter(work => ids.has(work.id));
}

function showReferences() {
  const references = document.getElementById('contact-references');
  const works = includedWorks();
  const total = selectedWorks.length;
  all.parentElement.hidden = total < 2;
  all.checked = works.length === total;
  all.indeterminate = works.length > 0 && works.length < total;
  document.getElementById('included-count').textContent = '· ' + works.length + ' / ' + total;
  const price = document.getElementById('included-price');
  price.hidden = !works.length;
  price.textContent = works.length ? 'Prix des œuvres jointes · ' + selectionPrice(works) : '';
  references.hidden = !total;
  if (!works.length) references.textContent = 'Demande sans référence.';
  else if (total > 2) {
    // Keep a long board from pushing the first form field off screen.
    const label = works.length === 1 ? ' référence jointe' : ' références jointes';
    references.textContent = works.length + label + ' sur ' + total + '.';
  } else {
    references.textContent = 'Références jointes · ' + works.map(item => item.title).join(' · ');
  }
}

export function openContactModal(name, trigger, works = []) {
  // Clear a previous draft even if its close event has not fired yet.
  clearDraft();
  opener = trigger;
  currentRecipient = name;
  title.textContent = 'Contacter ' + name;
  selectedWorks = works;
  notes.hidden = !works.length;
  fields.replaceChildren(...works.map(noteField));
  showReferences();
  dialog.showModal();
  dialog.scrollTop = 0;
}

document.getElementById('contact-close').addEventListener('click', () => dialog.close());
function clearDraft() {
  form.reset();
  notes.open = false;
  fields.replaceChildren();
  attempted = false;
  validate();
  preview.textContent = '';
  exportHint.textContent = '';
  selectedWorks = [];
  showReferences();
  review.hidden = true;
  form.hidden = false;
}
dialog.addEventListener('close', () => {
  if (dialog.open) return;
  clearDraft();
  opener?.focus();
});
// A cached document can otherwise reopen with a completed private enquiry.
window.addEventListener('pagehide', () => {
  if (dialog.open) dialog.close();
  clearDraft();
});
// WebKit can restore control values after pageshow, even without a cached DOM.
window.addEventListener('pageshow', () => {
  setTimeout(() => {
    if (!dialog.open) clearDraft();
  }, 0);
});
// A missed tap must not erase a draft. Explicit close and Escape still clear it.
closeOnBackdrop(dialog, () => !Array.from(form.elements).some(field => field.type === 'checkbox' ? !field.checked : field.value));

// Keep native input types and their validity rules, with persistent French
// feedback after the first submit. Do not interrupt typing with popovers.
function validate() {
  let firstInvalid;
  let count = 0;
  for (const control of controls) {
    const hint = document.getElementById(control.id + '-error');
    let message = '';
    if (attempted && !hasContent(control.value)) message = prompts[control.name];
    else if (attempted && control.validity.typeMismatch) message = 'Vérifiez le format de l’adresse e-mail.';
    if (message) {
      firstInvalid ??= control;
      count++;
      control.setAttribute('aria-invalid', 'true');
    } else control.removeAttribute('aria-invalid');
    if (hint.textContent !== message) hint.textContent = message;
    hint.hidden = !message;
  }
  const summary = count ? count + (count === 1 ? ' champ à corriger.' : ' champs à corriger.') : '';
  if (issues.textContent !== summary) issues.textContent = summary;
  return firstInvalid;
}

form.noValidate = true;
form.addEventListener('input', () => {
  if (attempted) validate();
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  attempted = true;
  const invalid = validate();
  if (invalid) {
    // A visible input can still have its label or error outside the dialog.
    invalid.focus({ preventScroll: true });
    const field = invalid.closest('.contact-field');
    const target = field.offsetHeight <= dialog.clientHeight ? field : invalid;
    target.scrollIntoView({ block: 'center', behavior: 'instant' });
    return;
  }
  preview.textContent = projectBrief(currentRecipient, Object.fromEntries(new FormData(form)), includedWorks(), location.href);
  form.hidden = true;
  review.hidden = false;
  review.querySelector('h3').focus();
});

document.getElementById('edit-contact').addEventListener('click', () => {
  review.hidden = true;
  form.hidden = false;
  exportHint.textContent = '';
  preview.textContent = '';
  form.elements.message.focus();
});

// The draft includes private details. Selecting it leaves the decision
// to copy with the visitor, including when a browser blocks a download.
function selectBrief(message) {
  exportHint.textContent = message;
  preview.focus({ preventScroll: true });
  window.getSelection().selectAllChildren(preview);
  exportHint.scrollIntoView({ block: 'start' });
}

document.getElementById('select-contact').addEventListener('click', () => {
  selectBrief('Texte sélectionné. Utilisez la commande Copier de votre appareil.');
});

document.getElementById('save-contact').addEventListener('click', () => {
  exportHint.textContent = '';
  let url;
  try {
    url = URL.createObjectURL(new Blob([preview.textContent], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'projet-fisheye.txt';
    link.click();
  } catch {
    selectBrief('Téléchargement indisponible. Copiez le texte sélectionné.');
  } finally {
    if (url) setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
});
