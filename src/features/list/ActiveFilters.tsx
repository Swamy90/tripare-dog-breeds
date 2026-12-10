import { ScrollView, StyleSheet } from 'react-native';
import { Chip } from '@/components/Chip';
import { activeFilterCount } from '@/domain/filters';
import { selectGroups, useBreedStore } from '@/store/breedStore';
import { useFilterStore } from '@/store/filterStore';
import { useShallow } from 'zustand/react/shallow';
import { COAT_OPTIONS, SIZE_OPTIONS, TRAIT_FILTERS } from '@/features/filters/options';

export function ActiveFilters() {
  const filters = useFilterStore((s) => s.filters);
  const actions = useFilterStore(
    useShallow((s) => ({
      toggleGroup: s.toggleGroup,
      toggleSize: s.toggleSize,
      toggleCoat: s.toggleCoat,
      setHypoallergenic: s.setHypoallergenic,
      setTraitMin: s.setTraitMin,
      reset: s.reset,
    })),
  );
  const groups = useBreedStore(useShallow(selectGroups));
  if (activeFilterCount(filters) === 0) return null;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.scroll}
      contentContainerStyle={styles.row}
      accessibilityLabel="Active filters"
    >
      {filters.groupIds.map((id) => (
        <Chip
          key={`g${id}`}
          label={groups.find((g) => g.id === id)?.label ?? 'Other'}
          selected
          removable
          onPress={() => actions.toggleGroup(id)}
        />
      ))}
      {filters.sizeBands.map((b) => (
        <Chip
          key={`s${b}`}
          label={SIZE_OPTIONS.find((o) => o.value === b)?.label ?? b}
          selected
          removable
          onPress={() => actions.toggleSize(b)}
        />
      ))}
      {filters.coatBuckets.map((c) => (
        <Chip
          key={`c${c}`}
          label={`${COAT_OPTIONS.find((o) => o.value === c)?.label ?? c} coat`}
          selected
          removable
          onPress={() => actions.toggleCoat(c)}
        />
      ))}
      {filters.hypoallergenic !== null ? (
        <Chip
          label={filters.hypoallergenic ? 'Hypoallergenic' : 'Not hypoallergenic'}
          selected
          removable
          onPress={() => actions.setHypoallergenic(null)}
        />
      ) : null}
      {TRAIT_FILTERS.map(({ key, label }) => {
        const min = filters.traitMin[key];
        return min === undefined ? null : (
          <Chip
            key={key}
            label={`${label} ≥ ${min}`}
            selected
            removable
            onPress={() => actions.setTraitMin(key, undefined)}
          />
        );
      })}
      <Chip label="Clear all" onPress={actions.reset} testID="clear-filters" />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0, flexShrink: 0 },
  row: { paddingHorizontal: 12, paddingVertical: 8, gap: 8, alignItems: 'center' },
});
