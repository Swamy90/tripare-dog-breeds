import type { AllBreedsResult, BreedEntry } from '@/api/dogApi';
import { HttpError } from '@/api/retry';
import type { BreedRepository, Snapshot } from '@/db/breedRepository';
import { normalizeBreed } from '@/domain/normalize';
import type { Breed, BreedGroup } from '@/domain/types';
import type { SyncState } from '@/store/syncStore';
import { createSyncEngine, type SyncEngineDeps } from '@/sync/syncEngine';
import { rawBreed } from './helpers/factories';

function entry(id: string, name = id): BreedEntry {
  const raw = rawBreed(id, name);
  const n = normalizeBreed(raw);
  if (!n.ok) throw new Error(n.reason);
  return { breed: n.value, raw };
}

function setup(opts: { snapshot?: Partial<Snapshot>; online?: boolean; now?: number } = {}) {
  let now = opts.now ?? 1_000_000;
  const state: Pick<SyncState, 'lastSyncedAt' | 'isOnline' | 'phase'> & Partial<SyncState> = {
    lastSyncedAt: null,
    isOnline: opts.online ?? true,
    phase: 'idle',
  };
  let data: Breed[] = [];
  type P<K extends keyof BreedRepository> = Parameters<BreedRepository[K]>;
  const repo = {
    loadSnapshot: jest.fn<Promise<Snapshot>, []>(async () => ({
      breeds: [],
      groups: [],
      meta: { lastSyncedAt: null, lastAttemptAt: null },
      corruptRows: 0,
      ...opts.snapshot,
    })),
    replaceAll: jest.fn<Promise<void>, P<'replaceAll'>>(async () => undefined),
    upsertMany: jest.fn<Promise<void>, P<'upsertMany'>>(async () => undefined),
    upsertDetail: jest.fn<Promise<void>, P<'upsertDetail'>>(async () => undefined),
    getDetailFetchedAt: jest.fn<Promise<number | null>, P<'getDetailFetchedAt'>>(async () => null),
    setMeta: jest.fn<Promise<void>, P<'setMeta'>>(async () => undefined),
  } satisfies BreedRepository;
  const api = {
    fetchAllBreeds: jest.fn<Promise<AllBreedsResult>, []>(),
    fetchBreed: jest.fn<Promise<BreedEntry>, [string]>(),
    fetchGroups: jest.fn<Promise<BreedGroup[]>, []>(async () => [
      { id: 'g', name: 'Toy Group', label: 'Toy', order: 4 },
    ]),
  };
  const store = {
    setDataset: jest.fn((b: Breed[]) => {
      data = b;
    }),
    mergeBreeds: jest.fn((b: Breed[]) => {
      data = [...data.filter((x) => !b.some((y) => y.id === x.id)), ...b];
    }),
    upsertBreed: jest.fn(),
    markHydrated: jest.fn(),
    hasData: () => data.length > 0,
  };
  const deps: SyncEngineDeps = {
    api: api as unknown as SyncEngineDeps['api'],
    repo,
    store,
    status: { get: () => state, patch: (p) => Object.assign(state, p) },
    staleAfterMs: 60_000,
    now: () => now,
  };
  return {
    engine: createSyncEngine(deps),
    api,
    repo,
    store,
    state,
    data: () => data,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

const full = (entries: BreedEntry[]): AllBreedsResult => ({
  entries,
  totalPages: 6,
  failedPages: [],
  expectedRecords: entries.length,
  rejected: [],
});

describe('syncEngine', () => {
  it('hydrates cached data before any network call', async () => {
    const t = setup({ snapshot: { breeds: [entry('a').breed], meta: { lastSyncedAt: 5, lastAttemptAt: 5 } } });
    await t.engine.hydrate();
    expect(t.store.setDataset).toHaveBeenCalled();
    expect(t.store.markHydrated).toHaveBeenCalled();
    expect(t.state.lastSyncedAt).toBe(5);
    expect(t.api.fetchAllBreeds).not.toHaveBeenCalled();
  });

  it('full success replaces the dataset and records lastSyncedAt', async () => {
    const t = setup();
    t.api.fetchAllBreeds.mockResolvedValue(full([entry('a'), entry('b')]));
    await expect(t.engine.sync()).resolves.toBe('success');
    expect(t.repo.replaceAll).toHaveBeenCalledWith(expect.any(Array), expect.any(Array), 1_000_000);
    expect(t.state).toMatchObject({ phase: 'success', lastSyncedAt: 1_000_000 });
    expect(t.data()).toHaveLength(2);
  });

  it('partial failure upserts what arrived, never deletes, keeps lastSyncedAt', async () => {
    const t = setup();
    t.api.fetchAllBreeds.mockResolvedValueOnce(full([entry('a'), entry('b')]));
    await t.engine.sync();
    t.advance(120_000);
    t.api.fetchAllBreeds.mockResolvedValueOnce({ ...full([entry('c')]), failedPages: [2, 3] });
    await expect(t.engine.sync()).resolves.toBe('partial');
    expect(t.repo.upsertMany).toHaveBeenCalledTimes(1);
    expect(t.repo.replaceAll).toHaveBeenCalledTimes(1);
    expect(
      t
        .data()
        .map((b) => b.id)
        .sort(),
    ).toEqual(['a', 'b', 'c']);
    expect(t.state.phase).toBe('partial');
    expect(t.state.message).toMatch(/2 of 6 pages/);
    expect(t.state.lastSyncedAt).toBe(1_000_000);
  });

  it('a hard failure keeps cached data and surfaces a message', async () => {
    const t = setup();
    t.api.fetchAllBreeds.mockResolvedValueOnce(full([entry('a')]));
    await t.engine.sync();
    t.advance(120_000);
    t.api.fetchAllBreeds.mockRejectedValueOnce(new HttpError(503, 'u'));
    await expect(t.engine.sync()).resolves.toBe('error');
    expect(t.data()).toHaveLength(1);
    expect(t.state.phase).toBe('error');
    expect(t.state.message).toMatch(/503/);
  });

  it('an empty "successful" response never wipes the cache', async () => {
    const t = setup();
    t.api.fetchAllBreeds.mockResolvedValueOnce(full([]));
    await t.engine.sync({ force: true });
    expect(t.repo.replaceAll).not.toHaveBeenCalled();
  });

  it('is single-flight: concurrent calls share one request', async () => {
    const t = setup();
    let resolve: (r: AllBreedsResult) => void = () => undefined;
    t.api.fetchAllBreeds.mockReturnValue(new Promise((r) => (resolve = r)));
    const a = t.engine.sync({ force: true });
    const b = t.engine.sync({ force: true });
    resolve(full([entry('a')]));
    await Promise.all([a, b]);
    expect(t.api.fetchAllBreeds).toHaveBeenCalledTimes(1);
  });

  it('skips when fresh, syncs when stale', async () => {
    const t = setup();
    t.api.fetchAllBreeds.mockResolvedValue(full([entry('a')]));
    await t.engine.sync();
    await expect(t.engine.sync()).resolves.toBe('skipped-fresh');
    t.advance(61_000);
    await expect(t.engine.sync()).resolves.toBe('success');
  });

  it('does not hit the network while offline', async () => {
    const t = setup({ online: false });
    await expect(t.engine.sync({ force: true })).resolves.toBe('skipped-offline');
    expect(t.api.fetchAllBreeds).not.toHaveBeenCalled();
    expect(t.state.phase).toBe('error');
  });

  it('tolerates a groups failure', async () => {
    const t = setup();
    t.api.fetchAllBreeds.mockResolvedValue(full([entry('a')]));
    t.api.fetchGroups.mockRejectedValue(new TypeError('Network request failed'));
    await expect(t.engine.sync()).resolves.toBe('success');
    expect(t.repo.replaceAll).toHaveBeenCalledWith(expect.any(Array), null, expect.any(Number));
  });

  describe('refreshDetail', () => {
    it('fetches, persists and updates the store', async () => {
      const t = setup();
      t.api.fetchBreed.mockResolvedValue(entry('a', 'Beagle'));
      await t.engine.refreshDetail('a');
      expect(t.repo.upsertDetail).toHaveBeenCalled();
      expect(t.store.upsertBreed).toHaveBeenCalledWith(expect.objectContaining({ name: 'Beagle' }));
    });
    it('respects the detail TTL', async () => {
      const t = setup();
      t.repo.getDetailFetchedAt.mockResolvedValue(1_000_000 - 1000);
      await t.engine.refreshDetail('a');
      expect(t.api.fetchBreed).not.toHaveBeenCalled();
    });
    it('swallows errors (cached detail stays on screen)', async () => {
      const t = setup();
      t.api.fetchBreed.mockRejectedValue(new TypeError('offline'));
      await expect(t.engine.refreshDetail('a')).resolves.toBeUndefined();
    });
  });
});
