import { loadThumbnail, previewFallback, selectOnFocus } from './dom.js';
import { bindLike } from './likes.js';
import { updateVisit } from './history.js';
import { workLink } from './projectBrief.js';
import { setupPhotoZoom } from './photoZoom.js';
import { enableSwipe } from './swipe.js';
import { mediaSources, videoInfo, workDetails } from '../catalogue.js';
import { mediaFactory } from '../factories/media.js';
import { closeOnBackdrop } from './dialog.js';

const dialog = document.getElementById('lightbox');
const mediaContainer = document.getElementById('lightbox-media');
const zoom = setupPhotoZoom(dialog, mediaContainer);
const title = document.getElementById('lightbox-title');
const position = document.getElementById('lightbox-position');
const strip = document.getElementById('lightbox-strip');
const previous = document.getElementById('lightbox-prev');
const next = document.getElementById('lightbox-next');

const manualLink = document.getElementById('work-link');
const share = document.getElementById('share-work');

// Print the open work independently of the selection. Reuse the loaded
// source so zoom and data saving still apply when returning to the viewer.
window.addEventListener('beforeprint', () => {
  if (!dialog.open || document.querySelector('.work-print')) return;
  const figure = document.createElement('figure');
  figure.className = 'work-print';
  const asset = mediaContainer.querySelector('img, video');
  const media = mediaItems[activeIndex];
  // An unavailable poster must never send an MP4 to an image element.
  const source = asset?.matches('video') ? asset.poster : asset?.currentSrc || asset?.src;
  if (source) {
    const image = new Image();
    image.alt = media.description;
    image.src = source;
    figure.append(image);
  }
  const caption = document.createElement('figcaption');
  const kind = media.video ? 'Affiche vidéo' : 'Photographie';
  const details = document.getElementById('lightbox-details').textContent;
  caption.textContent = [media.title, kind, details, !source && (media.scene || media.description)].filter(Boolean).join(' · ');
  figure.append(caption);
  document.getElementById('portfolio').prepend(figure);
  window.addEventListener('afterprint', () => figure.remove(), { once: true });
});

// WebKit limits history writes across the whole page. Keep ordinary steps
// synchronous, but coalesce held arrows so closing can still clear the URL.
let addressTimer;
let pendingId;
function flushAddress() {
  if (pendingId === undefined) return;
  clearTimeout(addressTimer);
  const url = new URL(location.href);
  if (pendingId === null) url.searchParams.delete('oeuvre');
  else url.searchParams.set('oeuvre', pendingId);
  pendingId = undefined;
  if (url.href !== location.href) updateVisit(url);
}

// Keep the final frame when the visitor switches tabs or leaves mid-burst.
window.addEventListener('pagehide', flushAddress);
window.addEventListener('blur', flushAddress);

let nextWrite = 0;
function syncAddress(id) {
  pendingId = id;
  const now = performance.now();
  // Allow a short burst, then wait for the visitor to settle on a frame.
  if (id != null && nextWrite > now + 3200) {
    clearTimeout(addressTimer);
    addressTimer = setTimeout(flushAddress, 180);
    return;
  }
  nextWrite = Math.max(now, nextWrite) + 400;
  flushAddress();
}

// The same work can be revisited before a clipboard promise settles.
// Each visit and copy attempt supersedes the last one.
let copyAttempt = 0;
function setWork(id) {
  copyAttempt++;
  syncAddress(id);
  manualLink.hidden = true;
  manualLink.value = '';
  share.hidden = false;
  share.textContent = 'Copier le lien';
}

selectOnFocus(manualLink);
share.addEventListener('click', async () => {
  share.focus({ preventScroll: true });
  const work = mediaItems[activeIndex];
  const attempt = ++copyAttempt;
  const url = workLink(work, location.href);
  try {
    await navigator.clipboard.writeText(url);
    if (attempt === copyAttempt && dialog.open) share.textContent = 'Lien copié';
  } catch {
    if (attempt !== copyAttempt || !dialog.open) return;
    const stillSharing = document.activeElement === share;
    share.hidden = true;
    manualLink.hidden = false;
    manualLink.value = url;
    if (stillSharing) {
      manualLink.focus();
      manualLink.select();
    }
  }
});

let activeIndex = 0;
let mediaItems = [];
let project;
const choose = document.getElementById('choose-work');

function showSelection(selected) {
  choose.setAttribute('aria-pressed', String(selected));
  choose.textContent = selected ? '✓ Projet' : '+ Projet';
}

choose.addEventListener('click', () => {
  showSelection(project.toggle(mediaItems[activeIndex]));
});

// Removing a video from the DOM alone can leave a network request running.
function releaseVideo() {
  const video = mediaContainer.querySelector('video');
  if (!video) return;
  video.pause();
  video.removeAttribute('src');
  video.load();
}

const original = document.getElementById('load-original');
const originalLabel = original.textContent;
original.addEventListener('click', async () => {
  if (original.hasAttribute('aria-disabled')) return;
  const media = mediaItems[activeIndex];
  const preview = mediaContainer.querySelector('img');
  if (!preview?.naturalWidth || !mediaContainer.querySelector('.media-notice').hidden) {
    showAsset(media, true);
    return;
  }

  // Decode offscreen so the preview stays pannable even if the request fails.
  // Navigating away replaces the preview, including on a return to this work.
  zoom.remember();
  original.setAttribute('aria-disabled', 'true');
  original.textContent = 'Chargement…';
  const full = mediaFactory(media).getLightboxDOM();
  try {
    await full.decode();
  } catch {
    if (!mediaContainer.contains(preview)) return;
    original.removeAttribute('aria-disabled');
    original.textContent = 'Original indisponible · Réessayer';
    return;
  }
  if (!mediaContainer.contains(preview)) return;
  zoom.remember();
  preview.replaceWith(full);
  if (document.activeElement === original) {
    (zoom.active ? mediaContainer : document.getElementById('photo-zoom')).focus({ preventScroll: true });
  }
  original.hidden = true;
});

function showAsset(media, requestOriginal = false) {
  zoom.reset();
  releaseVideo();
  const previewOnly = Boolean(media.image && navigator.connection?.saveData && !requestOriginal);
  if (document.activeElement === original && !previewOnly) {
    document.getElementById('lightbox-close').focus({ preventScroll: true });
  }
  original.removeAttribute('aria-disabled');
  original.textContent = originalLabel;
  original.hidden = !previewOnly;
  const asset = mediaFactory(media).getLightboxDOM({ previewOnly });
  if (media.image && !previewOnly) {
    // Reuse the gallery preview until the full photo is ready, including
    // when the visitor moves on before the request finishes.
    const previewUrl = mediaSources(media).preview;
    asset.style.backgroundImage = 'url(' + JSON.stringify(previewUrl) + ')';
    asset.addEventListener('load', () => asset.style.removeProperty('background-image'), { once: true });
  }
  const notice = document.createElement('div');
  notice.className = 'media-notice';
  notice.hidden = true;
  const message = document.createElement('span');
  message.setAttribute('role', 'status');
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.textContent = 'Réessayer';
  retry.addEventListener('click', () => {
    document.getElementById('lightbox-close').focus({ preventScroll: true });
    showAsset(media, requestOriginal);
  });
  notice.append(message, retry);
  mediaContainer.replaceChildren(asset, notice);
  if (media.image) {
    asset.addEventListener('load', () => {
      if (!mediaContainer.contains(asset) || !notice.hidden) return;
      zoom.enable();
      // A cached image can finish in the same frame as the previous one.
      // No resize fires when the final width matches the previous width.
      centerFrame();
    });
  }

  // Native video error events cover playback, not a missing poster.
  // Resolve the still independently and reuse it if playback also fails.
  let poster;
  if (media.video) {
    const sources = mediaSources(media);
    poster = new Image();
    poster.alt = 'Affiche · ' + media.description;
    previewFallback(poster, sources.thumbnail, () => {
      if (poster.isConnected) message.textContent = 'Vidéo indisponible · ' + (media.scene || media.description);
      poster.remove();
      poster = null;
    });
    poster.addEventListener('load', () => {
      if (mediaContainer.contains(asset)) asset.poster = poster.src;
    }, { once: true });
    poster.src = sources.preview;

    // A stalled request can resume on its own. Leave playback intact.
    asset.addEventListener('stalled', () => {
      if (asset.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) return;
      notice.hidden = false;
      message.textContent = 'Chargement de la vidéo interrompu';
    });
    asset.addEventListener('loadeddata', () => {
      if (document.activeElement === retry) asset.focus({ preventScroll: true });
      notice.hidden = true;
      message.textContent = '';
    });
  }

  // The thumbnail can still be cached when a larger file goes missing.
  // Never escalate a failed preview to an original without consent.
  const alternatives = previewOnly ? ['thumbnail'] : ['preview', 'thumbnail'];
  asset.addEventListener('error', () => {
    if (!mediaContainer.contains(asset)) return;
    notice.hidden = false;
    if (media.image && alternatives.length) {
      const size = alternatives.shift();
      message.textContent = size === 'preview' ? 'Aperçu réduit' : 'Miniature uniquement';
      asset.src = mediaSources(media)[size];
      return;
    }
    if (media.video) {
      message.textContent = 'Vidéo indisponible';
      const focused = document.activeElement === asset;
      releaseVideo();
      if (poster) asset.replaceWith(poster);
      else {
        asset.remove();
        message.textContent += ' · ' + (media.scene || media.description);
      }
      if (focused) retry.focus({ preventScroll: true });
    } else {
      message.textContent = (previewOnly ? 'Aperçu indisponible · ' : 'Photo indisponible · ') + media.description;
      asset.remove();
    }
  });
  return asset;
}

// The zoom control appears only once a photo loads. Keep the current
// thumbnail in view when that reduces the strip or the phone rotates.
function centerFrame() {
  const activeFrame = strip.children[activeIndex];
  if (activeFrame) {
    strip.scrollLeft +=
      activeFrame.getBoundingClientRect().left -
      strip.getBoundingClientRect().left -
      (strip.clientWidth - activeFrame.offsetWidth) / 2;
  }
}
new ResizeObserver(centerFrame).observe(strip);

function render(direction = 0) {
  // A focused retry button disappears with its asset. Keep the next
  // keystroke inside the dialog after switching works.
  if (mediaContainer.contains(document.activeElement)) {
    document.getElementById('lightbox-close').focus({ preventScroll: true });
  }
  const media = mediaItems[activeIndex];
  setWork(media.id);
  bindLike(document.getElementById('like-work'), media);
  choose.setAttribute('aria-label', 'Référence pour mon projet : ' + media.title);
  showSelection(project.isSelected(media));
  const asset = showAsset(media);
  title.textContent = media.title;
  document.getElementById('lightbox-details').textContent = workDetails(media) +
    (media.video ? ' · ' + videoInfo(media) : '');
  position.textContent = (activeIndex + 1) + ' / ' + mediaItems.length;
  previous.disabled = next.disabled = mediaItems.length < 2;

  for (const [index, button] of Array.from(strip.children).entries()) {
    button.tabIndex = index === activeIndex ? 0 : -1;
    button.setAttribute('aria-pressed', String(index === activeIndex));
  }
  centerFrame();

  if (direction && window.matchMedia('(prefers-reduced-motion: no-preference)').matches) {
    asset.animate(
      [{ opacity: 0.45, transform: 'translateX(' + direction * 16 + 'px)' }, { opacity: 1, transform: 'none' }],
      { duration: 200, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    );
  }
}

function move(offset, animate) {
  activeIndex = (activeIndex + offset + mediaItems.length) % mediaItems.length;
  render(animate ? offset : 0);
}

export function openLightbox(index, items, board) {
  project = board;
  activeIndex = index;
  mediaItems = items;
  strip.replaceChildren(
    ...items.map((item, idx) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'lightbox-frame';
      button.setAttribute('aria-label', item.title);
      button.setAttribute('aria-description', item.description);
      button.setAttribute('aria-pressed', 'false');

      const frame = document.createElement('img');
      loadThumbnail(frame, mediaSources(item), () => {
        button.textContent = String(idx + 1);
      });
      frame.alt = '';
      frame.decoding = 'async';
      button.append(frame);

      button.addEventListener('click', (event) => {
        if (activeIndex === idx) return;
        const direction = Math.sign(idx - activeIndex);
        activeIndex = idx;
        render(event.detail ? direction : 0);
      });
      return button;
    }),
  );
  dialog.showModal();
  render();
}

enableSwipe(mediaContainer, step => {
  if (!zoom.active && mediaItems.length > 1 && !mediaContainer.querySelector('video')) move(step, true);
});

previous.addEventListener('click', (event) => move(-1, event.detail > 0));
next.addEventListener('click', (event) => move(1, event.detail > 0));
document.getElementById('lightbox-close').addEventListener('click', () => dialog.close());
closeOnBackdrop(dialog);

dialog.addEventListener('close', () => {
  // A second work may already be open when the queued event arrives.
  if (dialog.open) return;
  zoom.reset();
  setWork(null);
  releaseVideo();
  mediaContainer.replaceChildren();
  strip.replaceChildren();
  project.returnFocus().focus();
});

dialog.addEventListener('keydown', (event) => {
  if (zoom.active && event.target === mediaContainer) return;
  if (event.target === manualLink || mediaItems.length < 2 || event.target instanceof HTMLVideoElement || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key === 'Home' || event.key === 'End') {
    event.preventDefault();
    const target = event.key === 'Home' ? 0 : mediaItems.length - 1;
    if (target === activeIndex) return;
    activeIndex = target;
    render();
    if (strip.contains(event.target)) strip.children[activeIndex].focus({ preventScroll: true });
    return;
  }
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    move(event.key === 'ArrowLeft' ? -1 : 1, false);
    if (strip.contains(event.target)) {
      strip.children[activeIndex]?.focus({ preventScroll: true });
    }
  }
});
