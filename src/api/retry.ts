export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly url: string,
    readonly retryAfterMs: number | null = null,
  ) {
    super(`HTTP ${status} for ${url}`);
    this.name = 'HttpError';
  }
}

export class TimeoutError extends Error {
  constructor(readonly url: string) {
    super(`Request timed out: ${url}`);
    this.name = 'TimeoutError';
  }
}

export class InvalidResponseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidResponseError';
  }
}

export function isAbortError(e: unknown): boolean {
  return e instanceof Error && e.name === 'AbortError';
}

export function isRetryable(e: unknown): boolean {
  if (isAbortError(e)) return false;
  if (e instanceof HttpError) return e.status === 408 || e.status === 429 || e.status >= 500;
  if (e instanceof InvalidResponseError) return false;
  return true;
}

export interface RetryOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  signal?: AbortSignal;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  random?: () => number;
  onRetry?: (attempt: number, delayMs: number, error: unknown) => void;
}

export function backoffDelay(attempt: number, baseDelayMs: number, maxDelayMs: number, random: () => number): number {
  const ceiling = Math.min(maxDelayMs, baseDelayMs * 2 ** attempt);
  return Math.round(random() * ceiling);
}

export function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError());
      return;
    }
    const t = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(t);
      reject(abortError());
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function abortError(): Error {
  const e = new Error('Aborted');
  e.name = 'AbortError';
  return e;
}

export async function withRetry<T>(task: (attempt: number) => Promise<T>, opts: RetryOptions = {}): Promise<T> {
  const {
    maxAttempts = 4,
    baseDelayMs = 500,
    maxDelayMs = 8000,
    signal,
    sleep = defaultSleep,
    random = Math.random,
    onRetry,
  } = opts;
  let lastError: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await task(attempt);
    } catch (e) {
      lastError = e;
      if (attempt === maxAttempts - 1 || !isRetryable(e) || signal?.aborted) throw e;
      const jittered = backoffDelay(attempt, baseDelayMs, maxDelayMs, random);

      const delay =
        e instanceof HttpError && e.retryAfterMs !== null
          ? Math.min(maxDelayMs, Math.max(jittered, e.retryAfterMs))
          : jittered;
      onRetry?.(attempt + 1, delay, e);
      await sleep(delay, signal);
    }
  }
  throw lastError;
}
