export function closeOnBackdrop(dialog, allowClose = () => true) {
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    const outside =
      event.clientX < left || event.clientX > right ||
      event.clientY < top || event.clientY > bottom;
    if (outside && allowClose()) dialog.close();
  });
}
