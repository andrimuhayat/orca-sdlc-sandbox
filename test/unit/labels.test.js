import { test } from 'node:test';
import assert from 'node:assert/strict';
import { labelKey } from '../../src/labels.js';

test('labelKey returns "label:" followed by the slug of the name', () => {
  assert.equal(labelKey('Home Office'), 'label:home-office');
  assert.equal(labelKey('  Urgent!! '), 'label:urgent');
  assert.equal(labelKey('buy-milk-2'), 'label:buy-milk-2');
});

test('labelKey throws RangeError when the slug of the name is empty', () => {
  for (const name of ['', ' !!! ', '---', 'é']) {
    assert.throws(() => labelKey(name), RangeError, JSON.stringify(name));
  }
});

test('labelKey throws the TypeError of slugify for a non-string name', () => {
  for (const name of [42, undefined, null, {}, ['a']]) {
    assert.throws(() => labelKey(name), { name: 'TypeError', message: 'slugify expects a string' }, String(name));
  }
  assert.throws(() => labelKey(), TypeError);
});
