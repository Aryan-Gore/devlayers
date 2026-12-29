import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { SESSION_HINT_KEY, getSessionState, mayHaveSession, rememberSignIn } from '../services/authSession';
import {
  ADMIN, MODERATOR, currentLocation, fail, installAccountsApi, json, makeSession, makeUser, noContent, pageOf, renderApp, signInAs,
} from './accountsHarness.jsx';

const OVERVIEW = { total: 2, published: 1, pending: 1, rejected: 0, changesRequested: 0, favorites: 0, byStatus: { PUBLISHED: 1, PENDING: 1 } };
const dashboardRoutes = {
  'GET /dashboard/overview': () => json(OVERVIEW),
  'GET /dashboard/submissions': () => json(pageOf([])),
};
const primaryNav = () => within(screen.getByRole('navigation', { name: 'Primary' }));
const headerActions = () => within(document.querySelector('.navbar__actions'));

describe('role-aware navigation', () => {
  it('offers Log in and Register to a visitor, and no account links', async () => {
    installAccountsApi();
    renderApp('/explore');
    expect(await headerActions().findByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
    expect(headerActions().getByRole('link', { name: 'Register' })).toHaveAttribute('href', '/register');
    for (const name of ['Dashboard', 'Moderation', 'Administration']) expect(primaryNav().queryByRole('link', { name })).toBeNull();
    expect(primaryNav().getByRole('link', { name: 'Explore' })).toBeInTheDocument();
    expect(primaryNav().getByRole('link', { name: /Studio/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /account menu/i })).toBeNull();
  });

  it('shows a member the dashboard and the account menu, never the staff areas', async () => {
    signInAs();
    installAccountsApi(dashboardRoutes);
    renderApp('/explore');
    expect(await primaryNav().findByRole('link', { name: 'Dashboard' })).toHaveAttribute('href', '/dashboard');
    expect(primaryNav().queryByRole('link', { name: 'Moderation' })).toBeNull();
    expect(primaryNav().queryByRole('link', { name: 'Administration' })).toBeNull();
    expect(headerActions().queryByRole('link', { name: 'Log in' })).toBeNull();
    expect(headerActions().queryByRole('link', { name: 'Register' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Account menu for Ada Lovelace' })).toBeInTheDocument();
  });

  it('adds Moderation for a moderator', async () => {
    signInAs(MODERATOR());
    installAccountsApi();
    renderApp('/explore');
    expect(await primaryNav().findByRole('link', { name: 'Moderation' })).toHaveAttribute('href', '/moderation');
    expect(primaryNav().queryByRole('link', { name: 'Administration' })).toBeNull();
  });

  it('adds Administration for an administrator', async () => {
    signInAs(ADMIN());
    installAccountsApi();
    renderApp('/explore');
    expect(await primaryNav().findByRole('link', { name: 'Administration' })).toHaveAttribute('href', '/admin');
    expect(primaryNav().getByRole('link', { name: 'Moderation' })).toBeInTheDocument();
    expect(primaryNav().getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
  });

  it('opens the account menu, shows the role, and closes on Escape', async () => {
    signInAs(MODERATOR());
    installAccountsApi();
    renderApp('/explore');
    const button = await screen.findByRole('button', { name: 'Account menu for Grace Hopper' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(button);
    const menu = document.getElementById('account-menu');
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(within(menu).getByText('@grace')).toBeInTheDocument();
    expect(within(menu).getByText('Moderator')).toBeInTheDocument();
    for (const [name, href] of [['Profile', '/dashboard/profile'], ['My submissions', '/dashboard/submissions'], ['Saved components', '/dashboard/favorites'], ['Security', '/dashboard/security']]) {
      expect(within(menu).getByRole('link', { name })).toHaveAttribute('href', href);
    }
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(document.getElementById('account-menu')).toBeNull());
    expect(button).toHaveFocus();
  });

  it('closes the account menu when the page changes', async () => {
    signInAs();
    installAccountsApi({ 'GET /dashboard/profile': () => json({}), ...dashboardRoutes });
    renderApp('/explore');
    await userEvent.click(await screen.findByRole('button', { name: /account menu/i }));
    await userEvent.click(within(document.getElementById('account-menu')).getByRole('link', { name: 'My submissions' }));
    await waitFor(() => expect(currentLocation().pathname).toBe('/dashboard/submissions'));
    expect(document.getElementById('account-menu')).toBeNull();
  });
});

describe('signing out', () => {
  it('revokes the session on the server, forgets it here and goes home', async () => {
    signInAs(makeUser(), 'tok-1');
    const api = installAccountsApi({ 'POST /auth/logout': () => noContent(), ...dashboardRoutes });
    renderApp('/dashboard');
    await userEvent.click(await screen.findByRole('button', { name: /account menu/i }));
    await userEvent.click(within(document.getElementById('account-menu')).getByRole('button', { name: 'Sign out' }));

    await waitFor(() => expect(getSessionState().status).toBe('anonymous'));
    await waitFor(() => expect(currentLocation().pathname).toBe('/'));
    expect(api.to('/auth/logout')).toHaveLength(1);
    expect(api.last('/auth/logout').credentials).toBe('include');
    expect(await screen.findByText('You have been signed out.')).toBeInTheDocument();
    expect(mayHaveSession()).toBe(false);
    expect(await headerActions().findByRole('link', { name: 'Log in' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /account menu/i })).toBeNull();
  });

  it('signs out here even when the server cannot be reached', async () => {
    signInAs();
    installAccountsApi({ 'POST /auth/logout': () => fail(500, 'boom'), ...dashboardRoutes });
    renderApp('/dashboard');
    await userEvent.click(await screen.findByRole('button', { name: /account menu/i }));
    await userEvent.click(within(document.getElementById('account-menu')).getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(getSessionState().status).toBe('anonymous'));
    await waitFor(() => expect(currentLocation().pathname).toBe('/'));
  });

  it('after signing out, the protected pages send the visitor to log in again', async () => {
    signInAs();
    installAccountsApi({ 'POST /auth/logout': () => noContent(), ...dashboardRoutes });
    renderApp('/dashboard');
    await userEvent.click(await screen.findByRole('button', { name: /account menu/i }));
    await userEvent.click(within(document.getElementById('account-menu')).getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(currentLocation().pathname).toBe('/'));
    await act(async () => {
      await userEvent.click(primaryNav().getByRole('link', { name: 'Contribute' }));
    });
    await waitFor(() => expect(currentLocation().pathname).toBe('/login'));
    expect(currentLocation().state.from.pathname).toBe('/contribute');
  });
});

describe('route guards', () => {
  it.each(['/dashboard', '/dashboard/submissions', '/dashboard/profile', '/contribute', '/moderation', '/admin', '/admin/users'])(
    'sends a visitor from %s to log in and remembers where they were going',
    async (path) => {
      const api = installAccountsApi();
      renderApp(path);
      expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
      expect(currentLocation().pathname).toBe('/login');
      expect(currentLocation().state.from.pathname).toBe(path);
      expect(api.calls.filter((call) => /^\/(dashboard|moderation|admin)/.test(call.path))).toHaveLength(0);
    },
  );

  it('keeps the query string of the page the visitor wanted', async () => {
    installAccountsApi();
    renderApp('/dashboard/submissions?status=PENDING&page=2');
    await screen.findByRole('heading', { name: 'Log in' });
    expect(currentLocation().state.from).toMatchObject({ pathname: '/dashboard/submissions', search: '?status=PENDING&page=2' });
  });

  it.each([
    ['a member', '/moderation', makeUser()],
    ['a member', '/admin', makeUser()],
    ['a member', '/admin/audit-logs', makeUser()],
    ['a moderator', '/admin', MODERATOR()],
    ['a moderator', '/admin/users', MODERATOR()],
  ])('shows %s the "no access" page for %s and asks the server for nothing', async (_who, path, user) => {
    signInAs(user);
    const api = installAccountsApi();
    renderApp(path);
    expect(await screen.findByRole('heading', { name: 'You do not have access to this page' })).toBeInTheDocument();
    expect(currentLocation().pathname).toBe(path);
    expect(api.calls.filter((call) => /^\/(moderation|admin)/.test(call.path))).toHaveLength(0);
    expect(screen.getByRole('link', { name: 'Go to your dashboard' })).toHaveAttribute('href', '/dashboard');
  });

  it('lets a moderator and an administrator into the moderation queue', async () => {
    for (const user of [MODERATOR(), ADMIN()]) {
      signInAs(user);
      const api = installAccountsApi({ 'GET /moderation/submissions': () => json(pageOf([])) });
      const view = renderApp('/moderation');
      expect(await screen.findByRole('heading', { level: 1, name: /moderation/i })).toBeInTheDocument();
      await waitFor(() => expect(api.to('/moderation/submissions').length).toBeGreaterThan(0));
      expect(screen.queryByRole('heading', { name: 'You do not have access to this page' })).toBeNull();
      view.unmount();
    }
  });

  it('says accounts are unavailable when the app runs without an API', async () => {
    renderApp('/dashboard');
    expect(await screen.findByRole('heading', { name: /accounts are not available here/i })).toBeInTheDocument();
  });

  it('does not bounce a returning visitor to the login page while the first sign-in check is running', async () => {
    rememberSignIn();
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    installAccountsApi({
      'POST /auth/refresh': async () => { await gate; return json(makeSession(makeUser(), 'fresh-token')); },
      ...dashboardRoutes,
    });
    renderApp('/dashboard');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(currentLocation().pathname).toBe('/dashboard');
    expect(screen.queryByRole('heading', { name: 'Log in' })).toBeNull();

    release();
    expect(await screen.findByRole('heading', { name: 'Your dashboard' })).toBeInTheDocument();
    expect(currentLocation().pathname).toBe('/dashboard');
  });

  it('sends a returning visitor to log in when the server no longer knows their session', async () => {
    rememberSignIn();
    installAccountsApi({ 'POST /auth/refresh': () => fail(401, 'Your session is no longer valid.') });
    renderApp('/dashboard');
    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(currentLocation().state.from.pathname).toBe('/dashboard');
    expect(window.localStorage.getItem(SESSION_HINT_KEY)).toBeNull();
  });

  it('never asks the server for a session when this browser never signed in', async () => {
    const api = installAccountsApi();
    renderApp('/explore');
    await headerActions().findByRole('link', { name: 'Log in' });
    expect(api.to('/auth/refresh')).toHaveLength(0);
  });

  it('restores the sign-in at page load from the refresh cookie alone', async () => {
    rememberSignIn();
    const api = installAccountsApi({ 'POST /auth/refresh': () => json(makeSession(makeUser({ fullName: 'Ada Restored' }), 'restored-token')) });
    renderApp('/explore');
    expect(await screen.findByRole('button', { name: 'Account menu for Ada Restored' })).toBeInTheDocument();
    const call = api.last('/auth/refresh');
    expect(call.credentials).toBe('include');
    expect(call.headers['X-DevLayers-Client']).toBe('web');
    expect(call.body).toBeUndefined(); // the refresh token travels only in the HttpOnly cookie
  });
});

describe('session expiry', () => {
  it('quietly gets a new access token and repeats the request', async () => {
    signInAs(makeUser(), 'old-token');
    let first = true;
    const api = installAccountsApi({
      'GET /dashboard/overview': (call) => {
        if (call.headers.Authorization === 'Bearer old-token' && first) { first = false; return fail(401, 'Token expired'); }
        return json(OVERVIEW);
      },
      'GET /dashboard/submissions': () => json(pageOf([])),
      'POST /auth/refresh': () => json(makeSession(makeUser(), 'new-token')),
    });
    renderApp('/dashboard');
    expect(await screen.findByRole('link', { name: /Submissions\s*2/ })).toBeInTheDocument();
    expect(api.to('/auth/refresh')).toHaveLength(1);
    expect(api.to('/dashboard/overview').map((call) => call.headers.Authorization)).toEqual(['Bearer old-token', 'Bearer new-token']);
    expect(screen.queryByText('Your session has ended. Please sign in again.')).toBeNull();
  });

  it('tells the person once and returns them to log in when the session cannot be renewed', async () => {
    signInAs(makeUser(), 'old-token');
    installAccountsApi({
      'GET /dashboard/overview': () => fail(401, 'Token expired'),
      'GET /dashboard/submissions': () => fail(401, 'Token expired'),
      'POST /auth/refresh': () => fail(401, 'Refresh token expired'),
    });
    renderApp('/dashboard');
    expect(await screen.findByText('Your session has ended. Please sign in again.')).toBeInTheDocument();
    await waitFor(() => expect(currentLocation().pathname).toBe('/login'));
    expect(currentLocation().state.from.pathname).toBe('/dashboard');
    expect(getSessionState().status).toBe('anonymous');
    expect(screen.getAllByText('Your session has ended. Please sign in again.')).toHaveLength(1);
  });

  it('a refused action (403) does not sign anyone out', async () => {
    signInAs();
    const api = installAccountsApi({
      'GET /dashboard/overview': () => fail(403, 'Verify your email address first.'),
      'GET /dashboard/submissions': () => json(pageOf([])),
    });
    renderApp('/dashboard');
    expect(await screen.findByText(/not allowed to see this/i)).toBeInTheDocument();
    expect(getSessionState().status).toBe('authenticated');
    expect(api.to('/auth/refresh')).toHaveLength(0);
  });
});
