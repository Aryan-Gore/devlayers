import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../services/apiClient';
import * as auth from '../services/authService';
import { SESSION_HINT_KEY, clearSession, getSessionState, setSession } from '../services/authSession';
import { API_BASE, installAccountsApi, fail, json, makeSession, makeUser, noContent } from './accountsHarness.jsx';

beforeEach(() => clearSession());
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('authService calls', () => {
  it('registers with exactly the fields the server expects and signs nobody in', async () => {
    const api = installAccountsApi({ 'POST /auth/register': () => json({ message: 'Account created.' }, 201) });
    const form = { fullName: 'Ada Lovelace', username: 'ada', email: 'ada@example.test', password: 'Correct-horse-1', confirmPassword: 'Correct-horse-1', acceptTerms: true, extra: 'ignored' };
    await expect(auth.register(form)).resolves.toEqual({ message: 'Account created.' });
    expect(api.last('/auth/register').body).toEqual({ fullName: 'Ada Lovelace', username: 'ada', email: 'ada@example.test', password: 'Correct-horse-1', confirmPassword: 'Correct-horse-1', acceptTerms: true });
    expect(getSessionState().status).toBe('anonymous');
  });

  it('login stores the session in memory, trims the identifier and leaves only the harmless hint in storage', async () => {
    const user = makeUser();
    const api = installAccountsApi({ 'POST /auth/login': () => json(makeSession(user, 'secret-access-token')) });
    await expect(auth.login({ identifier: '  ada@example.test ', password: 'pw' })).resolves.toEqual(user);
    expect(api.last('/auth/login').body).toEqual({ identifier: 'ada@example.test', password: 'pw' });
    expect(getSessionState()).toMatchObject({ status: 'authenticated', accessToken: 'secret-access-token', user: { username: 'ada' } });
    expect(JSON.stringify({ ...window.localStorage, ...window.sessionStorage })).not.toContain('secret-access-token');
    expect(JSON.stringify({ ...window.localStorage })).not.toContain('pw');
    expect(window.localStorage.getItem(SESSION_HINT_KEY)).toBe('1');
  });

  it('a failed login changes nothing', async () => {
    installAccountsApi({ 'POST /auth/login': () => fail(401, 'Invalid email/username or password.') });
    await expect(auth.login({ identifier: 'ada', password: 'wrong' })).rejects.toMatchObject({ status: 401 });
    expect(getSessionState().status).toBe('anonymous');
    expect(window.localStorage.getItem(SESSION_HINT_KEY)).toBeNull();
  });

  it('logout clears the local session even when the server cannot be reached', async () => {
    setSession(makeSession());
    window.localStorage.setItem(SESSION_HINT_KEY, '1');
    vi.stubEnv('VITE_API_BASE_URL', API_BASE);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    await expect(auth.logout()).resolves.toBeUndefined();
    expect(getSessionState().status).toBe('anonymous');
    expect(window.localStorage.getItem(SESSION_HINT_KEY)).toBeNull();
  });

  it('logout calls the server with the cookie and the client header, and no bearer token', async () => {
    setSession(makeSession());
    const api = installAccountsApi({ 'POST /auth/logout': () => noContent() });
    await auth.logout();
    const call = api.last('/auth/logout');
    expect(call.credentials).toBe('include');
    expect(call.headers['X-DevLayers-Client']).toBe('web');
    expect(call.headers.Authorization).toBeUndefined();
  });

  it('logoutEverywhere is authenticated and clears the session on success only', async () => {
    setSession(makeSession(makeUser(), 'tok'));
    const api = installAccountsApi({ 'POST /auth/logout-all': () => noContent() });
    await auth.logoutEverywhere();
    expect(api.last('/auth/logout-all').headers.Authorization).toBe('Bearer tok');
    expect(getSessionState().status).toBe('anonymous');

    setSession(makeSession());
    installAccountsApi({ 'POST /auth/logout-all': () => fail(500, 'boom') });
    await expect(auth.logoutEverywhere()).rejects.toMatchObject({ status: 500 });
    expect(getSessionState().status).toBe('authenticated');
  });

  it('verify, resend and forgot send the secret in the body, never in the URL', async () => {
    const api = installAccountsApi({
      'POST /auth/verify-email': () => json({ message: 'Your email address is verified.' }),
      'POST /auth/resend-verification': () => json({ message: 'sent' }),
      'POST /auth/forgot-password': () => json({ message: 'sent' }),
      'POST /auth/reset-password': () => json({ message: 'changed' }),
    });
    await auth.verifyEmail('verify-token-123');
    await auth.resendVerification(' ada@example.test ');
    await auth.forgotPassword(' ada@example.test ');
    await auth.resetPassword({ token: 'reset-token-456', password: 'New-password-1', confirmPassword: 'New-password-1' });
    expect(api.last('/auth/verify-email').body).toEqual({ token: 'verify-token-123' });
    expect(api.last('/auth/resend-verification').body).toEqual({ email: 'ada@example.test' });
    expect(api.last('/auth/forgot-password').body).toEqual({ email: 'ada@example.test' });
    expect(api.last('/auth/reset-password').body).toEqual({ token: 'reset-token-456', password: 'New-password-1', confirmPassword: 'New-password-1' });
    for (const call of api.calls) expect(call.path).not.toMatch(/token/i);
  });

  it('change-password sends the bearer token and swaps in the fresh session', async () => {
    setSession(makeSession(makeUser(), 'old-token'));
    const api = installAccountsApi({ 'POST /auth/change-password': () => json(makeSession(makeUser(), 'new-token')) });
    await auth.changePassword({ currentPassword: 'a', newPassword: 'b', confirmPassword: 'b' });
    expect(api.last('/auth/change-password').headers.Authorization).toBe('Bearer old-token');
    expect(getSessionState().accessToken).toBe('new-token');
  });

  it('fetchCurrentUser refreshes the cached account', async () => {
    setSession(makeSession(makeUser({ emailVerified: false })));
    installAccountsApi({ 'GET /auth/me': () => json(makeUser({ emailVerified: true })) });
    await auth.fetchCurrentUser();
    expect(getSessionState().user.emailVerified).toBe(true);
  });
});

describe('describeAuthError', () => {
  const api = (status, message, extra = {}) => new ApiError(message, { status, ...extra });

  it('turns "field: problem" details into per-field sentences and keeps the rest as general problems', () => {
    expect(auth.parseProblems(['password: must contain at least one digit', 'password: must be at least 10 characters', 'username: is already taken', 'Something else'])).toEqual({
      fields: { password: 'Must contain at least one digit. Must be at least 10 characters.', username: 'Is already taken.' },
      general: ['Something else.'],
    });
    expect(auth.parseProblems()).toEqual({ fields: {}, general: [] });
  });

  it('keeps a failed sign-in generic (the server never says which half was wrong)', () => {
    expect(auth.describeAuthError(api(401, 'Invalid email/username or password.')).message).toBe('Invalid email/username or password.');
  });

  it.each([
    [400, { details: ['email: must be a valid address'] }, /fix the highlighted/i],
    [409, { details: ['username: is already taken'] }, /already in use/i],
    [413, {}, /too large/i],
    [429, { retryAfter: 600 }, /wait 10 minutes/i],
    [429, { retryAfter: 30 }, /wait a minute/i],
    [429, {}, /wait a few minutes/i],
    [503, {}, /temporarily unavailable/i],
  ])('maps a %s reply to a friendly message', (status, extra, message) => {
    expect(auth.describeAuthError(api(status, 'server text', extra)).message).toMatch(message);
  });

  it('says so when the server cannot be reached, and falls back for unknown failures', () => {
    expect(auth.describeAuthError(new ApiError('The server could not be reached.', { network: true })).message).toMatch(/could not be reached.*connection/i);
    expect(auth.describeAuthError(new Error('boom')).message).toMatch(/something went wrong/i);
    expect(auth.describeAuthError(api(500, '')).message).toMatch(/something went wrong/i);
    expect(auth.describeAuthError(api(418, 'I am a teapot')).message).toBe('I am a teapot');
  });
});
