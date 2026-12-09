export function isEven(n) {
  if (!Number.isInteger(n)) {
    throw new TypeError('isEven expects an integer');
  }
  return n % 2 === 0;
}
