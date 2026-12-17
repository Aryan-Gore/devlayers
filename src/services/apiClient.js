/**
 * The ONE place that talks HTTP to the backend. Nothing else in the app calls fetch.
 *
 *  - Base URL comes from VITE_API_BASE_URL (e.g. http://localhost:8080/api/v1). When it is empty the app
 *    runs on the bundled catalog and never makes a network request (Phases 1-3 behaviour).
 *  - Failures become ApiError with a status, a safe message and a flag for "retry is sensible".
 *  - GETs are retried only for network failures, timeouts and 502/503/504. 4xx are never retried.
 *  - Writes are never retried automatically.
 */
export const DEFAULT_TIMEOUT_MS = 10_000;
const RETRY_STATUSES = new Set([502, 503, 504]);

/** Read on every call so tests (and a rebuilt deployment) see the current value. */
export function getApiBaseUrl() {
  return String(import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '');
}

export const isApiEnabled = () => getApiBaseUrl() !== '';

export class ApiError extends Error {
  constructor(message, { status = 0, details = [], network = false, retryable = false } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
    this.network = network;
    this.retryable = retryable;
  }
}

/** Builds ?a=1&b=x&b=y, skipping undefined, null and empty values. Arrays become repeated keys. */
export function buildQuery(params = {}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    const values = Array.isArray(value) ? value : [value];
    for (const item of values) {
      if (item === undefined || item === null || item === '') continue;
      search.append(key, String(item));
    }
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function parseBody(response) {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function request(method, path, { params, body, headers = {}, signal, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const base = getApiBaseUrl();
  if (!base) throw new ApiError('The API is not configured.', { status: 0 });

  const controller = new AbortController();
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort);
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${base}${path}${buildQuery(params)}`, {
      method,
      headers: { Accept: 'application/json', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
      credentials: 'omit',
    });
    const data = await parseBody(response);
    if (response.ok) return { status: response.status, data };
    // Some non-2xx replies (e.g. 409 from strict import) carry a useful report: expose it.
    const error = new ApiError(data?.message ?? `The server replied with ${response.status}.`, {
      status: response.status,
      details: data?.details ?? [],
      retryable: RETRY_STATUSES.has(response.status),
    });
    error.body = data;
    throw error;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (signal?.aborted) throw error; // the caller cancelled: let AbortError through untouched
    const timedOut = error?.name === 'AbortError';
    throw new ApiError(timedOut ? 'The server took too long to respond.' : 'The server could not be reached.', {
      network: true,
      retryable: true,
    });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

/** GET returning the parsed JSON body. Retries transient failures up to `retries` times. */
export async function apiGet(path, { retries = 2, retryDelayMs = 300, ...options } = {}) {
  let attempt = 0;
  for (;;) {
    try {
      return (await request('GET', path, options)).data;
    } catch (error) {
      const canRetry = error instanceof ApiError && error.retryable && attempt < retries;
      if (!canRetry) throw error;
      attempt += 1;
      await sleep(retryDelayMs * attempt);
    }
  }
}

/** POST of JSON. Never retried. Returns { status, data }. */
export function apiPost(path, body, options = {}) {
  return request('POST', path, { ...options, body });
}
