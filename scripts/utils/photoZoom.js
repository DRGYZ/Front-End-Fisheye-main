// Enlarge the loaded photo in place. Native scrolling keeps touch panning,
// scrollbars and keyboard navigation independent of gallery swipes.
export function setupPhotoZoom(dialog, surface) {
  const button = dialog.querySelector('#photo-zoom');
  let drag;
  function fit() {
    const photo = surface.querySelector('img');
    const ratio = photo.naturalWidth / photo.naturalHeight;
    const width = Math.min(surface.offsetWidth, surface.offsetHeight * ratio);
    surface.style.setProperty('--zoom-width', 2 * width + 'px');
    surface.scrollLeft = (surface.scrollWidth - surface.clientWidth) / 2;
    surface.scrollTop = (surface.scrollHeight - surface.clientHeight) / 2;
  }
  const resize = new ResizeObserver(fit);

  function restore() {
    drag = null;
    resize.disconnect();
    surface.classList.remove('zoomed');
    surface.style.removeProperty('--zoom-width');
    surface.removeAttribute('tabindex');
    surface.removeAttribute('role');
    surface.removeAttribute('aria-label');
    button.setAttribute('aria-pressed', 'false');
    surface.scrollTo(0, 0);
  }

  button.addEventListener('click', () => {
    if (surface.matches('.zoomed')) {
      restore();
      button.focus();
      return;
    }
    button.setAttribute('aria-pressed', 'true');
    surface.classList.add('zoomed');
    surface.tabIndex = 0;
    surface.setAttribute('role', 'region');
    surface.setAttribute('aria-label', 'Photo agrandie. Flèches pour explorer, Échap pour réduire.');
    fit();
    resize.observe(surface, { box: 'border-box' });
    surface.focus();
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
