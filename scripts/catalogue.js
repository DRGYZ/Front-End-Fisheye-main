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

// Validate before mounting either page so a malformed record uses the same
// retry control as a failed download, without leaving a partial portfolio.
export function validateCatalogue(catalogue) {
  if (!Array.isArray(catalogue?.photographers) || !Array.isArray(catalogue.media)) {
    throw new Error('Catalogue invalide');
  }
  const text = value => typeof value === 'string' && value.trim().length > 0;
  const id = value => Number.isSafeInteger(value) && value > 0;
  const price = value => Number.isFinite(value) && value >= 0;
  const artists = new Set();
  for (const person of catalogue.photographers) {
    if (!id(person?.id) || artists.has(person.id) || !price(person.price) ||
        ![person.name, person.city, person.country, person.tagline, person.portrait].every(text)) {
      throw new Error('Photographe invalide');
    }
    artists.add(person.id);
  }

  const references = new Set();
  for (const work of catalogue.media) {
    if (!id(work?.id) || !artists.has(work.photographerId) || !text(work.title) ||
        !text(work.image ?? work.video) || (work.image != null && work.video != null) ||
        !price(work.price) || !Number.isSafeInteger(work.likes) || work.likes < 0 ||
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
  maximumFractionDigits: 0,
});

export function dailyRate(price) {
  return euro.format(price) + ' / jour';
}

export function photographerTags(id) {
  return SPECIALTIES[id] ?? [];
}

export function photographerSpecialty(id) {
  return SPECIALTY_LABELS[id] ?? 'Photographie';
}
