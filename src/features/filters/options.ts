import type { TraitFilterKey } from '@/domain/filters';
import { SIZE_BANDS_KG } from '@/domain/derive';
import type { CoatBucket, SizeBand } from '@/domain/types';

export const SIZE_OPTIONS: { value: SizeBand; label: string; hint: string }[] = [
  { value: 'small', label: 'Small', hint: `under ${SIZE_BANDS_KG.small} kg` },
  { value: 'medium', label: 'Medium', hint: `${SIZE_BANDS_KG.small}–${SIZE_BANDS_KG.medium} kg` },
  { value: 'large', label: 'Large', hint: `${SIZE_BANDS_KG.medium}–${SIZE_BANDS_KG.large} kg` },
  { value: 'giant', label: 'Giant', hint: `over ${SIZE_BANDS_KG.large} kg` },
];

export const COAT_OPTIONS: { value: CoatBucket; label: string }[] = [
  { value: 'short', label: 'Short' },
  { value: 'medium', label: 'Medium' },
  { value: 'long', label: 'Long' },
  { value: 'wire', label: 'Wire' },
  { value: 'hairless', label: 'Hairless' },
];

export const TRAIT_FILTERS: { key: TraitFilterKey; label: string }[] = [
  { key: 'goodWithChildren', label: 'Good with children' },
  { key: 'goodWithDogs', label: 'Good with other dogs' },
  { key: 'goodWithStrangers', label: 'Good with strangers' },
];

export const TRAIT_THRESHOLDS = [undefined, 3, 4, 5] as const;
