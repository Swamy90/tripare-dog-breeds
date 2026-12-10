export const MIGRATIONS: readonly string[] = [
  `
  CREATE TABLE IF NOT EXISTS breeds (
    id                TEXT PRIMARY KEY NOT NULL,
    name              TEXT NOT NULL,
    group_id          TEXT,
    size_band         TEXT NOT NULL,
    coat_bucket       TEXT NOT NULL,
    hypoallergenic    INTEGER,
    raw               TEXT NOT NULL,
    fetched_at        INTEGER NOT NULL,
    detail_fetched_at INTEGER
  );
  CREATE INDEX IF NOT EXISTS idx_breeds_group ON breeds(group_id);
  CREATE INDEX IF NOT EXISTS idx_breeds_name ON breeds(name COLLATE NOCASE);

  CREATE TABLE IF NOT EXISTS groups (
    id         TEXT PRIMARY KEY NOT NULL,
    name       TEXT NOT NULL,
    label      TEXT NOT NULL,
    sort_order INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sync_meta (
    key   TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS image_cache (
    url           TEXT PRIMARY KEY NOT NULL,
    file_name     TEXT NOT NULL,
    bytes         INTEGER NOT NULL,
    variant       TEXT NOT NULL,
    pinned        INTEGER NOT NULL DEFAULT 0,
    last_accessed INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_image_lru ON image_cache(pinned, last_accessed);
  `,
];

export const SCHEMA_VERSION = MIGRATIONS.length;
