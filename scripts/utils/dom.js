export function textElement(tag, className, text) {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

// Try the other local WebP once. Never fetch the full original automatically.
export function previewFallback(image, alternate, unavailable) {
  image.addEventListener('error', () => {
    if (!alternate) return unavailable();
    image.addEventListener('error', unavailable, { once: true });
    image.src = alternate;
  }, { once: true });
}

export function loadThumbnail(image, { thumbnail, preview }, unavailable = () => image.remove()) {
  image.loading = 'lazy';
  previewFallback(image, preview, unavailable);
  image.src = thumbnail;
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

export function selectOnFocus(field) {
  function selectLink() {
    requestAnimationFrame(() => {
      if (document.activeElement === field) field.select();
    });
  }
  field.addEventListener('focus', selectLink);
  field.addEventListener('click', selectLink);
}

export function setupShareLink(field) {
  const panel = field.closest('details');
  const copy = panel.querySelector('button');
  const status = panel.querySelector('[role=status]');
  let attempt = 0;
  function showMessage(message) {
    status.textContent = message;
    if (document.activeElement === copy) status.scrollIntoView({ block: 'nearest' });
  }
  function reset() {
    attempt++;
    status.textContent = '';
  }
  // A fast close and reopen can share a single native toggle event.
  panel.querySelector('summary').addEventListener('click', reset);
  panel.addEventListener('toggle', () => {
    if (!panel.open) reset();
  });
  copy.addEventListener('click', async () => {
    reset();
    const current = attempt;
    copy.focus({ preventScroll: true });
    try {
      await navigator.clipboard.writeText(field.value);
      if (current === attempt && panel.open) showMessage('Lien copié');
    } catch {
      if (current !== attempt || !panel.open) return;
      showMessage('Copiez le lien manuellement.');
      if (document.activeElement === copy) {
        field.focus();
        field.select();
      }
    }
  });

  selectOnFocus(field);

  // The same pair can be restored while an older permission request is pending.
  return value => {
    reset();
    field.value = value;
  };
}
