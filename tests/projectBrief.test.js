import { test } from 'node:test';
import assert from 'node:assert/strict';
import { projectBrief } from '../scripts/utils/projectBrief.js';

const fields = { firstName: ' Ada ', lastName: ' Test', email: 'demo@example.org', message: ' Ligne 1\nLigne 2 ' };

test('plain text brief preserves paragraphs and selected works', () => {
  assert.equal(projectBrief('Mimi', fields, ['A & B', 'Été']),
    'Projet pour Mimi\nAda Test · demo@example.org\n\nLigne 1\nLigne 2\n\nRéférences\n• A & B\n• Été');
});

test('general enquiry omits empty references', () => {
  assert.doesNotMatch(projectBrief('Mimi', fields, []), /Références/);
});
