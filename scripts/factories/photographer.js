import { portraitFallback } from '../utils/dom.js';
import { whenNearby } from '../utils/nearby.js';
import { enableSwipe } from '../utils/swipe.js';
import {
  dailyRate,
  mediaSources,
  thumbnailSize,
  photographerSpecialty,
  portraitSources,
} from '../catalogue.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

// The button and link keep their focus when a different photo takes the
// same slot. A missing preview may still have a usable thumbnail.
function loadFrame(img, frame, lead = false) {
  if (img.dataset.work === String(frame.id) && !img.hidden) return;
  const { preview, thumbnail } = mediaSources(frame);
  img.dataset.work = frame.id;
  img.hidden = false;
  img.onerror = () => {
    const alternate = lead || img.currentSrc.endsWith('/' + preview) ? thumbnail : preview;
    img.onerror = () => { img.hidden = true; };
    img.removeAttribute('srcset');
    img.src = alternate;
  };
  if (lead) {
    img.src = preview;
  } else if (navigator.connection?.saveData) {
    // A dense display would otherwise request the 760px candidate even
    // for a small side slot. Promotion to the main frame loads it on demand.
    img.removeAttribute('srcset');
    img.src = thumbnail;
  } else {
    img.sizes = 'auto, (max-width: 760px) 38vw, 212px';
    img.srcset = thumbnail + ' ' + thumbnailSize(frame)[0] + 'w, ' + preview + ' ' + (frame.previewSize?.[0] ?? 760) + 'w';
    img.src = thumbnail;
  }
}

export function photographerFactory(person, mediaItems = [], initialPreview = null) {
  const { id, name, city, country, tagline, price, cover } = person;
  const specialty = photographerSpecialty(id);
  const portfolioHref = 'photographer.html?id=' + id;

  // Put the artist's cover photograph first in the 3-frame contact-sheet triptych
  const sorted = [...mediaItems];
  const coverIndex = sorted.findIndex((item) => (item.image ?? item.video) === cover);
  if (coverIndex > 0) {
    const [coverItem] = sorted.splice(coverIndex, 1);
    sorted.unshift(coverItem);
  }
  // A directory search can open a work outside the original triptych.
  // Keep the cover and surface that work on the return journey.
  const previewFrames = sorted.slice(0, 3);
  const returned = sorted.find(item => String(item.id) === initialPreview);
  if (returned && !previewFrames.includes(returned)) previewFrames[2] = returned;
  const totalLikes = mediaItems.reduce((sum, item) => sum + item.likes, 0);

  function getCardDOM() {
    const card = document.createElement('article');
    card.className = 'folio-card';
    card.id = 'artiste-' + id;

    // Header: avatar + location + name + daily tariff badge
    const head = document.createElement('div');
    head.className = 'folio-head';

    const artist = document.createElement('div');
    artist.className = 'folio-artist';

    const portraitSrc = portraitSources(person);
    const avatar = document.createElement('img');
    avatar.className = 'folio-avatar';
    portraitFallback(avatar, name);
    avatar.alt = '';
    avatar.width = avatar.height = 56;
    avatar.loading = 'lazy';
    avatar.decoding = 'async';

    const meta = document.createElement('div');
    meta.className = 'folio-meta';
    const loc = document.createElement('p');
    loc.className = 'folio-loc';
    loc.textContent = city + ', ' + country;

    const title = document.createElement('h2');
    title.className = 'folio-name';
    const titleLink = document.createElement('a');
    titleLink.href = portfolioHref;
    titleLink.textContent = name;
    title.append(titleLink);
    meta.append(loc, title);
    artist.append(avatar, meta);

    const rate = document.createElement('span');
    rate.className = 'folio-rate';
    rate.textContent = dailyRate(price);

    head.append(artist, rate);

    const quote = document.createElement('p');
    quote.className = 'folio-tagline';
    quote.textContent = tagline;

    // Promote a side thumbnail to a larger preview only when selected.
    const triptych = document.createElement('div');
    triptych.className = 'triptych';

    const leadLink = document.createElement('a');
    leadLink.className = 'triptych-lead';
    leadLink.href = portfolioHref;

    const leadImg = document.createElement('img');
    leadImg.alt = '';
    leadImg.decoding = 'async';
    leadImg.loading = 'lazy';
    const leadLabel = document.createElement('span');
    leadLabel.className = 'triptych-lead-label';
    leadImg.lang = 'en';
    leadLabel.lang = 'en';
    leadLink.append(leadImg, leadLabel);

    const side = document.createElement('div');
    side.className = 'triptych-side';

    let focusIdx = Math.max(0, previewFrames.findIndex(item => String(item.id) === initialPreview));

    let ready = false;
    function syncTriptych(animate) {
      const lead = previewFrames[focusIdx];
      if (!lead) return;

      if (ready) loadFrame(leadImg, lead, true);
      if (leadLabel.textContent !== lead.title) leadLabel.textContent = lead.title;
      const destination = new URL(leadLink.href);
      destination.searchParams.set('oeuvre', lead.id);
      leadLink.href = destination.href;
      leadLink.setAttribute('aria-description', lead.description);
      leadLink.setAttribute('aria-label', 'Ouvrir ' + lead.title + ' de ' + name);

      if (animate && !reducedMotion.matches) {
        leadImg.animate(
          [{ opacity: 0.45, transform: 'scale(1.03)' }, { opacity: 1, transform: 'scale(1)' }],
          { duration: 240, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        );
      }

      const secondaryIndices = previewFrames
        .map((_, idx) => idx)
        .filter((idx) => idx !== focusIdx)
        .slice(0, 2);

      secondaryIndices.forEach((idx, slot) => {
        const button = side.children[slot];
        const frame = previewFrames[idx];
        button.dataset.frame = String(idx);
        button.dataset.title = frame.title;
        button.setAttribute('aria-description', frame.description);
        button.setAttribute('aria-label', 'Aperçu : ' + frame.title);
        if (ready) loadFrame(button.firstElementChild, frame);
      });
    }

    // Keep thumbnail slots mounted so keyboard focus survives a photo swap.
    for (let slot = 1; slot < previewFrames.length; slot++) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'triptych-thumb';
      const img = document.createElement('img');
      img.fetchPriority = 'low';
      img.alt = '';
      img.decoding = 'async';
      img.loading = 'lazy';
      button.append(img);
      button.addEventListener('click', () => {
        focusIdx = Number(button.dataset.frame);
        syncTriptych(true);
      });
      side.append(button);
    }
    if (previewFrames.length > 1) {
      leadLink.setAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight Home End');
      leadLabel.setAttribute('aria-live', 'polite');
      triptych.addEventListener('keydown', event => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const count = previewFrames.length;
        const next = {
          ArrowLeft: (focusIdx + count - 1) % count,
          ArrowRight: (focusIdx + 1) % count,
          Home: 0,
          End: count - 1,
        }[event.key];
        if (!Number.isInteger(next)) return;
        event.preventDefault();
        if (next === focusIdx) return;
        focusIdx = next;
        syncTriptych(true);
      });
      enableSwipe(leadLink, step => {
        focusIdx = (focusIdx + step + previewFrames.length) % previewFrames.length;
        syncTriptych(true);
      });
    }
    syncTriptych(false);
    if (previewFrames.length) triptych.append(leadLink);
    if (previewFrames.length > 1) triptych.append(side);

    // Card Footer
    const foot = document.createElement('div');
    foot.className = 'folio-foot';

    const stats = document.createElement('span');
    stats.className = 'folio-stats';
    stats.textContent = mediaItems.length + (mediaItems.length === 1 ? ' œuvre · ' : ' œuvres · ') + totalLikes + ' ♥ · ' + specialty;

    const cta = document.createElement('a');
    cta.className = 'open-portfolio-btn';
    cta.href = portfolioHref;
    cta.setAttribute('aria-label', 'Voir le portfolio de ' + name);
    cta.textContent = 'Voir le portfolio ';
    const arrow = document.createElement('span');
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '→';
    cta.append(arrow);

    foot.append(stats, cta);
    card.append(head, quote, triptych, foot);
    whenNearby(card, () => {
      avatar.src = portraitSrc.thumbnail;
      avatar.alt = 'Portrait de ' + name;
    });
    if (previewFrames.length) whenNearby(triptych, () => {
      ready = true;
      syncTriptych(false);
    });
    return card;
  }

  return { getCardDOM };
}
