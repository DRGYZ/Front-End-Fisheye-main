import { mediaSources } from '../catalogue.js';
import { closeOnBackdrop } from './dialog.js';

function words(text) {
  return text.toLowerCase().replaceAll('œ', 'oe').normalize('NFD')
    .replace(/\p{M}/gu, '').match(/[\p{L}\d]+/gu) ?? [];
}

// The supplied filenames identify the series even when the English title
// does not mention it (e.g. Jump! belongs to Sport).
const series = new Map([
  ['fashion', 'Mode'], ['event', 'Événement'], ['animals', 'Animaux'],
  ['travel', 'Voyage'], ['sport', 'Sport'], ['architecture', 'Architecture'],
  ['portrait', 'Portrait'], ['art', 'Art'],
]);

// Search across the collection. Short words such as "lac" should not
// match an unrelated word containing those letters.
export function createWorkSearch(photographers, media) {
  const names = new Map(photographers.map(person => [person.id, person.name]));
  const entries = media.map(work => {
    const name = names.get(work.photographerId);
    const type = work.video ? 'Vidéo' : 'Photo';
    const theme = series.get((work.image ?? work.video).split('_')[0].toLowerCase());
    const terms = words([name, work.title, work.description, type, theme].join(' '));
    return { work, name, type, theme, terms };
  });
  return query => {
    const tokens = words(query);
    if (!tokens.length) return [];
    return entries.filter(({ terms }) => tokens.every(token =>
      terms.some(term => token.length < 4 ? term === token : term.startsWith(token))));
  };
}

export function setupWorkSearch(photographers, media) {
  const dialog = document.getElementById('work-search');
  const input = document.getElementById('work-query');
  const count = document.getElementById('search-count');
  const hits = document.getElementById('search-hits');
  const template = document.getElementById('search-hit');
  const search = createWorkSearch(photographers, media);

  function render() {
    const matches = search(input.value);
    const total = matches.length;
    count.textContent = !input.value.trim() ? media.length + ' œuvres à explorer'
      : !total ? 'Aucune œuvre trouvée. Essayez un autre mot.'
        : total === 1 ? '1 œuvre trouvée' : total + ' œuvres trouvées';
    hits.replaceChildren(...matches.map(({ work, name, type, theme }) => {
      const row = template.content.firstElementChild.cloneNode(true);
      const link = row.querySelector('a');
      const url = new URL('photographer.html', location.href);
      url.searchParams.set('id', work.photographerId);
      url.searchParams.set('oeuvre', work.id);
      link.href = url.href;
      row.querySelector('img').src = mediaSources(work).thumbnail;
      row.querySelector('strong').textContent = work.title;
      row.querySelector('small').textContent = [name, type, theme].filter(Boolean).join(' · ');
      row.querySelector('span span').textContent = work.description;
      return row;
    }));
  }

  closeOnBackdrop(dialog);
  document.getElementById('open-search').addEventListener('click', () => {
    render();
    dialog.showModal();
    input.select();
  });
  for (const button of dialog.querySelectorAll('.search-examples button')) {
    button.addEventListener('click', () => {
      input.value = button.textContent;
      render();
      input.select();
    });
  }
  input.addEventListener('input', render);
  input.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.isComposing) {
      event.preventDefault();
      dialog.close();
    }
    if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      hits.querySelector('a')?.focus();
    }
  });
}
