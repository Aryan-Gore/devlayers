/**
 * Favorites, in one of two modes behind the same API:
 *
 *  - local (nobody signed in): component ids live in localStorage and every read is validated, because storage
 *    can be edited, corrupted or unavailable (private mode, blocked cookies).
 *  - account (signed in): the ids belong to the account and live on the server. The store keeps them in memory,
 *    changes the screen at once, and sends each add/remove to the server in order. If the server refuses a
 *    change, that one change is undone and the error handler is told. Nothing is written to localStorage.
 *
 * The store is a tiny external store (subscribe/getSnapshot) consumed through
 * useSyncExternalStore, so only components that care about a given favorite
 * re-render when it changes, with no Context needed.
 */
export const FAVORITES_KEY = 'devlayers-favorites';
export const MAX_FAVORITES = 500;

const ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/i;

/** Keeps only well-formed, unique string ids. Anything else is discarded. */
export function sanitizeIds(value) {
  if (!Array.isArray(value)) return [];
  const clean = value.filter((id) => typeof id === 'string' && ID_PATTERN.test(id));
  return [...new Set(clean)].slice(0, MAX_FAVORITES);
}

export function createFavoritesStore(getStorage = () => window.localStorage) {
  const listeners = new Set();
  let ids = null; // loaded lazily
  let persistent = true;
  let account = null; // { ids, add, remove, onError, queue } while a signed-in account owns the favorites

  function read() {
    try {
      const raw = getStorage().getItem(FAVORITES_KEY);
      return raw ? sanitizeIds(JSON.parse(raw)) : [];
    } catch {
      return []; // malformed JSON or storage unavailable
    }
  }

  function write(next) {
    try {
      getStorage().setItem(FAVORITES_KEY, JSON.stringify(next));
      persistent = true;
    } catch {
      persistent = false; // quota exceeded / blocked: favorites still work for this session
    }
    return persistent;
  }

  function current() {
    if (account) return account.ids;
    if (ids === null) ids = read();
    return ids;
  }

  function notify() {
    listeners.forEach((listener) => listener());
  }

  /** Optimistic change for the signed-in account; the server call is queued so changes arrive in order. */
  function toggleForAccount(id, active) {
    const mine = account;
    const before = mine.ids;
    mine.ids = active ? [...before, id].slice(-MAX_FAVORITES) : before.filter((item) => item !== id);
    notify();
    mine.queue = mine.queue
      .then(() => (active ? mine.add(id) : mine.remove(id)))
      .catch((error) => {
        if (account !== mine) return; // signed out meanwhile: nothing to undo on screen
        mine.ids = active ? mine.ids.filter((item) => item !== id) : mine.ids.includes(id) ? mine.ids : [...mine.ids, id];
        notify();
        mine.onError?.(error, { id, active });
      });
    return { active, persisted: true };
  }

  function commit(next) {
    ids = next;
    const saved = write(next);
    listeners.forEach((listener) => listener());
    return saved;
  }

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    /** Stable array reference until the favorites change. */
    getSnapshot: current,
    has: (id) => current().includes(id),
    /** Adds or removes `id`. Returns { active, persisted }. */
    toggle(id) {
      if (!ID_PATTERN.test(String(id))) return { active: false, persisted: true };
      const list = current();
      const active = !list.includes(id);
      if (account) return toggleForAccount(id, active);
      const persisted = commit(active ? [...list, id].slice(-MAX_FAVORITES) : list.filter((item) => item !== id));
      return { active, persisted };
    },
    clear: () => commit([]),
    /** Discards in-memory state and re-reads storage (page load, or another tab changed it). */
    reload() {
      if (!account) ids = read();
      notify();
    },
    isPersistent: () => persistent,

    // ---- signed-in mode ------------------------------------------------------------------------------------
    /** What this browser saved before signing in (storage only; never touched while signed in). */
    getLocalIds: read,
    /** Forgets the browser-local list, after it was merged into the account. */
    clearLocal() {
      ids = [];
      write([]);
      if (!account) notify();
    },
    /** From now on the account owns the favorites. `add` and `remove` return promises. */
    attachAccount({ ids: accountIds, add, remove, onError }) {
      account = { ids: sanitizeIds(accountIds), add, remove, onError, queue: Promise.resolve() };
      notify();
    },
    /** Back to the browser-local list (signing out). */
    detachAccount() {
      account = null;
      ids = null;
      notify();
    },
    /** The handler that hears about changes the server refused. */
    setAccountErrorHandler(handler) {
      if (account) account.onError = handler;
    },
    isAccountMode: () => account !== null,
  };
}

export const favoritesStore = createFavoritesStore();

if (typeof window !== 'undefined') {
  // Keep tabs in sync.
  window.addEventListener('storage', (event) => {
    if (event.key === FAVORITES_KEY || event.key === null) favoritesStore.reload();
  });
}
