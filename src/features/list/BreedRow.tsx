import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { BreedListItem } from '@/domain/types';
import { CachedImage } from '@/images/CachedImage';
import { useTheme } from '@/theme/useTheme';

export const ROW_HEIGHT = 76;

interface Props {
  item: BreedListItem;
  onPress: (id: string) => void;
}

export const BreedRow = memo(function BreedRow({ item, onPress }: Props) {
  const t = useTheme();
  return (
    <Pressable
      onPress={() => onPress(item.id)}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: pressed ? t.surfaceAlt : t.surface, borderBottomColor: t.border },
      ]}
      accessibilityRole="button"
      accessibilityLabel={`${item.name}. ${item.subtitle}${item.hypoallergenic ? '. Hypoallergenic' : ''}`}
      accessibilityHint="Opens breed details"
      testID={`breed-row-${item.name}`}
    >
      <CachedImage
        url={item.thumb}
        variant="thumb"
        pinned
        style={styles.thumb}
        fallbackLabel={item.name}
        recyclingKey={item.id}
      />
      <View style={styles.body}>
        <Text style={[styles.name, { color: t.text }]} numberOfLines={1}>
          {item.name}
        </Text>
        <Text style={[styles.subtitle, { color: t.textMuted }]} numberOfLines={1}>
          {item.subtitle}
        </Text>
      </View>
      {item.hypoallergenic ? (
        <View style={[styles.badge, { backgroundColor: t.infoBg }]} importantForAccessibility="no-hide-descendants">
          <Text style={[styles.badgeText, { color: t.infoText }]}>Hypo</Text>
        </View>
      ) : null}
      <Text style={[styles.chevron, { color: t.textMuted }]} importantForAccessibility="no">
        ›
      </Text>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: {
    height: ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  thumb: { width: 52, height: 52, borderRadius: 10, overflow: 'hidden' },
  body: { flex: 1, gap: 3 },
  name: { fontSize: 16, fontWeight: '600' },
  subtitle: { fontSize: 13 },
  badge: { paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  chevron: { fontSize: 24, marginLeft: 2 },
});
