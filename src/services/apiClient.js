/**
 * The ONE place that talks HTTP to the backend. Nothing else in the app calls fetch.
 *
 *  - Base URL comes from VITE_API_BASE_URL (e.g. http://localhost:8080/api/v1). When it is empty the app
 *    runs on the bundled catalog and never makes a network request (Phases 1-3 behaviour).
 *  - Failures become ApiError with a status, a safe message and a flag for "retry is sensible".
 *  - GETs are retried only for network failures, timeouts and 502/503/504. 4xx are never retried.
 *  - Writes are never retried automatically.
 *
 * Accounts (Phase 6):
 *  - `auth: true` sends the in-memory access token as `Authorization: Bearer ...`; `auth: 'optional'` sends it only
 *    when someone is signed in. Public catalog requests send no credentials at all, so an expired token can never
 *    break a public page.
 *  - Only /auth/* requests use `credentials: 'include'`: the HttpOnly refresh cookie is scoped to that path, and
 *    the server's CORS rules allow credentials only there. Those requests also carry `X-DevLayers-Client: web`,
 *    a header cross-site forms cannot set (the server's CSRF guard).
 *  - When the server answers 401 to a request that carried a token, the client asks for a new access token ONCE
 *    (one refresh at a time per browser, even across tabs) and repeats the request ONCE. If that fails the
 *    session is over: it is cleared and the original 401 is surfaced with `sessionExpired = true`.
 */
import { accessTokenIsFresh, clearSession, forgetSignIn, getAccessToken, getSessionState, rememberSignIn, setSession } from './authSession';

export const DEFAULT_TIMEOUT_MS = 10_000;
const RETRY_STATUSES = new Set([502, 503, 504]);
const REFRESH_LOCK = 'devlayers-auth-refresh';
const REFRESH_RETRY_DELAY_MS = 400;

/** Read on every call so tests (and a rebuilt deployment) see the current value. */
export function getApiBaseUrl() {
  return String(import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '');
}

export const isApiEnabled = () => getApiBaseUrl() !== '';

export class ApiError extends Error {
  constructor(message, { status = 0, details = [], network = false, retryable = false, retryAfter = undefined } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
    this.network = network;
    this.retryable = retryable;
    /** Seconds the server asked us to wait (429), when it said so. */
    this.retryAfter = retryAfter;
    /** True when a signed-in request failed because the session could not be renewed. */
    this.sessionExpired = false;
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

function readRetryAfter(response) {
  const seconds = Number(response.headers?.get?.('Retry-After'));
  return Number.isFinite(seconds) && seconds > 0 ? seconds : undefined;
}

/** One HTTP exchange. No auth logic here: the caller decides which token (if any) to send. */
async function send(method, path, { params, body, headers = {}, signal, timeoutMs = DEFAULT_TIMEOUT_MS, token = '' } = {}) {
  const base = getApiBaseUrl();
  if (!base) throw new ApiError('The API is not configured.', { status: 0 });

  const cookiePath = path.startsWith('/auth/');
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort);
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${base}${path}${buildQuery(params)}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(cookiePath ? { 'X-DevLayers-Client': 'web' } : {}),
        ...headers,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
      credentials: cookiePath ? 'include' : 'omit',
    });
    const data = await parseBody(response);
    if (response.ok) return { status: response.status, data };
    // Some non-2xx replies (e.g. 409 from strict import) carry a useful report: expose it.
    const error = new ApiError(data?.message ?? `The server replied with ${response.status}.`, {
      status: response.status,
      details: data?.details ?? [],
      retryable: RETRY_STATUSES.has(response.status),
      retryAfter: readRetryAfter(response),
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

// ---- renewing the access token ----------------------------------------------------------------------------------

async function renewAccessToken({ silent }) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const { data } = await send('POST', '/auth/refresh', { timeoutMs: 15_000 });
      if (!data?.accessToken) return false;
      setSession(data);
      rememberSignIn();
      return true;
    } catch (error) {
      const refused = error instanceof ApiError && error.status === 401;
      if (!refused) return false; // offline, rate limited or a server error: keep the session, the caller's error stands
      // A 401 can also mean another tab rotated the cookie a moment ago and the jar already holds the new one.
      if (attempt === 0) await sleep(REFRESH_RETRY_DELAY_MS);
    }
  }
  // The server refused twice: the refresh cookie is gone, expired, revoked or the account was suspended.
  clearSession({ expired: !silent && getSessionState().status === 'authenticated' });
  forgetSignIn();
  return false;
}

let refreshInFlight = null;

/**
 * Exchanges the HttpOnly refresh cookie for a new access token. One call at a time: concurrent callers in this
 * tab share the same request, and the Web Locks API (where available) lines up other tabs behind it, so two tabs
 * never rotate the same cookie simultaneously.
 * @returns {Promise<boolean>} true when a new access token is now available
 */
export function refreshSession({ silent = false } = {}) {
  if (!refreshInFlight) {
    const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
    const task = () => renewAccessToken({ silent });
    refreshInFlight = (locks?.request ? locks.request(REFRESH_LOCK, task) : task()).finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

// ---- requests ---------------------------------------------------------------------------------------------------

async function request(method, path, options = {}) {
  const mode = options.auth ?? false; // false | true | 'optional'
  if (!mode) return send(method, path, options);

  if (!getAccessToken() && refreshInFlight) await refreshInFlight; // the first sign-in check is still running
  if (getAccessToken() && !accessTokenIsFresh()) await refreshSession(); // renew shortly before it runs out
  let token = getAccessToken();

  if (!token) {
    if (mode === 'optional') return send(method, path, options);
    const error = new ApiError('Please sign in to continue.', { status: 401 });
    error.sessionExpired = true;
    throw error;
  }

  try {
    return await send(method, path, { ...options, token });
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error;
    // The token was sent and refused (expired early, or the account changed): renew once and repeat once.
    const renewed = await refreshSession();
    token = getAccessToken();
    if (renewed && token) {
      try {
        return await send(method, path, { ...options, token });
      } catch (second) {
        if (second instanceof ApiError && second.status === 401) second.sessionExpired = true;
        throw second;
      }
    }
    if (!token) error.sessionExpired = true;
    throw error;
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

/** Writes are never retried. Each returns { status, data }. */
export const apiPost = (path, body, options = {}) => request('POST', path, { ...options, body });
export const apiPut = (path, body, options = {}) => request('PUT', path, { ...options, body });
export const apiPatch = (path, body, options = {}) => request('PATCH', path, { ...options, body });
export const apiDelete = (path, options = {}) => request('DELETE', path, options);
