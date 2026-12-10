import { HttpError, InvalidResponseError, TimeoutError, backoffDelay, isRetryable, withRetry } from '@/api/retry';

describe('backoffDelay', () => {
  it('grows exponentially and is capped', () => {
    const max = () => 1;
    expect([0, 1, 2, 3, 4, 5].map((a) => backoffDelay(a, 500, 8000, max))).toEqual([500, 1000, 2000, 4000, 8000, 8000]);
  });
  it('applies full jitter', () => {
    expect(backoffDelay(3, 500, 8000, () => 0.25)).toBe(1000);
  });
});

describe('isRetryable', () => {
  it('retries transient failures only', () => {
    expect(isRetryable(new TypeError('Network request failed'))).toBe(true);
    expect(isRetryable(new TimeoutError('u'))).toBe(true);
    expect(isRetryable(new HttpError(503, 'u'))).toBe(true);
    expect(isRetryable(new HttpError(429, 'u'))).toBe(true);
    expect(isRetryable(new HttpError(404, 'u'))).toBe(false);
    expect(isRetryable(new InvalidResponseError('bad'))).toBe(false);
  });
});

describe('withRetry', () => {
  const sleep = jest.fn(async (_ms: number) => undefined);
  beforeEach(() => sleep.mockClear());

  it('retries with backoff until success', async () => {
    let n = 0;
    const result = await withRetry(
      async () => {
        if (++n < 3) throw new HttpError(500, 'u');
        return 'ok';
      },
      { sleep, random: () => 1, baseDelayMs: 100 },
    );
    expect(result).toBe('ok');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200]);
  });

  it('gives up after maxAttempts and rethrows the last error', async () => {
    const task = jest.fn(async () => {
      throw new HttpError(502, 'u');
    });
    await expect(withRetry(task, { sleep, maxAttempts: 3 })).rejects.toBeInstanceOf(HttpError);
    expect(task).toHaveBeenCalledTimes(3);
  });

  it('does not retry non-retryable errors', async () => {
    const task = jest.fn(async () => {
      throw new HttpError(404, 'u');
    });
    await expect(withRetry(task, { sleep })).rejects.toThrow('HTTP 404');
    expect(task).toHaveBeenCalledTimes(1);
  });

  it('honours Retry-After (bounded by the cap)', async () => {
    let n = 0;
    await withRetry(
      async () => {
        if (n++ === 0) throw new HttpError(429, 'u', 3000);
        return 1;
      },
      { sleep, random: () => 0, maxDelayMs: 8000 },
    );
    expect(sleep.mock.calls[0]?.[0]).toBe(3000);
  });
});
