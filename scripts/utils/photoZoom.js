// Enlarge the loaded photo in place. Native scrolling keeps touch panning,
// scrollbars and keyboard navigation independent of gallery swipes.
export function setupPhotoZoom(dialog, surface) {
  const button = dialog.querySelector('#photo-zoom');
  let drag;
  let mousePhoto;
  let center;
  // The available space changes on rotation and when the original replaces
  // a preview. Remember the point in the photo, independent of resolution.
  function remember() {
    // A queued scroll may run after layout but before ResizeObserver.
    if (!center || center.width !== surface.clientWidth || center.height !== surface.clientHeight) return;
    if (surface.scrollWidth > surface.clientWidth) {
      center.x = (surface.scrollLeft + surface.clientWidth / 2) / surface.scrollWidth;
    }
    if (surface.scrollHeight > surface.clientHeight) {
      center.y = (surface.scrollTop + surface.clientHeight / 2) / surface.scrollHeight;
    }
  }
  surface.addEventListener('scroll', remember);
  function fit() {
    if (!center) return;
    const photo = surface.querySelector('img');
    const ratio = photo.naturalWidth / photo.naturalHeight;
    const width = Math.min(surface.offsetWidth, surface.offsetHeight * ratio);
    surface.style.setProperty('--zoom-width', 2 * width + 'px');
    center.width = surface.clientWidth;
    center.height = surface.clientHeight;
    surface.scrollLeft = surface.scrollWidth * center.x - surface.clientWidth / 2;
    surface.scrollTop = surface.scrollHeight * center.y - surface.clientHeight / 2;
  }
  const resize = new ResizeObserver(fit);

  function restore() {
    drag = null;
    mousePhoto = null;
    center = null;
    resize.disconnect();
    surface.classList.remove('zoomed');
    surface.style.removeProperty('--zoom-width');
    surface.removeAttribute('tabindex');
    surface.removeAttribute('role');
    surface.removeAttribute('aria-label');
    button.setAttribute('aria-pressed', 'false');
    surface.scrollTo(0, 0);
  }

  function enlarge(x, y) {
    button.setAttribute('aria-pressed', 'true');
    surface.classList.add('zoomed');
    surface.tabIndex = 0;
    surface.setAttribute('role', 'region');
    surface.setAttribute('aria-label', 'Photo agrandie. Flèches pour explorer, Échap pour réduire.');
    center = { x, y };
    fit();
    resize.observe(surface, { box: 'border-box' });
    surface.focus();
  }

  button.addEventListener('click', () => {
    if (!center) return enlarge(0.5, 0.5);
    restore();
    button.focus();
  });

  // The image fills its box with object-fit: contain. Ignore letterboxing
  // and use the point in the actual photo, independent of preview size.
  surface.addEventListener('pointerdown', event => {
    mousePhoto = event.pointerType === 'mouse' && event.button === 0 &&
      !center && !button.hidden && event.target.tagName === 'IMG' ? event.target : null;
  });
  surface.addEventListener('click', event => {
    if (event.target !== mousePhoto || center || button.hidden) return;
    const photo = mousePhoto;
    mousePhoto = null;
    const box = photo.getBoundingClientRect();
    const scale = Math.min(box.width / photo.naturalWidth, box.height / photo.naturalHeight);
    const x = 0.5 + (event.clientX - box.left - box.width / 2) / (photo.naturalWidth * scale);
    const y = 0.5 + (event.clientY - box.top - box.height / 2) / (photo.naturalHeight * scale);
    if (x >= 0 && x <= 1 && y >= 0 && y <= 1) enlarge(x, y);
  });

  function dismiss(event) {
    if (!surface.matches('.zoomed')) return;
    event.preventDefault();
    restore();
    button.focus();
  }
  dialog.addEventListener('cancel', dismiss);
  dialog.addEventListener('keydown', event => {
    if (event.key === 'Escape') dismiss(event);
  });

  surface.addEventListener('pointerdown', event => {
    if (!surface.matches('.zoomed') || event.pointerType !== 'mouse' || event.button !== 0 ||
        event.target.tagName !== 'IMG') return;
    event.preventDefault();
    surface.focus({ preventScroll: true });
    surface.setPointerCapture(event.pointerId);
    drag = { x: surface.scrollLeft + event.clientX, y: surface.scrollTop + event.clientY };
  });
  surface.addEventListener('pointermove', event => {
    if (drag && surface.hasPointerCapture(event.pointerId)) {
      surface.scrollTo(drag.x - event.clientX, drag.y - event.clientY);
    }
  });
  surface.addEventListener('lostpointercapture', () => { drag = null; });

  return {
    remember,
    get active() { return surface.matches('.zoomed'); },
    enable() { button.hidden = false; },
    reset() {
      if (button === document.activeElement || surface === document.activeElement) {
        dialog.querySelector('#lightbox-close').focus({ preventScroll: true });
      }
      restore();
      button.hidden = true;
    },
  };
}
