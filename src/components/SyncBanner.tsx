import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatRelativeTime } from '@/domain/format';
import type { SyncPhase } from '@/store/syncStore';
import { useTheme, type Theme } from '@/theme/useTheme';

export interface BannerInput {
  phase: SyncPhase;
  isOnline: boolean | null;
  lastSyncedAt: number | null;
  message: string | null;
  progress: { done: number; total: number } | null;
  hasData: boolean;
  isStale: boolean;
  now: number;
}

export type BannerModel = { tone: 'info' | 'warning' | 'error'; text: string; action?: 'retry' } | null;

export function bannerModel(s: BannerInput): BannerModel {
  const age = s.lastSyncedAt !== null ? `synced ${formatRelativeTime(s.lastSyncedAt, s.now)}` : 'never synced';
  if (s.isOnline === false) {
    return s.hasData
      ? { tone: 'warning', text: `You're offline · Showing cached data (${age})` }
      : { tone: 'error', text: "You're offline · Connect to download breeds" };
  }
  if (s.phase === 'syncing') {
    const p = s.progress && s.progress.total > 0 ? ` · page ${s.progress.done}/${s.progress.total}` : '';
    return { tone: 'info', text: `Syncing breeds${p}` };
  }
  if (s.phase === 'partial') {
    return { tone: 'warning', text: s.message ?? 'Some data could not be refreshed.', action: 'retry' };
  }
  if (s.phase === 'error' && s.hasData) {
    return { tone: 'error', text: `Couldn't refresh · Showing cached data (${age})`, action: 'retry' };
  }
  if (s.hasData && s.isStale) {
    return { tone: 'warning', text: `Data may be out of date (${age})`, action: 'retry' };
  }
  return null;
}

function colors(t: Theme, tone: 'info' | 'warning' | 'error') {
  if (tone === 'error') return { bg: t.errorBg, fg: t.errorText };
  if (tone === 'warning') return { bg: t.warningBg, fg: t.warningText };
  return { bg: t.infoBg, fg: t.infoText };
}

export function SyncBanner({ model, onRetry }: { model: BannerModel; onRetry: () => void }) {
  const t = useTheme();
  if (!model) return null;
  const c = colors(t, model.tone);
  return (
    <View
      style={[styles.banner, { backgroundColor: c.bg }]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      testID="sync-banner"
    >
      <Text style={[styles.text, { color: c.fg }]} numberOfLines={2}>
        {model.text}
      </Text>
      {model.action === 'retry' ? (
        <Pressable
          onPress={onRetry}
          accessibilityRole="button"
          accessibilityLabel="Retry sync"
          hitSlop={8}
          testID="sync-retry"
        >
          <Text style={[styles.action, { color: c.fg }]}>Retry</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 9,
    gap: 12,
  },
  text: { flex: 1, fontSize: 13, fontWeight: '500' },
  action: { fontSize: 13, fontWeight: '700', textDecorationLine: 'underline' },
});
