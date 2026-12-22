// Time limits for calls to the server. React Native waits for ever by default: on a weak connection one
// lost request would hold up everything that waits for it (sync above all) until the app is restarted.

export class TimeoutError extends Error {
  override name = 'TimeoutError';
  constructor() {
    super('timed out');
  }
}

/** Gives up waiting after `ms`. The work itself may go on; its answer is ignored. */
export function within<T>(ms: number, work: Promise<T>, onTimeout?: () => void): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      onTimeout?.();
      reject(new TimeoutError());
    }, ms);
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

/** fetch that ends after `ms`, or when the caller's own signal does */
export const fetchWithin =
  (ms: number): typeof fetch =>
  (input, init) => {
    const stop = new AbortController();
    const outer = init?.signal;
    if (outer?.aborted) stop.abort();
    else outer?.addEventListener('abort', () => stop.abort(), { once: true });
    return within(ms, fetch(input, { ...init, signal: stop.signal }), () => stop.abort());
  };

export const SYNC_MS = 30_000;
/** The functions that ask an AI or a map wait for it themselves, for less than this */
export const CALL_MS = 60_000;
/** A 20 MB file on a slow connection */
export const FILE_MS = 5 * 60_000;
