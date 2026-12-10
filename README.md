# Dog Breed Explorer — Tripare AI assessment

An offline-first React Native (Expo SDK 58, TypeScript strict) app for browsing and
filtering all 283 breeds from [Dog API v2](https://dogapi.dog/docs/api-v2).

| Breed list (light) | Breed list (dark) | Filters applied |
| --- | --- | --- |
| <img src="docs/images/list-light.png" width="240"/> | <img src="docs/images/list-dark.png" width="240"/> | <img src="docs/images/list-filtered.png" width="240"/> |

| Filter sheet | Details: traits | Details: gallery + attribution | Offline banner |
| --- | --- | --- | --- |
| <img src="docs/images/filters-sheet.png" width="200"/> | <img src="docs/images/detail-traits.png" width="200"/> | <img src="docs/images/detail-gallery.png" width="200"/> | <img src="docs/images/offline.png" width="200"/> |

| Partial sync failure (iOS) | Android: list (TECNO BF7, Android 12) | Android: details | Android: partial failure |
| --- | --- | --- | --- |
| <img src="docs/images/partial-failure.png" width="200"/> | <img src="docs/images/android-list.png" width="200"/> | <img src="docs/images/android-detail.png" width="200"/> | <img src="docs/images/android-partial-failure.png" width="200"/> |

Tested on the **iOS 26.5 simulator (iPhone 17 Pro)** and a **physical Android 12 phone (TECNO BF7, 4 GB RAM)**.
Both E2E flows pass on both platforms (last re-run on 10 Dec 2026, after the dark-theme change).

---

## Demo

The app running on the iOS 26.5 simulator (iPhone 17 Pro) in its default dark theme, opened from
the SQLite cache.
It browses the grouped list and searches by an alternate name ("monkey terrier" finds
Affenpinscher). It opens the Overview and Traits tabs, then swipes through all 9 gallery
photos with each photo's credit and license. It applies Toy + Small + Hypoallergenic filters
and clears them, and finishes by switching to light mode with the sun icon next to Filters.

<img src="docs/images/demo.gif" width="250" alt="Screen recording of the app: dark list, search, breed details, swiping through the gallery, filters, then switching to light mode"/>

The GIF plays at real speed (24 fps). Pauses between steps are trimmed to about a second.
For the full 60 fps recording, see [docs/images/demo.mp4](docs/images/demo.mp4) (60 s). It was recorded with production JS
(`npx expo start --no-dev --minify`), so it reflects real scrolling performance and not dev-mode
overhead. The walkthrough is scripted in [`.maestro/demo.yaml`](.maestro/demo.yaml). To
re-record it, run `xcrun simctl io booted recordVideo demo.mov` while running
`maestro test .maestro/demo.yaml`.

---

## Quick start

```bash
npm install
cp .env.example .env
npm run ios        # or: npm run android
```

`npm run ios` starts Metro and opens the app in **Expo Go** on the iOS Simulator, installing
Expo Go automatically the first time. No CocoaPods or Xcode build step, so it runs in well
under 3 minutes. Requires Node ≥ 22.13 and Xcode with an iOS simulator (or Android Studio
with an emulator for `npm run android`).

| Script | What it does |
| --- | --- |
| `npm test` | Jest unit + component tests (79 tests) |
| `npm run typecheck` | `tsc --noEmit` (strict, `noUncheckedIndexedAccess`) |
| `npm run lint` | ESLint (`eslint-config-expo` + `no-explicit-any: error`) |
| `npm run ios:native -- --configuration Release` | Native Release build (used for the performance numbers) |
| `npm run bundle:analyze` | Production export + per-package bundle breakdown |
| `maestro test .maestro/critical-flow.yaml` | E2E: search → details → tabs → filters (needs [Maestro](https://maestro.mobile.dev) and `npm start`). Android: add `-e APP_ID=host.exp.exponent` |
| `maestro test .maestro/partial-failure.yaml` | E2E: pull-to-refresh with pages 2 and 5 failing → partial banner + cached data (start Metro with `EXPO_PUBLIC_SIMULATE_FAILED_PAGES=2,5 npm start`) |

The flows open Metro on port 8081. If Metro runs on another port, pass it with `-e PORT=8082`.

All configuration is in [`.env.example`](.env.example): API base URL, page size, staleness
window, image cache budget, timeouts, and dev-only perf and offline flags.

---

## Architecture overview

The app follows a strict **API → Cache → UI** flow. The UI never talks to the network. On
launch, the data layer **hydrates the Zustand store from SQLite** first, so the list is
interactive from cache, offline included. Then it decides whether to sync. A sync fetches
page 1 of `/breeds` to learn the page count from `meta.pagination`, then fetches the
remaining pages three at a time. Each page has its own retry with exponential backoff and
jitter. Records are validated from `unknown` with type guards, normalized (the API's data
has empty objects, missing heights, mixed-case tags and paragraph-long "authors"),
de-duplicated and merged into one dataset.

Persistence comes before display. A **complete** sync replaces the SQLite dataset in one
transaction. A **partial** sync (some pages failed after retries) only upserts what
arrived and leaves the rest cached, and the UI shows a banner with Retry. Sync runs
automatically on launch, when the network returns (NetInfo), and when the app comes to
the foreground. Each trigger fires only when data is older than 6 h or the last attempt
failed. Pull-to-refresh forces a sync. Every trigger shares one single-flight sync. The list
always shows "Last synced X ago".

Images go through a custom disk cache with a **100 MB byte budget and LRU eviction**.
List thumbnails for all 283 breeds are pinned and prefetched after a sync on unmetered
networks (~8 MB), so the list looks complete offline. `medium` is cached when you open a
breed, and `large` only when you tap "View in HD". The cached thumbnail shows as a
placeholder while the larger variant loads.

```mermaid
flowchart LR
  API[(Dog API v2)] -->|"page 1 → pages 2..6<br/>retry + backoff"| Client[dogApi client]
  Client -->|"unknown → Breed<br/>type guards"| Normalize[normalize]
  Normalize --> Sync[syncEngine<br/>single-flight<br/>partial-failure aware]
  Sync -->|transaction| DB[(SQLite)]
  DB -->|hydrate on launch| Sync
  Sync --> Store[Zustand<br/>normalized breeds/groups]
  Store --> UI[List · Details · Filters]
  IMG[(images.dogapi.dog)] --> ImgCache[Image cache<br/>LRU · 100 MB] --> UI
  Net[NetInfo / AppState] -. triggers .-> Sync
```

More detail, including the launch sequence diagram and error-boundary map:
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## Key technical decisions

Full rationale and trade-offs: [docs/DECISIONS.md](docs/DECISIONS.md).

**State management: Zustand.** Many components read small slices (one row, one breed,
the sync phase). Selectors re-render only what changed, and the sync engine can update
the store outside React. The cache is normalized (`breedsById`, `groupsById`). List rows get
a flat, primitive-only projection whose object identity survives re-syncs, so memoized
rows skip work. React Query was left out because SQLite is the source of truth and the data
syncs as one dataset; the retry/backoff it would add is ~60 tested lines here.

**Database: SQLite (expo-sqlite).** Partial syncs need row-level upserts and transactions,
which AsyncStorage's single blob can't do. Each row stores the **raw API record**, and the
domain model is derived on read, so normalizer fixes apply to cached data without a
migration. Filterable facets are indexed columns for future SQL filtering, but at 283
rows filtering runs in memory in ~0.2 ms. Schema: `breeds`, `groups`, `sync_meta`,
`image_cache`.

**Offline sync strategy.**
1. Hydrate from SQLite before any network call.
2. Sync on launch, reconnect, foreground and pull-to-refresh, only when data is stale
   (6 h) or the last attempt failed.
3. Page-level retries.
4. Partial results are merged, never deleted.
5. Banners for offline, syncing (page x/6), partial and error. Each shows the age of the
   cached data and offers Retry.

**Assumptions where the brief and the live API differ:** the API defaults to 30 per page
(10 pages), so the app requests `page[size]=48` and follows `meta.pagination.last` rather than
hard-coding 6. Breeds have up to 10 images, not 9. "Wire" is a coat *type*, and the API also
has "hairless" lengths, so both are filter options. See DECISIONS.md §0.

**Theme: dark by default.** The app opens in dark mode regardless of the phone's setting
(`EXPO_PUBLIC_DEFAULT_THEME`). The sun/moon icon next to Filters in the list header switches it, the
choice is saved with expo-sqlite's synchronous key-value store (so light mode never flashes on launch),
and `Appearance.setColorScheme()` makes the keyboard and system sheets match. See DECISIONS.md §11.

---

## Performance report

Full methodology, raw numbers and screenshots: [docs/PERFORMANCE.md](docs/PERFORMANCE.md).

Measured on an iPhone 17 Pro simulator (iOS 26.5) unless the row names a device. Release build unless noted.

| | Result | Target |
| --- | --- | --- |
| **Bundle size** | 2.29 MB Hermes bytecode, 0.98 MB gzipped. react-native 44 %, expo-router 27 %, FlashList 4 %, **app code 2.4 % (56 KB)** | documented |
| **Full 283-breed list render** (React Profiler, dev) | 10.9 ms mount, slowest commit 13.8 ms across 703 commits | — |
| **FPS** (FlashList auto-scroll benchmark, all 292 rows down and back) | **60.0 avg / 60.0 min** JS FPS | 60 fps |
| **Memory** (iOS) | 73 MB idle → **95 MB peak** during the full scroll → 86 MB settled | < 150 MB |
| **Memory** (Android, TECNO BF7) | 84 MB at launch → **177 MB peak** with a breed's gallery open → 143 MB at the end. **Over budget at peak**, see below | < 150 MB |
| **Initial load from cache** | list with thumbnails drawn **≈ 0.8 s** after launch | < 3 s |

| Profiler (dev overlay) | FPS benchmark (Release) | Memory during scroll (Release) |
| --- | --- | --- |
| <img src="docs/images/perf-profiler-dev.png" width="220"/> | <img src="docs/images/perf-benchmark-release.png" width="220"/> | <img src="docs/images/perf-memory-release.svg" width="360"/> |

Bundle breakdown (`npm run bundle:analyze`):

| Package | Share | ≈ Bytecode |
| --- | ---: | ---: |
| react-native | 43.9% | 1032 KB |
| expo-router | 27.0% | 635 KB |
| @shopify/flash-list | 4.4% | 103 KB |
| react-native-screens | 3.4% | 80 KB |
| @react-native/virtualized-lists | 3.1% | 73 KB |
| expo | 2.8% | 66 KB |
| app code (src/) | 2.4% | 56 KB |
| everything else (42 packages) | 12.9% | 304 KB |

**Memory.** On iOS, the first measurement peaked at 142 MB, mostly decoded thumbnails kept in
expo-image's memory cache. Rendering from the app's own disk cache with `cachePolicy="none"`
brought the peak down to 95 MB (PERFORMANCE.md §4). On the 4 GB Android phone, the same change
lowered the scroll peak from 196 MB to 171 MB. Normal use still peaks at **177 MB** with a
breed's gallery open, so Android misses the 150 MB target at peak. The cause and the next
steps (decoding at display size, keeping only nearby gallery pages decoded) are in
PERFORMANCE.md §7.

<img src="docs/images/perf-memory-android.svg" width="480" alt="Android memory chart: 84 MB at launch, 177 MB peak with gallery open, 143 MB at the end"/>

---

## Testing

- **79 Jest tests** (`npm test`): normalization against real API fixtures, the 6-page
  merge/dedupe/partial failure, retry/backoff, the sync engine (success, partial, error,
  offline, single-flight, staleness, detail TTL), filters/search/grouping, LRU eviction,
  banner states, error boundary recovery, trait-scale accessibility values, and the theme store
  (dark default, saved choice, toggle).
- **E2E (Maestro), passing on the iOS simulator and a physical Android phone:**
  - [`.maestro/critical-flow.yaml`](.maestro/critical-flow.yaml) searches by an alternate
    name, opens details, checks all three tabs including photo attribution, applies
    Toy + hypoallergenic filters, and clears them.
  - [`.maestro/partial-failure.yaml`](.maestro/partial-failure.yaml) forces pages 2 and 5 to
    return HTTP 503, pulls to refresh, and asserts the partial-sync banner, the Retry button,
    and that cached breeds stay visible.
- **CI:** [`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs typecheck, lint, tests
  with coverage, and the bundle report on every push and PR.

## Project structure

```
docs/            ARCHITECTURE.md · DECISIONS.md · PERFORMANCE.md · images/
src/app/         Expo Router routes (typed): index, breed/[id], filters
src/api/         HTTP, retry/backoff, Dog API client, type guards
src/domain/      Types, normalization, derived facets, filtering (pure)
src/db/          SQLite schema + repository
src/sync/        Sync engine (dependency-injected) + NetInfo/AppState wiring
src/images/      LRU disk image cache + <CachedImage>
src/store/       Zustand stores
src/features/    list/, detail/, filters/
src/__tests__/   Jest tests + real API fixtures
.maestro/        E2E, screenshot and demo-recording flows
```
