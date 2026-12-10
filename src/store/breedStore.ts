import { create } from 'zustand';
import { toListItem } from '@/domain/normalize';
import type { Breed, BreedGroup, BreedListItem } from '@/domain/types';

export interface BreedState {
  hydrated: boolean;
  breedsById: Record<string, Breed>;
  breedIds: string[];
  groupsById: Record<string, BreedGroup>;
  groupIds: string[];
  listItemsById: Record<string, BreedListItem>;
  listItems: BreedListItem[];
  setDataset(breeds: Breed[], groups: BreedGroup[] | null): void;
  mergeBreeds(breeds: Breed[]): void;
  upsertBreed(breed: Breed): void;
  markHydrated(): void;
}

function index<T extends { id: string }>(items: T[]): Record<string, T> {
  const out: Record<string, T> = {};
  for (const item of items) out[item.id] = item;
  return out;
}

function sortIds(byId: Record<string, Breed>): string[] {
  return Object.values(byId)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((b) => b.id);
}

function buildListItems(
  ids: string[],
  breedsById: Record<string, Breed>,
  prev: Record<string, BreedListItem>,
): { listItems: BreedListItem[]; listItemsById: Record<string, BreedListItem> } {
  const listItemsById: Record<string, BreedListItem> = {};
  const listItems: BreedListItem[] = [];
  for (const id of ids) {
    const breed = breedsById[id];
    if (!breed) continue;
    const next = toListItem(breed);
    const old = prev[id];

    const item = old && shallowEqual(old, next) ? old : next;
    listItemsById[id] = item;
    listItems.push(item);
  }
  return { listItems, listItemsById };
}

function shallowEqual(a: BreedListItem, b: BreedListItem): boolean {
  for (const k of Object.keys(a) as (keyof BreedListItem)[]) if (a[k] !== b[k]) return false;
  return true;
}

export const useBreedStore = create<BreedState>()((set, get) => ({
  hydrated: false,
  breedsById: {},
  breedIds: [],
  groupsById: {},
  groupIds: [],
  listItemsById: {},
  listItems: [],

  setDataset(breeds, groups) {
    const breedsById = index(breeds);
    const breedIds = sortIds(breedsById);
    const groupPatch = groups ? { groupsById: index(groups), groupIds: groups.map((g) => g.id) } : {};
    set({
      breedsById,
      breedIds,
      ...groupPatch,
      ...buildListItems(breedIds, breedsById, get().listItemsById),
    });
  },

  mergeBreeds(breeds) {
    const breedsById = { ...get().breedsById, ...index(breeds) };
    const breedIds = sortIds(breedsById);
    set({ breedsById, breedIds, ...buildListItems(breedIds, breedsById, get().listItemsById) });
  },

  upsertBreed(breed) {
    get().mergeBreeds([breed]);
  },

  markHydrated() {
    set({ hydrated: true });
  },
}));

export function selectGroups(s: BreedState): BreedGroup[] {
  return s.groupIds.map((id) => s.groupsById[id]).filter((g): g is BreedGroup => g !== undefined);
}
