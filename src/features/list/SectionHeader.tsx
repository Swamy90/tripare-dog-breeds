import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';

export const SectionHeader = memo(function SectionHeader({ title, count }: { title: string; count: number }) {
  const t = useTheme();
  return (
    <View
      style={[styles.header, { backgroundColor: t.background, borderBottomColor: t.border }]}
      accessibilityRole="header"
    >
      <Text style={[styles.title, { color: t.text }]}>{title}</Text>
      <Text style={[styles.count, { color: t.textMuted }]}>
        {count} {count === 1 ? 'breed' : 'breeds'}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  header: {
    height: 36,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  count: { fontSize: 12 },
});
