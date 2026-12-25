import { loadThumbnail } from './dom.js';
import { updateVisit } from './history.js';
import { mediaSources, portfolioPath, workFormat, workPrice, workSeries } from '../catalogue.js';
import { closeOnBackdrop } from './dialog.js';

function words(text) {
  return text.toLowerCase().replaceAll('œ', 'oe').normalize('NFD')
    .replace(/\p{M}/gu, '').match(/[\p{L}\d]+/gu) ?? [];
}

// Normalize the collection's subject vocabulary only. A blanket rule
// dropping the last s would change names such as Paris and Buenos Aires.
const subjects = new Map([
  ['chevaux', 'cheval'], ['animaux', 'animal'], ['oiseaux', 'oiseau'],
  ['bateaux', 'bateau'], ['yeux', 'oeil'],
]);
for (const word of [
  'photo', 'video', 'mariage', 'portrait', 'voyage', 'evenement', 'sport',
  'montagne', 'lac', 'pont', 'concert', 'plage', 'ville', 'rue', 'tour',
  'chien', 'chiot', 'modele', 'femme', 'homme', 'enfant', 'couple', 'arbre',
]) subjects.set(word + 's', word);

for (const [format, variants] of [
  ['vertical', ['verticale', 'verticales', 'verticaux']],
  ['horizontal', ['horizontale', 'horizontales', 'horizontaux']],
  ['carre', ['carree', 'carrees', 'carres']],
]) {
  for (const word of variants) subjects.set(word, format);
}

const articles = new Set(['le', 'la', 'les', 'du', 'de', 'des', 'un', 'une', 'au', 'aux', 'd', 'l']);

function searchWords(text) {
  return words(text).map(word => subjects.get(word) ?? word);
}

// Keep photographic terms together when offering a broader search.
// Preserve the visitor's wording for the buttons, including accents.
function queryTerms(query) {
  const pattern = /\b(en\s+noir\s+et\s+blanc|(?:en\s+)?(?:monochromes?|n\s*[&/]\s*b))\b|[\p{L}\d][\p{L}\p{M}\d]*/giu;
  const groups = [];
  for (const [text, monochrome] of query.matchAll(pattern)) {
    const [word] = searchWords(text);
    // Ignore format qualifiers only when they introduce a known shape.
    if (['vertical', 'horizontal', 'carre'].includes(word)) {
      if (groups.at(-1)?.word === 'format') groups.pop();
      if (groups.at(-1)?.word === 'en') groups.pop();
    }
    groups.push({ text, word, monochrome: Boolean(monochrome) });
  }
  const content = groups.filter(group => !articles.has(group.word));
  return content.length ? content : groups;
}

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
    const theme = series.get(workSeries(work));
    const terms = searchWords([name, work.title, work.description, work.scene, type, theme, workFormat(work)].join(' '));
    const monochrome = work.description.toLowerCase().includes('en noir et blanc');
    return { work, name, type, theme, terms, monochrome };
  });
  return (query, previous) => {
    if (previous) return entries.filter(entry => previous.has(workKey(entry.work)));
    let monochromeOnly = false;
    const tokens = [];
    for (const group of queryTerms(query)) {
      // A black and white animal in a colour film can still match
      // “chiot noir et blanc”, unlike “chiot en noir et blanc”.
      if (group.monochrome) {
        monochromeOnly = true;
      } else {
        tokens.push(group.word);
      }
    }
    if (!tokens.length && !monochromeOnly) return [];
    return entries.filter(({ terms, monochrome }) => (!monochromeOnly || monochrome) &&
      tokens.every(token => terms.some(term => token.length < 4 ? term === token : term.startsWith(token))));
  };
}

// Relax one subject at a time, keeping the monochrome treatment intact.
// Use the real search for counts, including plurals and prefix matches.
export function relatedQueries(query, search) {
  const terms = queryTerms(query).map(group => group.text);
  if (terms.length < 2) return [];
  const choices = new Set(terms.map((_, i) => terms.filter((_, j) => i !== j).join(' ')));
  return Array.from(choices, text => ({ text, count: search(text).length }))
    .filter(choice => choice.count > 0)
    .sort((a, b) => a.count - b.count)
    .slice(0, 3);
}

function workKey(work) {
  return work.photographerId + ':' + work.id;
}

export function setupWorkSearch(photographers, media, directory) {
  const dialog = document.getElementById('work-search');
  const input = document.getElementById('work-query');
  const count = document.getElementById('search-count');
  const hits = document.getElementById('search-hits');
  const artist = document.getElementById('search-artist');
  const price = document.getElementById('search-price');
  const reset = document.getElementById('search-reset');
  let byPrice = false;
  let shape = '';
  let results = [];
  let restored = false;
  const template = document.getElementById('search-hit');
  const search = createWorkSearch(photographers, media);
  const formats = document.getElementById('search-formats');
  const examples = dialog.querySelector('.search-examples');
  const suggestions = document.getElementById('search-suggestions');

  function applyQuery(text) {
    input.value = text;
    render();
    input.focus();
    input.select();
  }

  // Use the same search for counts and activation. Fetch the six small
  // covers only when the visitor first opens the empty search.
  function showSubjects() {
    if (examples.childElementCount) return;
    for (const [subject, cover] of [
      ['Mariage', 65235234], ['Lac', 95293534], ['En noir et blanc', 34513453],
      ['Vidéos', 394583434], ['Architecture', 777723343], ['Sport', 235343222],
    ]) {
      const results = search(subject);
      if (!results.length) continue;
      const { work } = results.find(entry => entry.work.id === cover) ?? results[0];
      const button = document.createElement('button');
      button.type = 'button';
      const image = document.createElement('img');
      image.alt = '';
      // Keep browsing light when the thumbnail store is offline.
      image.addEventListener('error', () => image.remove(), { once: true });
      image.src = mediaSources(work).thumbnail;
      const label = document.createElement('span');
      label.textContent = subject;
      const total = document.createElement('small');
      total.textContent = results.length;
      button.append(image, label, total);
      button.addEventListener('click', () => applyQuery(subject));
      examples.append(button);
    }
  }

  // The same three controls launch a search or narrow the current
  // artist's results. Keep their nodes in place for keyboard navigation.
  const shapes = ['Vertical', 'Horizontal', 'Carré'];
  for (const label of shapes) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'filter-pill';
    button.dataset.shape = label;
    button.addEventListener('click', () => {
      if (!results.length) return applyQuery(label);
      setFormat(shape === label ? '' : label, artist.value);
    });
    formats.append(button);
  }

  function refineFormat(matches) {
    const counts = new Map();
    const available = matches.length ? matches.map(entry => entry.work) : media;
    for (const work of available) {
      const format = workFormat(work);
      counts.set(format, (counts.get(format) ?? 0) + 1);
    }
    formats.hidden = !shape && matches.length > 0 && counts.size < 2;
    for (const button of formats.children) {
      const label = button.dataset.shape;
      const count = counts.get(label.toLowerCase()) ?? 0;
      button.hidden = !count;
      button.textContent = label + ' · ' + count;
      if (matches.length) button.setAttribute('aria-pressed', String(shape === label));
      else button.removeAttribute('aria-pressed');
    }
    return shape ? matches.filter(entry => workFormat(entry.work) === shape.toLowerCase()) : matches;
  }

  function render(previous, photographer = '', format = '') {
    results = search(input.value, previous);
    restored = Boolean(previous);
    setFormat(format, photographer);
  }

  // Count each filter against the other one. Keep an active filter
  // removable even if the remaining works have just one artist or shape.
  function setFormat(format, photographer) {
    shape = shapes.includes(format) && results.some(({ work }) => workFormat(work) === format.toLowerCase())
      ? format : '';
    const totals = new Map();
    for (const { work } of results) {
      if (shape && workFormat(work) !== shape.toLowerCase()) continue;
      const id = work.photographerId;
      totals.set(id, (totals.get(id) ?? 0) + 1);
    }
    artist.hidden = !results.some(({ work }) => work.photographerId !== results[0].work.photographerId);
    artist.replaceChildren(new Option('Tous les photographes', ''),
      ...photographers.filter(person => totals.has(person.id)).map(person =>
        new Option(person.name + ' · ' + totals.get(person.id), String(person.id))));
    if (!artist.hidden && totals.has(Number(photographer))) artist.value = photographer;
    showResults();
  }

  // On Back the private query stays blank. Native search clear buttons
  // are then unavailable, so give the visitor a way back to all subjects.
  reset.addEventListener('click', () => {
    byPrice = false;
    applyQuery('');
    if (history.state?.searchResults) updateVisit(location.href, { ...history.state, searchResults: null });
  });
  artist.addEventListener('change', showResults);
  price.addEventListener('click', () => {
    byPrice = !byPrice;
    showResults();
  });

  function showResults() {
    artist.nextElementSibling.textContent = artist.selectedOptions[0].textContent;
    const byArtist = artist.value
      ? results.filter(entry => String(entry.work.photographerId) === artist.value)
      : results.slice();
    const matches = refineFormat(byArtist);
    // Stable ties retain catalogue order. Don't mutate the original list
    // when the visitor switches back or narrows the search to one artist.
    price.hidden = !matches.some(entry => entry.work.price !== matches[0].work.price);
    price.setAttribute('aria-pressed', String(byPrice));
    if (byPrice) matches.sort((a, b) => a.work.price - b.work.price);
    const total = matches.length;
    const choices = !total && !restored ? relatedQueries(input.value, search) : [];
    suggestions.replaceChildren(...choices.map(({ text, count }) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'filter-pill';
      button.textContent = text + ' · ' + count + (count === 1 ? ' œuvre' : ' œuvres');
      button.addEventListener('click', () => applyQuery(text));
      return button;
    }));
    reset.hidden = !restored && !input.value && !byPrice;
    examples.hidden = total > 0;
    if (!total) showSubjects();
    count.textContent = restored ? 'Résultats précédents · ' + total
      : !input.value.trim() ? media.length + ' œuvres à explorer'
      : choices.length ? 'Aucune œuvre trouvée. Essayez une recherche plus large.'
      : !total ? 'Aucune œuvre trouvée. Essayez un autre mot.'
        : total === 1 ? '1 œuvre trouvée' : total + ' œuvres trouvées';
    hits.scrollTop = 0;
    const rows = matches.map(resultRow);
    if (hits.childElementCount !== rows.length || rows.some((row, i) => row !== hits.children[i])) {
      hits.replaceChildren(...rows);
    }
  }

  // The directory behind the modal is inert. Reuse its public links and
  // decoded thumbnails for this search only, then rebuild on the next visit.
  const rowCache = new Map();
  function resultRow({ work, name, type, theme }) {
    if (rowCache.has(work)) return rowCache.get(work);
    const row = template.content.firstElementChild.cloneNode(true);
    const link = row.querySelector('a');
    link.href = portfolioPath(work.photographerId, directory(), work.id);
    link.dataset.work = workKey(work);
    const image = row.querySelector('img');
    loadThumbnail(image, mediaSources(work), () => {
      image.remove();
      if (rowCache.get(work) === row) rowCache.delete(work);
    });
    row.querySelector('strong').textContent = work.title;
    row.querySelector('small').textContent = [name, type, theme, workFormat(work), workPrice(work)].filter(Boolean).join(' · ');
    row.querySelector('span span').textContent = work.scene || work.description;
    rowCache.set(work, row);
    return row;
  }

  // Save only public references on a same-tab visit. Never write the text
  // typed into the field, and rebuild links from the validated catalogue.
  hits.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const ids = results.map(entry => workKey(entry.work));
    updateVisit(location.href, { ...history.state, searchResults: { ids, active: link.dataset.work, artist: artist.value, byPrice, shape } });
  });

  closeOnBackdrop(dialog);
  const open = document.getElementById('open-search');
  open.addEventListener('click', () => {
    rowCache.clear();
    render(undefined, artist.value, shape);
    dialog.showModal();
    input.select();
  });
  input.addEventListener('input', () => render());
  input.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.isComposing) {
      event.preventDefault();
      dialog.close();
    }
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (['Enter', 'ArrowDown'].includes(event.key) && !event.isComposing && hits.firstElementChild) {
      event.preventDefault();
      hits.querySelector('a')?.focus();
    }
  });

  hits.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const row = event.target.closest('li');
    if (!row) return;
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      const target = event.key === 'Home' ? hits.firstElementChild : hits.lastElementChild;
      target.querySelector('a').focus();
      return;
    }
    if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
    const destination = event.key === 'ArrowUp'
      ? row.previousElementSibling?.querySelector('a') ?? input
      : row.nextElementSibling?.querySelector('a');
    if (destination) {
      event.preventDefault();
      destination.focus();
    }
  });

  const saved = history.state?.searchResults;
  if (Array.isArray(saved?.ids) && performance.getEntriesByType('navigation')[0]?.type === 'back_forward') {
    input.value = '';
    byPrice = saved.byPrice === true;
    render(new Set(saved.ids), saved.artist, saved.shape);
    const selected = Array.from(hits.querySelectorAll('a')).find(link => link.dataset.work === saved.active);
    if (selected) {
      open.focus({ preventScroll: true });
      dialog.showModal();
      selected.focus();
    }
  }
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    rowCache.clear();
    if (history.state?.searchResults) {
      updateVisit(location.href, { ...history.state, searchResults: null });
    }
  });
}
