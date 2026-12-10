import { create } from 'zustand';

export type SyncPhase = 'idle' | 'syncing' | 'success' | 'partial' | 'error';

export interface SyncState {
  phase: SyncPhase;
  lastSyncedAt: number | null;
  lastAttemptAt: number | null;
  progress: { done: number; total: number } | null;
  message: string | null;
  failedPages: number[];
  isOnline: boolean | null;
  patch(p: Partial<Omit<SyncState, 'patch'>>): void;
}

export const useSyncStore = create<SyncState>()((set) => ({
  phase: 'idle',
  lastSyncedAt: null,
  lastAttemptAt: null,
  progress: null,
  message: null,
  failedPages: [],
  isOnline: null,
  patch: (p) => set(p),
}));
