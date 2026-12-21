// Do not take over vertical scrolling, pinch gestures or native video controls.
export function swipeStep(start, end) {
  const horizontal = end.clientX - start.clientX;
  const vertical = end.clientY - start.clientY;
  if (Math.abs(horizontal) < 44 || Math.abs(horizontal) <= Math.abs(vertical) * 1.5) return 0;
  return horizontal < 0 ? 1 : -1;
}

export function enableSwipe(surface, move) {
  let start = null;
  let suppressClick = false;
  surface.addEventListener('pointerdown', event => {
    suppressClick = false;
    start = event.isPrimary && event.pointerType === 'touch' && !event.target.closest('video')
      ? event : null;
  });
  surface.addEventListener('pointercancel', () => { start = null; });
  surface.addEventListener('pointerup', event => {
    if (!start || event.pointerId !== start.pointerId) return;
    const step = swipeStep(start, event);
    start = null;
    if (!step) return;
    suppressClick = true;
    move(step);
  });
  surface.addEventListener('click', event => {
    if (suppressClick && event.detail) event.preventDefault();
    suppressClick = false;
  });
}
