const catalogueURL = new URL('../data/photographers.json', import.meta.url);

export const CATEGORIES = [
  { id: 'all', label: 'Tous' },
  { id: 'portrait-mode', label: 'Portrait & Mode' },
  { id: 'voyage-arch', label: 'Voyage & Architecture' },
  { id: 'sport-evenement', label: 'Sport & Événement' },
];

const SPECIALTIES = {
  243: ['voyage-arch', 'portrait-mode', 'sport-evenement'],
  930: ['sport-evenement', 'voyage-arch'],
  82: ['portrait-mode', 'sport-evenement'],
  527: ['voyage-arch', 'portrait-mode'],
  925: ['portrait-mode', 'sport-evenement'],
  195: ['voyage-arch'],
};

const SPECIALTY_LABELS = {
  243: 'Portrait & Reportage',
  930: 'Sport & Architecture',
  82: 'Mode & Scènes artistiques',
  527: 'Voyage & Portrait',
  925: 'Événementiel & Mode',
  195: 'Architecture & Voyage',
};

export async function loadCatalogue() {
  const response = await fetch(catalogueURL, {
    cache: 'no-cache',
    signal: AbortSignal.timeout?.(10000),
  });
  if (!response.ok) throw new Error('Catalogue indisponible');
  return validateCatalogue(await response.json());
}

// Month precision is intentional where no reliable day was supplied.
// ISO strings sort within their month without inventing a capture day.
function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}(-\d{2})?$/.test(value)) return false;
  const full = value.length === 7 ? value + '-01' : value;
  const date = new Date(full);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === full;
}

// Letters, symbols and punctuation count. Blank fillers and isolated
// accents do not. This checks presence without rewriting anyone's text.
export function hasContent(value) {
  return typeof value === 'string' &&
    /[\p{L}\p{N}\p{P}\p{S}]/u.test(value.replace(/[\p{Default_Ignorable_Code_Point}\u2800]/gu, ''));
}

// Validate before mounting either page so a malformed record uses the same
// retry control as a failed download, without leaving a partial portfolio.
export function validateCatalogue(catalogue) {
  if (!Array.isArray(catalogue?.photographers) || !Array.isArray(catalogue.media)) {
    throw new Error('Catalogue invalide');
  }
  const positiveInteger = value => Number.isSafeInteger(value) && value > 0;
  const price = value => Number.isFinite(value) && value >= 0;
  const artists = new Set();
  for (const person of catalogue.photographers) {
    if (!positiveInteger(person?.id) || artists.has(person.id) || !price(person.price) ||
        ![person.name, person.city, person.country, person.tagline, person.portrait].every(hasContent)) {
      throw new Error('Photographe invalide');
    }
    artists.add(person.id);
  }

  const references = new Set();
  for (const work of catalogue.media) {
    if (!positiveInteger(work?.id) || !artists.has(work.photographerId) || !hasContent(work.title) || !hasContent(work.description) ||
        !hasContent(work.image ?? work.video) || (work.image != null && work.video != null) ||
        !price(work.price) || !Number.isSafeInteger(work.likes) || work.likes < 0 ||
        (work.previewSize != null && (!Array.isArray(work.previewSize) ||
          work.previewSize.length !== 2 || !work.previewSize.every(positiveInteger))) ||
        !validDate(work.date)) {
      throw new Error('Œuvre invalide');
    }
    const key = work.photographerId + ':' + work.id;
    if (references.has(key)) throw new Error('Référence en double');
    references.add(key);
  }
  return catalogue;
}

export function portraitSources({ portrait }) {
  return {
    full: 'assets/photographers/Photographers-List/' + encodeURIComponent(portrait),
    preview: 'assets/previews/portraits/' + encodeURIComponent(webpName(portrait)),
    thumbnail: 'assets/thumbs/portraits/' + encodeURIComponent(webpName(portrait)),
  };
}

// Both the asset build and responsive srcset use the same dimensions.
export function thumbnailSize({ previewSize }) {
  if (!previewSize) return [192, 128];
  const scale = 192 / Math.max(...previewSize);
  return previewSize.map(value => Math.max(1, Math.round(scale * value)));
}

export function workFormat({ previewSize }) {
  if (!previewSize) return '';
  const [width, height] = previewSize;
  return width === height ? 'carré' : width > height ? 'horizontal' : 'vertical';
}

// The supplied filenames identify the series even when the English title
// does not mention it (e.g. Jump! belongs to Sport).
export function workSeries(work) {
  return (work.image ?? work.video).split('_')[0].toLowerCase();
}

const categorySeries = new Map([
  ['portrait-mode', ['portrait', 'fashion']],
  ['voyage-arch', ['travel', 'architecture']],
  ['sport-evenement', ['sport', 'event']],
]);

export function directoryFrames(person, works, category, preview) {
  const relevant = categorySeries.get(category);
  const matches = relevant ? works.filter(item => relevant.includes(workSeries(item))) : works;
  const pool = matches.length ? matches : works;
  const cover = pool.find(item => (item.image ?? item.video) === person.cover);
  const frames = (cover ? [cover, ...pool.filter(item => item !== cover)] : pool).slice(0, 3);

  // A return from work search can refer to a different series. Show that
  // explicit choice alongside the first two relevant works.
  const returned = works.find(item => String(item.id) === preview);
  if (returned && !frames.includes(returned)) frames.splice(2, 1, returned);
  return frames;
}

export function mediaSources({ photographerId, image, video }) {
  const filename = image ?? video;
  return {
    full: 'assets/photographers/' + photographerId + '/' + encodeURIComponent(filename),
    preview: 'assets/previews/' + photographerId + '/' + encodeURIComponent(webpName(filename)),
    thumbnail: 'assets/thumbs/' + photographerId + '/' + encodeURIComponent(webpName(filename)),
  };
}

function webpName(filename) {
  return filename.replace(/\.[^.]+$/, '.webp');
}

const euro = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

// The catalogue has both day- and month-precision dates. Format in UTC so
// opening a portfolio west of Greenwich never shifts a work to the prior day.
const month = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', month: 'long', year: 'numeric' });
const day = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });

const megabytes = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });

// Show the cost of playback without making a metadata request for every film.
export function videoInfo(media) {
  if (!Number.isSafeInteger(media.seconds) || !Number.isSafeInteger(media.bytes) ||
      media.seconds <= 0 || media.bytes <= 0) return 'MP4';
  return media.seconds + ' s · ' + megabytes.format(media.bytes / 1e6) + ' Mo';
}

export function workPrice(work) {
  return euro.format(work.price);
}

// The photographer's day rate is independent of the works on a board.
export function selectionPrice(works) {
  let cents = 0;
  for (const work of works) cents += Math.round(work.price * 100);
  return euro.format(cents / 100);
}

export function workDetails(work) {
  const format = work.date.length === 7 ? month : day;
  return format.format(new Date(work.date)) + ' · ' + workPrice(work);
}

export function dailyRate(price) {
  return euro.format(price) + ' / jour';
}

export function photographerTags(id) {
  return SPECIALTIES[id] ?? [];
}

// A global search or an artist switch can leave the active category.
// Only carry directory choices that still allow a return to this person.
export function portfolioPath(id, { category, byRate }, workId) {
  const params = new URLSearchParams({ id });
  if (workId != null) params.set('oeuvre', workId);
  if (photographerTags(id).includes(category)) params.set('categorie', category);
  if (byRate) params.set('tarif', 'croissant');
  return 'photographer.html?' + params;
}

export function photographerSpecialty(id) {
  return SPECIALTY_LABELS[id] ?? 'Photographie';
}
