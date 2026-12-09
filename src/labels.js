import { slugify } from './slug.js';

export function labelKey(name) {
  const slug = slugify(name);
  if (slug === '') throw new RangeError('label name has no slug characters');
  return `label:${slug}`;
}
