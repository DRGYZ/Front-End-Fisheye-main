import { likeCount, bindLike, setPortfolio } from '../utils/likes.js';
import { updateVisit } from '../utils/history.js';
import {
  CATEGORIES,
  dailyRate,
  photographerSpecialty,
  portraitSources,
  portfolioPath,
  photographerTags,
  workDetails,
} from '../catalogue.js';
import { catalogueWithRetry } from '../utils/catalogueRetry.js';
import { mediaFactory } from '../factories/media.js';
import { portraitFallback, textElement } from '../utils/dom.js';
import {
  createProofActions, contactArtist, restoreBoard, showWork, syncProofButtons,
} from '../utils/proofBoard.js';

const switcher = document.getElementById('artist-switcher');
const profile = document.getElementById('photographer-info');
const status = document.getElementById('profile-status');
const portfolio = document.getElementById('portfolio');
const gallery = document.getElementById('media-gallery');
const mediaFilters = document.getElementById('media-filters');
const densityToggle = document.getElementById('density-toggle');
const summaryRate = document.getElementById('summary-rate');
const headerMeta = document.getElementById('header-meta');
const sort = document.getElementById('sort-select');
const collator = new Intl.Collator('fr', { sensitivity: 'base' });
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const sortBy = {
  popularity: (a, b) => likeCount(b) - likeCount(a),
  date: (a, b) => b.date.localeCompare(a.date),
  title: (a, b) => collator.compare(a.title, b.title),
  price: (a, b) => a.price - b.price,
};

function renderArtistSwitcher(photographers, activeId, category, byRate) {
  switcher.replaceChildren(
    ...photographers.map((artist) => {
      const link = document.createElement('a');
      link.className = 'artist-chip';
      link.href = portfolioPath(artist.id, { category: category?.id, byRate });
      if (artist.id === activeId) {
        link.setAttribute('aria-current', 'page');
      }

      const avatar = document.createElement('img');
      portraitFallback(avatar, artist.name);
      avatar.src = portraitSources(artist).thumbnail;
      avatar.alt = '';
      avatar.width = 24;
      avatar.height = 24;
      avatar.decoding = 'async';

      const label = document.createElement('span');
      label.textContent = artist.name;
      link.append(avatar, label);
      return link;
    }),
  );
  switcher.addEventListener('focusin', ({ target }) => {
    if (switcher.scrollWidth > switcher.clientWidth) {
      target.scrollIntoView({ block: 'nearest', inline: 'center' });
    }
  });
  switcher.hidden = false;
  document.fonts.ready.then(() => {
    const active = switcher.querySelector('[aria-current="page"]');
    if (!active || switcher.scrollWidth <= switcher.clientWidth) return;
    switcher.scrollLeft += active.getBoundingClientRect().left - switcher.getBoundingClientRect().left -
      (switcher.clientWidth - active.offsetWidth) / 2;
  });
}

function renderProfile(person, items) {
  const specialty = photographerSpecialty(person.id);
  const copy = document.createElement('div');
  copy.className = 'profile-copy';

  const loc = textElement(
    'p',
    'profile-location',
    person.city + ', ' + person.country + ' · ' + specialty,
  );
  const name = textElement('h1', 'profile-title', person.name);
  const tagline = textElement('p', 'profile-tagline', person.tagline);

  const actions = document.createElement('div');
  actions.className = 'profile-actions';

  const contact = textElement('button', 'primary-button', 'Confier un projet');
  contact.type = 'button';
  contact.setAttribute('aria-haspopup', 'dialog');
  contact.addEventListener('click', () => contactArtist(person, contact));
  document.getElementById('proof-artist').textContent = person.name;
  const prepare = document.getElementById('proof-contact');
  prepare.addEventListener('click', () => contactArtist(person, prepare));

  const metrics = document.createElement('div');
  metrics.className = 'profile-metrics';
  const countSpan = textElement(
    'span',
    '',
    items.length + (items.length === 1 ? ' œuvre' : ' œuvres'),
  );
  const sep1 = textElement('span', '', '·');
  const heroLikes = document.createElement('span');
  heroLikes.id = 'hero-total-likes';
  const sep2 = textElement('span', 'rate-separator', '·');
  const rateSpan = textElement('span', 'profile-rate', dailyRate(person.price));
  metrics.append(countSpan, sep1, heroLikes, sep2, rateSpan);

  actions.append(contact, metrics);
  copy.append(loc, name, tagline, actions);

  const frame = document.createElement('div');
  frame.className = 'profile-portrait';
  const portraitSrc = portraitSources(person);
  const portrait = document.createElement('img');
  portrait.src = portraitSrc.preview;
  portraitFallback(portrait, person.name, portraitSrc.thumbnail);
  portrait.alt = 'Portrait de ' + person.name;
  portrait.decoding = 'async';
  frame.append(portrait);

  profile.append(copy, frame);
  profile.hidden = false;

  if (headerMeta) {
    headerMeta.textContent = person.name + ' · ' + dailyRate(person.price);
  }
  if (summaryRate) {
    summaryRate.textContent = dailyRate(person.price);
  }

  document.title = person.name + ' | FishEye';
  document.querySelector('meta[name="description"]').content =
    'Portfolio de ' + person.name + ' sur FishEye.';
}

const cardCache = new WeakMap();
let currentGallery = [];

function renderGallery(visibleItems, animateFlip = false) {
  currentGallery = visibleItems;
  const prevBoxes = new Map();
  if (animateFlip && !reducedMotion.matches) {
    for (const card of gallery.querySelectorAll('.media-card')) {
      prevBoxes.set(card.dataset.mediaId, card.getBoundingClientRect());
    }
  }

  const cards = visibleItems.map((media, index) => {
    const cached = cardCache.get(media);
    if (cached) return cached;
    const card = document.createElement('article');
    card.className = 'media-card';
    card.dataset.mediaId = String(media.id);

    const preview = mediaFactory(media, index === 0).getCardDOM();
    preview.addEventListener('click', () => showWork(currentGallery.indexOf(media), preview, currentGallery));

    const caption = document.createElement('div');
    caption.className = 'media-caption';

    const titleBtn = document.createElement('button');
    titleBtn.type = 'button';
    titleBtn.className = 'media-title-btn';
    titleBtn.addEventListener('click', () => showWork(currentGallery.indexOf(media), titleBtn, currentGallery));

    const title = textElement('span', 'media-title', media.title);
    title.lang = 'en';
    const sub = textElement('span', 'media-sub', workDetails(media));
    titleBtn.append(title, sub);

    caption.append(titleBtn, bindLike(document.createElement('button'), media));
    title.id = 'work-title-' + media.id;
    const choose = createProofActions(media, title.id);
    card.append(preview, caption, choose);
    if (media.video && media.scene) {
      const scene = document.createElement('details');
      scene.className = 'film-description';
      const summary = textElement('summary', '', 'Déroulé de la vidéo');
      summary.setAttribute('aria-label', 'Déroulé de la vidéo · ' + media.title);
      scene.append(summary, textElement('p', '', media.scene));
      card.append(scene);
    }
    cardCache.set(media, card);
    return card;
  });

  gallery.replaceChildren(...cards);
  syncProofButtons();

  if (animateFlip && !reducedMotion.matches && prevBoxes.size) {
    for (const card of gallery.querySelectorAll('.media-card')) {
      const prev = prevBoxes.get(card.dataset.mediaId);
      if (!prev) continue;
      const next = card.getBoundingClientRect();
      const dx = prev.left - next.left;
      const dy = prev.top - next.top;
      if (dx || dy) {
        card.animate(
          [{ transform: 'translate(' + dx + 'px, ' + dy + 'px)' }, { transform: 'none' }],
          { duration: 280, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        );
      }
    }
  }
}

async function init() {
  const params = new URLSearchParams(location.search);
  const ids = params.getAll('id');
  const rawId = ids.length === 1 ? ids[0] : null;
  const id = Number(rawId);
  const category = CATEGORIES.find(entry =>
    entry.id === params.get('categorie') && photographerTags(id).includes(entry.id));
  const back = document.querySelector('.back-link');
  const byRate = params.get('tarif') === 'croissant';
  if (!category && params.has('categorie')) {
    const directory = new URL(back.href);
    directory.searchParams.delete('categorie');
    back.href = directory.href;
  }
  if (!Number.isSafeInteger(id) || id <= 0 || rawId !== String(id)) {
    status.textContent = 'Ce portfolio est introuvable.';
    return;
  }

  try {
    const { photographers, media } = await catalogueWithRetry(status);
    const person = photographers.find((photographer) => photographer.id === id);
    if (!person) {
      status.textContent = 'Ce portfolio est introuvable.';
      return;
    }

    const items = media.filter((item) => item.photographerId === id);
    renderArtistSwitcher(photographers, person.id, category, byRate);
    renderProfile(person, items);
    setPortfolio(items, (work, button) => {
      if (sort.value !== 'popularity' || !currentGallery.includes(work)) return;
      // Start from catalogue order so undoing a vote restores tied works.
      // The open viewer keeps its own sequence until the visitor closes it.
      const ranked = rankedItems();
      const position = ranked.indexOf(work);
      if (position === currentGallery.indexOf(work)) return;
      const direct = gallery.contains(button);
      const focused = document.activeElement === button;
      const top = direct && button.getBoundingClientRect().top;
      const next = cardCache.get(ranked[position + 1]);
      gallery.insertBefore(cardCache.get(work), next ?? null);
      currentGallery = ranked;
      if (focused && direct) button.focus({ preventScroll: true });
      if (direct) window.scrollBy({ top: button.getBoundingClientRect().top - top, behavior: 'instant' });
    });
    status.hidden = true;
    portfolio.hidden = false;

    if (!items.length) {
      portfolio.querySelector('.gallery-toolbar').hidden = true;
      document.getElementById('portfolio-totals').hidden = true;
      gallery.append(textElement('p', 'page-status', 'Aucun média dans ce portfolio.'));
      return;
    }

    // Keep view preferences with this visit. Copied links still open the full
    // gallery, independently of the sender's sort, density and media filter.
    const works = params.getAll('oeuvre');
    const requested = works.length === 1 ? works[0] : null;
    const saved = history.state?.gallery;
    const type = saved?.type;
    const target = items.find(item => String(item.id) === requested);
    let activeType = ['image', 'video'].includes(type) && items.some(item => item[type]) &&
      (!target || target[type]) ? type : 'all';
    if (items.some(item => item.price !== items[0].price)) sort.add(new Option('Prix croissant', 'price'));
    sort.value = Object.hasOwn(sortBy, saved?.sort) ? saved.sort : 'popularity';
    if (!sort.value) sort.value = 'popularity';

    function rememberView() {
      const view = { type: activeType, sort: sort.value, density: gallery.dataset.density };
      updateVisit(location.href, { ...history.state, gallery: view });
    }

    function renderMediaFilters() {
      const types = [
        { id: 'all', label: 'Tout (' + items.length + ')' },
        { id: 'image', label: 'Photos (' + items.filter((item) => item.image).length + ')' },
        { id: 'video', label: 'Vidéos (' + items.filter((item) => item.video).length + ')' },
      ];
      mediaFilters.replaceChildren(
        ...types.map((t) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'filter-pill';
          btn.setAttribute('aria-pressed', String(activeType === t.id));
          btn.textContent = t.label;
          btn.disabled = t.id !== 'all' && !items.some((item) => item[t.id]);
          btn.addEventListener('click', () => {
            if (activeType === t.id) return;
            activeType = t.id;
            for (const filter of mediaFilters.children) {
              filter.setAttribute('aria-pressed', String(filter === btn));
            }
            rememberView();
            applySort(false);
          });
          return btn;
        }),
      );
    }

    function rankedItems() {
      const visible = items.filter((item) => {
        if (activeType === 'image') return Boolean(item.image);
        if (activeType === 'video') return Boolean(item.video);
        return true;
      });
      return visible.sort(sortBy[sort.value] ?? sortBy.popularity);
    }

    function applySort(animateFlip = false) {
      const visible = rankedItems();
      renderGallery(visible, animateFlip);
      return visible;
    }

    if (densityToggle) {
      const choices = densityToggle.querySelectorAll('[data-density]');
      function setDensity(value) {
        gallery.dataset.density = value;
        for (const button of choices) {
          button.setAttribute('aria-pressed', String(button.dataset.density === value));
        }
      }
      setDensity(saved?.density === '2' ? '2' : '3');
      for (const button of choices) {
        button.addEventListener('click', () => {
          setDensity(button.dataset.density);
          rememberView();
        });
      }
    }

    renderMediaFilters();
    sort.addEventListener('change', () => {
      rememberView();
      applySort(true);
    });
    const sorted = applySort(false);
    const edited = history.state?.referenceIds;
    if (Array.isArray(edited)) {
      // The browser restores scroll position for this visit. Avoid moving
      // focus to the board as we would for a freshly opened shared link.
      restoreBoard(edited.join(','), items, false);
    } else if (params.has('references')) {
      const boards = params.getAll('references');
      const restored = restoreBoard(boards.join(','), items, !target);
      const views = params.getAll('vue');
      if (restored && !works.length && views.length === 1 && views[0] === 'diptyque' &&
        boards.length === 1 && boards[0].split(',').length === 2) {
        const pair = document.getElementById('proof-pair');
        if (!pair.hidden) pair.click();
      }
      if (!restored && requested === null) {
        status.textContent = 'Sélection introuvable. Voici le portfolio complet.';
        status.hidden = false;
      }
    }
    const index = sorted.findIndex((item) => String(item.id) === requested);
    if (index >= 0) {
      const destination = new URL(back.href);
      destination.searchParams.set('apercu', requested);
      back.href = destination.href;
      const trigger = gallery.children[index].querySelector('.media-title-btn');
      showWork(index, trigger, sorted);
    } else if (works.length > 1) {
      status.textContent = 'Ce lien désigne plusieurs œuvres. Choisissez-en une dans le portfolio.';
      status.hidden = false;
    } else if (requested !== null) {
      status.textContent = 'Cette œuvre est introuvable. Voici le portfolio complet.';
      status.hidden = false;
    }
  } catch {
    status.textContent = 'Impossible de charger le portfolio. Actualisez la page pour réessayer.';
    status.hidden = false;
  }
}

await init();
