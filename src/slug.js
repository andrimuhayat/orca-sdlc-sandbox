// Leading and trailing whitespace is a run outside a-z and 0-9, so stripping the outer hyphens also trims.
export function slugify(text) {
  if (typeof text !== 'string') throw new TypeError('slugify expects a string');
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
