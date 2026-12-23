import { loadCatalogue } from '../catalogue.js';

// Retry the data request only. Page initialization runs once after a successful read.
export async function catalogueWithRetry(status) {
  const loading = status.textContent;
  let retry;
  for (;;) {
    try {
      const catalogue = await loadCatalogue();
      retry?.remove();
      if (document.activeElement === status) document.getElementById('main').focus();
      return catalogue;
    } catch {
      status.textContent = 'Le catalogue est indisponible. Vérifiez votre connexion.';
      if (!retry) {
        retry = document.createElement('button');
        retry.type = 'button';
        retry.textContent = 'Réessayer';
        retry.className = 'filter-pill';
        status.after(retry);
      }
      retry.hidden = false;
      if (document.activeElement === status) retry.focus();
      await new Promise(resolve => retry.addEventListener('click', resolve, { once: true }));
      status.textContent = loading;
      status.tabIndex = -1;
      status.focus();
      retry.hidden = true;
    }
  }
}
