/**
 * Browser-local favorites. No accounts, no server: component ids live in
 * localStorage and every read is validated, because storage can be edited,
 * corrupted or unavailable (private mode, blocked cookies).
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
    if (ids === null) ids = read();
    return ids;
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
      const persisted = commit(active ? [...list, id].slice(-MAX_FAVORITES) : list.filter((item) => item !== id));
      return { active, persisted };
    },
    clear: () => commit([]),
    /** Discards in-memory state and re-reads storage (page load, or another tab changed it). */
    reload() {
      ids = read();
      listeners.forEach((listener) => listener());
    },
    isPersistent: () => persistent,
  };
}

export const favoritesStore = createFavoritesStore();

if (typeof window !== 'undefined') {
  // Keep tabs in sync.
  window.addEventListener('storage', (event) => {
    if (event.key === FAVORITES_KEY || event.key === null) favoritesStore.reload();
  });
}
