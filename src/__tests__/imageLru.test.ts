import { fileNameForUrl, planEviction, type CacheEntry } from '@/images/lru';

const e = (
  url: string,
  bytes: number,
  variant: CacheEntry['variant'],
  lastAccessed: number,
  pinned = false,
): CacheEntry => ({
  url,
  fileName: url,
  bytes,
  variant,
  pinned,
  lastAccessed,
});

describe('planEviction', () => {
  it('does nothing under budget', () => {
    expect(planEviction([e('a', 10, 'thumb', 1)], 100)).toEqual([]);
  });

  it('evicts unpinned before pinned, large before medium before thumb, oldest first', () => {
    const entries = [
      e('pinned-old-thumb', 30, 'thumb', 1, true),
      e('thumb-old', 30, 'thumb', 2),
      e('medium-new', 30, 'medium', 9),
      e('large-new', 30, 'large', 10),
      e('large-old', 30, 'large', 3),
    ];

    expect(planEviction(entries, 100).map((v) => v.url)).toEqual(['large-old', 'large-new']);
  });

  it('touches pinned thumbnails only as a last resort', () => {
    const entries = [e('p1', 60, 'thumb', 1, true), e('p2', 60, 'thumb', 2, true), e('m', 10, 'medium', 3)];
    expect(planEviction(entries, 100).map((v) => v.url)).toEqual(['m', 'p1']);
  });
});

describe('fileNameForUrl', () => {
  it('is stable, unique per URL and filesystem-safe', () => {
    const a = fileNameForUrl('https://images.dogapi.dog/zpwegcab6hzq09q0eyl8oxf66lve');
    expect(a).toBe(fileNameForUrl('https://images.dogapi.dog/zpwegcab6hzq09q0eyl8oxf66lve'));
    expect(a).not.toBe(fileNameForUrl('https://images.dogapi.dog/other'));
    expect(a).toMatch(/^[a-z0-9]+_[A-Za-z0-9_-]+$/);
  });
});
