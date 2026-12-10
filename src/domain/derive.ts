import type { Breed, CoatBucket, Range, SizeBand } from './types';

export const SIZE_BANDS_KG = { small: 10, medium: 25, large: 45 } as const;

export const SIZE_BANDS_CM = { small: 38, medium: 53, large: 66 } as const;

function midpoint(r: Range | null): number | null {
  return r ? (r.min + r.max) / 2 : null;
}

function average(values: (number | null)[]): number | null {
  const nums = values.filter((v): v is number => v !== null);
  if (nums.length === 0) return null;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function band(value: number, t: { small: number; medium: number; large: number }): SizeBand {
  if (value < t.small) return 'small';
  if (value < t.medium) return 'medium';
  if (value < t.large) return 'large';
  return 'giant';
}

export function deriveSizeBand(weight: Breed['weight'], height: Breed['height']): SizeBand {
  const kg = average([midpoint(weight.male), midpoint(weight.female)]);
  if (kg !== null && kg > 0) return band(kg, SIZE_BANDS_KG);
  const cm = average([midpoint(height.male), midpoint(height.female)]);
  if (cm !== null && cm > 0) return band(cm, SIZE_BANDS_CM);
  return 'unknown';
}

export function deriveCoatBucket(coat: Breed['coat']): CoatBucket {
  const type = coat.type?.toLowerCase() ?? null;
  const length = coat.length?.toLowerCase() ?? null;
  if (type === 'wire' || type === 'wiry') return 'wire';
  if (type === 'hairless' || length === 'hairless') return 'hairless';
  if (length === 'short' || length === 'medium' || length === 'long') return length;
  return 'unknown';
}

export function foldText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\u2010-\u2015]/g, '-')
    .trim();
}

export function buildSearchKey(name: string, otherNames: string[]): string {
  return [name, ...otherNames].map(foldText).join('\u0001');
}

export function formatRange(r: Range | null, unit: string): string | null {
  if (!r) return null;
  return r.min === r.max ? `${r.min} ${unit}` : `${r.min}–${r.max} ${unit}`;
}

export function mergeRanges(a: Range | null, b: Range | null): Range | null {
  if (!a) return b;
  if (!b) return a;
  return { min: Math.min(a.min, b.min), max: Math.max(a.max, b.max) };
}
