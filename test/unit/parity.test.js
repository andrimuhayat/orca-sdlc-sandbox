import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isEven } from '../../src/parity.js';

test('isEven returns true for even integers', () => {
  for (const n of [0, 2, -4, 1000]) {
    assert.equal(isEven(n), true, `isEven(${n})`);
  }
});

test('isEven returns false for odd integers', () => {
  for (const n of [1, -1, 7, 999]) {
    assert.equal(isEven(n), false, `isEven(${n})`);
  }
});

test('isEven throws TypeError for a non-integer number', () => {
  for (const n of [1.5, NaN, Infinity]) {
    assert.throws(() => isEven(n), TypeError, `isEven(${n})`);
  }
});

test('isEven throws TypeError for a non-number argument', () => {
  for (const n of ['2', null, undefined, 2n, {}]) {
    assert.throws(() => isEven(n), TypeError, `isEven(${typeof n})`);
  }
});
