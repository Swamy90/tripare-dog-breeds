export type ImageVariant = 'thumb' | 'medium' | 'large';

export interface CacheEntry {
  url: string;
  fileName: string;
  bytes: number;
  variant: ImageVariant;
  pinned: boolean;
  lastAccessed: number;
}

export function planEviction(entries: readonly CacheEntry[], maxBytes: number, lowWaterRatio = 0.9): CacheEntry[] {
  let total = entries.reduce((sum, e) => sum + e.bytes, 0);
  if (total <= maxBytes) return [];
  const target = maxBytes * lowWaterRatio;
  const variantRank: Record<ImageVariant, number> = { large: 0, medium: 1, thumb: 2 };
  const ordered = [...entries].sort(
    (a, b) =>
      Number(a.pinned) - Number(b.pinned) ||
      variantRank[a.variant] - variantRank[b.variant] ||
      a.lastAccessed - b.lastAccessed,
  );
  const victims: CacheEntry[] = [];
  for (const e of ordered) {
    if (total <= target) break;
    victims.push(e);
    total -= e.bytes;
  }
  return victims;
}

export function fileNameForUrl(url: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < url.length; i++) {
    h ^= url.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  const tail = (url.split('?')[0]?.split('/').pop() ?? 'img').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  return `${(h >>> 0).toString(36)}_${tail || 'img'}`;
}
