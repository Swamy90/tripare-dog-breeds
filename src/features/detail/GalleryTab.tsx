import { useCallback, useState } from 'react';
import {
  FlatList,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import type { BreedImage } from '@/domain/types';
import { CachedImage } from '@/images/CachedImage';
import { useSyncStore } from '@/store/syncStore';
import { useTheme } from '@/theme/useTheme';

const H_PADDING = 16;

const SOURCE_LABELS: Record<string, string> = { wikimedia_commons: 'Wikimedia Commons' };

export function GalleryTab({ images, breedName }: { images: BreedImage[]; breedName: string }) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const pageWidth = width - H_PADDING * 2;
  const [index, setIndex] = useState(0);
  const [hd, setHd] = useState<ReadonlySet<string>>(new Set());
  const isOnline = useSyncStore((s) => s.isOnline);

  const onScrollEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      setIndex(Math.round(e.nativeEvent.contentOffset.x / pageWidth));
    },
    [pageWidth],
  );

  if (images.length === 0) {
    return <Text style={{ color: t.textMuted }}>No photos available for this breed.</Text>;
  }

  const current = images[Math.min(index, images.length - 1)];
  const a = current?.attribution;
  const currentIsHd = current ? hd.has(current.id) : false;

  return (
    <View style={styles.wrap}>
      <FlatList
        data={images}
        keyExtractor={(img) => img.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScrollEnd}
        initialNumToRender={1}
        windowSize={3}
        getItemLayout={(_, i) => ({ length: pageWidth, offset: pageWidth * i, index: i })}
        renderItem={({ item, index: i }) => (
          <CachedImage
            url={hd.has(item.id) ? item.large : item.medium}
            placeholderUrl={hd.has(item.id) ? item.medium : item.thumb}
            variant={hd.has(item.id) ? 'large' : 'medium'}
            style={{ width: pageWidth, height: pageWidth * 0.8, borderRadius: 14 }}
            accessibilityLabel={`${breedName} photo ${i + 1} of ${images.length}${item.attribution.author ? ` by ${item.attribution.author}` : ''}`}
            fallbackLabel={breedName}
          />
        )}
        accessibilityLabel={`${breedName} photo gallery`}
        testID="gallery"
      />

      <View style={styles.pagerRow}>
        <Text style={[styles.counter, { color: t.textMuted }]} accessibilityLiveRegion="polite">
          {index + 1} / {images.length}
        </Text>
        <View style={styles.dots} importantForAccessibility="no-hide-descendants">
          {images.map((img, i) => (
            <View key={img.id} style={[styles.dot, { backgroundColor: i === index ? t.primary : t.scaleEmpty }]} />
          ))}
        </View>
        {current && !currentIsHd ? (
          <Pressable
            onPress={() => setHd((s) => new Set(s).add(current.id))}
            disabled={isOnline === false}
            accessibilityRole="button"
            accessibilityLabel="View this photo in high resolution"
            hitSlop={8}
          >
            <Text style={[styles.hd, { color: isOnline === false ? t.textMuted : t.primary }]}>View in HD</Text>
          </Pressable>
        ) : (
          <Text style={[styles.hd, { color: t.textMuted }]}>HD</Text>
        )}
      </View>

      {a ? (
        <View style={[styles.attribution, { backgroundColor: t.surface, borderColor: t.border }]} testID="attribution">
          <Text style={[styles.attrTitle, { color: t.text }]}>Photo credit</Text>
          <Text style={{ color: t.text }}>{a.author ?? 'Unknown author'}</Text>
          <View style={styles.attrLinks}>
            {a.license ? (
              <LinkText url={a.licenseUrl} label={`License: ${a.license}`} />
            ) : (
              <Text style={{ color: t.textMuted }}>License not stated</Text>
            )}
            {a.source || a.sourceUrl ? (
              <LinkText
                url={a.sourceUrl}
                label={`Source: ${SOURCE_LABELS[a.source ?? ''] ?? a.source ?? 'original'}`}
              />
            ) : null}
          </View>
        </View>
      ) : null}
    </View>
  );
}

function LinkText({ url, label }: { url: string | null; label: string }) {
  const t = useTheme();
  if (!url) return <Text style={{ color: t.textMuted }}>{label}</Text>;
  return (
    <Pressable onPress={() => void Linking.openURL(url)} accessibilityRole="link" hitSlop={6}>
      <Text style={{ color: t.primary, textDecorationLine: 'underline' }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  pagerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  counter: { fontSize: 13, fontVariant: ['tabular-nums'], minWidth: 48 },
  dots: { flexDirection: 'row', gap: 5 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  hd: { fontSize: 13, fontWeight: '600', minWidth: 48, textAlign: 'right' },
  attribution: { borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 6 },
  attrTitle: { fontSize: 13, fontWeight: '700' },
  attrLinks: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
});
