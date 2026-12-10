# Performance

All numbers were measured on 9 Dec 2026, on an **iPhone 17 Pro simulator (iOS 26.5)** on an
Apple Silicon Mac, unless noted. A simulator is not a device: absolute memory and FPS on a
mid-range phone will differ, so treat these as relative and regression baselines. Each
section says how to reproduce it.

## Summary

| Target (brief) | Result | Build | How measured |
| --- | --- | --- | --- |
| Initial load < 3 s to interactive (cached data) | **≈ 0.8 s** from launch to a fully drawn list with thumbnails | Release | Screenshots polled every ~120 ms after `simctl launch` |
| List scroll 60 fps sustained | **60.0 avg / 60.0 min JS FPS** scrolling all 292 rows (283 breeds + 9 headers) down and back | Release | FlashList `useBenchmark` (auto-scroll) |
| Memory < 150 MB under normal use | **73 MB** idle → **93 MB** peak during the full scroll (94.9 MB OS-reported) → **86 MB** settled. Was 142 MB before the decoded-bitmap change (§4). Android device: see §7 | Release | `footprint` sampled every 1 s |
| Full 283-row list render | **10.9 ms** initial mount, slowest commit **13.8 ms** | Dev | `React.Profiler` around the list |
| Main bundle | **2.29 MB** Hermes bytecode (**0.98 MB** gzipped), app code 56 KB | Production export | `npm run bundle:analyze` |

## 1. Bundle analysis

```bash
npm run bundle:analyze   # expo export --platform ios --source-maps + scripts/bundle-report.mjs
```

```
Platform: ios
Size:     2349.1 KB (Hermes bytecode), 998.7 KB gzipped
Modules:  1285
```

| Package | Share | ≈ Bytecode |
| --- | ---: | ---: |
| react-native | 43.9% | 1032.3 KB |
| expo-router (incl. vendored React Navigation) | 27.0% | 634.9 KB |
| @shopify/flash-list | 4.4% | 102.8 KB |
| react-native-screens | 3.4% | 79.5 KB |
| @react-native/virtualized-lists | 3.1% | 72.8 KB |
| expo | 2.8% | 66.2 KB |
| **app code (src/)** | **2.4%** | **56.4 KB** |
| expo-sqlite (incl. the key-value store used for the theme setting) | 1.8% | 41.5 KB |
| expo-file-system | 1.4% | 33.3 KB |
| whatwg-url-minimum | 1.1% | 25.3 KB |
| expo-modules-core | 0.7% | 17.6 KB |
| expo-image | 0.7% | 16.5 KB |
| @expo/cli | 0.7% | 15.6 KB |
| @expo/devtools | 0.6% | 15.2 KB |
| regenerator-runtime | 0.5% | 11.6 KB |
| 34 other packages | 5.4% | 127.6 KB |

The per-package split is proportional to pre-minification source bytes from the source map.
It shows what dominates, not exact bytecode bytes. The bundle is mostly framework.
The only notable runtime dependency I added is FlashList (~100 KB), and it pays for itself
in recycling. Zustand is under 2 KB. Hermes bytecode is memory-mapped, not parsed, so bundle
size matters less for startup than JS parse time would.

## 2. List render: React Profiler (full 283-breed list)

<img src="images/perf-profiler-dev.png" width="280" alt="Dev overlay: list mount 10.9 ms, max commit 13.8 ms, benchmark 60 fps"/>

`EXPO_PUBLIC_PERF_AUTOSCROLL=true` wraps the list in a `<React.Profiler>` and shows an
overlay. `React.Profiler` only reports in development builds, so these are **dev-mode
numbers**, slower than production:

| Metric | Value |
| --- | --- |
| Initial mount of the list (292 rows; FlashList draws only what's on screen + `drawDistance`) | 10.9 ms |
| Slowest commit during the full benchmark scroll (703 commits) | 13.8 ms |
| Typical commit while scrolling | 0.2–2 ms |

**What profiling caught and fixed:**
1. My first profiler hook wrote to state from `onRender`. That re-rendered the list,
   which fired `onRender` again: a commit every frame. The data now goes to a ref and the
   overlay polls it once a second.
2. The same trace showed the list re-rendering because `keyExtractor`, `getItemType`,
   `contentContainerStyle`, `maintainVisibleContentPosition` and `ListEmptyComponent` were
   recreated on every render. They're now module-level constants.

## 3. FPS during interactions

<img src="images/perf-benchmark-release.png" width="280" alt="Release build benchmark: avg 60.0 / min 60.0 fps"/>

FlashList's `useBenchmark` auto-scrolls the list from top to bottom and back while
`JSFPSMonitor` samples the JS thread. Thumbnails load from the disk cache during the run.

| Build | JS FPS avg | JS FPS min |
| --- | ---: | ---: |
| Release (native, `--configuration Release`) | **60.0** | **60.0** |
| Development (Expo Go, dev mode) | 60.0 | 60.0 |

The overlay's own requestAnimationFrame meter read 60 fps, with a minimum of 59 that came
from app launch, not scrolling. UI-thread FPS isn't visible to JS. To check it, enable
**Perf Monitor** from the dev menu, or use Xcode Instruments' *Animation Hitches*
template on a device build.

Reproduce:
```bash
EXPO_PUBLIC_PERF_AUTOSCROLL=true npx expo run:ios --configuration Release
# result shows in the bottom-right overlay ~3 s after the list appears
```

## 4. Memory

![Memory chart](images/perf-memory-release.svg)

Physical footprint of the Release app process, sampled every second with `footprint`
during cold launch → full auto-scroll → idle (the chart above):

| Phase | Footprint |
| --- | ---: |
| Cold launch, list interactive (cached data) | 73 MB |
| During full scroll (all 283 thumbnails decoded once) | 93 MB sampled / **94.9 MB OS-reported peak** |
| Settled afterwards | 86 MB |

That's about 55 MB under the 150 MB budget.

**Before → after.** The first measurement was taken with `expo-image`'s default memory cache:
**78 MB idle → 142 MB peak → 133 MB settled**, only ~8 MB under budget. The `footprint`
breakdown from that run showed where the memory went:

```
DogBreeds [33932]: 64-bit    Footprint: 133 MB      (before the change)
  Dirty      Clean  Reclaimable    Regions    Category
  45 MB        0 B          0 B        922    CG raster data      ← decoded thumbnail bitmaps
  25 MB        0 B          0 B          1    MALLOC_LARGE        ← Hermes heap
  24 MB        0 B          0 B         17    untagged (VM_ALLOCATE)
  19 MB        0 B        24 MB         18    MALLOC_SMALL
   6 MB       32 KB         0 B        684    __DATA
```

Almost all of the growth was decoded thumbnails: every one of the 283 list images, held in
`expo-image`'s in-memory cache after scrolling end to end. The fix (DECISIONS.md §6) renders
images with `cachePolicy="none"`. The files are already on local disk in the app's own LRU
cache, so nothing keeps a decoded bitmap alive once its cell recycles. That cut the iOS peak
from 142 MB to 95 MB. (The same change also decodes thumbnails and medium photos as RGB_565
on Android; `decodeFormat` has no effect on iOS.) The cost is a re-decode from disk when a
recycled row scrolls back into view. The FPS benchmark in §3 was recorded after this change
and still holds 60 fps, so the re-decode doesn't show up as dropped frames.

Still open: thumbnails are 13–70 KB WebPs but decode at full pixel size. Decoding at the
displayed size (52 pt × 3 = 156 px) would cut scroll-time memory further.

Expo Go is **not** a valid memory baseline: its footprint is 340–360 MB before this app
loads, because it carries dev tools and every SDK module. That's why these measurements
use a native Release build.

Reproduce:
```bash
EXPO_PUBLIC_PERF_AUTOSCROLL=true npx expo run:ios --configuration Release
footprint -p $(pgrep -x DogBreeds)        # or Xcode ▸ Debug Navigator ▸ Memory on a device
```

## 5. Initial load (cached data)

<img src="images/perf-launch-0.82s.png" width="280" alt="Fully drawn list 0.82 s after launch"/>

Screenshots polled after `xcrun simctl launch` on a Release build with a warm SQLite cache:
the launch screen is still showing at 0.58 s, and the full list with thumbnails is drawn by
**0.82 s**. The path to interactive never waits on the network: SQLite hydrate (283 raw
rows → normalize → store) and the image-cache index load run in parallel, and sync starts
afterwards.

## 6. Where the per-row work went

These rows are heavy (nested traits, coat, origin, sources, up to 10 images with
attribution: ~2 KB of JSON each), so the optimization is about **payload per row**, not row
count. Details are in [DECISIONS.md §7](DECISIONS.md#7-list-performance-payload-richness-per-row-not-row-count).
In short: rows get a flat primitive projection, labels and search keys are precomputed at
ingest, object identity is stable across syncs, FlashList recycles with typed cells,
thumbnails come from the disk cache, and filtering is a single O(n) pass on a debounced query.

## 7. Android device memory (TECNO BF7)

![Android memory chart](images/perf-memory-android.svg)

Total PSS of the production Release APK on a **physical TECNO BF7 (Android 12, 4 GB RAM,
720p)**, sampled every ~1 s with `dumpsys meminfo` while Maestro drove normal use: launch,
12 flings through the list, search, open a breed, Traits, Gallery (3 swipes), back, a second
breed, back.

| Phase | Total PSS |
| --- | ---: |
| Launch, list interactive | 84 MB |
| Browsing the list (flings) | ~130–157 MB |
| **Peak**, a breed open with its gallery | **177 MB** |
| End, back on the list | 143 MB |

**This misses the 150 MB target on this device.** Browsing the list sits near the budget,
and opening a breed with its gallery goes over it, peaking at 177 MB. The simulator numbers
(§4) are much lower because iOS `footprint` and Android PSS count different things. PSS
includes the app's share of graphics buffers and of the shared ART/Hermes runtime pages,
so the two aren't comparable.

The decoded-bitmap change (DECISIONS.md §6) was made after an earlier run on this phone. It
lowered scroll-time Graphics memory from 37 MB to 24 MB and the scroll peak from 196 MB to
171 MB. What I'd try next, in order:

1. Decode list thumbnails and gallery photos at their displayed size, not full resolution.
2. Keep only the visible gallery page and its neighbours decoded, not every page the user
   has swiped past.
3. Release the detail screen's images when it's popped from the stack, so the list doesn't
   carry them.

Reproduce: `adb shell dumpsys meminfo ai.tripare.dogbreeds` in a loop while the flow runs,
on a Release build (`npx expo run:android --variant release`).
