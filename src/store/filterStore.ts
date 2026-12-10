import { create } from 'zustand';
import { EMPTY_FILTERS, type FilterState, type TraitFilterKey } from '@/domain/filters';
import type { CoatBucket, SizeBand } from '@/domain/types';

interface FilterStore {
  query: string;
  filters: FilterState;
  setQuery(q: string): void;
  toggleGroup(id: string): void;
  toggleSize(s: SizeBand): void;
  toggleCoat(c: CoatBucket): void;
  setHypoallergenic(v: boolean | null): void;
  setTraitMin(key: TraitFilterKey, min: number | undefined): void;
  reset(): void;
}

function toggle<T>(list: readonly T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

export const useFilterStore = create<FilterStore>()((set) => ({
  query: '',
  filters: EMPTY_FILTERS,
  setQuery: (query) => set({ query }),
  toggleGroup: (id) => set((s) => ({ filters: { ...s.filters, groupIds: toggle(s.filters.groupIds, id) } })),
  toggleSize: (b) => set((s) => ({ filters: { ...s.filters, sizeBands: toggle(s.filters.sizeBands, b) } })),
  toggleCoat: (c) => set((s) => ({ filters: { ...s.filters, coatBuckets: toggle(s.filters.coatBuckets, c) } })),
  setHypoallergenic: (v) => set((s) => ({ filters: { ...s.filters, hypoallergenic: v } })),
  setTraitMin: (key, min) =>
    set((s) => {
      const traitMin = { ...s.filters.traitMin };
      if (min === undefined) delete traitMin[key];
      else traitMin[key] = min;
      return { filters: { ...s.filters, traitMin } };
    }),
  reset: () => set({ filters: EMPTY_FILTERS }),
}));
