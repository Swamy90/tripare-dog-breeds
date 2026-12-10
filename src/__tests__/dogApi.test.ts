import { createDogApi } from '@/api/dogApi';
import { rawBreed, makeFetch } from './helpers/factories';

const instantRetry = { sleep: async () => undefined, maxAttempts: 3 };

function breeds(n: number) {
  return Array.from({ length: n }, (_, i) => rawBreed(`id-${i}`, `Breed ${String(i).padStart(3, '0')}`));
}

describe('fetchAllBreeds', () => {
  it('fetches page 1, discovers 6 pages, and merges 283 records', async () => {
    const { fetchImpl, calls } = makeFetch(breeds(283), 48);
    const api = createDogApi({ baseUrl: 'https://api.test', pageSize: 48, fetchImpl, retry: instantRetry });
    const progress: string[] = [];
    const r = await api.fetchAllBreeds(undefined, (d, t) => progress.push(`${d}/${t}`));
    expect(r.totalPages).toBe(6);
    expect(r.entries).toHaveLength(283);
    expect(r.failedPages).toEqual([]);
    expect(r.expectedRecords).toBe(283);
    expect(calls).toHaveLength(6);
    expect(calls[0]).toBe('https://api.test/breeds?page[number]=1&page[size]=48');
    expect(progress.at(-1)).toBe('6/6');

    expect(r.entries[0]?.breed.name).toBe('Breed 000');
    expect(r.entries[0]?.raw).toMatchObject({ id: 'id-0' });
  });

  it('de-duplicates records that appear on two pages (shifting offsets)', async () => {
    const list = breeds(96);
    list[50] = list[10]!;
    const { fetchImpl } = makeFetch(list, 48);
    const r = await createDogApi({
      baseUrl: 'https://api.test',
      pageSize: 48,
      fetchImpl,
      retry: instantRetry,
    }).fetchAllBreeds();
    expect(r.entries).toHaveLength(95);
    expect(new Set(r.entries.map((e) => e.breed.id)).size).toBe(95);
  });

  it('retries a flaky page and still succeeds', async () => {
    const { fetchImpl } = makeFetch(breeds(283), 48, { failPages: new Set([3]), failTimes: 2 });
    const r = await createDogApi({
      baseUrl: 'https://api.test',
      pageSize: 48,
      fetchImpl,
      retry: instantRetry,
    }).fetchAllBreeds();
    expect(r.failedPages).toEqual([]);
    expect(r.entries).toHaveLength(283);
  });

  it('reports pages that keep failing instead of throwing (partial result)', async () => {
    const { fetchImpl } = makeFetch(breeds(283), 48, { failPages: new Set([2, 5]) });
    const r = await createDogApi({
      baseUrl: 'https://api.test',
      pageSize: 48,
      fetchImpl,
      retry: instantRetry,
    }).fetchAllBreeds();
    expect(r.failedPages).toEqual([2, 5]);
    expect(r.entries).toHaveLength(283 - 96);
  });

  it('throws when page 1 fails (nothing to merge)', async () => {
    const { fetchImpl } = makeFetch(breeds(283), 48, { failPages: new Set([1]) });
    await expect(
      createDogApi({ baseUrl: 'https://api.test', pageSize: 48, fetchImpl, retry: instantRetry }).fetchAllBreeds(),
    ).rejects.toThrow('HTTP 503');
  });

  it('counts invalid records without dropping the page', async () => {
    const list: unknown[] = [...breeds(3), { id: 'bad', attributes: {} }, 'garbage'];
    const { fetchImpl } = makeFetch(list, 48);
    const r = await createDogApi({
      baseUrl: 'https://api.test',
      pageSize: 48,
      fetchImpl,
      retry: instantRetry,
    }).fetchAllBreeds();
    expect(r.entries).toHaveLength(3);
    expect(r.rejected).toHaveLength(2);
  });
});

describe('fetchGroups / fetchBreed', () => {
  it('normalizes groups', async () => {
    const { fetchImpl } = makeFetch([], 48);
    const groups = await createDogApi({ baseUrl: 'https://api.test', fetchImpl, retry: instantRetry }).fetchGroups();
    expect(groups).toEqual([{ id: 'g-toy', name: 'Toy Group', label: 'Toy', order: 4 }]);
  });

  it('unwraps a single breed resource', async () => {
    const raw = rawBreed('abc', 'Beagle');
    const fetchImpl = jest.fn(
      async () =>
        ({
          ok: true,
          status: 200,
          headers: { get: () => null },
          json: async () => ({ data: raw }),
        }) as unknown as Response,
    );
    const entry = await createDogApi({ baseUrl: 'https://api.test', fetchImpl, retry: instantRetry }).fetchBreed('abc');
    expect(fetchImpl).toHaveBeenCalledWith('https://api.test/breeds/abc', expect.anything());
    expect(entry.breed.name).toBe('Beagle');
  });
});

describe('fault injection (QA flag)', () => {
  it('fails the configured pages after retrying, leaving a partial result', async () => {
    const { fetchImpl, calls } = makeFetch(breeds(283), 48);
    const r = await createDogApi({
      baseUrl: 'https://api.test',
      pageSize: 48,
      fetchImpl,
      retry: instantRetry,
      simulateFailedPages: [2, 5],
    }).fetchAllBreeds();
    expect(r.failedPages).toEqual([2, 5]);
    expect(r.entries).toHaveLength(283 - 96);
    expect(calls.some((u) => u.includes('page[number]=2'))).toBe(false);
  });
});
