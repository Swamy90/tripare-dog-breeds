import type { DogApi } from '@/api/dogApi';
import { HttpError, TimeoutError, isAbortError } from '@/api/retry';
import type { BreedRepository } from '@/db/breedRepository';
import type { Breed, BreedGroup } from '@/domain/types';
import type { SyncState } from '@/store/syncStore';

export interface SyncEngineDeps {
  api: Pick<DogApi, 'fetchAllBreeds' | 'fetchBreed' | 'fetchGroups'>;
  repo: BreedRepository;
  store: {
    setDataset(breeds: Breed[], groups: BreedGroup[] | null): void;
    mergeBreeds(breeds: Breed[]): void;
    upsertBreed(breed: Breed): void;
    markHydrated(): void;
    hasData(): boolean;
  };
  status: {
    get(): Pick<SyncState, 'lastSyncedAt' | 'isOnline' | 'phase'>;
    patch(p: Partial<Omit<SyncState, 'patch'>>): void;
  };
  staleAfterMs: number;
  detailTtlMs?: number;
  now?: () => number;
  log?: (msg: string, extra?: unknown) => void;
}

export type SyncOutcome = 'success' | 'partial' | 'error' | 'skipped-fresh' | 'skipped-offline';

export function describeError(e: unknown): string {
  if (e instanceof TimeoutError) return 'The server took too long to respond.';
  if (e instanceof HttpError) {
    if (e.status === 429) return 'The server is rate-limiting requests. Try again shortly.';
    if (e.status >= 500) return `The breed service is having trouble (HTTP ${e.status}).`;
    return `Request failed (HTTP ${e.status}).`;
  }
  if (e instanceof TypeError) return 'Network request failed. Check your connection.';
  return e instanceof Error ? e.message : 'Something went wrong.';
}

export function createSyncEngine(deps: SyncEngineDeps) {
  const now = deps.now ?? Date.now;
  const detailTtlMs = deps.detailTtlMs ?? 60 * 60 * 1000;
  const log = deps.log ?? (() => undefined);
  let inFlight: Promise<SyncOutcome> | null = null;
  let controller: AbortController | null = null;
  const detailInFlight = new Map<string, Promise<void>>();

  function isStale(): boolean {
    const last = deps.status.get().lastSyncedAt;
    return last === null || now() - last > deps.staleAfterMs;
  }

  async function hydrate(): Promise<void> {
    try {
      const snap = await deps.repo.loadSnapshot();
      if (snap.breeds.length > 0) deps.store.setDataset(snap.breeds, snap.groups);
      if (snap.corruptRows > 0) log(`hydrate: skipped ${snap.corruptRows} corrupt rows`);
      deps.status.patch({ lastSyncedAt: snap.meta.lastSyncedAt, lastAttemptAt: snap.meta.lastAttemptAt });
    } finally {
      deps.store.markHydrated();
    }
  }

  async function runSync(): Promise<SyncOutcome> {
    controller = new AbortController();
    const { signal } = controller;
    const startedAt = now();
    deps.status.patch({ phase: 'syncing', progress: { done: 0, total: 0 }, message: null, failedPages: [] });
    try {
      const [result, groups] = await Promise.all([
        deps.api.fetchAllBreeds(signal, (done, total) => deps.status.patch({ progress: { done, total } })),

        deps.api.fetchGroups(signal).catch((e: unknown) => {
          log('groups fetch failed', e);
          return null;
        }),
      ]);
      if (result.rejected.length > 0) log(`sync: rejected ${result.rejected.length} records`, result.rejected);
      const breeds = result.entries.map((e) => e.breed);

      if (result.failedPages.length === 0 && breeds.length > 0) {
        await deps.repo.replaceAll(result.entries, groups, startedAt);
        deps.store.setDataset(breeds, groups);
        await deps.repo.setMeta({ lastSyncedAt: startedAt, lastAttemptAt: startedAt });
        deps.status.patch({ phase: 'success', lastSyncedAt: startedAt, lastAttemptAt: startedAt, progress: null });
        return 'success';
      }

      if (breeds.length > 0) {
        await deps.repo.upsertMany(result.entries, groups, startedAt);
        deps.store.mergeBreeds(breeds);
      }
      await deps.repo.setMeta({ lastAttemptAt: startedAt });
      const failed = result.failedPages.length;
      deps.status.patch({
        phase: 'partial',
        lastAttemptAt: startedAt,
        progress: null,
        failedPages: result.failedPages,
        message: `Couldn't load ${failed} of ${result.totalPages} pages. Showing cached data for the rest.`,
      });
      return 'partial';
    } catch (e) {
      if (isAbortError(e)) {
        deps.status.patch({ phase: 'idle', progress: null });
        return 'error';
      }
      log('sync failed', e);
      await deps.repo.setMeta({ lastAttemptAt: startedAt }).catch(() => undefined);
      deps.status.patch({ phase: 'error', lastAttemptAt: startedAt, progress: null, message: describeError(e) });
      return 'error';
    } finally {
      controller = null;
    }
  }

  function sync({ force = false }: { force?: boolean } = {}): Promise<SyncOutcome> {
    if (inFlight) return inFlight;
    if (!force && !isStale() && deps.store.hasData()) return Promise.resolve('skipped-fresh');
    if (deps.status.get().isOnline === false) {
      deps.status.patch({
        phase: deps.store.hasData() ? 'idle' : 'error',
        message: deps.store.hasData() ? null : "You're offline and no breeds are cached yet.",
      });
      return Promise.resolve('skipped-offline');
    }
    inFlight = runSync().finally(() => {
      inFlight = null;
    });
    return inFlight;
  }

  function refreshDetail(id: string): Promise<void> {
    const existing = detailInFlight.get(id);
    if (existing) return existing;
    const p = (async () => {
      if (deps.status.get().isOnline === false) return;
      const fetchedAt = await deps.repo.getDetailFetchedAt(id);
      if (fetchedAt !== null && now() - fetchedAt < detailTtlMs) return;
      try {
        const entry = await deps.api.fetchBreed(id);
        await deps.repo.upsertDetail(entry, now());
        deps.store.upsertBreed(entry.breed);
      } catch (e) {
        log(`detail refresh failed for ${id}`, e);
      }
    })().finally(() => detailInFlight.delete(id));
    detailInFlight.set(id, p);
    return p;
  }

  function cancel(): void {
    controller?.abort();
  }

  return { hydrate, sync, refreshDetail, isStale, cancel };
}

export type SyncEngine = ReturnType<typeof createSyncEngine>;
