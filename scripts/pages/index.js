import { setupWorkSearch } from '../utils/workSearch.js';
import { updateVisit } from '../utils/history.js';
import {
  CATEGORIES,
  photographerTags,
} from '../catalogue.js';
import { catalogueWithRetry } from '../utils/catalogueRetry.js';
import { photographerFactory } from '../factories/photographer.js';

const status = document.getElementById('directory-status');
const browser = document.getElementById('directory-browser');
const filtersBar = document.getElementById('directory-filters');
const roster = document.getElementById('photographer-roster');
const countLabel = document.getElementById('directory-count');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const params = new URLSearchParams(location.search);
let activeCategory = CATEGORIES.find(category => category.id === params.get('categorie'))?.id ?? 'all';
let entries = [];
const rateButton = document.getElementById('rate-order');
let byRate = params.get('tarif') === 'croissant';

function updateDirectory() {
  const url = new URL(location.href);
  url.hash = '';
  url.searchParams.delete('apercu');
  if (activeCategory === 'all') url.searchParams.delete('categorie');
  else url.searchParams.set('categorie', activeCategory);
  if (byRate) url.searchParams.set('tarif', 'croissant');
  else url.searchParams.delete('tarif');
  updateVisit(url);
  renderRoster(true);
}

rateButton.addEventListener('click', () => {
  byRate = !byRate;
  updateDirectory();
});

function renderFilterPills() {
  filtersBar.replaceChildren(
    ...CATEGORIES.map((category) => {
      const count =
        category.id === 'all'
          ? entries.length
          : entries.filter((entry) => entry.tags.includes(category.id)).length;

      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'filter-pill';
      button.dataset.category = category.id;
      button.setAttribute('aria-pressed', String(activeCategory === category.id));
      button.textContent = category.label + ' · ' + count;

      button.addEventListener('click', () => {
        if (activeCategory === category.id) return;
        activeCategory = category.id;
        for (const pill of filtersBar.children) {
          pill.setAttribute('aria-pressed', String(pill === button));
        }
        updateDirectory();
      });
      return button;
    }),
  );
}

function renderRoster(animate = false) {
  const visible =
    activeCategory === 'all'
      ? [...entries]
      : entries.filter((entry) => entry.tags.includes(activeCategory));

  if (byRate) visible.sort((a, b) => a.person.price - b.person.price);
  rateButton.setAttribute('aria-pressed', String(byRate));

  const works = visible.reduce((sum, entry) => sum + entry.mediaCount, 0);
  countLabel.textContent = String(visible.length).padStart(2, '0') +
    (visible.length === 1 ? ' photographe' : ' photographes') + '\n' + works + (works === 1 ? ' œuvre' : ' œuvres');

  const cards = visible.map(entry => entry.getCard(activeCategory));
  for (const card of cards) {
    for (const link of card.querySelectorAll('a')) {
      const url = new URL(link.href);
      if (activeCategory === 'all') url.searchParams.delete('categorie');
      else url.searchParams.set('categorie', activeCategory);
      if (byRate) url.searchParams.set('tarif', 'croissant');
      else url.searchParams.delete('tarif');
      link.href = url.href;
    }
  }
  roster.replaceChildren(...cards);

  if (animate && !reducedMotion.matches) {
    for (const [index, card] of cards.entries()) {
      card.animate(
        [
          { opacity: 0, transform: 'translateY(8px)' },
          { opacity: 1, transform: 'none' },
        ],
        {
          duration: 240,
          delay: Math.min(index * 35, 140),
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'backwards',
        },
      );
    }
  }
}

try {
  const { photographers, media } = await catalogueWithRetry(status);
  entries = photographers.map((person) => {
    const items = media.filter((item) => item.photographerId === person.id);
    const preview = location.hash === '#artiste-' + person.id ? params.get('apercu') : null;
    const tags = photographerTags(person.id);
    const initial = tags.includes(activeCategory) ? activeCategory : 'all';
    // Build only visible cards. Returning to a specialty keeps its chosen
    // frame, including after a price sort, without changing other views.
    const cards = new Map();
    return {
      person, tags, mediaCount: items.length,
      getCard(category) {
        if (!cards.has(category)) {
          const selected = initial === category ? preview : null;
          cards.set(category, photographerFactory(person, items, selected, category).getCardDOM());
        }
        return cards.get(category);
      },
    };
  });

  if (entries.length) {
    // A bookmark can outlive an artist's category. Reveal the requested
    // card without discarding the preview, rate order or fragment.
    const artist = entries.find(entry => '#artiste-' + entry.person.id === location.hash);
    if (artist && activeCategory !== 'all' && !artist.tags.includes(activeCategory)) {
      activeCategory = 'all';
      const url = new URL(location.href);
      url.searchParams.delete('categorie');
      updateVisit(url);
    }
    renderFilterPills();
    renderRoster(false);
    browser.hidden = false;
    if (artist) {
      // Firefox may reset focus when it resolves the fragment at page load.
      // Let the native jump finish and respect any intervening interaction.
      const card = artist.getCard(activeCategory);
      const focusArtist = () => {
        if (location.hash !== '#' + card.id || document.activeElement !== document.body) return;
        card.querySelector('.folio-name a')?.focus();
      };
      focusArtist();
      if (document.readyState !== 'complete') {
        window.addEventListener('load', () => requestAnimationFrame(focusArtist), { once: true });
      }
    }
    status.hidden = true;
    if (media.length) setupWorkSearch(photographers, media, () => ({ category: activeCategory, byRate }));
    else document.getElementById('open-search').hidden = true;
  } else {
    status.textContent = 'Aucun portfolio disponible.';
  }
} catch {
  status.textContent = 'Impossible de charger les portfolios. Actualisez la page pour réessayer.';
}
