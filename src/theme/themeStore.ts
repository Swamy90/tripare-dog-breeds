import { Appearance } from 'react-native';
import { create } from 'zustand';
import { env, type ThemeMode } from '@/config/env';

const STORAGE_KEY = 'theme-mode';

export interface ThemeStorage {
  get(): string | null;
  set(value: string): void;
}

/**
 * expo-sqlite's key-value store is synchronous, so the saved choice is applied
 * before the first frame (no light flash on launch). Falls back to memory when
 * the native module is unavailable (e.g. in Jest).
 */
function createDefaultStorage(): ThemeStorage {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Storage } = require('expo-sqlite/kv-store') as typeof import('expo-sqlite/kv-store');
    return {
      get: () => Storage.getItemSync(STORAGE_KEY),
      set: (value) => Storage.setItemSync(STORAGE_KEY, value),
    };
  } catch {
    let memory: string | null = null;
    return {
      get: () => memory,
      set: (value) => {
        memory = value;
      },
    };
  }
}

export function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'dark' || value === 'light' || value === 'system';
}

/** Overrides the native appearance too, so the keyboard, modal sheets and alerts match. */
export function applyAppearance(mode: ThemeMode): void {
  try {
    Appearance.setColorScheme(mode === 'system' ? 'unspecified' : mode);
  } catch {
    // Older native runtimes without the override: JS colours still follow the store.
  }
}

interface ThemeStore {
  mode: ThemeMode;
  setMode(mode: ThemeMode): void;
  /** Header toggle: flips between dark and light (from "system", goes to the opposite of what is shown). */
  toggle(currentlyDark: boolean): void;
}

export function createThemeStore(storage: ThemeStorage = createDefaultStorage(), fallback: ThemeMode = env.defaultTheme) {
  let initial: ThemeMode = fallback;
  try {
    const saved = storage.get();
    if (isThemeMode(saved)) initial = saved;
  } catch {
    // Unreadable storage: keep the default.
  }
  applyAppearance(initial);

  return create<ThemeStore>()((set, get) => ({
    mode: initial,
    setMode: (mode) => {
      applyAppearance(mode);
      try {
        storage.set(mode);
      } catch {
        // Not persisted, but still applied for this session.
      }
      set({ mode });
    },
    toggle: (currentlyDark) => get().setMode(currentlyDark ? 'light' : 'dark'),
  }));
}

export const useThemeStore = createThemeStore();
