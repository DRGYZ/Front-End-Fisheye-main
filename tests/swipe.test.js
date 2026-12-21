import { test } from 'node:test';
import assert from 'node:assert/strict';
import { swipeStep } from '../scripts/utils/swipe.js';

test('swiping left advances and swiping right goes back', () => {
  const origin = { clientX: 100, clientY: 100 };
  assert.equal(swipeStep(origin, { clientX: 30, clientY: 110 }), 1);
  assert.equal(swipeStep(origin, { clientX: 172, clientY: 100 }), -1);
});

test('small movements, diagonals and scrolling do not navigate', () => {
  const origin = { clientX: 100, clientY: 100 };
  for (const [clientX, clientY] of [[108, 108], [144, 156], [102, 310]]) {
    assert.equal(swipeStep(origin, { clientX, clientY }), 0);
  }
});
