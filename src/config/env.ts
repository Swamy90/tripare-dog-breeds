function readInt(raw: string | undefined, fallback: number, min: number, max: number): number {
  if (raw === undefined || raw.trim() === '') return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function readBool(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined) return fallback;
  return raw.trim().toLowerCase() === 'true' || raw.trim() === '1';
}

function readIntList(raw: string | undefined): number[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((v) => Number(v.trim()))
    .filter((n) => Number.isInteger(n) && n > 0);
}

export type ThemeMode = 'dark' | 'light' | 'system';

function readThemeMode(raw: string | undefined, fallback: ThemeMode): ThemeMode {
  const v = raw?.trim().toLowerCase();
  return v === 'dark' || v === 'light' || v === 'system' ? v : fallback;
}

function readUrl(raw: string | undefined, fallback: string): string {
  const value = raw?.trim();
  if (!value || !/^https?:\/\//.test(value)) return fallback;
  return value.replace(/\/+$/, '');
}

export const env = {
  apiBaseUrl: readUrl(process.env.EXPO_PUBLIC_DOG_API_BASE_URL, 'https://dogapi.dog/api/v2'),
  breedsPageSize: readInt(process.env.EXPO_PUBLIC_BREEDS_PAGE_SIZE, 48, 1, 100),
  staleAfterMs: readInt(process.env.EXPO_PUBLIC_STALE_AFTER_MINUTES, 360, 1, 60 * 24 * 30) * 60_000,
  imageCacheMaxBytes: readInt(process.env.EXPO_PUBLIC_IMAGE_CACHE_MAX_MB, 100, 10, 2048) * 1024 * 1024,
  requestTimeoutMs: readInt(process.env.EXPO_PUBLIC_REQUEST_TIMEOUT_MS, 10_000, 1000, 60_000),
  /** Theme used until the user picks one with the header toggle. */
  defaultTheme: readThemeMode(process.env.EXPO_PUBLIC_DEFAULT_THEME, 'dark'),
  perfOverlay: readBool(process.env.EXPO_PUBLIC_PERF_OVERLAY, false),
  perfAutoScroll: readBool(process.env.EXPO_PUBLIC_PERF_AUTOSCROLL, false),
  simulateOffline: readBool(process.env.EXPO_PUBLIC_SIMULATE_OFFLINE, false),

  simulateFailedPages: readIntList(process.env.EXPO_PUBLIC_SIMULATE_FAILED_PAGES),
} as const;

export type Env = typeof env;
