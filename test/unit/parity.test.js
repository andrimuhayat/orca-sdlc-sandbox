import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isEven } from '../../src/parity.js';

const EVEN_INTEGERS = [0, 2, -4, 1000];
const ODD_INTEGERS = [1, -1, 7, 999];
const NON_INTEGER_NUMBERS = [1.5, NaN, Infinity];
const NON_NUMBERS = [
  ['a numeric string', '2'],
  ['null', null],
  ['undefined', undefined],
  ['a bigint', 2n],
  ['an object', {}],
];

for (const n of EVEN_INTEGERS) {
  test(`isEven returns true for the even integer ${n}`, () => {
    assert.equal(isEven(n), true);
  });
}

for (const n of ODD_INTEGERS) {
  test(`isEven returns false for the odd integer ${n}`, () => {
    assert.equal(isEven(n), false);
  });
}

for (const n of NON_INTEGER_NUMBERS) {
  test(`isEven throws TypeError for the non-integer number ${n}`, () => {
    assert.throws(() => isEven(n), TypeError);
  });
}

for (const [label, value] of NON_NUMBERS) {
  test(`isEven throws TypeError for ${label}`, () => {
    assert.throws(() => isEven(value), TypeError);
  });
}
