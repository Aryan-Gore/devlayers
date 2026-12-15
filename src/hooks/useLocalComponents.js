import { useSyncExternalStore } from 'react';
import { localStore } from '../services/localComponentService';

/** All locally created components. Re-renders only when they change. */
export function useLocalComponents() {
  return useSyncExternalStore(localStore.subscribe, localStore.getSnapshot, localStore.getSnapshot);
}

/** A number that changes whenever local components change. Add it to data-loading dependencies. */
export function useLocalVersion() {
  return useSyncExternalStore(localStore.subscribe, localStore.getVersion, localStore.getVersion);
}
