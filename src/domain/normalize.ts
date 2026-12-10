import {
  isRecord,
  readArray,
  readBoolean,
  readHttpUrl,
  readNumber,
  readRecord,
  readString,
  readStringList,
} from '@/api/guards';
import { buildSearchKey, deriveCoatBucket, deriveSizeBand, formatRange, mergeRanges } from './derive';
import {
  TRAIT_KEYS,
  type Breed,
  type BreedGroup,
  type BreedImage,
  type BreedListItem,
  type BreedSource,
  type ImageAttribution,
  type Range,
  type Traits,
} from './types';

export type NormalizeResult<T> = { ok: true; value: T } | { ok: false; reason: string };

export function readRange(obj: unknown, key: string): Range | null {
  const r = readRecord(obj, key);
  if (!r) return null;
  let min = readNumber(r, 'min');
  let max = readNumber(r, 'max');
  if (min === null && max === null) return null;
  min ??= max;
  max ??= min;
  if (min === null || max === null || min <= 0 || max <= 0) return null;
  return min <= max ? { min, max } : { min: max, max: min };
}

const MAX_AUTHOR_LENGTH = 80;

export function cleanAuthor(raw: string | null): string | null {
  if (!raw) return null;
  let s = raw.replace(/\s+/g, ' ').trim();
  const assumed = /^No machine-readable author provided\.\s*(.+?)\s+assumed/i.exec(s);
  if (assumed?.[1]) s = `${assumed[1]} (assumed)`;
  if (s.length > MAX_AUTHOR_LENGTH) {
    const cut = s.slice(0, MAX_AUTHOR_LENGTH);
    const lastSpace = cut.lastIndexOf(' ');
    s = `${(lastSpace > 40 ? cut.slice(0, lastSpace) : cut).replace(/[\s,.;:]+$/, '')}…`;
  }
  return s === '' ? null : s;
}

function toTitleCaseFirst(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

function normalizeAttribution(raw: unknown): ImageAttribution {
  return {
    author: cleanAuthor(readString(raw, 'author')),
    license: readString(raw, 'license'),
    licenseUrl: readHttpUrl(raw, 'license_url'),
    source: readString(raw, 'source'),
    sourceUrl: readHttpUrl(raw, 'source_url'),
  };
}

function normalizeImage(raw: unknown): BreedImage | null {
  if (!isRecord(raw)) return null;
  const original = readHttpUrl(raw, 'url');
  const thumb = readHttpUrl(raw, 'thumb');
  const medium = readHttpUrl(raw, 'medium');
  const large = readHttpUrl(raw, 'large');

  const t = thumb ?? medium ?? large ?? original;
  const m = medium ?? large ?? thumb ?? original;
  const l = large ?? medium ?? original ?? thumb;
  if (!t || !m || !l) return null;
  return {
    id: readString(raw, 'id') ?? t,
    thumb: t,
    medium: m,
    large: l,
    original,
    attribution: normalizeAttribution(readRecord(raw, 'attribution')),
  };
}

function normalizeTraits(raw: unknown): { traits: Traits; temperament: string[] } {
  const traits = {} as Traits;
  for (const key of TRAIT_KEYS) {
    const v = readNumber(raw, key);
    if (v === null) traits[key] = null;
    else if (key === 'exercise_minutes') traits[key] = v >= 0 ? v : null;
    else traits[key] = v >= 1 && v <= 5 ? Math.round(v) : null;
  }
  const temperament = readStringList(raw, 'temperament').map(toTitleCaseFirst);
  return { traits, temperament: Array.from(new Set(temperament)) };
}

function normalizeSources(raw: unknown): BreedSource[] {
  const out: BreedSource[] = [];
  for (const s of readArray(raw, 'sources')) {
    const url = readHttpUrl(s, 'url');
    if (url) out.push({ url, title: readString(s, 'title') ?? url });
  }
  return out;
}

export function normalizeBreed(raw: unknown): NormalizeResult<Breed> {
  if (!isRecord(raw)) return { ok: false, reason: 'not an object' };
  const id = readString(raw, 'id');
  const a = readRecord(raw, 'attributes');
  const name = readString(a, 'name');
  if (!id) return { ok: false, reason: 'missing id' };
  if (!a || !name) return { ok: false, reason: `missing name (${id})` };

  const group = readRecord(readRecord(readRecord(raw, 'relationships'), 'group'), 'data');
  const weight = { male: readRange(a, 'male_weight'), female: readRange(a, 'female_weight') };
  const height = { male: readRange(a, 'male_height'), female: readRange(a, 'female_height') };
  const coatRaw = readRecord(a, 'coat');
  const coat = {
    type: readString(coatRaw, 'type')?.toLowerCase() ?? null,
    length: readString(coatRaw, 'length')?.toLowerCase() ?? null,
    colors: readStringList(coatRaw, 'colors'),
  };
  const originRaw = readRecord(a, 'origin');
  const { traits, temperament } = normalizeTraits(readRecord(a, 'traits'));
  const otherNames = readStringList(a, 'other_names').filter((n) => n.toLowerCase() !== name.toLowerCase());
  const images: BreedImage[] = [];
  const seenImages = new Set<string>();
  for (const img of readArray(a, 'images')) {
    const n = normalizeImage(img);
    if (n && !seenImages.has(n.thumb)) {
      seenImages.add(n.thumb);
      images.push(n);
    }
  }

  return {
    ok: true,
    value: {
      id,
      name,
      description: readString(a, 'description'),
      groupId: readString(group, 'id'),
      life: readRange(a, 'life'),
      weight,
      height,
      hypoallergenic: readBoolean(a, 'hypoallergenic'),
      origin: {
        era: readString(originRaw, 'era')?.replace(/[\u2010-\u2015]/g, '–') ?? null,
        region: readString(originRaw, 'region'),
        country: readString(originRaw, 'country'),
      },
      coat,
      traits,
      temperament,
      otherNames,
      recognizedBy: readStringList(a, 'recognized_by').map((s) => s.toUpperCase()),
      sources: normalizeSources(a),
      images,
      sizeBand: deriveSizeBand(weight, height),
      coatBucket: deriveCoatBucket(coat),
      searchKey: buildSearchKey(name, otherNames),
    },
  };
}

const GROUP_ORDER = [
  'herding',
  'hound',
  'sporting',
  'terrier',
  'toy',
  'working',
  'non-sporting',
  'miscellaneous',
  'foundation stock service',
];

export function groupLabel(name: string): string {
  return name.replace(/\s+(group|class)$/i, '').trim();
}

export function normalizeGroup(raw: unknown): NormalizeResult<BreedGroup> {
  const id = readString(raw, 'id');
  const name = readString(readRecord(raw, 'attributes'), 'name');
  if (!id || !name) return { ok: false, reason: 'group missing id or name' };
  const label = groupLabel(name);
  const idx = GROUP_ORDER.indexOf(label.toLowerCase());
  return { ok: true, value: { id, name, label, order: idx === -1 ? GROUP_ORDER.length : idx } };
}

const SIZE_LABEL: Record<Breed['sizeBand'], string | null> = {
  small: 'Small',
  medium: 'Medium',
  large: 'Large',
  giant: 'Giant',
  unknown: null,
};

export function toListItem(b: Breed): BreedListItem {
  const weight = formatRange(mergeRanges(b.weight.male, b.weight.female), 'kg');
  const life = formatRange(b.life, 'yrs');
  return {
    id: b.id,
    name: b.name,
    groupId: b.groupId,
    thumb: b.images[0]?.thumb ?? null,
    sizeBand: b.sizeBand,
    coatBucket: b.coatBucket,
    hypoallergenic: b.hypoallergenic,
    goodWithChildren: b.traits.good_with_children,
    goodWithDogs: b.traits.good_with_dogs,
    goodWithStrangers: b.traits.good_with_strangers,
    subtitle: [SIZE_LABEL[b.sizeBand], weight, life].filter(Boolean).join(' · '),
    searchKey: b.searchKey,
  };
}
