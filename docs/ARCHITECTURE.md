# Architecture

## Layers

```mermaid
flowchart LR
  subgraph Network
    API[(dogapi.dog v2)]
    IMG[(images.dogapi.dog)]
  end

  subgraph "Data layer (no React)"
    HTTP["api/http.ts<br/>timeout + abort"]
    RETRY["api/retry.ts<br/>exp. backoff + jitter"]
    DOGAPI["api/dogApi.ts<br/>page 1 → pages 2..N (×3 concurrent)<br/>merge + dedupe"]
    NORM["domain/normalize.ts<br/>unknown → Breed<br/>(type guards)"]
    SYNC["sync/syncEngine.ts<br/>single-flight, partial-failure aware"]
    REPO["db/breedRepository.ts"]
    DB[(SQLite<br/>breeds · groups · sync_meta · image_cache)]
    ICACHE["images/imageCache.ts<br/>LRU, byte budget, priority queue"]
    FS[(Caches/breed-images)]
  end

  subgraph "State (Zustand)"
    BS["breedStore<br/>breedsById · groupsById · listItems"]
    SS["syncStore<br/>phase · lastSyncedAt · isOnline"]
    FSTORE["filterStore<br/>query · filters"]
  end

  subgraph UI
    LIST["Breed list<br/>FlashList + sticky groups"]
    DETAIL["Breed details<br/>Overview · Traits · Gallery"]
    FILTERS["Filters (modal)"]
  end

  API --> HTTP --> RETRY --> DOGAPI --> NORM --> SYNC
  SYNC --> REPO --> DB
  DB -- "hydrate on launch" --> REPO --> SYNC
  SYNC --> BS
  SYNC --> SS
  IMG --> ICACHE --> FS
  ICACHE <--> DB
  BS --> LIST
  BS --> DETAIL
  SS --> LIST
  FSTORE --> LIST
  FILTERS --> FSTORE
  LIST -. "thumb (pinned)" .-> ICACHE
  DETAIL -. "medium / large" .-> ICACHE
  DETAIL -- "refreshDetail(id)" --> SYNC
```

The rule is **API → Cache → UI**. The UI never reads the network. It reads Zustand, which is
filled from SQLite at launch and updated by the sync engine. Network results go to
SQLite first, then to the store.

## Launch sequence

```mermaid
sequenceDiagram
  participant App as _layout.tsx
  participant Sync as syncEngine
  participant DB as SQLite
  participant Store as Zustand
  participant Net as NetInfo
  participant API as Dog API

  App->>Sync: startSync()
  par hydrate
    Sync->>DB: SELECT raw FROM breeds / groups / sync_meta
    DB-->>Sync: 283 raw records
    Sync->>Store: setDataset(normalize(raw))  — list is interactive here
  and image index
    App->>DB: SELECT * FROM image_cache
  end
  App->>Net: fetch()
  alt online and (never synced or stale > 6h)
    Sync->>API: GET /breeds?page[number]=1&page[size]=48
    API-->>Sync: 48 records + meta.pagination.last = 6
    par pages 2..6 (3 at a time, each with retry)
      Sync->>API: GET /breeds?page[number]=n
    and
      Sync->>API: GET /groups
    end
    alt all pages OK
      Sync->>DB: transaction: upsert all + delete missing
      Sync->>Store: setDataset · phase=success · lastSyncedAt=now
      App->>App: prefetch 283 list thumbnails (unmetered only)
    else some pages failed after retries
      Sync->>DB: upsert received rows only (never delete)
      Sync->>Store: mergeBreeds · phase=partial · banner + Retry
    else page 1 failed
      Sync->>Store: phase=error · cached data stays · banner + Retry
    end
  end
```

## Sync triggers

| Trigger | Behaviour |
| --- | --- |
| App launch | Hydrate from SQLite, then sync if never synced or older than `STALE_AFTER_MINUTES` (6 h) |
| Network comes back (NetInfo offline → online) | Sync if stale, **or** forced if the last attempt was `error`/`partial` |
| App returns to foreground (AppState `active`) | Sync if stale |
| Pull-to-refresh / Retry button | Forced sync |
| Open breed details | `GET /breeds/:id` if that breed's detail is older than 1 h (silent on failure) |

All triggers go through one single-flight `sync()`, so pull-to-refresh during a
reconnect-triggered sync waits for the same request instead of starting another.

## Folder map

```
src/
├── app/                 Expo Router routes only (thin): _layout, index, breed/[id], filters
├── api/                 HTTP, retry/backoff, Dog API client, unknown→typed guards
├── domain/              Pure logic: types, normalization, derived facets, filtering, formatting
├── db/                  SQLite schema/migrations and the repository
├── sync/                Sync engine (pure, DI) + app wiring (NetInfo, AppState)
├── images/              Disk image cache (LRU), eviction planner, <CachedImage>
├── store/               Zustand stores (breeds, sync status, filters)
├── features/            list/, detail/, filters/ screens and their components
├── components/          Shared UI: ErrorBoundary, SyncBanner, Chip, hooks
├── theme/               Light/dark tokens, theme store (dark default) + header toggle
├── perf/                Dev-only FPS overlay
└── __tests__/           Jest tests + real API fixtures
```

## Error containment

```
<ErrorBoundary "the app">                 _layout.tsx
├── <ErrorBoundary "the breed list">      around the FlashList (search/banner stay usable)
├── <ErrorBoundary "filters">             filters route
└── <ErrorBoundary "this breed">          detail route, resets when the id changes
    ├── <ErrorBoundary "the overview tab">
    ├── <ErrorBoundary "the traits tab">
    └── <ErrorBoundary "the gallery tab">
```

A malformed record that crashes one tab leaves the other two tabs, the list and
navigation working.
