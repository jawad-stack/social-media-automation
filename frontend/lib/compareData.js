import taplio from '../content/compare/postcadence-vs-taplio.json';
import buffer from '../content/compare/postcadence-vs-buffer.json';
import authoredup from '../content/compare/postcadence-vs-authoredup.json';

export const COMPARE_ITEMS = [taplio, buffer, authoredup];

export function getCompareBySlug(slug) {
  return COMPARE_ITEMS.find((item) => item.slug === slug) || null;
}
