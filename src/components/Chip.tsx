import { memo } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useTheme } from '@/theme/useTheme';

interface Props {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  removable?: boolean;
  accessibilityHint?: string;
  testID?: string;
}

export const Chip = memo(function Chip({
  label,
  selected = false,
  onPress,
  removable,
  accessibilityHint,
  testID,
}: Props) {
  const t = useTheme();
  const bg = selected ? t.primary : t.surfaceAlt;
  const fg = selected ? t.primaryText : t.text;
  const content = (
    <Text style={[styles.label, { color: fg }]}>
      {label}
      {removable ? '  ✕' : ''}
    </Text>
  );
  if (!onPress) {
    return (
      <Pressable disabled style={[styles.chip, { backgroundColor: bg }]} accessible accessibilityLabel={label}>
        {content}
      </Pressable>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      testID={testID}
      accessibilityRole={removable ? 'button' : 'checkbox'}
      accessibilityState={removable ? undefined : { checked: selected }}
      accessibilityLabel={removable ? `Remove filter ${label}` : label}
      accessibilityHint={accessibilityHint}
      hitSlop={4}
      style={({ pressed }) => [styles.chip, { backgroundColor: bg, opacity: pressed ? 0.75 : 1 }]}
    >
      {content}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16 },
  label: { fontSize: 13, fontWeight: '500' },
});
