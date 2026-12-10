import { env } from '@/config/env';
import { normalizeBreed, normalizeGroup } from '@/domain/normalize';
import type { Breed, BreedGroup } from '@/domain/types';
import { isRecord, readArray, readNumber, readRecord } from './guards';
import { getJson, type FetchLike } from './http';
import { HttpError, InvalidResponseError, withRetry, type RetryOptions } from './retry';

const MAX_PAGES = 50;

export interface PageResult {
  page: number;
  records: unknown[];
  lastPage: number | null;
  totalRecords: number | null;
}

export interface BreedEntry {
  breed: Breed;
  raw: unknown;
}

export interface AllBreedsResult {
  entries: BreedEntry[];
  totalPages: number;
  failedPages: number[];
  expectedRecords: number | null;
  rejected: string[];
}

export interface DogApiOptions {
  baseUrl?: string;
  pageSize?: number;
  concurrency?: number;
  fetchImpl?: FetchLike;
  retry?: Omit<RetryOptions, 'signal'>;
  simulateFailedPages?: readonly number[];
}

export type DogApi = ReturnType<typeof createDogApi>;

export function parsePage(json: unknown, page: number): PageResult {
  const pagination = readRecord(readRecord(json, 'meta'), 'pagination');
  if (!isRecord(json) || !Array.isArray(json.data)) {
    throw new InvalidResponseError(`Page ${page}: response has no data array`);
  }
  return {
    page,
    records: readArray(json, 'data'),
    lastPage: readNumber(pagination, 'last'),
    totalRecords: readNumber(pagination, 'records'),
  };
}

async function mapWithConcurrency<T, R>(items: readonly T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i] as T);
    }
  });
  await Promise.all(workers);
  return results;
}

export function createDogApi(opts: DogApiOptions = {}) {
  const baseUrl = opts.baseUrl ?? env.apiBaseUrl;
  const pageSize = opts.pageSize ?? env.breedsPageSize;
  const concurrency = opts.concurrency ?? 3;
  const fetchImpl = opts.fetchImpl;

  const get = (path: string, signal?: AbortSignal) =>
    withRetry(() => getJson(`${baseUrl}${path}`, { signal, fetchImpl }), { ...opts.retry, signal });

  async function fetchBreedPage(page: number, signal?: AbortSignal): Promise<PageResult> {
    const path = `/breeds?page[number]=${page}&page[size]=${pageSize}`;
    if (opts.simulateFailedPages?.includes(page)) {
      const json = await withRetry(() => Promise.reject(new HttpError(503, `${baseUrl}${path}`)), {
        ...opts.retry,
        signal,
      });
      return parsePage(json, page);
    }
    const json = await get(path, signal);
    return parsePage(json, page);
  }

  async function fetchAllBreeds(
    signal?: AbortSignal,
    onProgress?: (done: number, total: number) => void,
  ): Promise<AllBreedsResult> {
    const first = await fetchBreedPage(1, signal);
    const inferred =
      first.totalRecords !== null ? Math.ceil(first.totalRecords / pageSize) : first.records.length >= pageSize ? 2 : 1;
    const totalPages = Math.min(MAX_PAGES, Math.max(1, first.lastPage ?? inferred));
    let done = 1;
    onProgress?.(done, totalPages);

    const rest = Array.from({ length: totalPages - 1 }, (_, i) => i + 2);
    const settled = await mapWithConcurrency(rest, concurrency, async (page) => {
      try {
        const r = await fetchBreedPage(page, signal);
        return { ok: true as const, result: r };
      } catch (e) {
        if (signal?.aborted) throw e;
        return { ok: false as const, page, error: e };
      } finally {
        onProgress?.(++done, totalPages);
      }
    });

    const pages: PageResult[] = [first];
    const failedPages: number[] = [];
    for (const s of settled) {
      if (s.ok) pages.push(s.result);
      else failedPages.push(s.page);
    }
    pages.sort((a, b) => a.page - b.page);

    const byId = new Map<string, BreedEntry>();
    const rejected: string[] = [];
    for (const p of pages) {
      for (const raw of p.records) {
        const n = normalizeBreed(raw);
        if (!n.ok) rejected.push(n.reason);
        else if (!byId.has(n.value.id)) byId.set(n.value.id, { breed: n.value, raw });
      }
    }
    const entries = Array.from(byId.values()).sort((a, b) => a.breed.name.localeCompare(b.breed.name));
    return { entries, totalPages, failedPages, expectedRecords: first.totalRecords, rejected };
  }

  async function fetchBreed(id: string, signal?: AbortSignal): Promise<BreedEntry> {
    const json = await get(`/breeds/${encodeURIComponent(id)}`, signal);
    const raw = readRecord(json, 'data');
    const n = normalizeBreed(raw);
    if (!n.ok) throw new InvalidResponseError(`Breed ${id}: ${n.reason}`);
    return { breed: n.value, raw };
  }

  async function fetchGroups(signal?: AbortSignal): Promise<BreedGroup[]> {
    const json = await get('/groups', signal);
    const groups: BreedGroup[] = [];
    for (const raw of readArray(json, 'data')) {
      const n = normalizeGroup(raw);
      if (n.ok) groups.push(n.value);
    }
    return groups.sort((a, b) => a.order - b.order || a.label.localeCompare(b.label));
  }

  return { fetchBreedPage, fetchAllBreeds, fetchBreed, fetchGroups };
}
