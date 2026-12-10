import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';

interface Props {
  label: string;
  value: number | null;
  max: number;
  valueLabel?: string;

  ends?: readonly [string, string];
  segments?: number;
}

export const TraitScale = memo(function TraitScale({ label, value, max, valueLabel, ends, segments }: Props) {
  const t = useTheme();
  const known = value !== null;
  const ratio = known ? Math.max(0, Math.min(1, value / max)) : 0;
  const display = known ? (valueLabel ?? `${value}/${max}`) : 'Not reported';

  return (
    <View
      style={styles.row}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={known ? { min: 0, max, now: value, text: display } : { text: 'Not reported' }}
    >
      <View style={styles.labels}>
        <Text style={[styles.label, { color: t.text }]}>{label}</Text>
        <Text style={[styles.value, { color: known ? t.text : t.textMuted }]}>{display}</Text>
      </View>
      {segments ? (
        <View style={styles.segments}>
          {Array.from({ length: segments }, (_, i) => (
            <View
              key={i}
              style={[styles.segment, { backgroundColor: known && i < (value ?? 0) ? t.primary : t.scaleEmpty }]}
            />
          ))}
        </View>
      ) : (
        <View style={[styles.track, { backgroundColor: t.scaleEmpty }]}>
          <View style={[styles.fill, { width: `${ratio * 100}%`, backgroundColor: t.primary }]} />
        </View>
      )}
      {ends ? (
        <View style={styles.labels}>
          <Text style={[styles.end, { color: t.textMuted }]}>{ends[0]}</Text>
          <Text style={[styles.end, { color: t.textMuted }]}>{ends[1]}</Text>
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  row: { gap: 6 },
  labels: { flexDirection: 'row', justifyContent: 'space-between' },
  label: { fontSize: 14, fontWeight: '600' },
  value: { fontSize: 13, fontVariant: ['tabular-nums'] },
  segments: { flexDirection: 'row', gap: 4 },
  segment: { flex: 1, height: 10, borderRadius: 3 },
  track: { height: 10, borderRadius: 5, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 5 },
  end: { fontSize: 11 },
});
