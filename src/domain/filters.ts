import { foldText } from './derive';
import type { BreedGroup, BreedListItem, CoatBucket, SizeBand } from './types';

export type TraitFilterKey = 'goodWithChildren' | 'goodWithDogs' | 'goodWithStrangers';

export interface FilterState {
  groupIds: string[];
  sizeBands: SizeBand[];
  coatBuckets: CoatBucket[];
  hypoallergenic: boolean | null;

  traitMin: Partial<Record<TraitFilterKey, number>>;
}

export const EMPTY_FILTERS: FilterState = {
  groupIds: [],
  sizeBands: [],
  coatBuckets: [],
  hypoallergenic: null,
  traitMin: {},
};

export const UNGROUPED_ID = '__ungrouped__';

export function activeFilterCount(f: FilterState): number {
  return (
    f.groupIds.length +
    f.sizeBands.length +
    f.coatBuckets.length +
    (f.hypoallergenic === null ? 0 : 1) +
    Object.values(f.traitMin).filter((v) => v !== undefined).length
  );
}

export function matchesFilters(item: BreedListItem, f: FilterState): boolean {
  if (f.groupIds.length > 0 && !f.groupIds.includes(item.groupId ?? UNGROUPED_ID)) return false;
  if (f.sizeBands.length > 0 && !f.sizeBands.includes(item.sizeBand)) return false;
  if (f.coatBuckets.length > 0 && !f.coatBuckets.includes(item.coatBucket)) return false;
  if (f.hypoallergenic !== null && item.hypoallergenic !== f.hypoallergenic) return false;
  for (const key of Object.keys(f.traitMin) as TraitFilterKey[]) {
    const min = f.traitMin[key];
    if (min === undefined) continue;
    const score = item[key];
    if (score === null || score < min) return false;
  }
  return true;
}

export function matchesQuery(item: BreedListItem, foldedQuery: string): boolean {
  return foldedQuery === '' || item.searchKey.includes(foldedQuery);
}

export type ListRow =
  | { kind: 'header'; key: string; groupId: string; title: string; count: number }
  | { kind: 'breed'; key: string; item: BreedListItem };

export interface SectionedResult {
  rows: ListRow[];
  stickyHeaderIndices: number[];
  matchCount: number;
}

export function buildSections(
  items: readonly BreedListItem[],
  groups: readonly BreedGroup[],
  filters: FilterState,
  query: string,
): SectionedResult {
  const q = foldText(query);
  const buckets = new Map<string, BreedListItem[]>();
  let matchCount = 0;
  for (const item of items) {
    if (!matchesQuery(item, q) || !matchesFilters(item, filters)) continue;
    const gid = item.groupId ?? UNGROUPED_ID;
    let list = buckets.get(gid);
    if (!list) {
      list = [];
      buckets.set(gid, list);
    }
    list.push(item);
    matchCount++;
  }

  const known = new Map(groups.map((g) => [g.id, g]));
  const orderedIds = Array.from(buckets.keys()).sort((a, b) => {
    const ga = known.get(a);
    const gb = known.get(b);
    const oa = ga?.order ?? Number.MAX_SAFE_INTEGER;
    const ob = gb?.order ?? Number.MAX_SAFE_INTEGER;
    return oa - ob || (ga?.label ?? a).localeCompare(gb?.label ?? b);
  });

  const rows: ListRow[] = [];
  const stickyHeaderIndices: number[] = [];
  for (const gid of orderedIds) {
    const list = buckets.get(gid) ?? [];
    stickyHeaderIndices.push(rows.length);
    rows.push({
      kind: 'header',
      key: `h:${gid}`,
      groupId: gid,
      title: known.get(gid)?.label ?? 'Other',
      count: list.length,
    });
    for (const item of list) rows.push({ kind: 'breed', key: item.id, item });
  }
  return { rows, stickyHeaderIndices, matchCount };
}
