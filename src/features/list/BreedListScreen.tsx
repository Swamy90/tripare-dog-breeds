import { FlashList, useBenchmark, type FlashListRef } from '@shopify/flash-list';
import { router, Stack } from 'expo-router';
import { Profiler, useCallback, useEffect, useMemo, useRef, useState, type ProfilerOnRenderCallback } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useShallow } from 'zustand/react/shallow';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { SyncBanner, bannerModel } from '@/components/SyncBanner';
import { useDebouncedValue } from '@/components/useDebouncedValue';
import { useNow } from '@/components/useNow';
import { env } from '@/config/env';
import { activeFilterCount, buildSections, type ListRow } from '@/domain/filters';
import { formatRelativeTime } from '@/domain/format';
import { PerfOverlay } from '@/perf/PerfOverlay';
import { selectGroups, useBreedStore } from '@/store/breedStore';
import { useFilterStore } from '@/store/filterStore';
import { useSyncStore } from '@/store/syncStore';
import { refreshNow } from '@/sync';
import { ThemeToggle } from '@/theme/ThemeToggle';
import { useTheme } from '@/theme/useTheme';
import { ActiveFilters } from './ActiveFilters';
import { BreedRow } from './BreedRow';
import { SectionHeader } from './SectionHeader';

const SEARCH_DEBOUNCE_MS = 250;
const noopProfiler: ProfilerOnRenderCallback = () => undefined;

const keyExtractor = (row: ListRow) => row.key;
const getItemType = (row: ListRow) => row.kind;
const LIST_CONTENT_STYLE = { paddingBottom: 24 };
const MVCP_DISABLED = { disabled: true };

export function BreedListScreen() {
  const t = useTheme();
  const now = useNow();
  const hydrated = useBreedStore((s) => s.hydrated);
  const items = useBreedStore((s) => s.listItems);
  const groups = useBreedStore(useShallow(selectGroups));
  const sync = useSyncStore(
    useShallow((s) => ({
      phase: s.phase,
      isOnline: s.isOnline,
      lastSyncedAt: s.lastSyncedAt,
      message: s.message,
      progress: s.progress,
    })),
  );
  const filters = useFilterStore((s) => s.filters);
  const query = useFilterStore((s) => s.query);
  const setQuery = useFilterStore((s) => s.setQuery);
  const [userRefreshing, setUserRefreshing] = useState(false);
  const listRef = useRef<FlashListRef<ListRow>>(null);

  const debouncedQuery = useDebouncedValue(query, SEARCH_DEBOUNCE_MS);
  const sections = useMemo(
    () => buildSections(items, groups, filters, debouncedQuery),
    [items, groups, filters, debouncedQuery],
  );

  const hasData = items.length > 0;
  const isStale = sync.lastSyncedAt === null || now - sync.lastSyncedAt > env.staleAfterMs;
  const banner = bannerModel({ ...sync, hasData, isStale, now });
  const filterCount = activeFilterCount(filters);

  const onRefresh = useCallback(async () => {
    setUserRefreshing(true);
    try {
      await refreshNow();
    } finally {
      setUserRefreshing(false);
    }
  }, []);

  const openBreed = useCallback((id: string) => {
    router.push({ pathname: '/breed/[id]', params: { id } });
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: ListRow }) =>
      item.kind === 'header' ? (
        <SectionHeader title={item.title} count={item.count} />
      ) : (
        <BreedRow item={item.item} onPress={openBreed} />
      ),
    [openBreed],
  );

  useEffect(() => {
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [filters, debouncedQuery]);

  const [benchResult, setBenchResult] = useState<string | null>(null);
  const { startBenchmark } = useBenchmark(
    listRef as React.RefObject<FlashListRef<ListRow>>,
    (r) => {
      const text = r.js
        ? `bench avg ${r.js.averageFPS.toFixed(1)} / min ${r.js.minFPS.toFixed(1)} fps`
        : 'bench interrupted';
      setBenchResult(text);
      console.log(`[perf] ${text}\n${r.formattedString ?? ''}`);
    },
    { startManually: true, speedMultiplier: 1 },
  );
  const perfEnabled = env.perfOverlay || env.perfAutoScroll;

  const profile = useRef({ mount: null as number | null, maxUpdate: 0, commits: 0 });
  const onRender = useCallback<ProfilerOnRenderCallback>((_id, phase, actualDuration) => {
    const p = profile.current;
    p.commits++;
    if (phase === 'mount') p.mount = actualDuration;
    else p.maxUpdate = Math.max(p.maxUpdate, actualDuration);
    if (phase === 'mount' || actualDuration > 8) console.log(`[perf] list ${phase} ${actualDuration.toFixed(1)}ms`);
  }, []);
  const rowCount = sections.rows.length;
  const getPerfText = useCallback(() => {
    const p = profile.current;
    return [
      `rows ${rowCount}`,
      p.mount !== null ? `list mount ${p.mount.toFixed(1)}ms` : null,
      p.commits > 1 ? `max commit ${p.maxUpdate.toFixed(1)}ms (${p.commits})` : null,
      benchResult,
    ]
      .filter(Boolean)
      .join('\n');
  }, [rowCount, benchResult]);
  const startBenchmarkRef = useRef(startBenchmark);
  useEffect(() => {
    startBenchmarkRef.current = startBenchmark;
  }, [startBenchmark]);
  const benchReady = env.perfAutoScroll && sections.rows.length >= 100;
  useEffect(() => {
    if (!benchReady) return;
    const id = setTimeout(() => startBenchmarkRef.current(), 3000);
    return () => clearTimeout(id);
  }, [benchReady]);

  return (
    <View style={[styles.screen, { backgroundColor: t.background }]}>
      <Stack.Screen
        options={{
          title: 'Dog Breeds',
          headerRight: () => (
            <View style={styles.headerActions}>
              <ThemeToggle />
              <Pressable
                onPress={() => router.push('/filters')}
                accessibilityRole="button"
                accessibilityLabel={filterCount > 0 ? `Filters, ${filterCount} active` : 'Filters'}
                hitSlop={10}
                testID="open-filters"
              >
                <Text style={[styles.headerBtn, { color: t.primary }]}>
                  Filters{filterCount > 0 ? ` (${filterCount})` : ''}
                </Text>
              </Pressable>
            </View>
          ),
        }}
      />
      <SyncBanner model={banner} onRetry={() => void refreshNow()} />
      <View style={[styles.searchWrap, { backgroundColor: t.background }]}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search breeds or other names"
          placeholderTextColor={t.textMuted}
          style={[styles.search, { backgroundColor: t.surfaceAlt, color: t.text }]}
          autoCorrect={false}
          autoCapitalize="none"
          clearButtonMode="while-editing"
          returnKeyType="search"
          accessibilityLabel="Search breeds"
          testID="search-input"
        />
        <Text style={[styles.meta, { color: t.textMuted }]} testID="freshness-label">
          {hasData ? `${sections.matchCount} of ${items.length} breeds · ` : ''}
          {sync.lastSyncedAt !== null ? `Last synced ${formatRelativeTime(sync.lastSyncedAt, now)}` : 'Not synced yet'}
        </Text>
      </View>
      <ActiveFilters />

      <ErrorBoundary feature="the breed list">
        {!hydrated ? (
          <Centered>
            <ActivityIndicator />
          </Centered>
        ) : !hasData ? (
          <EmptyDataState phase={sync.phase} message={sync.message} progress={sync.progress} onRetry={onRefresh} />
        ) : (
          <Profiler id="BreedList" onRender={perfEnabled ? onRender : noopProfiler}>
            <FlashList
              ref={listRef}
              data={sections.rows}
              renderItem={renderItem}
              keyExtractor={keyExtractor}
              getItemType={getItemType}
              stickyHeaderIndices={sections.stickyHeaderIndices}
              refreshing={userRefreshing}
              onRefresh={onRefresh}
              keyboardDismissMode="on-drag"
              keyboardShouldPersistTaps="handled"
              maintainVisibleContentPosition={MVCP_DISABLED}
              testID="breed-list"
              ListEmptyComponent={NoMatches}
              contentContainerStyle={LIST_CONTENT_STYLE}
            />
          </Profiler>
        )}
      </ErrorBoundary>
      {perfEnabled ? <PerfOverlay getExtra={getPerfText} /> : null}
    </View>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <View style={styles.centered}>{children}</View>;
}

function EmptyDataState({
  phase,
  message,
  progress,
  onRetry,
}: {
  phase: string;
  message: string | null;
  progress: { done: number; total: number } | null;
  onRetry: () => void;
}) {
  const t = useTheme();
  if (phase === 'syncing' || phase === 'idle') {
    return (
      <Centered>
        <ActivityIndicator />
        <Text style={[styles.emptyText, { color: t.textMuted }]}>
          Downloading breeds{progress && progress.total > 0 ? ` (${progress.done}/${progress.total} pages)` : '…'}
        </Text>
      </Centered>
    );
  }
  return (
    <Centered>
      <Text style={[styles.emptyTitle, { color: t.text }]}>No breeds yet</Text>
      <Text style={[styles.emptyText, { color: t.textMuted }]}>{message ?? 'The first download did not finish.'}</Text>
      <Pressable onPress={onRetry} accessibilityRole="button" style={[styles.retry, { backgroundColor: t.primary }]}>
        <Text style={{ color: t.primaryText, fontWeight: '600' }}>Try again</Text>
      </Pressable>
    </Centered>
  );
}

function NoMatches() {
  const t = useTheme();
  const reset = useFilterStore((s) => s.reset);
  const setQuery = useFilterStore((s) => s.setQuery);
  return (
    <View style={styles.noMatches}>
      <Text style={[styles.emptyTitle, { color: t.text }]}>No breeds match</Text>
      <Text style={[styles.emptyText, { color: t.textMuted }]}>Try removing a filter or changing your search.</Text>
      <Pressable
        onPress={() => {
          reset();
          setQuery('');
        }}
        accessibilityRole="button"
        style={[styles.retry, { backgroundColor: t.primary }]}
      >
        <Text style={{ color: t.primaryText, fontWeight: '600' }}>Clear search and filters</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 18, paddingHorizontal: 4 },
  headerBtn: { fontSize: 16, fontWeight: '600' },
  searchWrap: { paddingHorizontal: 12, paddingTop: 10, gap: 6 },
  search: { height: 40, borderRadius: 10, paddingHorizontal: 12, fontSize: 15 },
  meta: { fontSize: 12, paddingHorizontal: 4, paddingBottom: 4 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  noMatches: { alignItems: 'center', padding: 32, gap: 12 },
  emptyTitle: { fontSize: 18, fontWeight: '600' },
  emptyText: { fontSize: 14, textAlign: 'center' },
  retry: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 8, marginTop: 4 },
});
