import { site } from './site';

const MAX = 60;

export function fitTitle(core) {
  const brand = site.name;
  const suffix = ` | ${brand}`;
  const clean = String(core || '').replace(/\s+/g, ' ').trim();
  if (!clean) {
    return { absolute: `${brand} – ${site.tagline}` };
  }
  if ((clean + suffix).length <= MAX) {
    return clean;
  }
  if (clean.length <= MAX) {
    return { absolute: clean };
  }
  return {
    absolute: `${clean.slice(0, MAX - 1).replace(/\s+\S*$/, '')}…`,
  };
}
