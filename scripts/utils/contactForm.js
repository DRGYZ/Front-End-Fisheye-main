import { projectBrief } from './projectBrief.js';
import { closeOnBackdrop } from './dialog.js';

const dialog = document.getElementById('contact-modal');
const title = document.getElementById('contact-title');
const form = document.getElementById('contact-form');
const review = document.getElementById('contact-review');
const preview = document.getElementById('contact-preview');
let selectedWorks = [];
let opener;
let currentRecipient = '';

export function openContactModal(name, trigger, works = []) {
  const references = document.getElementById('contact-references');
  references.hidden = !works.length;
  references.textContent = works.length ? 'Références du projet · ' + works.map(item => item.title).join(' · ') : '';
  opener = trigger;
  currentRecipient = name;
  title.textContent = 'Contacter ' + name;
  selectedWorks = works;
  dialog.showModal();
  dialog.scrollTop = 0;
}

document.getElementById('contact-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => {
  form.reset();
  for (const control of form.querySelectorAll('input, textarea')) control.setCustomValidity('');
  preview.textContent = '';
  selectedWorks = [];
  review.hidden = true;
  form.hidden = false;
  opener?.focus();
});
// A missed tap must not erase a draft. Explicit close and Escape still clear it.
closeOnBackdrop(dialog, () => !Array.from(form.elements).some(field => field.value));

for (const control of form.querySelectorAll('input, textarea')) {
  control.addEventListener('input', () => control.setCustomValidity(''));
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  for (const control of form.querySelectorAll('input, textarea')) {
    if (!control.value.trim()) {
      control.setCustomValidity('Remplissez ce champ sans utiliser uniquement des espaces.');
      control.reportValidity();
      return;
    }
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
