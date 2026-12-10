import { Directory, File, Paths } from 'expo-file-system';
import { env } from '@/config/env';
import { getDatabase } from '@/db/database';
import { fileNameForUrl, planEviction, type CacheEntry, type ImageVariant } from './lru';

type Priority = 'high' | 'low';
interface Job {
  url: string;
  variant: ImageVariant;
  pinned: boolean;
}

const MAX_CONCURRENT_DOWNLOADS = 4;
const ACCESS_FLUSH_MS = 10_000;

const entries = new Map<string, CacheEntry>();
const uris = new Map<string, string>();
const inFlight = new Set<string>();
const highQueue: Job[] = [];
const lowQueue: Job[] = [];
const listeners = new Set<() => void>();
const pendingAccess = new Map<string, number>();
let totalBytes = 0;
let active = 0;
let online = true;
let ready = false;
let dir: Directory | null = null;
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function emit() {
  for (const l of listeners) l();
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setOnline(value: boolean) {
  online = value;
  if (value) pump();
}

export function getLocalUri(url: string | null | undefined): string | null {
  return url ? (uris.get(url) ?? null) : null;
}

export function getStats() {
  return { bytes: totalBytes, count: entries.size, maxBytes: env.imageCacheMaxBytes };
}

export async function initImageCache(): Promise<void> {
  if (ready) return;
  dir = new Directory(Paths.cache, 'breed-images');
  const db = await getDatabase();
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
    await db.runAsync('DELETE FROM image_cache');
  }
  const rows = await db.getAllAsync<{
    url: string;
    file_name: string;
    bytes: number;
    variant: string;
    pinned: number;
    last_accessed: number;
  }>('SELECT url, file_name, bytes, variant, pinned, last_accessed FROM image_cache');
  for (const r of rows) {
    const variant: ImageVariant = r.variant === 'large' || r.variant === 'medium' ? r.variant : 'thumb';
    const entry: CacheEntry = {
      url: r.url,
      fileName: r.file_name,
      bytes: r.bytes,
      variant,
      pinned: r.pinned === 1,
      lastAccessed: r.last_accessed,
    };
    entries.set(r.url, entry);
    uris.set(r.url, new File(dir, r.file_name).uri);
    totalBytes += r.bytes;
  }
  ready = true;
  emit();
  pump();
}

export function touch(url: string) {
  const e = entries.get(url);
  if (!e) return;
  e.lastAccessed = Date.now();
  pendingAccess.set(url, e.lastAccessed);
  flushTimer ??= setTimeout(() => void flushAccess(), ACCESS_FLUSH_MS);
}

async function flushAccess() {
  flushTimer = null;
  if (pendingAccess.size === 0) return;
  const batch = Array.from(pendingAccess.entries());
  pendingAccess.clear();
  try {
    const db = await getDatabase();
    await db.withTransactionAsync(async () => {
      for (const [url, ts] of batch) {
        await db.runAsync('UPDATE image_cache SET last_accessed = ? WHERE url = ?', ts, url);
      }
    });
  } catch {}
}

export function request(url: string, variant: ImageVariant, opts: { pinned?: boolean; priority?: Priority } = {}) {
  const pinned = opts.pinned ?? false;
  const existing = entries.get(url);
  if (existing) {
    if (pinned && !existing.pinned) {
      existing.pinned = true;
      void getDatabase().then((db) => db.runAsync('UPDATE image_cache SET pinned = 1 WHERE url = ?', url));
    }
    return;
  }
  if (inFlight.has(url)) return;
  const queue = opts.priority === 'low' ? lowQueue : highQueue;
  if (queue.some((j) => j.url === url)) return;
  queue.push({ url, variant, pinned });
  pump();
}

export function prefetch(urls: readonly string[], variant: ImageVariant, pinned: boolean) {
  for (const url of urls) request(url, variant, { pinned, priority: 'low' });
}

function pump() {
  if (!ready || !online) return;
  while (active < MAX_CONCURRENT_DOWNLOADS) {
    const job = highQueue.pop() ?? lowQueue.shift();
    if (!job) return;
    if (entries.has(job.url) || inFlight.has(job.url)) continue;
    active++;
    inFlight.add(job.url);
    void download(job).finally(() => {
      active--;
      inFlight.delete(job.url);
      pump();
    });
  }
}

async function download(job: Job): Promise<void> {
  if (!dir) return;
  const fileName = fileNameForUrl(job.url);
  try {
    const file = await File.downloadFileAsync(job.url, new File(dir, fileName), { idempotent: true });
    const bytes = file.size;
    const entry: CacheEntry = { ...job, fileName, bytes, lastAccessed: Date.now() };
    const db = await getDatabase();
    await db.runAsync(
      `INSERT INTO image_cache (url, file_name, bytes, variant, pinned, last_accessed) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(url) DO UPDATE SET file_name = excluded.file_name, bytes = excluded.bytes,
         variant = excluded.variant, pinned = MAX(pinned, excluded.pinned), last_accessed = excluded.last_accessed`,
      job.url,
      fileName,
      bytes,
      job.variant,
      job.pinned ? 1 : 0,
      entry.lastAccessed,
    );
    entries.set(job.url, entry);
    uris.set(job.url, file.uri);
    totalBytes += bytes;
    emit();
    await enforceBudget();
  } catch {}
}

async function enforceBudget() {
  const victims = planEviction(Array.from(entries.values()), env.imageCacheMaxBytes);
  if (victims.length === 0 || !dir) return;
  const db = await getDatabase();
  for (const v of victims) {
    try {
      const f = new File(dir, v.fileName);
      if (f.exists) f.delete();
    } catch {}
    entries.delete(v.url);
    uris.delete(v.url);
    totalBytes -= v.bytes;
    await db.runAsync('DELETE FROM image_cache WHERE url = ?', v.url);
  }
  emit();
}

export function invalidate(url: string) {
  const e = entries.get(url);
  if (!e) return;
  entries.delete(url);
  uris.delete(url);
  totalBytes -= e.bytes;
  void getDatabase().then((db) => db.runAsync('DELETE FROM image_cache WHERE url = ?', url));
  emit();
  request(url, e.variant, { pinned: e.pinned });
}
