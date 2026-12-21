import { updateVisit } from '../utils/history.js';
import {
  CATEGORIES,
  dailyRate,
  mediaSources,
  photographerSpecialty,
  portraitSources,
  photographerTags,
  workDetails,
} from '../catalogue.js';
import { catalogueWithRetry } from '../utils/catalogueRetry.js';
import { mediaFactory } from '../factories/media.js';
import { openContactModal } from '../utils/contactForm.js';
import { restoreReferences, selectionLink } from '../utils/projectBrief.js';
import { openLightbox } from '../utils/lightbox.js';

const switcher = document.getElementById('artist-switcher');
const profile = document.getElementById('photographer-info');
const status = document.getElementById('profile-status');
const portfolio = document.getElementById('portfolio');
const gallery = document.getElementById('media-gallery');
const mediaFilters = document.getElementById('media-filters');
const densityToggle = document.getElementById('density-toggle');
const likesTotalHero = () => document.getElementById('hero-total-likes');
const likesSummary = document.getElementById('total-likes');
const summaryRate = document.getElementById('summary-rate');
const headerMeta = document.getElementById('header-meta');
const sort = document.getElementById('sort-select');
const collator = new Intl.Collator('fr', { sensitivity: 'base' });
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const sortBy = {
  popularity: (a, b) => b.likes - a.likes,
  date: (a, b) => b.date.localeCompare(a.date),
  title: (a, b) => collator.compare(a.title, b.title),
};

function textElement(tag, className, text) {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

function renderArtistSwitcher(photographers, activeId, category) {
  switcher.replaceChildren(
    ...photographers.map((artist) => {
      const link = document.createElement('a');
      link.className = 'artist-chip';
      link.href = 'photographer.html?id=' + artist.id;
      // Preserve the directory filter only when it can show the new artist.
      if (category && photographerTags(artist.id).includes(category.id)) {
        link.href += '&categorie=' + category.id;
      }
      if (artist.id === activeId) {
        link.setAttribute('aria-current', 'page');
      }

      const avatar = document.createElement('img');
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

let references = new Set();

function toggleReference(item) {
  if (references.has(item)) references.delete(item);
  else references.add(item);
  syncProofs();
  return references.has(item);
}

const boardLink = document.getElementById('proof-link');
function selectBoardLink() {
  requestAnimationFrame(() => {
    if (document.activeElement === boardLink) boardLink.select();
  });
}
boardLink.addEventListener('focus', selectBoardLink);
boardLink.addEventListener('click', selectBoardLink);

document.getElementById('proof-print').addEventListener('click', () => window.print());
const review = document.getElementById('proof-review');
// Keep this viewing order stable so a removed work can be restored before closing.
review.addEventListener('click', () => showWork(0, review, [...references]));

function showWork(index, trigger, items = currentGallery) {
  openLightbox(index, items, {
    isSelected: item => references.has(item),
    toggle: toggleReference,
    returnFocus: () => trigger === review && !references.size
      ? mediaFilters.querySelector('[aria-pressed="true"]')
      : trigger,
  });
}

function contactArtist(person, trigger) {
  openContactModal(person.name, trigger, [...references]);
}

const order = document.getElementById('proof-order');
const orderStatus = order.querySelector('[role="status"]');

function reorder(index, shift) {
  const items = [...references];
  const [moved] = items.splice(index, 1);
  const position = index + shift;
  items.splice(position, 0, moved);
  references = new Set(items);

  // Move the existing thumbnail so its loaded preview survives the edit.
  const strip = document.getElementById('proof-strip');
  const sibling = strip.children[position];
  sibling[shift < 0 ? 'before' : 'after'](strip.children[index]);
  syncProofs();
  orderStatus.textContent = moved.title + ' · position ' + (position + 1) + ' sur ' + items.length;
  const row = order.querySelector('ol').children[position];
  const target = row.querySelector(shift < 0 ? 'button:first-of-type' : 'button:last-of-type');
  (target.disabled ? row.querySelector('button:enabled') : target).focus();
}

function syncOrder() {
  order.hidden = references.size < 2;
  if (order.hidden) order.open = false;
  orderStatus.textContent = '';
  const rows = Array.from(references, (item, index) => {
    const row = document.createElement('li');
    const title = textElement('span', '', item.title);
    title.lang = 'en';
    row.append(title);
    for (const shift of [-1, 1]) {
      const button = textElement('button', 'filter-pill', shift < 0 ? '↑' : '↓');
      button.type = 'button';
      button.setAttribute('aria-label', (shift < 0 ? 'Monter ' : 'Descendre ') + item.title);
      button.disabled = index + shift < 0 || index + shift >= references.size;
      button.addEventListener('click', () => reorder(index, shift));
      row.append(button);
    }
    return row;
  });
  order.querySelector('ol').replaceChildren(...rows);
}

function syncProofs() {
  syncOrder();
  const panel = document.querySelector('.proofs');
  panel.hidden = !references.size;
  boardLink.value = selectionLink([...references], location.href);
  if (!references.size) boardLink.closest('details').open = false;
  document.getElementById('proof-count').textContent =
    references.size + (references.size === 1 ? ' référence' : ' références');
  const strip = document.getElementById('proof-strip');
  // The set keeps insertion order. Retain the other thumbnails on removal.
  const toAdd = new Set(Array.from(references, item => String(item.id)));
  for (const button of strip.querySelectorAll('button')) {
    if (!toAdd.delete(button.dataset.id)) button.remove();
  }
  for (const item of references) {
    if (!toAdd.has(String(item.id))) continue;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.dataset.id = item.id;
    remove.setAttribute('aria-label', 'Retirer ' + item.title);
    const thumbnail = document.createElement('img');
    // The contact sheet uses the full composition, unlike the cropped strip.
    thumbnail.src = mediaSources(item).preview;
    thumbnail.addEventListener('error', () => {
      thumbnail.alt = item.title;
      thumbnail.src = mediaSources(item).thumbnail;
    }, { once: true });
    thumbnail.alt = '';
    const title = textElement('strong', '', item.title);
    title.lang = 'en';
    const meta = textElement('small', '', (item.video ? 'Vidéo' : 'Photo') + ' · ' + workDetails(item));
    remove.append(thumbnail, textElement('span', '', '×'), title, meta);
    remove.addEventListener('click', () => {
      const next = remove.nextElementSibling || remove.previousElementSibling;
      toggleReference(item);
      (next || mediaFilters.querySelector('[aria-pressed="true"]')).focus();
    });
    strip.append(remove);
  }

  syncProofButtons();
}

function syncProofButtons() {
  const selectedIds = new Set(Array.from(references, item => String(item.id)));
  for (const button of gallery.querySelectorAll('.proof-toggle')) {
    const selected = selectedIds.has(button.dataset.id);
    if (button.getAttribute('aria-pressed') === String(selected)) continue;
    button.setAttribute('aria-pressed', String(selected));
    button.textContent = selected ? '✓ Dans mon projet' : '+ Ajouter au projet';
  }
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
  portrait.src = portraitSrc.full;
  portrait.srcset = portraitSrc.preview + ' 480w, ' + portraitSrc.full + ' 1000w';
  portrait.sizes = '(max-width: 760px) 104px, 168px';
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

function updateLikesTotal(items) {
  const total = items.reduce((sum, item) => sum + item.likes, 0);
  const hero = likesTotalHero();
  if (hero) hero.textContent = total + ' mentions J’aime';
  if (likesSummary) likesSummary.textContent = total + ' ♥';
}

function createLikeButton(media, allItems) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'like-button';

  const icon = textElement('span', 'like-icon', '♥');
  icon.setAttribute('aria-hidden', 'true');
  const count = textElement('span', 'like-count', String(media.likes));
  button.append(icon, count);

  function sync() {
    const liked = Boolean(media.userLiked);
    count.textContent = String(media.likes);
    button.setAttribute('aria-pressed', String(liked));
    button.setAttribute('aria-label', 'Aimer ' + media.title + ', ' + media.likes + ' mentions');
  }

  button.addEventListener('click', () => {
    if (media.userLiked) {
      media.likes -= 1;
      media.userLiked = false;
    } else {
      media.likes += 1;
      media.userLiked = true;
    }
    sync();
    updateLikesTotal(allItems);
  });

  sync();
  return button;
}

const cardCache = new WeakMap();
let currentGallery = [];

function renderGallery(visibleItems, allItems, animateFlip = false) {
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
    preview.addEventListener('click', () => showWork(currentGallery.indexOf(media), preview));

    const caption = document.createElement('div');
    caption.className = 'media-caption';

    const titleBtn = document.createElement('button');
    titleBtn.type = 'button';
    titleBtn.className = 'media-title-btn';
    titleBtn.addEventListener('click', () => showWork(currentGallery.indexOf(media), titleBtn));

    const title = textElement('span', 'media-title', media.title);
    title.lang = 'en';
    const sub = textElement('span', 'media-sub', workDetails(media));
    titleBtn.append(title, sub);

    caption.append(titleBtn, createLikeButton(media, allItems));
    const choose = document.createElement('button');
    choose.type = 'button';
    choose.className = 'proof-toggle';
    choose.dataset.id = media.id;
    title.id = 'work-title-' + media.id;
    choose.id = 'project-' + media.id;
    choose.setAttribute('aria-labelledby', choose.id + ' ' + title.id);
    choose.addEventListener('click', () => {
      // The reference board expands above the gallery, sometimes by a full
      // phone screen. Leave the active work under the visitor's finger.
      const top = choose.getBoundingClientRect().top;
      toggleReference(media);
      const shift = choose.getBoundingClientRect().top - top;
      if (shift) window.scrollBy({ top: shift, behavior: 'instant' });
    });
    card.append(preview, caption, choose);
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
  const rawId = params.get('id');
  const id = Number(rawId);
  const category = CATEGORIES.find(entry =>
    entry.id === params.get('categorie') && photographerTags(id).includes(entry.id));
  const back = document.querySelector('.back-link');
  if (category) back.search = '?categorie=' + category.id;
  if (id) back.hash = 'artiste-' + id;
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
    renderArtistSwitcher(photographers, person.id, category);
    renderProfile(person, items);
    status.hidden = true;
    portfolio.hidden = false;

    if (!items.length) {
      sort.disabled = true;
      gallery.append(textElement('p', 'page-status', 'Aucun média dans ce portfolio.'));
      updateLikesTotal(items);
      return;
    }

    // Keep view preferences with this visit. Copied links still open the full
    // gallery, independently of the sender's sort, density and media filter.
    const requested = params.get('oeuvre');
    const saved = history.state?.gallery;
    const type = saved?.type;
    const target = items.find(item => String(item.id) === requested);
    let activeType = ['image', 'video'].includes(type) && items.some(item => item[type]) &&
      (!target || target[type]) ? type : 'all';
    sort.value = Object.hasOwn(sortBy, saved?.sort) ? saved.sort : 'popularity';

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

    function applySort(animateFlip = false) {
      const visible = items.filter((item) => {
        if (activeType === 'image') return Boolean(item.image);
        if (activeType === 'video') return Boolean(item.video);
        return true;
      });
      visible.sort(sortBy[sort.value] ?? sortBy.popularity);
      renderGallery(visible, items, animateFlip);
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
    updateLikesTotal(items);
    if (params.has('references')) {
      for (const work of restoreReferences(params.get('references'), items)) references.add(work);
      if (references.size) {
        syncProofs();
        if (requested === null) review.focus();
      } else if (requested === null) {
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
      showWork(index, trigger);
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
