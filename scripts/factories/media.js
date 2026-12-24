import { previewFallback, textElement } from '../utils/dom.js';
import { mediaSources, videoInfo } from '../catalogue.js';
import { whenNearby } from '../utils/nearby.js';

export function mediaFactory(media, aboveFold = false) {
  const sources = mediaSources(media);

  function getCardDOM() {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'media-button';
    button.setAttribute('aria-label', (media.video ? 'Ouvrir la vidéo MP4 (' + videoInfo(media) + ') : ' : 'Ouvrir la photo : ') + media.title);
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-description', media.description);

    const img = document.createElement('img');
    function loadPreview() {
      // Even at 3x pixel density the grid should not fetch the original.
      // Reserve that request for an explicit full-screen view.
      img.src = sources.preview;
    }
    img.alt = '';
    previewFallback(img, sources.thumbnail, () => {
      img.replaceWith(textElement('span', 'media-description', media.description));
    });
    img.loading = aboveFold ? 'eager' : 'lazy';
    img.decoding = 'async';
    if (aboveFold) loadPreview();
    else whenNearby(img, loadPreview);
    button.append(img);

    const plate = document.createElement('span');
    plate.className = 'media-plate';
    plate.setAttribute('aria-hidden', 'true');
    button.append(plate);

    if (media.video) {
      const badge = document.createElement('span');
      badge.className = 'media-type-badge';
      badge.textContent = videoInfo(media);

      const play = document.createElement('span');
      play.className = 'media-play';
      play.textContent = '▶';
      play.setAttribute('aria-hidden', 'true');
      button.append(badge, play);
    }

    return button;
  }

  function getLightboxDOM({ previewOnly = false } = {}) {
    if (media.video) {
      const video = document.createElement('video');
      video.preload = 'none';
      video.src = sources.full;
      video.poster = sources.preview;
      video.controls = true;
      video.playsInline = true;
      video.setAttribute('aria-label', media.title);
      video.setAttribute('aria-description', media.scene || 'Affiche · ' + media.description);
      return video;
    }

    const photo = document.createElement('img');
    photo.src = previewOnly ? sources.preview : sources.full;
    photo.alt = media.description;
    photo.decoding = 'async';
    return photo;
  }

  return { getCardDOM, getLightboxDOM };
}
