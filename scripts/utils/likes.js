import { textElement } from './dom.js';

// One local vote per work. Keep the catalogue immutable and keep detached
// cards in sync when a work is viewed through the reference board.
const liked = new WeakSet();
const controls = new Map();
let portfolio;
let onVote;

export function likeCount(media) {
  return media.likes + Number(liked.has(media));
}

export function setPortfolio(items, handleVote) {
  onVote = handleVote;
  portfolio = items;
  updateTotal();
}

function updateTotal() {
  const total = portfolio.reduce((sum, item) => sum + likeCount(item), 0);
  document.getElementById('hero-total-likes').textContent = total + ' mentions J’aime';
  document.getElementById('total-likes').textContent = total + ' ♥';
}

function sync(button, media) {
  const count = likeCount(media);
  button.querySelector('.like-count').textContent = String(count);
  button.setAttribute('aria-pressed', String(liked.has(media)));
  button.setAttribute('aria-label', 'Aimer ' + media.title + ', ' + count + ' mentions');
}

export function bindLike(button, media) {
  if (!controls.has(button)) {
    button.type = 'button';
    button.classList.add('like-button');
    const icon = textElement('span', 'like-icon', '♥');
    icon.setAttribute('aria-hidden', 'true');
    button.append(icon, textElement('span', 'like-count', ''));
    button.addEventListener('click', () => {
      const current = controls.get(button);
      if (!liked.delete(current)) liked.add(current);
      for (const [control, work] of controls) {
        if (work === current) sync(control, work);
      }
      updateTotal();
      onVote(current, button);
    });
  }
  controls.set(button, media);
  sync(button, media);
  return button;
}
