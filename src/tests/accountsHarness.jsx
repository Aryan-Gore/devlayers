/**
 * Test harness for the account features: a small scriptable stand-in for the account/moderation/admin API,
 * plus helpers to render the whole app at a URL and to start a test already signed in.
 *
 * The stand-in answers only the routes a test lists (plus a few harmless defaults), records every request and
 * answers anything else with 404, so a test fails loudly if the UI calls something it should not.
 */
import { render } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { vi } from 'vitest';
import App from '../app/App';
import { rememberSignIn, setSession } from '../services/authSession';
import { API_BASE } from './fakeApi';

export { API_BASE };

export const makeUser = (overrides = {}) => ({
  id: 7,
  username: 'ada',
  fullName: 'Ada Lovelace',
  email: 'ada@example.test',
  role: 'USER',
  status: 'ACTIVE',
  emailVerified: true,
  createdAt: '2026-11-01T10:00:00Z',
  lastLoginAt: '2026-12-20T10:00:00Z',
  profile: { bio: '', avatarUrl: '', websiteUrl: '', githubUrl: '', linkedinUrl: '' },
  ...overrides,
});

export const makeSession = (user = makeUser(), accessToken = 'access-token-1') => ({ accessToken, tokenType: 'Bearer', expiresIn: 600, user });

export const MODERATOR = () => makeUser({ id: 8, username: 'grace', fullName: 'Grace Hopper', email: 'grace@example.test', role: 'MODERATOR' });
export const ADMIN = () => makeUser({ id: 9, username: 'root', fullName: 'Root Admin', email: 'root@example.test', role: 'ADMIN' });

/** Starts a test already signed in (no login request is made). */
export function signInAs(user = makeUser(), accessToken = 'access-token-1') {
  setSession(makeSession(user, accessToken));
  rememberSignIn();
}

export const json = (body, status = 200, headers = {}) => ({ status, body, headers });
export const noContent = () => ({ status: 204 });
export const fail = (status, message, extra = {}) => ({
  status,
  body: { timestamp: '2026-12-27T10:00:00Z', status, error: 'Error', message, path: '/x', details: [], ...extra },
});

export const pageOf = (items, { page = 1, size = 20, total = items.length } = {}) => ({
  data: items,
  pagination: {
    page: page - 1,
    currentPage: page,
    pageSize: size,
    totalItems: total,
    totalPages: Math.max(Math.ceil(total / size), 1),
    hasNextPage: page * size < total,
    hasPreviousPage: page > 1,
  },
});

const DEFAULTS = {
  'GET /dashboard/favorites/ids': () => json({ ids: [] }),
};

const reply = ({ status = 200, body, headers = {} }) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: (name) => headers[name] ?? null },
  text: async () => (body === undefined ? '' : JSON.stringify(body)),
});

function match(table, method, path) {
  const exact = `${method} ${path}`;
  if (table[exact]) return { handler: table[exact], vars: {} };
  const parts = path.split('/');
  for (const [key, handler] of Object.entries(table)) {
    const [keyMethod, keyPath] = key.split(' ');
    if (keyMethod !== method || !keyPath.includes(':')) continue;
    const pattern = keyPath.split('/');
    if (pattern.length !== parts.length) continue;
    const vars = {};
    const fits = pattern.every((segment, index) => {
      if (segment.startsWith(':')) {
        vars[segment.slice(1)] = decodeURIComponent(parts[index]);
        return true;
      }
      return segment === parts[index];
    });
    if (fits) return { handler, vars };
  }
  return null;
}

/**
 * routes: { 'METHOD /path/:var': (call) => json(...) | fail(...) | noContent() }  (or a ready-made object).
 * A `call` has: method, path, params, headers, body (parsed), credentials, vars.
 */
export function installAccountsApi(routes = {}, { enabled = true } = {}) {
  const calls = [];
  const table = { ...DEFAULTS, ...routes };
  vi.stubEnv('VITE_API_BASE_URL', enabled ? API_BASE : '');
  vi.stubGlobal('fetch', vi.fn(async (input, init = {}) => {
    const url = new URL(input);
    const path = url.pathname.replace('/api/v1', '');
    const method = (init.method ?? 'GET').toUpperCase();
    const found = match(table, method, path);
    const call = {
      method, path, params: url.searchParams, headers: init.headers ?? {}, credentials: init.credentials,
      body: init.body ? JSON.parse(init.body) : undefined, vars: found?.vars ?? {},
    };
    calls.push(call);
    if (!found) return reply(fail(404, `No route for ${method} ${path} in this test`));
    const result = typeof found.handler === 'function' ? await found.handler(call) : found.handler;
    return reply(result ?? noContent());
  }));
  return {
    calls,
    to: (path, method) => calls.filter((call) => call.path === path && (!method || call.method === method)),
    last: (path, method) => calls.filter((call) => call.path === path && (!method || call.method === method)).at(-1),
  };
}

let current = null;
function Probe() {
  current = useLocation();
  return null;
}
/** The router location at this moment (path, search and state). */
export const currentLocation = () => current;

export const renderApp = (path = '/', state) => render(
  <MemoryRouter initialEntries={[state === undefined ? path : { pathname: path.split('?')[0], search: path.includes('?') ? `?${path.split('?')[1]}` : '', state }]}>
    <App />
    <Probe />
  </MemoryRouter>,
);
