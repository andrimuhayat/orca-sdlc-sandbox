import { test } from 'node:test';
import assert from 'node:assert/strict';
import { truncate } from '../../src/text.js';

test('truncate returns the text unchanged when its length is at most max', () => {
  assert.equal(truncate('hello', 5), 'hello');
  assert.equal(truncate('hello', 10), 'hello');
  assert.equal(truncate('', 1), '');
});

test('truncate cuts a longer text to its first max-1 characters plus U+2026, so the length is exactly max', () => {
  assert.equal(truncate('hello world', 5), 'hell…');
  assert.equal(truncate('hello world', 5).length, 5);
  assert.equal(truncate('hello', 1), '…');
  assert.equal(truncate('hello!', 5), 'hell…');
});

test('truncate throws RangeError for a max below 1, also when the text is empty or short', () => {
  for (const max of [0, -1]) {
    for (const text of ['hello world', 'hi', '']) {
      assert.throws(() => truncate(text, max), RangeError, `truncate(${JSON.stringify(text)}, ${max})`);
    }
  }
});
