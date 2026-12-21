// A browser may limit rapid URL changes, for example when holding an arrow
// key in the lightbox. Keep navigation and the explicit share controls usable.
export function updateVisit(url, state = history.state) {
  try {
    history.replaceState(state, '', url);
  } catch (error) {
    if (error.name !== 'SecurityError') throw error;
  }
}
