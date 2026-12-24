import { createWorkSearch, relatedQueries } from '../scripts/utils/workSearch.js';
import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import { basename, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { directoryFrames, photographerTags, portfolioPath, mediaSources, portraitSources, validateCatalogue, videoInfo, selectionPrice, workDetails } from '../scripts/catalogue.js';

const root = new URL('../', import.meta.url);
const catalogue = JSON.parse(await readFile(new URL('data/photographers.json', root), 'utf8'));

async function assertFile(url) {
  const path = fileURLToPath(url);
  const entries = await readdir(dirname(path));
  assert.ok(entries.includes(basename(path)), 'Missing or misnamed file: ' + url.pathname);
  assert.ok((await stat(path)).size > 0, 'Empty file: ' + url.pathname);
}

test('each photographer and gallery item has an image or poster and a full asset', async () => {
  const photographerIds = new Set(catalogue.photographers.map((person) => person.id));
  for (const person of catalogue.photographers) {
    const { full, preview, thumbnail } = portraitSources(person);
    await assertFile(new URL(full, root));
    await assertFile(new URL(preview, root));
    await assertFile(new URL(thumbnail, root));
    if (person.cover) {
      assert.ok(
        catalogue.media.some((item) => item.photographerId === person.id && item.image === person.cover),
        'Cover must belong to ' + person.name,
      );
      await assertFile(new URL('assets/covers/' + person.id + '.webp', root));
    }
  }
  for (const media of catalogue.media) {
    assert.ok(photographerIds.has(media.photographerId), 'Unknown photographer for ' + media.title);
    assert.notEqual(Boolean(media.image), Boolean(media.video), 'Expected one media file for ' + media.title);
    const { full, preview, thumbnail } = mediaSources(media);
    await assertFile(new URL(full, root));
    await assertFile(new URL(preview, root));
    await assertFile(new URL(thumbnail, root));
  }
});

test('both pages reference existing scripts, styles and brand assets', async () => {
  for (const page of ['index.html', 'photographer.html']) {
    const url = new URL(page, root);
    const markup = await readFile(url, 'utf8');
    for (const [, reference] of markup.matchAll(/(?:href|src)="([^"#]+)"/g)) {
      await assertFile(new URL(reference, url));
    }
  }
});

test('catalogue records have unambiguous references and usable sorting data', () => {
  assert.equal(validateCatalogue(catalogue), catalogue);
  const photo = catalogue.media[0];
  const check = changes => validateCatalogue({ ...catalogue, media: [{ ...photo, ...changes }] });
  for (const changes of [{ previewSize: [128, 0] }, { previewSize: 'square' }, { likes: '2' }, { photographerId: 0 }, { date: null },
    { title: '' }, { title: '\u3164' }, { description: '\u200b' }, { description: ' ' }, { video: 'duplicate.mp4' }, { image: undefined }]) {
    assert.throws(() => check(changes), /Œuvre/);
  }
  assert.throws(() => validateCatalogue({ ...catalogue, media: [photo, photo] }), /double/);
});

test('rejects unusable portraits and duplicate artists before building the directory', () => {
  const person = catalogue.photographers[0];
  for (const photographers of [[null], [person, person], [{ ...person, portrait: '' }]]) {
    assert.throws(() => validateCatalogue({ photographers, media: [] }), /Photographe/);
  }
  assert.doesNotThrow(() => validateCatalogue({ photographers: [], media: [] }));
});

test('allows month precision but refuses nonexistent calendar days', () => {
  const check = date => validateCatalogue({ ...catalogue, media: [{ ...catalogue.media[0], date }] });
  for (const date of ['2013-02', '2018-02', '2024-02-29']) assert.doesNotThrow(() => check(date));
  for (const date of ['2018-02-30', '2023-02-29', '2024-13', '2024-05-00']) {
    assert.throws(() => check(date), /Œuvre/);
  }
});

test('work details preserve month precision and the calendar day', () => {
  const details = date => workDetails({ date, price: 70 }).replace(/\s/g, ' ');
  assert.equal(details('2013-02'), 'février 2013 · 70 €');
  assert.match(details('2020-03-01'), /^1 mars 2020 · 70 €/);
});

test('video labels use local file sizes and rounded playback durations', async () => {
  for (const item of catalogue.media.filter(work => work.video)) {
    const file = await stat(new URL(mediaSources(item).full, root));
    assert.equal(item.bytes, file.size);
    assert.match(videoInfo(item), /^\d+ s · [0-9,]+ Mo$/);
  }
  assert.equal(videoInfo({ seconds: 11, bytes: 1223798 }), '11 s · 1,2 Mo');
  assert.equal(videoInfo({}), 'MP4');
});

test('search combines French descriptions, authors, series and original titles', () => {
  const search = createWorkSearch(catalogue.photographers, catalogue.media);
  const titles = query => search(query).map(({ work }) => work.title);
  assert.deepEqual(titles('lac'), ['Boat Wonderer', 'Mountain and Lake']);
  assert.deepEqual(titles('MIMI mariage'), ['Seaside Wedding', 'Boulder Wedding', 'Benevides Wedding']);
  assert.deepEqual(titles('video montagne chevaux'), ['Wild horses in the mountains']);
  assert.deepEqual(titles('sport surfer'), ['Surfer']);
  assert.deepEqual(titles('ellie rose ski'), ['Skier']);
  assert.deepEqual(titles('  … '), []);
  assert.deepEqual(titles('inconnu'), []);
});

test('each work has a distinct description and is findable by title', () => {
  const search = createWorkSearch(catalogue.photographers, catalogue.media);
  assert.equal(new Set(catalogue.media.map(item => item.description)).size, catalogue.media.length);
  for (const work of catalogue.media) {
    assert(search(work.title).some(entry => entry.work === work && entry.theme), work.title);
  }
});

test('singular and plural subjects find the same works without shortening proper names', () => {
  const search = createWorkSearch(catalogue.photographers, catalogue.media);
  const hits = query => search(query).map(entry => entry.work.id);
  for (const [one, many] of [
    ['photo', 'photos'], ['video', 'vidéos'], ['lac', 'lacs'], ['mariage', 'mariages'],
    ['portrait', 'portraits'], ['cheval', 'chevaux'], ['animal', 'animaux'],
    ['montagne', 'montagnes'], ['oiseau', 'oiseaux'],
  ]) {
    assert.ok(hits(one).length, one);
    assert.deepEqual(hits(one), hits(many), one);
  }
  assert.equal(hits('photos').length, 53);
  assert.equal(hits('vidéos').length, 6);
  assert.equal(hits('photos vidéos').length, 0);
  assert.deepEqual(hits('vidéos chevaux montagnes'), hits('vidéo cheval montagne'));
  assert.ok(hits('vidéo cheval montagne').length);
  assert.equal(hits('Paris').length, 1);
});

test('French articles need not occur in the author, title or description', () => {
  const search = createWorkSearch(catalogue.photographers, catalogue.media);
  const hits = query => search(query).map(entry => entry.work.id);
  assert.equal(hits('photos de Mimi').length, 9);
  assert.deepEqual(hits('photos de Mimi'), hits('photos Mimi'));
  assert.deepEqual(hits('le lac'), hits('lac'));
  assert.deepEqual(hits('les vidéos des chevaux'), hits('vidéos chevaux'));
  assert.deepEqual(hits('l’architecture'), hits('architecture'));
});

test('the monochrome collection excludes colour films of black and white animals', () => {
  const search = createWorkSearch(catalogue.photographers, catalogue.media);
  const hits = search('En noir et blanc');
  assert.equal(hits.length, 7);
  assert(hits.every(entry => entry.work.description.includes('en noir et blanc')));
  assert.equal(search('portraits en noir et blanc').length, 5);
  assert.equal(search('chiot noir et blanc')[0].work.title, 'Cute puppy on sunset');
});

test('photographic shorthand combines with subjects and stays intact in suggestions', () => {
  const search = createWorkSearch(catalogue.photographers, catalogue.media);
  const hits = query => search(query).map(entry => entry.work.id);
  for (const alias of ['N&B', 'n / b', 'monochromes', 'en monochrome']) {
    assert.deepEqual(hits(alias), hits('en noir et blanc'));
    assert.equal(hits('portraits ' + alias).length, 5);
    assert.deepEqual(hits('chiot ' + alias), []);
  }
  assert.deepEqual(relatedQueries('lac N&B', search), [
    { text: 'lac', count: 2 }, { text: 'N&B', count: 7 },
  ]);
  assert.deepEqual(hits('photos en format carré'), hits('photos carrées'));
  assert.deepEqual(hits('vidéos en horizontal'), hits('vidéos horizontales'));
  assert.deepEqual(hits('format vertical'), hits('vertical'));
});

test('all six films describe the action independently of their posters', () => {
  const films = catalogue.media.filter(work => work.video);
  assert.equal(films.length, 6);
  for (const film of films) {
    assert.ok(film.scene.trim());
    assert.notEqual(film.scene, film.description);
  }
  const search = createWorkSearch(catalogue.photographers, catalogue.media);
  assert.deepEqual(search('crinière').map(entry => entry.work.title), ['Wooden sculpture of a horse']);
});

test('portfolio links keep rate order and only compatible directory categories', () => {
  const directory = { category: 'portrait-mode', byRate: true };
  assert.equal(portfolioPath(527, directory, 23134513),
    'photographer.html?id=527&oeuvre=23134513&categorie=portrait-mode&tarif=croissant');
  assert.equal(portfolioPath(195, directory, 95293534),
    'photographer.html?id=195&oeuvre=95293534&tarif=croissant');
  assert.equal(portfolioPath(195, { category: 'all' }), 'photographer.html?id=195');
});

test('nearby queries preserve French wording and count only actual alternatives', () => {
  const search = createWorkSearch(catalogue.photographers, catalogue.media);
  assert.deepEqual(relatedQueries('Les vidéos du lac', search), [
    { text: 'lac', count: 2 }, { text: 'vidéos', count: 6 },
  ]);
  assert.deepEqual(relatedQueries('lac en noir et blanc', search), [
    { text: 'lac', count: 2 }, { text: 'en noir et blanc', count: 7 },
  ]);
  assert.deepEqual(relatedQueries('lac xyzzy qqqq', search), []);
  assert.deepEqual(relatedQueries('la photo', search), []);
});

test('format queries match the whole frame and preserve portrait as a subject', () => {
  const search = createWorkSearch(catalogue.photographers, catalogue.media);
  for (const [format, adjective, total] of [
    ['horizontal', 'horizontales', 27], ['vertical', 'verticales', 31], ['carré', 'carrées', 1],
  ]) {
    const hits = search(format);
    assert.equal(hits.length, total);
    assert.deepEqual(search('photos ' + adjective), hits.filter(entry => entry.work.image));
    assert(hits.every(({ work: { previewSize: [w, h] } }) =>
      (w > h ? 'horizontal' : w === h ? 'carré' : 'vertical') === format));
  }
  assert.equal(search('vidéos horizontales').length, 6);
  assert.equal(search('vidéos verticales').length, 0);
  assert.equal(search('mariage horizontal').length, 1);
  assert.notDeepEqual(search('portrait'), search('vertical'));
});

test('all twelve specialty cards feature works from the corresponding series', () => {
  const subjects = {
    'portrait-mode': /^(portrait|fashion)_/i,
    'voyage-arch': /^(travel|architecture)_/i,
    'sport-evenement': /^(sport|event)_/i,
  };
  let count = 0;
  for (const artist of catalogue.photographers) {
    const works = catalogue.media.filter(item => item.photographerId === artist.id);
    for (const category of photographerTags(artist.id)) {
      const expected = works.filter(item => subjects[category].test(item.image ?? item.video));
      const frames = directoryFrames(artist, works, category);
      assert.equal(frames.length, Math.min(3, expected.length));
      assert.ok(frames.every(work => expected.includes(work)));
      assert.equal(new Set(frames).size, frames.length);
      count++;
    }
  }
  assert.equal(count, 12);
});

test('returning from global search can show an explicit work outside the selected series', () => {
  const person = catalogue.photographers.find(item => item.id === 243);
  const items = catalogue.media.filter(item => item.photographerId === person.id);
  const ids = preview => directoryFrames(person, items, 'voyage-arch', preview).map(item => item.id);
  assert.deepEqual(ids('2525345343'), [623534343, 625025343, 2525345343]);
  assert.deepEqual(ids('342550'), [623534343, 625025343]);
  assert.deepEqual(ids(), [623534343, 625025343]);
});

test('board price sums only selected works and keeps cents', () => {
  const board = new Set(catalogue.media.filter(work => work.photographerId === 243));
  assert.match(selectionPrice(board), /^480\s€$/);
  board.delete([...board].find(item => item.price === 60));
  assert.match(selectionPrice(board), /^420\s€$/);
  assert.match(selectionPrice([{ price: 4.25 }, { price: 1.21 }]), /^5,46\s€$/);
});
