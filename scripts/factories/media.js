import { mediaSources } from '../catalogue.js';

// Gallery cards stay cached through sorting and filtering. Promote their
// previews once, when close to view, with sizes matching the grid density.
const pending = new WeakMap();
const nearby = typeof IntersectionObserver === 'undefined' ? null :
  new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting || !target.isConnected) continue;
      nearby.unobserve(target);
      pending.get(target)?.();
      pending.delete(target);
    }
  }, { rootMargin: '300px 0px' });

export function mediaFactory(media, aboveFold = false) {
  const sources = mediaSources(media);

  function getCardDOM() {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'media-button';
    button.setAttribute('aria-label', (media.video ? 'Ouvrir la vidéo MP4 : ' : 'Ouvrir la photo : ') + media.title);
    button.setAttribute('aria-haspopup', 'dialog');

    const img = document.createElement('img');
    function loadPreview() {
      if (media.image) {
        img.sizes = 'auto, (max-width: 760px) 100vw, (max-width: 1024px) 50vw, 440px';
        img.srcset = sources.preview + ' 760w, ' + sources.full + ' 1600w';
      }
      img.src = sources.preview;
    }
    img.alt = '';
    img.addEventListener('error', () => {
      img.removeAttribute('srcset');
      img.src = sources.thumbnail;
    }, { once: true });
    img.loading = aboveFold ? 'eager' : 'lazy';
    img.decoding = 'async';
    if (aboveFold || !nearby) loadPreview();
    else {
      pending.set(img, loadPreview);
      nearby.observe(img);
    }
    button.append(img);

    const plate = document.createElement('span');
    plate.className = 'media-plate';
    plate.setAttribute('aria-hidden', 'true');
    button.append(plate);

    if (media.video) {
      const badge = document.createElement('span');
      badge.className = 'media-type-badge';
      badge.textContent = 'VIDÉO MP4';

      const play = document.createElement('span');
      play.className = 'media-play';
      play.textContent = '▶';
      play.setAttribute('aria-hidden', 'true');
      button.append(badge, play);
    }

    return button;
  }

  function getLightboxDOM() {
    if (media.video) {
      const video = document.createElement('video');
      video.src = sources.full;
      video.poster = sources.preview;
      video.controls = true;
      video.playsInline = true;
      video.preload = 'metadata';
      video.setAttribute('aria-label', media.title);
      return video;
    }

    const photo = document.createElement('img');
    photo.src = sources.full;
    photo.alt = media.title;
    photo.decoding = 'async';
    return photo;
  }

  return { getCardDOM, getLightboxDOM };
}
