import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiDelete, apiGet, apiPatch, apiPost, apiPut, refreshSession } from '../services/apiClient';
import { clearSession, getSessionState, setSession } from '../services/authSession';
import { API_BASE } from './fakeApi';

const res = (status, body, headers = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: (name) => headers[name] ?? null },
  text: async () => (body === undefined ? '' : JSON.stringify(body)),
});
const session = (token, overrides = {}) => ({ accessToken: token, tokenType: 'Bearer', expiresIn: 600, user: { id: 1, username: 'ada' }, ...overrides });

/** Replies from a per-route script: each entry is a reply, or a function returning one. Unknown routes are 404. */
function script(routes) {
  const calls = [];
  const queues = Object.fromEntries(Object.entries(routes).map(([key, value]) => [key, Array.isArray(value) ? [...value] : [value]]));
  const fetchMock = vi.fn(async (input, init = {}) => {
    const url = new URL(input);
    const path = url.pathname.replace('/api/v1', '');
    const key = `${(init.method ?? 'GET').toUpperCase()} ${path}`;
    calls.push({ key, headers: init.headers ?? {}, credentials: init.credentials, body: init.body ? JSON.parse(init.body) : undefined });
    const queue = queues[key];
    if (!queue) return res(404, { message: `unexpected ${key}` });
    const next = queue.length > 1 ? queue.shift() : queue[0];
    return typeof next === 'function' ? next() : next;
  });
  vi.stubGlobal('fetch', fetchMock);
  return { calls, count: (key) => calls.filter((call) => call.key === key).length };
}

beforeEach(() => {
  vi.stubEnv('VITE_API_BASE_URL', API_BASE);
  clearSession();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe('apiClient: which requests carry credentials', () => {
  it('sends no Authorization header and omits cookies unless a call asks for authentication', async () => {
    setSession(session('tok-1'));
    const api = script({ 'GET /components': res(200, []) });
    await apiGet('/components');
    expect(api.calls[0].headers.Authorization).toBeUndefined();
    expect(api.calls[0].credentials).toBe('omit');
    expect(api.calls[0].headers['X-DevLayers-Client']).toBeUndefined();
  });

  it('adds the bearer token only when auth is requested, and still never sends cookies outside /auth/', async () => {
    setSession(session('tok-1'));
    const api = script({ 'GET /dashboard/overview': res(200, { total: 1 }) });
    await apiGet('/dashboard/overview', { auth: true });
    expect(api.calls[0].headers.Authorization).toBe('Bearer tok-1');
    expect(api.calls[0].credentials).toBe('omit');
  });

  it('sends cookies and the client header on /auth/ paths, and no token unless a call asks for it', async () => {
    setSession(session('tok-1'));
    const api = script({ 'POST /auth/login': res(200, session('tok-2')), 'POST /auth/logout': res(204) });
    await apiPost('/auth/login', { identifier: 'a', password: 'b' });
    expect(api.calls[0].credentials).toBe('include');
    expect(api.calls[0].headers['X-DevLayers-Client']).toBe('web');
    expect(api.calls[0].headers.Authorization).toBeUndefined();
    await apiPost('/auth/logout', undefined);
    expect(api.calls[1].headers.Authorization).toBeUndefined();
  });

  it('with auth "optional" sends the token when there is one and works without', async () => {
    const api = script({ 'GET /submissions/x/status': res(200, { ok: true }) });
    await apiGet('/submissions/x/status', { auth: 'optional' });
    expect(api.calls[0].headers.Authorization).toBeUndefined();
    setSession(session('tok-1'));
    await apiGet('/submissions/x/status', { auth: 'optional' });
    expect(api.calls[1].headers.Authorization).toBe('Bearer tok-1');
  });

  it('refuses an authenticated call locally when nobody is signed in', async () => {
    const api = script({});
    const error = await apiGet('/dashboard/overview', { auth: true }).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(401);
    expect(error.sessionExpired).toBe(true);
    expect(api.calls).toHaveLength(0);
  });

  it('supports every write verb with a JSON body', async () => {
    setSession(session('tok-1'));
    const api = script({
      'POST /x': res(201, { id: 1 }), 'PUT /x': res(200, {}), 'PATCH /x': res(200, {}), 'DELETE /x': res(204),
    });
    await apiPost('/x', { a: 1 }, { auth: true });
    await apiPut('/x', { a: 2 }, { auth: true });
    await apiPatch('/x', { a: 3 }, { auth: true });
    await apiDelete('/x', { auth: true });
    expect(api.calls.map((call) => call.key)).toEqual(['POST /x', 'PUT /x', 'PATCH /x', 'DELETE /x']);
    expect(api.calls[0].body).toEqual({ a: 1 });
    expect(api.calls[3].body).toBeUndefined();
  });
});

describe('apiClient: renewing the access token', () => {
  it('on a 401 renews once, then repeats the request once with the new token', async () => {
    setSession(session('old'));
    const api = script({
      'GET /dashboard/overview': [res(401, { message: 'expired' }), res(200, { total: 3 })],
      'POST /auth/refresh': res(200, session('new')),
    });
    await expect(apiGet('/dashboard/overview', { auth: true })).resolves.toEqual({ total: 3 });
    expect(api.count('POST /auth/refresh')).toBe(1);
    expect(api.calls.filter((call) => call.key === 'GET /dashboard/overview').map((call) => call.headers.Authorization)).toEqual(['Bearer old', 'Bearer new']);
    expect(getSessionState().accessToken).toBe('new');
    // the refresh call itself carries the cookie, not a bearer token
    expect(api.calls.find((call) => call.key === 'POST /auth/refresh')).toMatchObject({ credentials: 'include' });
  });

  it('shares one refresh between requests that fail at the same time', async () => {
    setSession(session('old'));
    let refreshed = false;
    const api = script({
      'GET /a': () => (refreshed ? res(200, { a: 1 }) : res(401, { message: 'expired' })),
      'GET /b': () => (refreshed ? res(200, { b: 1 }) : res(401, { message: 'expired' })),
      'POST /auth/refresh': () => { refreshed = true; return res(200, session('new')); },
    });
    const [a, b] = await Promise.all([apiGet('/a', { auth: true }), apiGet('/b', { auth: true })]);
    expect([a, b]).toEqual([{ a: 1 }, { b: 1 }]);
    expect(api.count('POST /auth/refresh')).toBe(1);
  });

  it('renews first when the token is about to expire, so the request goes out with a fresh one', async () => {
    setSession(session('stale', { expiresIn: 5 })); // 5 s left: inside the 15 s margin
    const api = script({
      'POST /auth/refresh': res(200, session('fresh')),
      'GET /dashboard/overview': res(200, { total: 1 }),
    });
    await apiGet('/dashboard/overview', { auth: true });
    expect(api.calls.map((call) => call.key)).toEqual(['POST /auth/refresh', 'GET /dashboard/overview']);
    expect(api.calls[1].headers.Authorization).toBe('Bearer fresh');
  });

  it('ends the session (and flags the expiry) when the server refuses the refresh cookie twice', async () => {
    vi.useFakeTimers();
    setSession(session('old'));
    const api = script({
      'GET /dashboard/overview': res(401, { message: 'expired' }),
      'POST /auth/refresh': res(401, { message: 'invalid refresh token' }),
    });
    const pending = apiGet('/dashboard/overview', { auth: true }).catch((e) => e);
    await vi.advanceTimersByTimeAsync(2000);
    const error = await pending;
    expect(error.status).toBe(401);
    expect(error.sessionExpired).toBe(true);
    expect(api.count('POST /auth/refresh')).toBe(2); // one retry in case another tab rotated the cookie
    expect(getSessionState()).toMatchObject({ status: 'anonymous', accessToken: '', expired: true });
  });

  it('keeps the session when the refresh fails for a reason that is not a refusal (offline, server error)', async () => {
    setSession(session('old'));
    script({
      'GET /dashboard/overview': res(401, { message: 'expired' }),
      'POST /auth/refresh': res(503, { message: 'down' }),
    });
    const error = await apiGet('/dashboard/overview', { auth: true }).catch((e) => e);
    expect(error.status).toBe(401);
    expect(getSessionState()).toMatchObject({ status: 'authenticated', user: { username: 'ada' } });
  });

  it('does not try to renew after a 401 from a request that sent no token (a wrong password is not an expired session)', async () => {
    const api = script({ 'POST /auth/login': res(401, { message: 'Invalid email/username or password.' }) });
    const error = await apiPost('/auth/login', { identifier: 'a', password: 'b' }).catch((e) => e);
    expect(error.status).toBe(401);
    expect(api.count('POST /auth/refresh')).toBe(0);
  });

  it('does not sign anyone out because of a 400, 403 or 404', async () => {
    setSession(session('tok-1'));
    const api = script({
      'POST /auth/change-password': res(400, { message: 'Current password is incorrect.' }),
      'GET /admin/statistics': res(403, { message: 'Forbidden' }),
      'GET /dashboard/submissions/nope': res(404, { message: 'Not found' }),
    });
    await expect(apiPost('/auth/change-password', {}, { auth: true })).rejects.toMatchObject({ status: 400 });
    await expect(apiGet('/admin/statistics', { auth: true })).rejects.toMatchObject({ status: 403 });
    await expect(apiGet('/dashboard/submissions/nope', { auth: true })).rejects.toMatchObject({ status: 404 });
    expect(api.count('POST /auth/refresh')).toBe(0);
    expect(getSessionState().status).toBe('authenticated');
  });

  it('refreshSession() reports whether a new token is available and stores nothing but the in-memory session', async () => {
    script({ 'POST /auth/refresh': res(200, session('from-cookie')) });
    await expect(refreshSession({ silent: true })).resolves.toBe(true);
    expect(getSessionState()).toMatchObject({ status: 'authenticated', accessToken: 'from-cookie' });
    expect(JSON.stringify({ ...window.localStorage })).not.toContain('from-cookie');
  });

  it('a silent start-up refresh that is refused leaves the visitor signed out without an "expired" notice', async () => {
    vi.useFakeTimers();
    script({ 'POST /auth/refresh': res(401, { message: 'no cookie' }) });
    const pending = refreshSession({ silent: true });
    await vi.advanceTimersByTimeAsync(2000);
    await expect(pending).resolves.toBe(false);
    expect(getSessionState()).toMatchObject({ status: 'anonymous', expired: false });
  });
});

describe('apiClient: error details', () => {
  it('reads Retry-After from a 429 and exposes the validation details', async () => {
    script({ 'POST /auth/login': res(429, { message: 'Too many attempts', details: ['wait'] }, { 'Retry-After': '120' }) });
    const error = await apiPost('/auth/login', {}).catch((e) => e);
    expect(error).toMatchObject({ status: 429, retryAfter: 120, details: ['wait'] });
  });

  it('ignores a missing or nonsense Retry-After', async () => {
    script({ 'POST /auth/login': res(429, { message: 'x' }, { 'Retry-After': 'soon' }) });
    const error = await apiPost('/auth/login', {}).catch((e) => e);
    expect(error.retryAfter).toBeUndefined();
  });
});
