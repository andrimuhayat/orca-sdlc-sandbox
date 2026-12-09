import { test } from 'node:test';
import assert from 'node:assert/strict';
import { slugify } from '../../src/slug.js';

test('slugify lowercases and trims its input', () => {
  assert.equal(slugify('  Hello World  '), 'hello-world');
  assert.equal(slugify('ABC'), 'abc');
  assert.equal(slugify('\t\nTodo 7\n'), 'todo-7');
});

test('slugify replaces each run of characters outside a-z and 0-9 with exactly one hyphen', () => {
  assert.equal(slugify('Foo___Bar  &  Baz 42'), 'foo-bar-baz-42');
  assert.equal(slugify('a---b'), 'a-b');
  assert.equal(slugify('a.b/c:d'), 'a-b-c-d');
  assert.equal(slugify('Crème Brûlée'), 'cr-me-br-l-e');
});

test('slugify keeps a string that is already a slug unchanged', () => {
  assert.equal(slugify('buy-milk-2'), 'buy-milk-2');
});

test('slugify strips leading and trailing hyphens', () => {
  assert.equal(slugify('--Hello!--'), 'hello');
  assert.equal(slugify('-a'), 'a');
  assert.equal(slugify('a-'), 'a');
  assert.equal(slugify('  ¿Qué?  '), 'qu');
});

test('slugify returns an empty string when no character in a-z or 0-9 remains', () => {
  for (const text of ['', ' !!! ', '---', '   ', 'é']) assert.equal(slugify(text), '', JSON.stringify(text));
});

test('slugify throws TypeError for a non-string argument', () => {
  for (const value of [undefined, null, 42, {}, [], ['a'], true, new String('a')]) {
    assert.throws(() => slugify(value), TypeError, String(value));
  }
  assert.throws(() => slugify(), TypeError);
});
