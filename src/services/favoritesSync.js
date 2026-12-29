/**
 * Moves saved components between "this browser" and "my account" at sign-in.
 *
 * Before signing in, favorites are kept in this browser. At sign-in they are merged INTO the account (nothing
 * the account already had is removed), after which the account owns them and the browser-local copy is
 * deleted, so the next person on a shared computer does not see them. If anything goes wrong half-way, the
 * entries that could not be moved stay in the browser and are retried at the next sign-in: nothing is lost.
 */
import { addFavorite, getFavoriteIds, removeFavorite } from './dashboardService';
import { favoritesStore } from './favoritesStore';

/** The server keeps at most this many favorites per account; also bounds how many requests one merge can make. */
export const MAX_MERGE = 100;

/**
 * @param {{ onError?: (error: Error, change: { id: string, active: boolean }) => void }} [options]
 * @returns {Promise<{ total: number, added: number, kept: number }>}
 * @throws when the account's favorites can not be loaded (the store then stays in browser-local mode)
 */
export async function syncFavoritesAtSignIn({ onError, store = favoritesStore, api = { getFavoriteIds, addFavorite, removeFavorite } } = {}) {
  const { ids: serverIds = [] } = await api.getFavoriteIds();
  const onServer = new Set(serverIds);
  const merged = [...serverIds];

  const local = store.getLocalIds();
  const missing = local.filter((id) => !onServer.has(id));
  const batch = missing.slice(0, MAX_MERGE);
  let settled = missing.length <= MAX_MERGE; // false when some entries are deliberately left for later
  let added = 0;

  for (const id of batch) {
    try {
      await api.addFavorite(id);
      merged.push(id);
      added += 1;
    } catch (error) {
      if (error?.status === 404) continue; // that component no longer exists (or is not public): drop it
      settled = false; // offline, rate limited, signed out, account full: keep the rest in the browser
      break;
    }
  }

  store.attachAccount({ ids: merged, add: api.addFavorite, remove: api.removeFavorite, onError });
  if (settled) store.clearLocal();
  return { total: merged.length, added, kept: settled ? 0 : store.getLocalIds().length };
}

/** Called at sign-out: the account's favorites leave memory, the browser-local list comes back. */
export function leaveAccountFavorites(store = favoritesStore) {
  store.detachAccount();
}
