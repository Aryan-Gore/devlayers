import { useCallback, useSyncExternalStore } from 'react';
import { favoritesStore } from '../services/favoritesStore';
import { useToast } from '../context/ToastContext';

/** All favorite ids. Re-renders when any favorite changes (use sparingly: Explore only). */
export function useFavoriteIds() {
  return useSyncExternalStore(favoritesStore.subscribe, favoritesStore.getSnapshot, favoritesStore.getSnapshot);
}

/**
 * Favorite state for ONE component. The snapshot is a boolean, so a card only
 * re-renders when its own favorite flips.
 */
export function useFavorite(id) {
  const active = useSyncExternalStore(
    favoritesStore.subscribe,
    () => favoritesStore.has(id),
    () => false,
  );
  const toast = useToast();

  const toggle = useCallback(() => {
    const { active: nowActive, persisted } = favoritesStore.toggle(id);
    if (!persisted) {
      toast.show('Favorites can’t be saved in this browser, so they’ll be lost when you leave.', { type: 'error' });
    }
    return nowActive;
  }, [id, toast]);

  return [active, toggle];
}
