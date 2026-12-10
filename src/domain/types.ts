export interface Range {
  min: number;
  max: number;
}

export const TRAIT_KEYS = [
  'energy',
  'barking',
  'drooling',
  'grooming',
  'shedding',
  'trainability',
  'good_with_dogs',
  'exercise_minutes',
  'apartment_friendly',
  'good_with_children',
  'good_with_strangers',
] as const;
export type TraitKey = (typeof TRAIT_KEYS)[number];
export type Traits = Record<TraitKey, number | null>;

export type SizeBand = 'small' | 'medium' | 'large' | 'giant' | 'unknown';
export type CoatBucket = 'short' | 'medium' | 'long' | 'wire' | 'hairless' | 'unknown';

export interface ImageAttribution {
  author: string | null;
  license: string | null;
  licenseUrl: string | null;
  source: string | null;
  sourceUrl: string | null;
}

export interface BreedImage {
  id: string;
  thumb: string;
  medium: string;
  large: string;
  original: string | null;
  attribution: ImageAttribution;
}

export interface BreedSource {
  title: string;
  url: string;
}

export interface Breed {
  id: string;
  name: string;
  description: string | null;
  groupId: string | null;
  life: Range | null;
  weight: { male: Range | null; female: Range | null };
  height: { male: Range | null; female: Range | null };
  hypoallergenic: boolean | null;
  origin: { era: string | null; region: string | null; country: string | null };
  coat: { type: string | null; length: string | null; colors: string[] };
  traits: Traits;
  temperament: string[];
  otherNames: string[];
  recognizedBy: string[];
  sources: BreedSource[];
  images: BreedImage[];
  sizeBand: SizeBand;
  coatBucket: CoatBucket;
  searchKey: string;
}

export interface BreedGroup {
  id: string;
  name: string;

  label: string;
  order: number;
}

export interface BreedListItem {
  id: string;
  name: string;
  groupId: string | null;
  thumb: string | null;
  sizeBand: SizeBand;
  coatBucket: CoatBucket;
  hypoallergenic: boolean | null;
  goodWithChildren: number | null;
  goodWithDogs: number | null;
  goodWithStrangers: number | null;
  subtitle: string;
  searchKey: string;
}
