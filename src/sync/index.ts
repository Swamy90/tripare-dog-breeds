import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import { AppState } from 'react-native';
import { createDogApi } from '@/api/dogApi';
import { env } from '@/config/env';
import { createSqliteBreedRepository } from '@/db/breedRepository';
import * as imageCache from '@/images/imageCache';
import { useBreedStore } from '@/store/breedStore';
import { useSyncStore } from '@/store/syncStore';
import { createSyncEngine } from './syncEngine';

const breedStore = useBreedStore.getState;

export const syncEngine = createSyncEngine({
  api: createDogApi({ simulateFailedPages: env.simulateFailedPages }),
  repo: createSqliteBreedRepository(),
  store: {
    setDataset: (b, g) => breedStore().setDataset(b, g),
    mergeBreeds: (b) => breedStore().mergeBreeds(b),
    upsertBreed: (b) => breedStore().upsertBreed(b),
    markHydrated: () => breedStore().markHydrated(),
    hasData: () => breedStore().breedIds.length > 0,
  },
  status: { get: () => useSyncStore.getState(), patch: (p) => useSyncStore.getState().patch(p) },
  staleAfterMs: env.staleAfterMs,
  log: __DEV__ ? (msg, extra) => console.log(`[sync] ${msg}`, extra ?? '') : undefined,
});

function isReachable(s: NetInfoState): boolean {
  if (env.simulateOffline) return false;

  return s.isConnected !== false && s.isInternetReachable !== false;
}

let expensiveConnection = false;

function prefetchListThumbs() {
  if (expensiveConnection) return;
  const urls = useBreedStore
    .getState()
    .listItems.map((i) => i.thumb)
    .filter((u): u is string => u !== null);
  imageCache.prefetch(urls, 'thumb', true);
}

async function syncAndPrefetch(force: boolean) {
  const outcome = await syncEngine.sync({ force });
  if (outcome === 'success' || outcome === 'partial') prefetchListThumbs();
  return outcome;
}

export function refreshNow() {
  return syncAndPrefetch(true);
}

export function startSync(): () => void {
  let wasOnline: boolean | null = null;
  const unsubNet = NetInfo.addEventListener((state) => {
    const online = isReachable(state);
    expensiveConnection =
      state.type === 'cellular' ||
      (state.details !== null &&
        'isConnectionExpensive' in state.details &&
        state.details.isConnectionExpensive === true);
    useSyncStore.getState().patch({ isOnline: online });
    imageCache.setOnline(online);
    if (online && wasOnline === false) {
      const { phase } = useSyncStore.getState();
      const force = phase === 'error' || phase === 'partial';
      void syncAndPrefetch(force);
    }
    wasOnline = online;
  });

  const appStateSub = AppState.addEventListener('change', (s) => {
    if (s === 'active') void syncAndPrefetch(false);
  });

  void (async () => {
    await Promise.all([syncEngine.hydrate(), imageCache.initImageCache().catch(() => undefined)]);
    const state = await NetInfo.fetch();
    useSyncStore.getState().patch({ isOnline: isReachable(state) });
    void syncAndPrefetch(false);
  })();

  return () => {
    unsubNet();
    appStateSub.remove();
    syncEngine.cancel();
  };
}
