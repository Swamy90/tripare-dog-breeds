import { Image, type ImageStyle } from 'expo-image';
import { memo, useCallback, useEffect, useSyncExternalStore } from 'react';
import { StyleSheet, Text, View, type StyleProp } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import { getLocalUri, invalidate, request, subscribe, touch } from './imageCache';
import type { ImageVariant } from './lru';

export function useCachedUri(url: string | null, variant: ImageVariant, pinned = false): string | null {
  const getSnapshot = useCallback(() => getLocalUri(url), [url]);
  const local = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  useEffect(() => {
    if (!url) return;
    if (local) touch(url);
    else request(url, variant, { pinned });
  }, [url, local, variant, pinned]);
  return local;
}

interface Props {
  url: string | null;
  variant: ImageVariant;
  placeholderUrl?: string | null;
  pinned?: boolean;
  style: StyleProp<ImageStyle>;
  fallbackLabel?: string;
  accessibilityLabel?: string;
  contentFit?: 'cover' | 'contain';
  recyclingKey?: string;
}

export const CachedImage = memo(function CachedImage({
  url,
  variant,
  placeholderUrl,
  pinned,
  style,
  fallbackLabel,
  accessibilityLabel,
  contentFit = 'cover',
  recyclingKey,
}: Props) {
  const theme = useTheme();
  const local = useCachedUri(url, variant, pinned);
  const placeholderLocal = useSyncExternalStore(
    subscribe,
    () => getLocalUri(placeholderUrl),
    () => getLocalUri(placeholderUrl),
  );
  const source = local ?? placeholderLocal;
  const isThumb = variant === 'thumb';

  if (!source) {
    return (
      <View
        style={[style as StyleProp<object>, styles.fallback, { backgroundColor: theme.skeleton }]}
        accessible={!!accessibilityLabel}
        accessibilityRole="image"
        accessibilityLabel={accessibilityLabel}
      >
        {fallbackLabel ? (
          <Text style={[styles.initial, { color: theme.textMuted }]}>{fallbackLabel.charAt(0)}</Text>
        ) : null}
      </View>
    );
  }
  return (
    <Image
      source={{ uri: source }}
      placeholder={local && placeholderLocal ? { uri: placeholderLocal } : undefined}
      style={[style, { backgroundColor: theme.skeleton }]}
      contentFit={contentFit}
      transition={isThumb ? 0 : 120}
      cachePolicy="none"
      decodeFormat={variant === 'large' ? 'argb' : 'rgb'}
      recyclingKey={recyclingKey}
      accessible={!!accessibilityLabel}
      accessibilityLabel={accessibilityLabel}
      onError={() => {
        if (local && url) invalidate(url);
      }}
    />
  );
});

const styles = StyleSheet.create({
  fallback: { alignItems: 'center', justifyContent: 'center' },
  initial: { fontSize: 20, fontWeight: '600' },
});
