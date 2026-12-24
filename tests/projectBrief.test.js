import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diptychLink, projectBrief, restoreReferences } from '../scripts/utils/projectBrief.js';

const fields = { firstName: ' Ada ', lastName: ' Test', email: 'demo@example.org', message: ' Ligne 1\nLigne 2 ' };

test('plain text brief preserves paragraphs and selected works', () => {
  assert.equal(projectBrief('Mimi', fields, [
    { photographerId: 243, id: 1, title: 'A & B' }, { photographerId: 243, id: 2, title: 'Été' },
  ], 'https://example.org/studio/photographer.html?id=243&tracking=test#gallery'),
    'Projet pour Mimi\nAda Test · demo@example.org\n\nLigne 1\nLigne 2\n\nRéférences\nRevoir la sélection complète\nhttps://example.org/studio/photographer.html?id=243&references=1%2C2\n\n• A & B\n  https://example.org/studio/photographer.html?id=243&oeuvre=1\n• Été\n  https://example.org/studio/photographer.html?id=243&oeuvre=2');
});

test('general enquiry omits empty references', () => {
  assert.doesNotMatch(projectBrief('Mimi', fields, []), /Références/);
});

test('restore only exact IDs from this portfolio once, in the chosen order', () => {
  const works = [{ id: 1 }, { id: 2 }];
  assert.deepEqual(restoreReferences('2,90,,01,2,1.0,1', works), [works[1], works[0]]);
  assert.deepEqual(restoreReferences('3,01,1e0', works), []);
});

test('notes follow work IDs and never enter a shared URL', () => {
  const works = [2, 1].map(id => ({ id, photographerId: 243, title: 'Image ' + id }));
  const brief = projectBrief('Mimi', {
    ...fields, 'note-1': ' Cadrage\r\nLumière ', 'note-2': '  ', 'note-3': 'Oubliée',
  }, works, 'https://example.org/');
  assert.ok(brief.includes('Image 2\n  https:'));
  assert.ok(brief.includes('Image 1\n  Cadrage\n  Lumière\n  https:'));
  assert.doesNotMatch(brief, /Oubliée|https:[^\n]*Cadrage/);
});

test('a diptych shares only the displayed pair in viewing order', () => {
  const works = [3, 1, 2].map(id => ({ id, photographerId: 243, note: 'Private' }));
  assert.equal(diptychLink([works[2], works[0]], 'https://example.org/studio/photographer.html?id=243&references=3,1,2&oeuvre=1#notes'),
    'https://example.org/studio/photographer.html?id=243&references=2%2C3&vue=diptyque');
});
