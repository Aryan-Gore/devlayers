import { createContext, useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { isApiEnabled, refreshSession } from '../services/apiClient';
import {
  acknowledgeExpiry,
  clearSession,
  getSessionState,
  mayHaveSession,
  subscribeSession,
} from '../services/authSession';
import * as authService from '../services/authService';
import { favoritesStore } from '../services/favoritesStore';
import { leaveAccountFavorites, syncFavoritesAtSignIn } from '../services/favoritesSync';
import { useToast } from './ToastContext';

export const AuthContext = createContext(null);

/**
 * Who is signed in. The state itself lives in services/authSession (in memory, outside React) so the API client
 * can use it without importing React; this provider only mirrors it and adds the sign-in check at start-up,
 * the "your session ended" notice, and the favorites hand-over between browser and account.
 */
export function AuthProvider({ children }) {
  const session = useSyncExternalStore(subscribeSession, getSessionState, getSessionState);
  const toast = useToast();

  // First visit of the page: if this browser signed in before, ask the server (refresh cookie) who it is.
  useEffect(() => {
    if (getSessionState().status !== 'unknown') return;
    if (!isApiEnabled() || !mayHaveSession()) {
      clearSession();
      return;
    }
    refreshSession({ silent: true }).then(() => {
      if (getSessionState().status === 'unknown') clearSession(); // offline or server trouble: carry on signed out
    });
  }, []);

  // Tell the person once when the server ended their session.
  useEffect(() => {
    if (!session.expired) return;
    toast.show('Your session has ended. Please sign in again.', { type: 'info', duration: 6000 });
    acknowledgeExpiry();
  }, [session.expired, toast]);

  // Favorites: the account owns them while signed in.
  const userId = session.user?.id ?? null;
  const toastRef = useRef(toast);
  toastRef.current = toast;
  useEffect(() => {
    if (userId === null) {
      if (favoritesStore.isAccountMode()) leaveAccountFavorites();
      return undefined;
    }
    let cancelled = false;
    syncFavoritesAtSignIn({
      onError: () => toastRef.current.show('That change to your saved components could not be saved. Please try again.', { type: 'error' }),
    }).then(
      (result) => {
        if (cancelled || !result.kept) return;
        toastRef.current.show('Some saved components could not be moved to your account yet. They will be retried next time you sign in.', { type: 'info', duration: 6000 });
      },
      () => {
        if (!cancelled) toastRef.current.show('Your saved components could not be loaded right now.', { type: 'error' });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const login = useCallback((credentials) => authService.login(credentials), []);
  const logout = useCallback(() => authService.logout(), []);
  const logoutEverywhere = useCallback(() => authService.logoutEverywhere(), []);
  const refreshUser = useCallback(() => authService.fetchCurrentUser(), []);

  const value = useMemo(() => ({
    status: session.status,
    user: session.user,
    isLoading: session.status === 'unknown',
    isAuthenticated: session.user !== null,
    apiAvailable: isApiEnabled(),
    login,
    logout,
    logoutEverywhere,
    refreshUser,
  }), [session.status, session.user, login, logout, logoutEverywhere, refreshUser]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
