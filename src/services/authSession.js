/**
 * The signed-in session, kept IN MEMORY ONLY.
 *
 * What is here: the short-lived access token (about 10 minutes) and the account it belongs to. What is NOT here,
 * or anywhere in JavaScript: the refresh token. It lives in an HttpOnly cookie that scripts cannot read, so a
 * cross-site-scripting bug can not steal a long-lived credential. A page reload therefore starts without an
 * access token and asks the server for a new one using that cookie (see apiClient.refreshSession).
 *
 * The only thing written to localStorage is a harmless hint ("this browser signed in before") so that visitors
 * who never signed in do not make a pointless refresh request on every page load. It contains no secret.
 */
export const SESSION_HINT_KEY = 'devlayers-signed-in';

const EMPTY = Object.freeze({ status: 'anonymous', accessToken: '', expiresAt: 0, user: null, expired: false });
let state = Object.freeze({ ...EMPTY, status: 'unknown' });
const listeners = new Set();

const publish = (next) => {
  state = Object.freeze(next);
  listeners.forEach((listener) => listener());
};

/** Stable object until something changes (safe for useSyncExternalStore). */
export const getSessionState = () => state;
export const getAccessToken = () => state.accessToken;
export const subscribeSession = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** `session` is the body of /auth/login, /auth/refresh and /auth/change-password. */
export function setSession(session, now = Date.now()) {
  const seconds = Number(session?.expiresIn) > 0 ? Number(session.expiresIn) : 0;
  publish({ status: 'authenticated', accessToken: String(session?.accessToken ?? ''), expiresAt: now + seconds * 1000, user: session?.user ?? null, expired: false });
}

/** Replaces the cached account after the user edited their profile or verified their email. */
export function updateUser(user) {
  if (state.status !== 'authenticated') return;
  publish({ ...state, user });
}

/** Signs out locally. `expired` marks a session the server ended (so the UI can say so once). */
export function clearSession({ expired = false } = {}) {
  publish({ ...EMPTY, expired });
}

export function acknowledgeExpiry() {
  if (state.expired) publish({ ...state, expired: false });
}

/** True while the access token has more than `skewMs` left; an expired or missing token is never fresh. */
export function accessTokenIsFresh(skewMs = 15_000, now = Date.now()) {
  return state.accessToken !== '' && state.expiresAt - now > skewMs;
}

// ---- the "signed in before" hint (not a credential) -------------------------------------------------------------

export function rememberSignIn() {
  try { window.localStorage.setItem(SESSION_HINT_KEY, '1'); } catch { /* storage unavailable: the hint is optional */ }
}

export function forgetSignIn() {
  try { window.localStorage.removeItem(SESSION_HINT_KEY); } catch { /* nothing to forget */ }
}

/** False only when storage works and says this browser never signed in. When storage is blocked we just try. */
export function mayHaveSession() {
  try {
    return window.localStorage.getItem(SESSION_HINT_KEY) === '1';
  } catch {
    return true;
  }
}

/** Test helper: back to "not checked yet". */
export function resetSession() {
  publish({ ...EMPTY, status: 'unknown' });
}
