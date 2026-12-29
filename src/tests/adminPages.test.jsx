import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  ADMIN, MODERATOR, currentLocation, fail, installAccountsApi, json, noContent, pageOf, renderApp, signInAs,
} from './accountsHarness.jsx';

const person = (over = {}) => ({
  id: 5, username: 'linus', fullName: 'Linus Torvalds', email: 'linus@example.test', role: 'USER', status: 'ACTIVE', emailVerified: true,
  createdAt: '2026-10-01T10:00:00Z', lastLoginAt: '2026-12-20T10:00:00Z', ...over,
});

const STATS = {
  users: { total: 12, verified: 10, active: 11, suspended: 1, activeLast30Days: 6, byRole: { USER: 9, MODERATOR: 2, ADMIN: 1 } },
  submissions: 30, submissionsByStatus: { PENDING: 4, PUBLISHED: 20, REJECTED: 3 }, pendingQueue: 4, publishedComponents: 41,
  recentActivity: [
    { id: 1, createdAt: '2026-12-26T09:00:00Z', actorId: 9, actor: 'root', action: 'USER_SUSPENDED', entityType: 'USER', entityId: '5', details: 'Spam <img src=x onerror=alert(1)>' },
    { id: 2, createdAt: '2026-12-26T08:00:00Z', actorId: null, actor: null, action: 'ADMIN_BOOTSTRAPPED', entityType: 'USER', entityId: '9', details: null },
  ],
};

describe('administration overview', () => {
  it('shows the account and catalog numbers and the latest activity, with details as plain text', async () => {
    signInAs(ADMIN());
    const api = installAccountsApi({ 'GET /admin/statistics': () => json(STATS) });
    renderApp('/admin');
    expect(await screen.findByRole('heading', { level: 1, name: 'Administration' })).toBeInTheDocument();
    const numbers = await screen.findByRole('list', { name: 'Account numbers' });
    expect(within(numbers).getByRole('link', { name: /Users\s*12/ })).toHaveAttribute('href', '/admin/users');
    expect(within(numbers).getByRole('link', { name: /Suspended\s*1/ })).toHaveAttribute('href', '/admin/users?status=SUSPENDED');
    expect(screen.getByText('41')).toBeInTheDocument(); // published components
    expect(api.last('/admin/statistics').headers.Authorization).toBe('Bearer access-token-1');

    const table = screen.getByRole('table', { name: 'Latest activity' });
    expect(within(table).getByText('@root')).toBeInTheDocument();
    expect(within(table).getByText('System')).toBeInTheDocument();
    expect(within(table).getByText('USER_SUSPENDED')).toBeInTheDocument();
    expect(within(table).getByText(/Spam <img src=x onerror=alert\(1\)>/)).toBeInTheDocument();
    expect(table.querySelector('img')).toBeNull();
  });

  it('retries after a failure', async () => {
    signInAs(ADMIN());
    let calls = 0;
    installAccountsApi({ 'GET /admin/statistics': () => (++calls === 1 ? fail(500, 'boom') : json(STATS)) });
    renderApp('/admin');
    expect(await screen.findByText('We could not load the statistics')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByRole('list', { name: 'Account numbers' })).toBeInTheDocument();
  });

  it('has a link on every section of the administration area', async () => {
    signInAs(ADMIN());
    installAccountsApi({ 'GET /admin/statistics': () => json(STATS) });
    renderApp('/admin');
    const nav = await screen.findByRole('navigation', { name: 'Administration' });
    for (const [name, href] of [['Overview', '/admin'], ['Users', '/admin/users'], ['Categories', '/admin/categories'], ['Audit log', '/admin/audit-logs']]) {
      expect(within(nav).getByRole('link', { name })).toHaveAttribute('href', href);
    }
  });
});

/** A small stateful stand-in for the user-management API. */
function usersBackend(users) {
  const find = (id) => users.find((user) => String(user.id) === String(id));
  return {
    routes: {
      'GET /admin/users': (call) => {
        const text = (call.params.get('search') ?? '').toLowerCase();
        const items = users.filter((user) => (!text || user.username.includes(text) || user.email.includes(text))
          && (!call.params.get('role') || user.role === call.params.get('role'))
          && (!call.params.get('status') || user.status === call.params.get('status')));
        return json(pageOf(items));
      },
      'GET /admin/users/:id': (call) => {
        const user = find(call.vars.id);
        return user
          ? json({ user, profile: { bio: 'Kernel person.' }, activeSessions: 2, submissions: 3, submissionsByStatus: { PUBLISHED: 1, PENDING: 2 }, favorites: 4 })
          : fail(404, 'No such user');
      },
      'PATCH /admin/users/:id/status': (call) => { const user = find(call.vars.id); user.status = call.body.status; return json(user); },
      'PATCH /admin/users/:id/role': (call) => { const user = find(call.vars.id); user.role = call.body.role; return json(user); },
    },
  };
}

describe('user management', () => {
  const roster = () => [
    person(),
    person({ id: 6, username: 'grace', fullName: 'Grace Hopper', email: 'grace@example.test', role: 'MODERATOR' }),
    person({ id: 7, username: 'newbie', fullName: 'New Person', email: 'newbie@example.test', emailVerified: false }),
    person({ id: 8, username: 'spammer', fullName: 'Spam Bot', email: 'spam@example.test', status: 'SUSPENDED' }),
    person({ id: 9, username: 'root', fullName: 'Root Admin', email: 'root@example.test', role: 'ADMIN' }), // the signed-in administrator
    person({ id: 10, username: 'boss', fullName: 'Second Admin', email: 'boss@example.test', role: 'ADMIN' }),
  ];
  const openUser = async (id, users = roster()) => {
    signInAs(ADMIN());
    const backend = usersBackend(users);
    const api = installAccountsApi(backend.routes);
    renderApp(`/admin/users?user=${id}`);
    await screen.findByRole('heading', { level: 3, name: users.find((user) => user.id === id).fullName });
    return { api, users };
  };
  const dialog = () => screen.getByRole('alertdialog');

  it('lists accounts and flags the ones that need attention', async () => {
    signInAs(ADMIN());
    const api = installAccountsApi(usersBackend(roster()).routes);
    renderApp('/admin/users');
    const table = await screen.findByRole('table', { name: 'Accounts' });
    const rowOf = (name) => within(table).getByText(name).closest('tr');
    expect(within(rowOf('Grace Hopper')).getByText('Moderator')).toBeInTheDocument();
    expect(within(rowOf('Root Admin')).getByText('Administrator')).toBeInTheDocument();
    expect(within(rowOf('New Person')).getByText('Email not verified')).toBeInTheDocument();
    expect(within(rowOf('Spam Bot')).getByText('Suspended')).toBeInTheDocument();
    expect(within(rowOf('Linus Torvalds')).getByText('@linus · linus@example.test')).toBeInTheDocument();
    const first = api.to('/admin/users')[0];
    expect(first.params.get('page')).toBe('0');
    expect(first.params.get('size')).toBe('20');
    expect(first.headers.Authorization).toBe('Bearer access-token-1');
  });

  it('searches by username or email and filters by role and status on the server', async () => {
    signInAs(ADMIN());
    const api = installAccountsApi(usersBackend(roster()).routes);
    renderApp('/admin/users');
    await screen.findByRole('table', { name: 'Accounts' });
    const last = () => api.to('/admin/users').at(-1).params;

    await userEvent.type(screen.getByLabelText('Search by username or email'), 'grace@');
    await waitFor(() => expect(last().get('search')).toBe('grace@'));
    expect(await screen.findByText('Grace Hopper')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Linus Torvalds')).toBeNull());

    await userEvent.clear(screen.getByLabelText('Search by username or email'));
    await userEvent.selectOptions(screen.getByLabelText('Role'), 'MODERATOR');
    await waitFor(() => expect(last().get('role')).toBe('MODERATOR'));
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'SUSPENDED');
    await waitFor(() => expect(last().get('status')).toBe('SUSPENDED'));
    expect(await screen.findByText('No users match')).toBeInTheDocument();
    expect(currentLocation().search).toContain('role=MODERATOR');
    expect(currentLocation().search).toContain('status=SUSPENDED');
  });

  it('ignores a role or status in the address that is not one of the real ones', async () => {
    signInAs(ADMIN());
    const api = installAccountsApi(usersBackend(roster()).routes);
    renderApp('/admin/users?role=SUPERUSER&status=%27%3B--');
    await screen.findByRole('table', { name: 'Accounts' });
    expect(api.to('/admin/users')[0].params.get('role')).toBeNull();
    expect(api.to('/admin/users')[0].params.get('status')).toBeNull();
  });

  it('opens an account\'s details next to the list and closes them again', async () => {
    signInAs(ADMIN());
    const api = installAccountsApi(usersBackend(roster()).routes);
    renderApp('/admin/users');
    await userEvent.click(await screen.findByRole('button', { name: 'Manage linus' }));
    const panel = (await screen.findByRole('heading', { level: 3, name: 'Linus Torvalds' })).closest('section');
    expect(currentLocation().search).toBe('?user=5');
    expect(within(panel).getByText('linus@example.test', { exact: false })).toBeInTheDocument();
    expect(within(panel).getByText('Open sessions').nextElementSibling).toHaveTextContent('2');
    expect(within(panel).getByText('3 (1 published, 2 pending)')).toBeInTheDocument();
    expect(within(panel).getByText('Kernel person.')).toBeInTheDocument();
    expect(api.to('/admin/users/5')).toHaveLength(1);
    await userEvent.click(within(panel).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('heading', { level: 3, name: 'Linus Torvalds' })).toBeNull());
    expect(currentLocation().search).toBe('');
  });

  it('suspends an account with a reason, after a confirmation', async () => {
    const { api } = await openUser(5);
    await userEvent.click(screen.getByRole('button', { name: 'Suspend account' }));
    expect(dialog()).toHaveTextContent(/their sessions end at once/i);
    await userEvent.type(screen.getByLabelText(/reason \(optional/i), 'Posting spam');
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(api.last('/admin/users/5/status', 'PATCH').body).toEqual({ status: 'SUSPENDED', reason: 'Posting spam' }));
    expect(await screen.findByText('Suspend account: done.')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Reactivate account' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Suspend account' })).toBeNull();
  });

  it('reactivates a suspended account', async () => {
    const { api } = await openUser(8);
    await userEvent.click(screen.getByRole('button', { name: 'Reactivate account' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(api.last('/admin/users/8/status', 'PATCH').body).toEqual({ status: 'ACTIVE' }));
    expect(await screen.findByRole('button', { name: 'Suspend account' })).toBeInTheDocument();
  });

  it('makes someone a moderator and takes the role away again', async () => {
    const { api } = await openUser(5);
    await userEvent.click(screen.getByRole('button', { name: 'Make moderator' }));
    expect(dialog()).toHaveTextContent(/review and publish submissions/i);
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(api.last('/admin/users/5/role', 'PATCH').body).toEqual({ role: 'MODERATOR' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Remove moderator role' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(api.last('/admin/users/5/role', 'PATCH').body).toEqual({ role: 'USER' }));
    expect(await screen.findByRole('button', { name: 'Make moderator' })).toBeInTheDocument();
  });

  it('does not offer the moderator role to an unverified account', async () => {
    const { api } = await openUser(7);
    expect(screen.getByRole('button', { name: 'Make moderator' })).toBeDisabled();
    expect(screen.getByText(/only active accounts with a verified email address can become moderators/i)).toBeInTheDocument();
    expect(api.to('/admin/users/7/role', 'PATCH')).toHaveLength(0);
  });

  it.each([
    ['another administrator\'s account', 10, /administrator accounts cannot be changed through the API/i, roster()],
    ['your own account', 9, /you cannot change your own account here/i, roster()],
    // the rule against changing yourself must hold even if the server's record says you are no longer an administrator
    ['your own account after losing the administrator role', 9, /you cannot change your own account here/i,
      roster().map((user) => (user.id === 9 ? { ...user, role: 'MODERATOR' } : user))],
  ])('offers no action on %s', async (_what, id, note, users) => {
    await openUser(id, users);
    expect(screen.getByText(note)).toBeInTheDocument();
    for (const name of ['Suspend account', 'Reactivate account', 'Make moderator', 'Remove moderator role']) expect(screen.queryByRole('button', { name })).toBeNull();
  });

  it('shows the server\'s refusal inside the confirmation and changes nothing', async () => {
    signInAs(ADMIN());
    const backend = usersBackend(roster());
    backend.routes['PATCH /admin/users/:id/status'] = () => fail(403, 'You cannot suspend this account.');
    installAccountsApi(backend.routes);
    renderApp('/admin/users?user=5');
    await userEvent.click(await screen.findByRole('button', { name: 'Suspend account' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(await within(dialog()).findByRole('alert')).toHaveTextContent('You cannot suspend this account.');
    expect(screen.queryByText('Suspend account: done.')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('explains an account that no longer exists', async () => {
    signInAs(ADMIN());
    installAccountsApi(usersBackend(roster()).routes);
    renderApp('/admin/users?user=404');
    expect(await screen.findByText('Account not found')).toBeInTheDocument();
  });

  it('lets a moderator nowhere near these pages', async () => {
    signInAs(MODERATOR());
    const api = installAccountsApi(usersBackend(roster()).routes);
    renderApp('/admin/users');
    expect(await screen.findByRole('heading', { name: 'You do not have access to this page' })).toBeInTheDocument();
    expect(api.calls.filter((call) => call.path.startsWith('/admin'))).toHaveLength(0);
  });
});

describe('category management', () => {
  const cats = () => [
    { id: 1, name: 'Buttons', slug: 'buttons', description: 'Clickable things', enabled: true, components: 12, submissions: 3, createdAt: '2026-01-01T00:00:00Z' },
    { id: 2, name: 'Experiments', slug: 'experiments', description: null, enabled: true, components: 0, submissions: 0, createdAt: '2026-02-01T00:00:00Z' },
    { id: 3, name: 'Retired', slug: 'retired', description: '', enabled: false, components: 0, submissions: 1, createdAt: '2026-03-01T00:00:00Z' },
  ];
  function categoriesBackend(list = cats()) {
    let nextId = 10;
    return {
      list,
      routes: {
        'GET /admin/categories': () => json(list),
        'POST /admin/categories': (call) => {
          const created = { id: nextId++, name: call.body.name, slug: call.body.name.toLowerCase(), description: call.body.description, enabled: true, components: 0, submissions: 0, createdAt: '2026-12-27T00:00:00Z' };
          list.push(created);
          return json(created, 201);
        },
        'PUT /admin/categories/:id': (call) => {
          const item = list.find((entry) => String(entry.id) === call.vars.id);
          Object.assign(item, call.body);
          return json(item);
        },
        'DELETE /admin/categories/:id': (call) => {
          list.splice(list.findIndex((entry) => String(entry.id) === call.vars.id), 1);
          return noContent();
        },
      },
    };
  }
  const rowOf = (table, name) => within(table).getByText(name, { selector: '.dtable__title' }).closest('tr');

  it('shows usage, and will not offer to delete a category that is in use', async () => {
    signInAs(ADMIN());
    installAccountsApi(categoriesBackend().routes);
    renderApp('/admin/categories');
    const table = await screen.findByRole('table', { name: 'Categories' });
    expect(within(rowOf(table, 'Buttons')).getByRole('button', { name: 'Delete Buttons' })).toBeDisabled();
    expect(within(rowOf(table, 'Retired')).getByRole('button', { name: 'Delete Retired' })).toBeDisabled(); // a submission still uses it
    expect(within(rowOf(table, 'Experiments')).getByRole('button', { name: 'Delete Experiments' })).toBeEnabled();
    expect(within(rowOf(table, 'Retired')).getByText('Disabled')).toBeInTheDocument();
    expect(within(rowOf(table, 'Retired')).getByRole('button', { name: 'Enable Retired' })).toBeInTheDocument();
  });

  it('creates a category with tidy values and shows it', async () => {
    signInAs(ADMIN());
    const backend = categoriesBackend();
    const api = installAccountsApi(backend.routes);
    renderApp('/admin/categories');
    await screen.findByRole('table', { name: 'Categories' });
    await userEvent.type(screen.getByLabelText('Name'), '  Tooltips ');
    await userEvent.type(screen.getAllByLabelText(/Description/)[0], ' Small hints ');
    await userEvent.click(screen.getByRole('button', { name: 'Create category' }));
    expect(await screen.findByText('Category “Tooltips” created.')).toBeInTheDocument();
    expect(api.last('/admin/categories', 'POST').body).toEqual({ name: 'Tooltips', description: 'Small hints' });
    expect(await within(screen.getByRole('table', { name: 'Categories' })).findByText('Tooltips', { selector: '.dtable__title' })).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveValue('');
  });

  it('refuses a too short name without asking the server, and shows the server\'s refusal for a duplicate', async () => {
    signInAs(ADMIN());
    const backend = categoriesBackend();
    backend.routes['POST /admin/categories'] = () => fail(409, 'A category with this name already exists.');
    const api = installAccountsApi(backend.routes);
    renderApp('/admin/categories');
    await screen.findByRole('table', { name: 'Categories' });
    await userEvent.type(screen.getByLabelText('Name'), 'x');
    await userEvent.click(screen.getByRole('button', { name: 'Create category' }));
    expect(await screen.findByText(/name must be 2 to 40 characters/i, { selector: '.field__error' })).toBeInTheDocument();
    expect(api.to('/admin/categories', 'POST')).toHaveLength(0);

    await userEvent.type(screen.getByLabelText('Name'), 'x');
    await userEvent.click(screen.getByRole('button', { name: 'Create category' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('A category with this name already exists.');
  });

  it('renames a category and keeps it enabled', async () => {
    signInAs(ADMIN());
    const api = installAccountsApi(categoriesBackend().routes);
    renderApp('/admin/categories');
    const table = await screen.findByRole('table', { name: 'Categories' });
    await userEvent.click(within(rowOf(table, 'Experiments')).getByRole('button', { name: 'Edit Experiments' }));
    const field = within(table).getAllByLabelText('Name')[0];
    await userEvent.clear(field);
    await userEvent.type(field, 'Playground');
    await userEvent.click(within(table).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Category saved.')).toBeInTheDocument();
    expect(api.last('/admin/categories/2', 'PUT').body).toEqual({ name: 'Playground', description: '', enabled: true });
  });

  it('disables and re-enables a category', async () => {
    signInAs(ADMIN());
    const api = installAccountsApi(categoriesBackend().routes);
    renderApp('/admin/categories');
    const table = await screen.findByRole('table', { name: 'Categories' });
    await userEvent.click(within(rowOf(table, 'Buttons')).getByRole('button', { name: 'Disable Buttons' }));
    expect(await screen.findByText(/“Buttons” is disabled: it can no longer be chosen for new submissions\./)).toBeInTheDocument();
    expect(api.last('/admin/categories/1', 'PUT').body).toEqual({ name: 'Buttons', description: 'Clickable things', enabled: false });
    expect(await within(rowOf(screen.getByRole('table', { name: 'Categories' }), 'Buttons')).findByRole('button', { name: 'Enable Buttons' })).toBeInTheDocument();
  });

  it('deletes an unused category only after a confirmation', async () => {
    signInAs(ADMIN());
    const api = installAccountsApi(categoriesBackend().routes);
    const confirm = vi.spyOn(window, 'confirm');
    renderApp('/admin/categories');
    const table = await screen.findByRole('table', { name: 'Categories' });
    const button = within(rowOf(table, 'Experiments')).getByRole('button', { name: 'Delete Experiments' });

    confirm.mockReturnValueOnce(false);
    await userEvent.click(button);
    expect(api.to('/admin/categories/2', 'DELETE')).toHaveLength(0);

    confirm.mockReturnValueOnce(true);
    await userEvent.click(button);
    expect(await screen.findByText('Category “Experiments” deleted.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Experiments', { selector: '.dtable__title' })).toBeNull());
    confirm.mockRestore();
  });

  it('reports a category the server says is still in use, on its own row', async () => {
    signInAs(ADMIN());
    const backend = categoriesBackend();
    backend.routes['DELETE /admin/categories/:id'] = () => fail(409, 'This category is used by 1 submission.');
    installAccountsApi(backend.routes);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderApp('/admin/categories');
    const table = await screen.findByRole('table', { name: 'Categories' });
    await userEvent.click(within(rowOf(table, 'Experiments')).getByRole('button', { name: 'Delete Experiments' }));
    expect(await within(rowOf(screen.getByRole('table', { name: 'Categories' }), 'Experiments')).findByRole('alert')).toHaveTextContent('This category is used by 1 submission.');
    confirm.mockRestore();
  });
});

describe('audit log', () => {
  const entries = [
    { id: 3, createdAt: '2026-12-26T09:00:00Z', actorId: 9, actor: 'root', action: 'USER_SUSPENDED', entityType: 'USER', entityId: '5', details: 'reason: spam' },
    { id: 2, createdAt: '2026-12-26T08:00:00Z', actorId: 6, actor: 'grace', action: 'SUBMISSION_APPROVE', entityType: 'SUBMISSION', entityId: 'abc', details: null },
    { id: 1, createdAt: '2026-12-26T07:00:00Z', actorId: 12, actor: null, action: 'LOGIN_FAILED', entityType: 'USER', entityId: null, details: 'unknown account' },
  ];

  it('lists entries newest first with who did what to what', async () => {
    signInAs(ADMIN());
    const api = installAccountsApi({ 'GET /admin/audit-logs': () => json(pageOf(entries, { size: 25 })) });
    renderApp('/admin/audit-logs');
    const table = await screen.findByRole('table', { name: 'Audit log entries' });
    expect(within(table).getByText('@root')).toBeInTheDocument();
    expect(within(table).getByText('user #12')).toBeInTheDocument(); // an actor without a name is still identified
    expect(within(table).getByText('SUBMISSION_APPROVE')).toBeInTheDocument();
    expect(within(table).getByText('reason: spam')).toBeInTheDocument();
    const first = api.to('/admin/audit-logs')[0];
    expect(first.params.get('size')).toBe('25');
    expect(first.params.get('page')).toBe('0');
    expect(first.headers.Authorization).toBe('Bearer access-token-1');
  });

  it('filters by text, exact action (upper-cased) and target type on the server', async () => {
    signInAs(ADMIN());
    const api = installAccountsApi({ 'GET /admin/audit-logs': () => json(pageOf(entries, { size: 25 })) });
    renderApp('/admin/audit-logs');
    await screen.findByRole('table', { name: 'Audit log entries' });
    const last = () => api.to('/admin/audit-logs').at(-1).params;

    await userEvent.type(screen.getByLabelText('Search'), 'spam');
    await waitFor(() => expect(last().get('search')).toBe('spam'));
    await userEvent.type(screen.getByLabelText('Action'), 'user_suspended');
    await waitFor(() => expect(last().get('action')).toBe('USER_SUSPENDED'));
    await userEvent.selectOptions(screen.getByLabelText('Target type'), 'SUBMISSION');
    await waitFor(() => expect(last().get('entityType')).toBe('SUBMISSION'));
    expect(currentLocation().search).toContain('entityType=SUBMISSION');
  });

  it('ignores an unknown target type in the address and says when nothing matches', async () => {
    signInAs(ADMIN());
    const api = installAccountsApi({ 'GET /admin/audit-logs': () => json(pageOf([], { size: 25 })) });
    renderApp('/admin/audit-logs?entityType=EVERYTHING');
    expect(await screen.findByText('No entries match')).toBeInTheDocument();
    expect(api.to('/admin/audit-logs')[0].params.get('entityType')).toBeNull();
  });

  it('pages through the entries', async () => {
    signInAs(ADMIN());
    const api = installAccountsApi({
      'GET /admin/audit-logs': (call) => {
        const page = Number(call.params.get('page')) + 1;
        return json(pageOf([{ ...entries[0], id: 100 + page, details: `entry on page ${page}` }], { page, size: 25, total: 60 }));
      },
    });
    renderApp('/admin/audit-logs');
    await screen.findByText('entry on page 1');
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(await screen.findByText('entry on page 2')).toBeInTheDocument();
    expect(api.to('/admin/audit-logs').at(-1).params.get('page')).toBe('1');
    expect(currentLocation().search).toContain('page=2');
  });
});
