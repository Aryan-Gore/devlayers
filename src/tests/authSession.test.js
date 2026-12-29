import { describe, expect, it, vi } from 'vitest';
import {
  SESSION_HINT_KEY, accessTokenIsFresh, acknowledgeExpiry, clearSession, forgetSignIn, getAccessToken, getSessionState,
  mayHaveSession, rememberSignIn, resetSession, setSession, subscribeSession, updateUser,
} from '../services/authSession';

const session = (overrides = {}) => ({ accessToken: 'tok-1', tokenType: 'Bearer', expiresIn: 600, user: { id: 1, username: 'ada' }, ...overrides });

describe('authSession (in-memory sign-in state)', () => {
  it('starts unchecked and becomes authenticated with the token and the account', () => {
    resetSession();
    expect(getSessionState()).toMatchObject({ status: 'unknown', accessToken: '', user: null });
    setSession(session(), 1_000_000);
    expect(getSessionState()).toMatchObject({ status: 'authenticated', accessToken: 'tok-1', user: { username: 'ada' }, expired: false });
    expect(getAccessToken()).toBe('tok-1');
    expect(getSessionState().expiresAt).toBe(1_000_000 + 600_000);
  });

  it('never writes the access token (or anything but a harmless hint) to browser storage', () => {
    setSession(session({ accessToken: 'super-secret-access-token' }));
    rememberSignIn();
    const everything = JSON.stringify({ ...window.localStorage }) + JSON.stringify({ ...window.sessionStorage }) + document.cookie;
    expect(everything).not.toContain('super-secret-access-token');
    expect(window.localStorage.getItem(SESSION_HINT_KEY)).toBe('1');
    expect(Object.keys(window.localStorage)).toEqual([SESSION_HINT_KEY]);
  });

  it('tells the access token is fresh only while it has more than the skew left', () => {
    setSession(session({ expiresIn: 600 }), 0);
    expect(accessTokenIsFresh(15_000, 100_000)).toBe(true);
    expect(accessTokenIsFresh(15_000, 590_000)).toBe(false);
    expect(accessTokenIsFresh(15_000, 700_000)).toBe(false);
    clearSession();
    expect(accessTokenIsFresh(15_000, 0)).toBe(false);
  });

  it('keeps the same state object until something changes and notifies subscribers', () => {
    setSession(session());
    const first = getSessionState();
    expect(getSessionState()).toBe(first);
    const listener = vi.fn();
    const unsubscribe = subscribeSession(listener);
    updateUser({ id: 1, username: 'ada', fullName: 'Ada L.' });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(getSessionState().user.fullName).toBe('Ada L.');
    expect(getSessionState()).not.toBe(first);
    unsubscribe();
    clearSession();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('ignores a profile update when nobody is signed in', () => {
    clearSession();
    updateUser({ id: 2 });
    expect(getSessionState().user).toBeNull();
  });

  it('clears everything on sign-out and flags an expiry only when the server ended the session', () => {
    setSession(session());
    clearSession();
    expect(getSessionState()).toMatchObject({ status: 'anonymous', accessToken: '', user: null, expired: false });
    setSession(session());
    clearSession({ expired: true });
    expect(getSessionState().expired).toBe(true);
    acknowledgeExpiry();
    expect(getSessionState().expired).toBe(false);
    acknowledgeExpiry(); // harmless when there is nothing to acknowledge
    expect(getSessionState().status).toBe('anonymous');
  });

  it('handles a response without an expiry as already stale', () => {
    setSession(session({ expiresIn: undefined }), 5_000);
    expect(getSessionState().expiresAt).toBe(5_000);
    expect(accessTokenIsFresh(0, 5_001)).toBe(false);
  });

  describe('the "signed in before" hint', () => {
    it('is set, read and removed', () => {
      expect(mayHaveSession()).toBe(false);
      rememberSignIn();
      expect(mayHaveSession()).toBe(true);
      forgetSignIn();
      expect(mayHaveSession()).toBe(false);
    });

    it('assumes a session may exist when storage is blocked, and never throws', () => {
      const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
      const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
      const removeItem = vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new Error('blocked'); });
      expect(mayHaveSession()).toBe(true);
      expect(() => rememberSignIn()).not.toThrow();
      expect(() => forgetSignIn()).not.toThrow();
      getItem.mockRestore();
      setItem.mockRestore();
      removeItem.mockRestore();
    });
  });
});
