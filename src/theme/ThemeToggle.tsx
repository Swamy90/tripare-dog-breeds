import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useThemeStore } from './themeStore';
import { useTheme } from './useTheme';

const ICON = 22;
const RAYS = [0, 45, 90, 135, 180, 225, 270, 315];

/** Sun: a disc with eight rays. Drawn with Views, so no icon font or extra dependency. */
function SunIcon({ color }: { color: string }) {
  return (
    <View style={styles.icon}>
      {RAYS.map((deg) => (
        <View key={deg} style={[StyleSheet.absoluteFill, styles.center, { transform: [{ rotate: `${deg}deg` }] }]}>
          <View style={[styles.ray, { backgroundColor: color }]} />
        </View>
      ))}
      <View style={[styles.sunCore, { backgroundColor: color }]} />
    </View>
  );
}

/** Crescent moon: a circle with only its left border drawn renders as a crescent on iOS and Android. */
function MoonIcon({ color }: { color: string }) {
  return (
    <View style={[styles.icon, styles.center]}>
      <View style={[styles.moon, { borderLeftColor: color }]} />
    </View>
  );
}

/** Header button next to Filters: shows the sun in dark mode (tap for light) and the moon in light mode. */
export const ThemeToggle = memo(function ThemeToggle() {
  const t = useTheme();
  const toggle = useThemeStore((s) => s.toggle);
  return (
    <Pressable
      onPress={() => toggle(t.dark)}
      accessibilityRole="button"
      accessibilityLabel={t.dark ? 'Switch to light theme' : 'Switch to dark theme'}
      hitSlop={10}
      testID="theme-toggle"
      style={({ pressed }) => pressed && styles.pressed}
    >
      {t.dark ? <SunIcon color={t.primary} /> : <MoonIcon color={t.primary} />}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  icon: { width: ICON, height: ICON },
  center: { alignItems: 'center', justifyContent: 'flex-start' },
  ray: { width: 2, height: 4, borderRadius: 1 },
  sunCore: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderRadius: 5,
    top: (ICON - 10) / 2,
    left: (ICON - 10) / 2,
  },
  moon: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderLeftWidth: 6,
    marginTop: 2,
    transform: [{ rotate: '-30deg' }],
  },
  pressed: { opacity: 0.5 },
});
