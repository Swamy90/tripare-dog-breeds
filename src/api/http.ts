import { env } from '@/config/env';
import { HttpError, InvalidResponseError, TimeoutError } from './retry';

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

function parseRetryAfter(header: string | null): number | null {
  if (!header) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(header);
  return Number.isNaN(date) ? null : Math.max(0, date - Date.now());
}

export async function getJson(
  url: string,
  {
    signal,
    timeoutMs = env.requestTimeoutMs,
    fetchImpl = fetch,
  }: { signal?: AbortSignal; timeoutMs?: number; fetchImpl?: FetchLike } = {},
): Promise<unknown> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onOuterAbort = () => controller.abort();
  signal?.addEventListener('abort', onOuterAbort, { once: true });
  try {
    const res = await fetchImpl(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) throw new HttpError(res.status, url, parseRetryAfter(res.headers.get('Retry-After')));
    try {
      return (await res.json()) as unknown;
    } catch {
      throw new InvalidResponseError(`Malformed JSON from ${url}`);
    }
  } catch (e) {
    if (timedOut) throw new TimeoutError(url);
    throw e;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onOuterAbort);
  }
}
