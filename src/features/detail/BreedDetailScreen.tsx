import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { CachedImage } from '@/images/CachedImage';
import { useBreedStore } from '@/store/breedStore';
import { useSyncStore } from '@/store/syncStore';
import { syncEngine } from '@/sync';
import { useTheme } from '@/theme/useTheme';
import { GalleryTab } from './GalleryTab';
import { OverviewTab } from './OverviewTab';
import { TraitsTab } from './TraitsTab';

const TABS = ['Overview', 'Traits', 'Gallery'] as const;
type Tab = (typeof TABS)[number];

export function BreedDetailScreen({ id }: { id: string }) {
  const t = useTheme();
  const breed = useBreedStore((s) => s.breedsById[id]);
  const hydrated = useBreedStore((s) => s.hydrated);
  const syncing = useSyncStore((s) => s.phase === 'syncing');
  const groupLabel = useBreedStore((s) => (breed?.groupId ? s.groupsById[breed.groupId]?.label : undefined));
  const [tab, setTab] = useState<Tab>('Overview');

  useEffect(() => {
    void syncEngine.refreshDetail(id);
  }, [id]);

  if (!breed) {
    const loading = !hydrated || syncing;
    return (
      <View style={[styles.missing, { backgroundColor: t.background }]}>
        <Stack.Screen options={{ title: 'Breed' }} />
        {loading ? (
          <ActivityIndicator accessibilityLabel="Loading breed" />
        ) : (
          <Text style={{ color: t.text, fontSize: 16, textAlign: 'center' }}>
            This breed isn’t available offline yet. Connect to the internet and pull to refresh the list.
          </Text>
        )}
      </View>
    );
  }

  const hero = breed.images[0];

  return (
    <>
      <Stack.Screen options={{ title: breed.name }} />
      <ScrollView
        style={{ backgroundColor: t.background }}
        contentContainerStyle={styles.content}
        stickyHeaderIndices={[1]}
      >
        <View style={styles.heroWrap}>
          <CachedImage
            url={hero?.medium ?? null}
            placeholderUrl={hero?.thumb ?? null}
            variant="medium"
            style={styles.hero}
            fallbackLabel={breed.name}
            accessibilityLabel={`Photo of a ${breed.name}`}
          />
          <Text style={[styles.name, { color: t.text }]} accessibilityRole="header">
            {breed.name}
          </Text>
          <Text style={[styles.group, { color: t.textMuted }]}>
            {[groupLabel, breed.sizeBand !== 'unknown' ? `${capitalize(breed.sizeBand)} size` : null]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>

        <View style={{ backgroundColor: t.background }}>
          <View style={[styles.tabBar, { borderBottomColor: t.border }]} accessibilityRole="tablist">
            {TABS.map((name) => {
              const selected = tab === name;
              return (
                <Pressable
                  key={name}
                  onPress={() => setTab(name)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  style={[styles.tab, selected && { borderBottomColor: t.primary }]}
                  testID={`tab-${name}`}
                >
                  <Text style={[styles.tabText, { color: selected ? t.primary : t.textMuted }]}>{name}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.body}>
          <ErrorBoundary key={tab} feature={`the ${tab.toLowerCase()} tab`} resetKeys={[id]} compact>
            {tab === 'Overview' ? <OverviewTab breed={breed} /> : null}
            {tab === 'Traits' ? <TraitsTab breed={breed} /> : null}
            {tab === 'Gallery' ? <GalleryTab images={breed.images} breedName={breed.name} /> : null}
          </ErrorBoundary>
        </View>
      </ScrollView>
    </>
  );
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const styles = StyleSheet.create({
  content: { paddingBottom: 40 },
  heroWrap: { padding: 16, gap: 6 },
  hero: { width: '100%', aspectRatio: 4 / 3, borderRadius: 16 },
  name: { fontSize: 26, fontWeight: '800', marginTop: 8 },
  group: { fontSize: 14 },
  tabBar: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 8 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 12, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabText: { fontSize: 15, fontWeight: '600' },
  body: { padding: 16 },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
});
