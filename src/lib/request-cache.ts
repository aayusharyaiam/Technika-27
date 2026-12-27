/**
 * Small in-memory cache for reads that several components need. Callers asking
 * for the same key share one request, and its result for `ttlMs`. Failures are
 * never kept. A full page load (e.g. returning from checkout) starts empty.
 */
const entries = new Map<string, { value: Promise<unknown>; expires: number }>();

export function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = entries.get(key);
  if (hit && hit.expires > Date.now()) return hit.value as Promise<T>;
  const value = load();
  const entry = { value, expires: Date.now() + ttlMs };
  entries.set(key, entry);
  value.catch(() => {
    if (entries.get(key) === entry) entries.delete(key);
  });
  return value;
}

/** Forget every entry whose key starts with `prefix` (all of them by default). */
export function dropCached(prefix = "") {
  for (const key of entries.keys()) if (key.startsWith(prefix)) entries.delete(key);
}

const RETRY_DEFAULT_S = 3;
const RETRY_MAX_S = 8;

/**
 * `fetch` that respects the backend's rate limit: a GET answered with 429 waits
 * as long as the server asks (up to 8s) and tries once more. Writes are never
 * repeated.
 */
export async function politeFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(url, init);
  if (response.status !== 429 || (init.method ?? "GET").toUpperCase() !== "GET") return response;
  const asked = Number(response.headers.get("retry-after")) || RETRY_DEFAULT_S;
  if (asked > RETRY_MAX_S) return response;
  // Jitter, so many visitors do not all come back at the same moment.
  await new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, asked * 1000 + Math.random() * 500);
    init.signal?.addEventListener("abort", () => { clearTimeout(timer); resolve(); }, { once: true });
  });
  return fetch(url, init); // rejects at once if the caller has aborted
}
