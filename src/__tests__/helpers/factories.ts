import type { BreedListItem } from '@/domain/types';

export function rawBreed(id: string, name: string, overrides: Record<string, unknown> = {}, groupId = 'g-toy') {
  return {
    id,
    type: 'breed',
    attributes: {
      name,
      description: `${name} description`,
      life: { min: 10, max: 12 },
      male_weight: { min: 4, max: 6 },
      female_weight: { min: 4, max: 6 },
      hypoallergenic: false,
      male_height: { min: 20, max: 25 },
      female_height: { min: 20, max: 25 },
      origin: { country: 'Germany' },
      coat: { type: 'smooth', length: 'short', colors: ['black'] },
      traits: {
        energy: 3,
        barking: 3,
        drooling: 1,
        grooming: 2,
        shedding: 2,
        temperament: ['friendly'],
        trainability: 4,
        good_with_dogs: 4,
        exercise_minutes: 60,
        apartment_friendly: 3,
        good_with_children: 4,
        good_with_strangers: 3,
      },
      other_names: [],
      recognized_by: ['AKC'],
      sources: [],
      images: [],
      ...overrides,
    },
    relationships: { group: { data: { id: groupId, type: 'group' } } },
  };
}

export function listItem(overrides: Partial<BreedListItem> = {}): BreedListItem {
  return {
    id: 'id',
    name: 'Name',
    groupId: 'g1',
    thumb: null,
    sizeBand: 'medium',
    coatBucket: 'short',
    hypoallergenic: false,
    goodWithChildren: 3,
    goodWithDogs: 3,
    goodWithStrangers: 3,
    subtitle: '',
    searchKey: 'name',
    ...overrides,
  };
}

export function makeFetch(
  allBreeds: unknown[],
  pageSize: number,
  { failPages = new Set<number>(), failTimes = Infinity }: { failPages?: Set<number>; failTimes?: number } = {},
) {
  const failures = new Map<number, number>();
  const calls: string[] = [];
  const fetchImpl = jest.fn(async (url: string): Promise<Response> => {
    calls.push(url);
    if (url.includes('/groups')) {
      return json({ data: [{ id: 'g-toy', type: 'group', attributes: { name: 'Toy Group' } }] });
    }
    const page = Number(/page\[number\]=(\d+)/.exec(url)?.[1] ?? '1');
    if (failPages.has(page) && (failures.get(page) ?? 0) < failTimes) {
      failures.set(page, (failures.get(page) ?? 0) + 1);
      return json({ errors: [] }, 503);
    }
    const last = Math.ceil(allBreeds.length / pageSize);
    return json({
      data: allBreeds.slice((page - 1) * pageSize, page * pageSize),
      meta: { pagination: { current: page, last, records: allBreeds.length } },
    });
  });
  return { fetchImpl, calls };
}

function json(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => null },
    json: async () => body,
  } as unknown as Response;
}
