import type { BreedEntry } from '@/api/dogApi';
import { normalizeBreed } from '@/domain/normalize';
import type { Breed, BreedGroup } from '@/domain/types';
import { getDatabase } from './database';

export interface SyncMeta {
  lastSyncedAt: number | null;
  lastAttemptAt: number | null;
}

export interface Snapshot {
  breeds: Breed[];
  groups: BreedGroup[];
  meta: SyncMeta;
  corruptRows: number;
}

export interface BreedRepository {
  loadSnapshot(): Promise<Snapshot>;
  replaceAll(entries: BreedEntry[], groups: BreedGroup[] | null, now: number): Promise<void>;

  upsertMany(entries: BreedEntry[], groups: BreedGroup[] | null, now: number): Promise<void>;
  upsertDetail(entry: BreedEntry, now: number): Promise<void>;
  getDetailFetchedAt(id: string): Promise<number | null>;
  setMeta(patch: Partial<SyncMeta>): Promise<void>;
}

interface BreedRow {
  raw: string;
}
interface GroupRow {
  id: string;
  name: string;
  label: string;
  sort_order: number;
}
interface MetaRow {
  key: string;
  value: string;
}

function toNumberOrNull(v: string | undefined): number | null {
  if (v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function createSqliteBreedRepository(): BreedRepository {
  async function writeEntries(entries: BreedEntry[], groups: BreedGroup[] | null, now: number) {
    const db = await getDatabase();
    const stmt = await db.prepareAsync(
      `INSERT INTO breeds (id, name, group_id, size_band, coat_bucket, hypoallergenic, raw, fetched_at)
       VALUES ($id, $name, $group, $size, $coat, $hypo, $raw, $now)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name, group_id = excluded.group_id, size_band = excluded.size_band,
         coat_bucket = excluded.coat_bucket, hypoallergenic = excluded.hypoallergenic,
         raw = excluded.raw, fetched_at = excluded.fetched_at`,
    );
    try {
      for (const { breed: b, raw } of entries) {
        await stmt.executeAsync({
          $id: b.id,
          $name: b.name,
          $group: b.groupId,
          $size: b.sizeBand,
          $coat: b.coatBucket,
          $hypo: b.hypoallergenic === null ? null : b.hypoallergenic ? 1 : 0,
          $raw: JSON.stringify(raw),
          $now: now,
        });
      }
    } finally {
      await stmt.finalizeAsync();
    }
    if (groups) {
      for (const g of groups) {
        await db.runAsync(
          `INSERT INTO groups (id, name, label, sort_order) VALUES (?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET name = excluded.name, label = excluded.label, sort_order = excluded.sort_order`,
          g.id,
          g.name,
          g.label,
          g.order,
        );
      }
    }
  }

  return {
    async loadSnapshot() {
      const db = await getDatabase();
      const [rows, groupRows, metaRows] = await Promise.all([
        db.getAllAsync<BreedRow>('SELECT raw FROM breeds ORDER BY name COLLATE NOCASE'),
        db.getAllAsync<GroupRow>('SELECT id, name, label, sort_order FROM groups ORDER BY sort_order, label'),
        db.getAllAsync<MetaRow>('SELECT key, value FROM sync_meta'),
      ]);
      const breeds: Breed[] = [];
      let corruptRows = 0;
      for (const row of rows) {
        let parsed: unknown;
        try {
          parsed = JSON.parse(row.raw) as unknown;
        } catch {
          corruptRows++;
          continue;
        }
        const n = normalizeBreed(parsed);
        if (n.ok) breeds.push(n.value);
        else corruptRows++;
      }
      const meta = new Map(metaRows.map((r) => [r.key, r.value]));
      return {
        breeds,
        groups: groupRows.map((g) => ({ id: g.id, name: g.name, label: g.label, order: g.sort_order })),
        meta: {
          lastSyncedAt: toNumberOrNull(meta.get('lastSyncedAt')),
          lastAttemptAt: toNumberOrNull(meta.get('lastAttemptAt')),
        },
        corruptRows,
      };
    },

    async replaceAll(entries, groups, now) {
      const db = await getDatabase();
      await db.withTransactionAsync(async () => {
        await writeEntries(entries, groups, now);

        await db.runAsync('DELETE FROM breeds WHERE fetched_at <> ?', now);
        if (groups) {
          const ids = groups.map((g) => g.id);
          await db.runAsync(`DELETE FROM groups WHERE id NOT IN (${ids.map(() => '?').join(',') || "''"})`, ...ids);
        }
      });
    },

    async upsertMany(entries, groups, now) {
      const db = await getDatabase();
      await db.withTransactionAsync(() => writeEntries(entries, groups, now));
    },

    async upsertDetail({ breed: b, raw }, now) {
      const db = await getDatabase();
      await db.runAsync(
        `UPDATE breeds SET name = ?, group_id = ?, size_band = ?, coat_bucket = ?, hypoallergenic = ?,
           raw = ?, detail_fetched_at = ? WHERE id = ?`,
        b.name,
        b.groupId,
        b.sizeBand,
        b.coatBucket,
        b.hypoallergenic === null ? null : b.hypoallergenic ? 1 : 0,
        JSON.stringify(raw),
        now,
        b.id,
      );
    },

    async getDetailFetchedAt(id) {
      const db = await getDatabase();
      const row = await db.getFirstAsync<{ detail_fetched_at: number | null }>(
        'SELECT detail_fetched_at FROM breeds WHERE id = ?',
        id,
      );
      return row?.detail_fetched_at ?? null;
    },

    async setMeta(patch) {
      const db = await getDatabase();
      for (const [key, value] of Object.entries(patch)) {
        if (value === undefined || value === null) continue;
        await db.runAsync(
          'INSERT INTO sync_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
          key,
          String(value),
        );
      }
    },
  };
}
