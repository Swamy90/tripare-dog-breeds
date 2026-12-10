# Technical decisions

Each entry gives the choice, why, and what was given up.

## 0. Assumptions made where the brief and the API disagree

The brief invites questions before starting. These are the points I would have
raised, with the assumption I went with:

| Brief says | API actually does (checked Dec 2026) | What the app does |
| --- | --- | --- |
| "paginated at 48/page (6 pages)" | Default page size is **30 (10 pages)**. `page[size]=48` gives 6 pages | Requests `page[size]=48` (configurable) and **reads the page count from `meta.pagination.last`**. Nothing hard-codes 6 or 283 |
| "up to 9 images" | Up to **10** | No fixed cap; the gallery handles any count |
| Coat length: short/medium/long/wire | `coat.length` ∈ short/medium/long/**hairless**; "wire" is a `coat.type` (texture) | `coatBucket`: wire if type is wire, else hairless, else length. "Hairless" appears as a fifth filter option |
| Groups "Herding, Hound, …" | Names are "Herding Group", "Miscellaneous Class" | Suffix stripped for labels; sorted in the brief's order |
| "11 numeric trait scores" | 10 are 1–5 scores; `exercise_minutes` is minutes/day (20–120) | 10 segmented 1–5 scales + a continuous bar for exercise scaled to 120 min |

Messy data found by profiling all 283 records (and covered by tests using real fixtures):

- *Bavarian Mountain Scent Hound* has `traits: {}`, `coat: {}` and both heights `{}`.
- 5 breeds are missing a height for one or both sexes.
- Temperament tags mix case ("Alert" vs "alert").
- 61 image authors are `null`, 197 `license_url`s are `null`, and several "authors" are
  a paragraph of licence text with email addresses (cleaned and truncated to 80 chars).
- Era strings mix `-` and `–`.

## 1. Framework: Expo (SDK 58) + Expo Router

- **Why:** `npm install && npm run ios` runs in under 3 minutes in Expo Go, with no
  CocoaPods/Gradle step. All native modules used (SQLite, FileSystem, Image, NetInfo,
  FlashList) ship in Expo Go. A Release build is one command (`npm run ios:native -- --configuration Release`).
- **Expo Router** gives file-based, **typed routes** (`experiments.typedRoutes`).
  `router.push({ pathname: '/breed/[id]', params: { id } })` is checked at compile time.
- **Trade-off:** I couldn't use native modules outside Expo Go's set without switching
  the quick start to a dev build.

## 2. State management: Zustand

- **Why:** The state is small but read in many places at different granularity: one
  list row, one breed, the sync phase, the filter set. Zustand selectors
  (`useBreedStore(s => s.breedsById[id])`) re-render only the components whose slice
  changed, without Context re-render cascades, and with less boilerplate than Redux
  Toolkit. Store actions can be called outside React, which the sync engine needs
  (`useBreedStore.getState().setDataset(...)`).
- **Normalized cache:** `breedsById`, `groupsById`, and ordered id arrays. A detail
  refresh replaces one entry. `listItems` (the row projection) is rebuilt, but unchanged
  rows **keep object identity** (shallow-compared), so memoized rows skip rendering.
- **Why not React Query for state:** SQLite is the source of truth and the data is
  one dataset synced as a unit. React Query's per-key cache, plus a persister, would
  duplicate what the repository does. Its retry/backoff is easy to write and test as
  ~60 lines (`api/retry.ts`).
- **Trade-off:** no devtools timeline out of the box. Hand-written single-flight and
  stale logic (covered by tests).

## 3. Persistence: SQLite (expo-sqlite)

- **Why not AsyncStorage:** 283 records with nested arrays come to ~600 KB of JSON. AsyncStorage
  would store one blob that has to be parsed and rewritten whole, with no
  transactions. A partial sync must be able to upsert some rows without touching others.
- **Schema** (`src/db/schema.ts`, migrated with `PRAGMA user_version`):

  | table | columns | notes |
  | --- | --- | --- |
  | `breeds` | `id` PK, `name`, `group_id`, `size_band`, `coat_bucket`, `hypoallergenic`, **`raw`**, `fetched_at`, `detail_fetched_at` | indexes on `group_id`, `name` |
  | `groups` | `id` PK, `name`, `label`, `sort_order` | |
  | `sync_meta` | `key` PK, `value` | `lastSyncedAt`, `lastAttemptAt` |
  | `image_cache` | `url` PK, `file_name`, `bytes`, `variant`, `pinned`, `last_accessed` | index on `(pinned, last_accessed)` for LRU |

- **Store raw, derive on read.** `breeds.raw` is the API record exactly as received.
  The domain model is rebuilt from it at launch. A fix to the normalizer (for example, a new
  quirk in the data) applies to already-cached data without a migration or re-download.
  The cost is normalizing 283 records at launch (a few ms).
- **Facet columns** (`size_band`, `coat_bucket`, …) are written so filtering could move to
  indexed SQL if the dataset grew. At 283 rows, in-memory filtering is ~0.2 ms, so the
  app filters in JS (`domain/filters.ts`), which keeps the logic pure and testable.
- **Deletion only on a complete sync.** `replaceAll` deletes rows not refreshed in this sync,
  in one transaction with the upserts. A partial sync only upserts. An empty "successful"
  response is ignored rather than wiping the cache.

## 4. API layer: custom client with retry, exponential backoff, and page merge

- `getJson` handles a per-request timeout (10 s) and chains an outer `AbortSignal`.
- `withRetry`: up to 4 attempts, delay = `random(0, min(8 s, 500 ms × 2^n))` ("full
  jitter", so reconnecting clients don't retry in lockstep). It retries only network
  errors, timeouts, 408, 429 and 5xx, and honours `Retry-After`.
- **Fetch and merge 6 pages:** page 1 first (it carries `meta.pagination.last`/`records`),
  then pages 2..N with **concurrency 3**. Each page retries independently. A page
  that still fails goes into `failedPages` instead of rejecting the whole sync. Records
  are normalized, **de-duplicated by id** (offset pagination can repeat a record if the
  data shifts between requests), and sorted. Failure of page 1 is fatal, because
  nothing is known without it.
- Response shapes are validated with type guards (`api/guards.ts`). There is no `any` in
  the codebase: ESLint enforces `@typescript-eslint/no-explicit-any: error`, and
  `tsconfig` adds `noUncheckedIndexedAccess`.

## 5. Offline sync strategy

1. **Cache first:** hydrate the store from SQLite before any network call. The list is
   interactive offline.
2. **Freshness:** data is stale after 6 h (configurable). The list always shows "Last synced
   X ago" (updated every 30 s). A banner appears for stale data.
3. **Triggers:** launch, reconnect (NetInfo), foreground (AppState), pull-to-refresh,
   Retry. All go through one single-flight sync (see ARCHITECTURE.md).
4. **Partial failures:** what arrived is merged, the rest stays cached, and a banner
   says "Couldn't load 2 of 6 pages. Showing cached data for the rest." with Retry.
   Reconnecting after a partial/error forces a resync.
5. **Banner states** (`bannerModel`, unit-tested): offline + cache → amber "You're
   offline · Showing cached data (synced 2 hours ago)"; offline, no cache → red;
   syncing → "Syncing breeds · page 3/6"; error with cache → red with Retry.
6. **"Background" sync** here means automatic and non-blocking: it runs without user action
   while the app is open, including when connectivity returns. OS-scheduled sync
   while the app is suspended (`expo-background-task`) needs a dev build. Daily-changing data
   didn't justify that, so it's listed as future work.

## 6. Image caching: which variants, when to upgrade, size limit

Measured variant sizes (WebP): thumb 13–70 KB, medium 60–90 KB, large 130–300 KB,
original JPEG up to 3 MB.

| Variant | Used for | Cached when | Eviction priority |
| --- | --- | --- | --- |
| `thumb` (1st image) | list row (52 pt) | on view, **and prefetched for all 283 breeds after a successful sync on unmetered networks** (~8 MB) | **pinned**: evicted last |
| `medium` | detail hero, gallery pages | when viewed (gallery mounts current ±1 page only) | normal |
| `large` | gallery "View in HD" | only on explicit request | evicted first |
| original | never | never | — |

- **Progressive upgrade:** `<CachedImage>` shows the cached lower variant as an
  `expo-image` placeholder and crossfades to medium/large when that file lands. Offline,
  the thumb (pinned) still shows in the detail hero and gallery.
- **Size limit:** a hard byte budget (`IMAGE_CACHE_MAX_MB`, default 100 MB). After each
  download, `planEviction` (pure, unit-tested) deletes down to 90 % in this order:
  unpinned before pinned, then large → medium → thumb, then least recently used. Access
  times are batched to SQLite every 10 s.
- **Single download path:** images render only from local files. The cache downloads once
  (deduplicated, 4 concurrent). User-visible requests are LIFO ahead of FIFO prefetch, so
  the row you just scrolled to wins. If the OS purges `Caches/`, a failed load
  invalidates the entry and re-downloads.
- **Decoded-bitmap memory (changed after testing on a 4 GB Android phone):** `expo-image`
  renders with `cachePolicy="none"`. Files are already on local disk, so there's no second
  disk cache, and no in-memory cache keeps decoded bitmaps alive after a cell recycles or
  a screen closes. Thumbnails and medium photos decode as RGB_565 on Android (half the
  memory of ARGB_8888, no visible difference at these sizes), and only the user-requested
  HD variant decodes as ARGB. Thumbnails render with no fade transition, so recycled cells
  don't animate. On the TECNO BF7 this cut the scroll-time Graphics memory from 37 MB to
  24 MB and the scroll memory peak from 196 MB to 171 MB (see PERFORMANCE.md §7).
- **Trade-off:** a custom cache instead of `expo-image`'s built-in disk cache, which has no
  byte limit or pinning API.

## 7. List performance: payload richness per row, not row count

**The trade-off the brief asks to call out:** 283 rows is a small list for any
virtualized list. The cost is that each breed record is **heavy**: nested traits, coat,
origin, 10 sources, and up to 10 images × 4 URLs × attribution. That's ~2 KB of
JSON per breed, ~600 KB total. Passing that object to each cell would make every render,
memo comparison and recycle carry the whole payload.

What the app does:

1. **Flat projection.** At ingest, each `Breed` is reduced to a `BreedListItem` with only
   primitives: id, name, group, thumb URL, size, coat, hypoallergenic, 3 trait scores, a
   pre-formatted subtitle and a pre-folded search key. Rows get this, never the `Breed`.
2. **Precompute once, not per render.** Size band, coat bucket, accent-folded search
   text, and the "Medium · 15–23 kg · 12–15 yrs" subtitle are computed during
   normalization.
3. **Stable identities.** The store reuses unchanged `BreedListItem` objects across syncs,
   so `memo(BreedRow)` skips them. `renderItem`, `keyExtractor`, `getItemType`, styles
   and empty components are module-level or `useCallback` (the profiler caught an
   instability here; see PERFORMANCE.md).
4. **FlashList v2** (cell recycling) with `getItemType` separating headers from rows,
   fixed-height rows, sticky group headers, `drawDistance` 500.
5. **Thumbnails:** the 52 pt cell loads the 15–70 KB thumb variant from disk, with
   `recyclingKey` so a recycled cell never flashes the previous breed's image.
6. **Filtering:** one O(n) pass builds the grouped rows plus `stickyHeaderIndices`. The search
   input updates immediately, and filtering runs on a 250 ms debounced value.
7. **Detail data stays in the store**, not in list cells. The detail screen selects
   `breedsById[id]` by id.
8. **Only the active detail tab is mounted.** Keeping visited tabs alive (hidden) would
   preserve the gallery position, but on the 4 GB test phone it held three view trees plus
   gallery bitmaps at once. Switching tabs re-renders from in-memory data, which is
   instant, so the memory win is worth it.

What I gave up: the full normalized dataset (~1 MB of JS objects) stays in memory rather
than lazy-loading detail rows from SQLite. At this size, simpler code and instant detail
navigation win. Past ~5k records, I'd keep only `BreedListItem` in memory and read
details by id.

## 8. Search and filters

- Search matches `name` and `other_names`, case- and accent-insensitive ("monkey terrier" →
  Affenpinscher).
- Filters: values inside a facet are OR-ed, facets are AND-ed. Hypoallergenic is
  Any/Yes/No. Trait thresholds (children/dogs/strangers) are Any/3+/4+/5. **An
  unknown score does not satisfy a threshold.**
- **Size bands** use the average adult weight midpoint across sexes: small < 10 kg,
  medium 10–25, large 25–45, giant ≥ 45 (height fallback when no weight). This puts
  Chihuahua and Yorkshire terrier in small and Mastiff in giant. The thresholds are shown in the filter UI.
- The filter sheet shows a live "Show N breeds" count before it is applied.
- Changing filters or the query scrolls the list to the top. FlashList's default
  `maintainVisibleContentPosition` (designed for chat) otherwise anchored to old rows
  and left a stale sticky header. The E2E test caught this.

## 9. Testing

- **Unit (Jest, `npm test`, 79 tests):** normalization against **real API fixtures**
  (including the empty-traits breed), derived facets, filters/sections, retry/backoff,
  6-page merge/dedupe/partial failure (fake fetch), the sync engine (fake repo + API:
  success, partial, error, single-flight, stale, offline, detail TTL), LRU eviction, banner
  states, and accessibility values on trait scales.
- **E2E (Maestro):** `critical-flow.yaml` (launch → search by alias → details → Traits →
  Gallery attribution → back → filter Toy + hypoallergenic → clear) and
  `partial-failure.yaml` (pull-to-refresh with pages 2 and 5 failing → partial banner,
  Retry, cached data kept). Both pass on the iOS 26.5 simulator and on a physical
  TECNO BF7 (Android 12, 4 GB RAM).
- **QA flags** in `.env.example` exercise failure paths on a real device:
  `EXPO_PUBLIC_SIMULATE_OFFLINE` and `EXPO_PUBLIC_SIMULATE_FAILED_PAGES` (the failed pages go
  through the real retry/backoff path).
- **Device testing found and fixed:** on the slower Android phone, a cold deep link to
  `/breed/[id]` rendered before SQLite hydration finished and briefly said "not available
  offline". The screen now shows a spinner until hydration or the first sync completes.
  `unstable_settings.initialRouteName = 'index'` keeps the list under a deep-linked
  detail, so hardware Back returns to the list instead of exiting.
- **CI:** GitHub Actions runs typecheck, lint, tests with coverage, and the bundle report.

## 10. Accessibility

Rows are single buttons with a spoken summary ("Affenpinscher. Small · 4–6 kg · 14–16 yrs.
Hypoallergenic"). Trait scales are `progressbar`s with `accessibilityValue {min,max,now}`.
The tab bar uses `tablist`/`tab` with `selected` state. Filter chips are checkboxes with checked
state. The sync banner is an `alert` live region. Section headers are `header`s. Images
have labels including the photographer.

## 11. Theme: dark by default, user can switch

The app opens in dark mode whatever the system setting is (`EXPO_PUBLIC_DEFAULT_THEME`,
default `dark`; `light` and `system` also work). The sun/moon icon next to Filters in the list header switches it, and the
choice is remembered. The icons are drawn with plain Views (a disc with eight rays, and a
circle with only its left border, which renders as a crescent). `@expo/vector-icons` is marked
for deprecation in the Expo docs, and its replacement needs native font setup, which is a poor fit for Expo Go. So this adds
no dependency, has no icon font to load (no missing-icon flash), and the icons take their color
from the theme.

- **Store:** `src/theme/themeStore.ts` is a tiny Zustand store. `useTheme()` reads its mode, so
  every screen re-renders with the new palette and nothing else changes.
- **Persistence:** `expo-sqlite/kv-store`, which is **synchronous**, so the saved theme is read
  before the first frame and light mode never flashes on launch. It lives in the same SQLite
  file as the data, so no new dependency was needed.
- **Native chrome:** the store also calls `Appearance.setColorScheme()`, so the keyboard,
  modal sheet, alerts and status bar match the app, not the phone. `app.json` keeps
  `userInterfaceStyle: "automatic"` because a fixed value would block switching to light.
- **Trade-off:** the toggle has two states (dark/light). "Follow system" is available only
  through the env setting. A three-way setting would need a settings screen, which this app
  doesn't otherwise have.

## Future work

- OS-scheduled background refresh (`expo-background-task`, dev build).
- ETag/`If-None-Match` support if the API adds it (avoids re-downloading 6 pages).
- Move the hydrate/normalize step off the JS thread if the dataset grows 10×.
- Crash reporting in `ErrorBoundary.componentDidCatch`.
