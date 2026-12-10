import { router, Stack } from 'expo-router';
import { useMemo, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useShallow } from 'zustand/react/shallow';
import { Chip } from '@/components/Chip';
import { activeFilterCount, buildSections } from '@/domain/filters';
import { selectGroups, useBreedStore } from '@/store/breedStore';
import { useFilterStore } from '@/store/filterStore';
import { useTheme } from '@/theme/useTheme';
import { COAT_OPTIONS, SIZE_OPTIONS, TRAIT_FILTERS, TRAIT_THRESHOLDS } from './options';

export function FilterScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const groups = useBreedStore(useShallow(selectGroups));
  const items = useBreedStore((s) => s.listItems);
  const { filters, query, ...actions } = useFilterStore(
    useShallow((s) => ({
      filters: s.filters,
      query: s.query,
      toggleGroup: s.toggleGroup,
      toggleSize: s.toggleSize,
      toggleCoat: s.toggleCoat,
      setHypoallergenic: s.setHypoallergenic,
      setTraitMin: s.setTraitMin,
      reset: s.reset,
    })),
  );

  const matchCount = useMemo(
    () => buildSections(items, groups, filters, query).matchCount,
    [items, groups, filters, query],
  );

  return (
    <View style={[styles.screen, { backgroundColor: t.background }]}>
      <Stack.Screen
        options={{
          title: 'Filters',
          headerLeft: () =>
            activeFilterCount(filters) > 0 ? (
              <Pressable onPress={actions.reset} accessibilityRole="button" hitSlop={10}>
                <Text style={[styles.headerBtn, { color: t.primary }]}>Reset</Text>
              </Pressable>
            ) : null,
        }}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <Section title="Breed group">
          {groups.map((g) => (
            <Chip
              key={g.id}
              label={g.label}
              selected={filters.groupIds.includes(g.id)}
              onPress={() => actions.toggleGroup(g.id)}
              testID={`filter-group-${g.label}`}
            />
          ))}
        </Section>

        <Section title="Size" note="Average adult weight">
          {SIZE_OPTIONS.map((o) => (
            <Chip
              key={o.value}
              label={`${o.label} (${o.hint})`}
              selected={filters.sizeBands.includes(o.value)}
              onPress={() => actions.toggleSize(o.value)}
              testID={`filter-size-${o.value}`}
            />
          ))}
        </Section>

        <Section title="Coat">
          {COAT_OPTIONS.map((o) => (
            <Chip
              key={o.value}
              label={o.label}
              selected={filters.coatBuckets.includes(o.value)}
              onPress={() => actions.toggleCoat(o.value)}
            />
          ))}
        </Section>

        <Section title="Hypoallergenic">
          <Chip
            label="Yes"
            selected={filters.hypoallergenic === true}
            onPress={() => actions.setHypoallergenic(filters.hypoallergenic === true ? null : true)}
            testID="filter-hypo-yes"
          />
          <Chip
            label="No"
            selected={filters.hypoallergenic === false}
            onPress={() => actions.setHypoallergenic(filters.hypoallergenic === false ? null : false)}
          />
        </Section>

        {TRAIT_FILTERS.map(({ key, label }) => (
          <Section key={key} title={label} note="Minimum score out of 5">
            {TRAIT_THRESHOLDS.map((min) => (
              <Chip
                key={String(min)}
                label={min === undefined ? 'Any' : min === 5 ? '5' : `${min}+`}
                selected={filters.traitMin[key] === min}
                onPress={() => actions.setTraitMin(key, min)}
                accessibilityHint={`${label}, ${min === undefined ? 'any score' : `at least ${min}`}`}
              />
            ))}
          </Section>
        ))}
      </ScrollView>
      <View
        style={[
          styles.footer,
          { paddingBottom: insets.bottom + 12, borderTopColor: t.border, backgroundColor: t.surface },
        ]}
      >
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          style={({ pressed }) => [styles.apply, { backgroundColor: t.primary, opacity: pressed ? 0.85 : 1 }]}
          testID="apply-filters"
        >
          <Text style={[styles.applyText, { color: t.primaryText }]}>
            Show {matchCount} {matchCount === 1 ? 'breed' : 'breeds'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  const t = useTheme();
  return (
    <View style={styles.section} accessibilityRole="none">
      <Text style={[styles.sectionTitle, { color: t.text }]} accessibilityRole="header">
        {title}
      </Text>
      {note ? <Text style={[styles.note, { color: t.textMuted }]}>{note}</Text> : null}
      <View style={styles.chips}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, gap: 22, paddingBottom: 32 },
  headerBtn: { fontSize: 16, fontWeight: '600' },
  section: { gap: 8 },
  sectionTitle: { fontSize: 15, fontWeight: '700' },
  note: { fontSize: 12, marginTop: -4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  footer: { paddingHorizontal: 16, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  apply: { height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  applyText: { fontSize: 16, fontWeight: '700' },
});
