import { deriveCoatBucket, deriveSizeBand, foldText } from '@/domain/derive';
import { EMPTY_FILTERS, activeFilterCount, buildSections, matchesFilters, UNGROUPED_ID } from '@/domain/filters';
import type { BreedGroup } from '@/domain/types';
import { listItem } from './helpers/factories';

const groups: BreedGroup[] = [
  { id: 'toy', name: 'Toy Group', label: 'Toy', order: 4 },
  { id: 'herding', name: 'Herding Group', label: 'Herding', order: 0 },
];

const items = [
  listItem({
    id: '1',
    name: 'Pug',
    groupId: 'toy',
    sizeBand: 'small',
    searchKey: 'pug\u0001mops',
    goodWithChildren: 5,
  }),
  listItem({ id: '2', name: 'Collie', groupId: 'herding', sizeBand: 'large', coatBucket: 'long', searchKey: 'collie' }),
  listItem({
    id: '3',
    name: 'Poodle (Toy)',
    groupId: 'toy',
    hypoallergenic: true,
    coatBucket: 'medium',
    searchKey: 'poodle (toy)',
  }),
  listItem({ id: '4', name: 'Orphan', groupId: null, goodWithChildren: null, searchKey: 'orphan' }),
];

describe('deriveSizeBand', () => {
  const r = (min: number, max: number) => ({ min, max });
  it('buckets by average adult weight', () => {
    expect(deriveSizeBand({ male: r(2, 4), female: r(2, 4) }, { male: null, female: null })).toBe('small');
    expect(deriveSizeBand({ male: r(15, 23), female: r(15, 23) }, { male: null, female: null })).toBe('medium');
    expect(deriveSizeBand({ male: r(30, 39), female: r(30, 39) }, { male: null, female: null })).toBe('large');
    expect(deriveSizeBand({ male: r(70, 100), female: r(60, 80) }, { male: null, female: null })).toBe('giant');
  });
  it('falls back to height, then unknown', () => {
    expect(deriveSizeBand({ male: null, female: null }, { male: r(70, 80), female: null })).toBe('giant');
    expect(deriveSizeBand({ male: null, female: null }, { male: null, female: null })).toBe('unknown');
  });
});

describe('deriveCoatBucket', () => {
  it('maps wire texture, hairless and lengths', () => {
    expect(deriveCoatBucket({ type: 'wire', length: 'short', colors: [] })).toBe('wire');
    expect(deriveCoatBucket({ type: 'hairless', length: 'hairless', colors: [] })).toBe('hairless');
    expect(deriveCoatBucket({ type: 'double', length: 'long', colors: [] })).toBe('long');
    expect(deriveCoatBucket({ type: null, length: null, colors: [] })).toBe('unknown');
  });
});

describe('foldText', () => {
  it('strips accents and normalizes dashes', () => {
    expect(foldText('  Fíla–Brasileiro ')).toBe('fila-brasileiro');
  });
});

describe('matchesFilters', () => {
  it('ORs within a facet and ANDs across facets', () => {
    const f = { ...EMPTY_FILTERS, groupIds: ['toy', 'herding'], sizeBands: ['small' as const] };
    expect(items.filter((i) => matchesFilters(i, f)).map((i) => i.name)).toEqual(['Pug']);
  });
  it('filters hypoallergenic yes/no', () => {
    expect(items.filter((i) => matchesFilters(i, { ...EMPTY_FILTERS, hypoallergenic: true })).map((i) => i.id)).toEqual(
      ['3'],
    );
    expect(items.filter((i) => matchesFilters(i, { ...EMPTY_FILTERS, hypoallergenic: false }))).toHaveLength(3);
  });
  it('trait threshold excludes unknown scores', () => {
    const f = { ...EMPTY_FILTERS, traitMin: { goodWithChildren: 3 } };
    expect(items.filter((i) => matchesFilters(i, f)).map((i) => i.id)).toEqual(['1', '2', '3']);
    expect(
      items.filter((i) => matchesFilters(i, { ...EMPTY_FILTERS, traitMin: { goodWithChildren: 5 } })).map((i) => i.id),
    ).toEqual(['1']);
  });
  it('can select breeds with no group', () => {
    expect(
      items.filter((i) => matchesFilters(i, { ...EMPTY_FILTERS, groupIds: [UNGROUPED_ID] })).map((i) => i.id),
    ).toEqual(['4']);
  });
});

describe('buildSections', () => {
  it('groups in brief order with sticky header indices', () => {
    const r = buildSections(items, groups, EMPTY_FILTERS, '');
    expect(r.rows.filter((x) => x.kind === 'header').map((x) => (x.kind === 'header' ? x.title : ''))).toEqual([
      'Herding',
      'Toy',
      'Other',
    ]);
    expect(r.stickyHeaderIndices).toEqual([0, 2, 5]);
    expect(r.matchCount).toBe(4);
  });
  it('searches other names, case-insensitively', () => {
    const r = buildSections(items, groups, EMPTY_FILTERS, 'MOPS');
    expect(r.matchCount).toBe(1);
    expect(r.rows[1]).toMatchObject({ kind: 'breed', item: { name: 'Pug' } });
  });
  it('returns no rows when nothing matches', () => {
    expect(buildSections(items, groups, EMPTY_FILTERS, 'zzz').rows).toEqual([]);
  });
});

describe('activeFilterCount', () => {
  it('counts each selected value', () => {
    expect(activeFilterCount(EMPTY_FILTERS)).toBe(0);
    expect(
      activeFilterCount({
        groupIds: ['a', 'b'],
        sizeBands: ['small'],
        coatBuckets: [],
        hypoallergenic: true,
        traitMin: { goodWithDogs: 4 },
      }),
    ).toBe(5);
  });
});
