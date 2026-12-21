export function textElement(tag, className, text) {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

// Try the small local copy once. Never fetch the full original automatically.
export function previewFallback(image, thumbnail, unavailable) {
  image.addEventListener('error', () => {
    if (!thumbnail) return unavailable();
    image.addEventListener('error', unavailable, { once: true });
    image.src = thumbnail;
  }, { once: true });
}

// The photographer's name remains visible alongside each portrait.
export function portraitFallback(image, name, thumbnail) {
  previewFallback(image, thumbnail, () => {
    const initials = name.split(/\s+/).slice(0, 2).map(word => word[0]).join('');
    const monogram = textElement('span', 'monogram ' + image.className, initials);
    monogram.setAttribute('aria-hidden', 'true');
    image.replaceWith(monogram);
  });
}
