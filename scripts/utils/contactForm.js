import { mediaSources } from '../catalogue.js';
import { textElement } from './dom.js';
import { projectBrief } from './projectBrief.js';
import { closeOnBackdrop } from './dialog.js';

const dialog = document.getElementById('contact-modal');
const title = document.getElementById('contact-title');
const form = document.getElementById('contact-form');
const review = document.getElementById('contact-review');
const preview = document.getElementById('contact-preview');
const controls = Array.from(form.querySelectorAll('[required]'));
const notes = document.getElementById('work-notes');
const fields = notes.querySelector('div');

function noteField(work) {
  const label = document.createElement('label');
  const image = document.createElement('img');
  image.alt = '';
  image.src = mediaSources(work).thumbnail;
  image.loading = 'lazy';
  const name = textElement('span', '', work.title);
  name.lang = 'en';
  const input = document.createElement('textarea');
  input.rows = 2;
  input.autocomplete = 'off';
  input.name = 'note-' + work.id;
  label.append(image, name, input);
  return label;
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

export function openContactModal(name, trigger, works = []) {
  // Clear a previous draft even if its close event has not fired yet.
  clearDraft();
  const references = document.getElementById('contact-references');
  references.hidden = !works.length;
  references.textContent = works.length ? 'Références du projet · ' + works.map(item => item.title).join(' · ') : '';
  opener = trigger;
  currentRecipient = name;
  title.textContent = 'Contacter ' + name;
  selectedWorks = works;
  notes.hidden = !works.length;
  fields.replaceChildren(...works.map(noteField));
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
  selectedWorks = [];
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
closeOnBackdrop(dialog, () => !Array.from(form.elements).some(field => field.value));

// Keep native input types and their validity rules, with persistent French
// feedback after the first submit. Do not interrupt typing with popovers.
function validate() {
  let firstInvalid;
  let count = 0;
  for (const control of controls) {
    const hint = document.getElementById(control.id + '-error');
    let message = '';
    if (attempted && !control.value.trim()) message = prompts[control.name];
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
    invalid.focus();
    return;
  }
  preview.textContent = projectBrief(currentRecipient, Object.fromEntries(new FormData(form)), selectedWorks, location.href);
  form.hidden = true;
  review.hidden = false;
  review.querySelector('h3').focus();
});

document.getElementById('edit-contact').addEventListener('click', () => {
  review.hidden = true;
  form.hidden = false;
  form.elements.message.focus();
});

document.getElementById('save-contact').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([preview.textContent], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'projet-fisheye.txt';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
