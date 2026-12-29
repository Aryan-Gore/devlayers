import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { catalog } from '../data/components';
import { FAVORITES_KEY, favoritesStore } from '../services/favoritesStore';
import { getSessionState } from '../services/authSession';
import {
  currentLocation, fail, installAccountsApi, json, makeSession, makeUser, noContent, pageOf, renderApp, signInAs,
} from './accountsHarness.jsx';

const typeInto = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const OVERVIEW = { total: 7, published: 2, pending: 2, rejected: 1, changesRequested: 0, favorites: 3, byStatus: { PUBLISHED: 2, PENDING: 2, REJECTED: 1, CHANGES_REQUESTED: 0, APPROVED: 1, UNDER_REVIEW: 1 } };
const row = (over = {}) => ({
  id: 11, name: 'Gradient Button', slug: 'gradient-button', category: 'Buttons', status: 'PENDING',
  submittedAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-02T10:00:00Z', canEdit: true, canResubmit: false, legacy: false, ...over,
});
const apiComponent = (component) => {
  const { source: _source, code: _code, ...rest } = component;
  return { ...rest, code: { html: '', css: '', javascript: '' } };
};

describe('dashboard overview', () => {
  it('shows the account\'s numbers and the latest submissions', async () => {
    signInAs();
    installAccountsApi({
      'GET /dashboard/overview': () => json(OVERVIEW),
      'GET /dashboard/submissions': () => json(pageOf([row(), row({ id: 12, name: 'Glass Card', status: 'PUBLISHED' })])),
    });
    renderApp('/dashboard');
    expect(await screen.findByRole('heading', { level: 1, name: 'Your dashboard' })).toBeInTheDocument();
    expect(screen.getByText('Ada Lovelace · @ada · Member')).toBeInTheDocument();
    const numbers = await screen.findByRole('list', { name: 'Your numbers' });
    expect(within(numbers).getByRole('link', { name: /Submissions\s*7/ })).toHaveAttribute('href', '/dashboard/submissions');
    expect(within(numbers).getByRole('link', { name: /Published\s*2/ })).toHaveAttribute('href', '/dashboard/submissions?status=PUBLISHED');
    expect(within(numbers).getByRole('link', { name: /In review\s*4/ })).toBeInTheDocument(); // pending 2 + under review 1 + approved 1
    expect(within(numbers).getByRole('link', { name: /Saved components\s*3/ })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Gradient Button' })).toHaveAttribute('href', '/dashboard/submissions/11');
    expect(screen.getByText('Glass Card')).toBeInTheDocument();
  });

  it('points at feedback that is waiting for the contributor', async () => {
    signInAs();
    installAccountsApi({
      'GET /dashboard/overview': () => json({ ...OVERVIEW, changesRequested: 2 }),
      'GET /dashboard/submissions': () => json(pageOf([])),
    });
    renderApp('/dashboard');
    const notice = await screen.findByText(/2 submissions need changes from you/i);
    expect(within(notice.closest('p')).getByRole('link', { name: 'Review the feedback' })).toHaveAttribute('href', '/dashboard/submissions?status=CHANGES_REQUESTED');
  });

  it('invites a first submission, and says verification comes first for an unverified account', async () => {
    signInAs(makeUser({ emailVerified: false }));
    installAccountsApi({
      'GET /dashboard/overview': () => json({ total: 0, published: 0, pending: 0, rejected: 0, changesRequested: 0, favorites: 0, byStatus: {} }),
      'GET /dashboard/submissions': () => json(pageOf([])),
    });
    renderApp('/dashboard');
    expect(await screen.findByText('You have not submitted anything yet')).toBeInTheDocument();
    expect(screen.getByText(/verify your email address, then build a component/i)).toBeInTheDocument();
  });

  it('shows a retry when the overview cannot be loaded', async () => {
    signInAs();
    let calls = 0;
    installAccountsApi({
      'GET /dashboard/overview': () => (++calls === 1 ? fail(500, 'Database is down') : json(OVERVIEW)),
      'GET /dashboard/submissions': () => json(pageOf([])),
    });
    renderApp('/dashboard');
    expect(await screen.findByText('We could not load your overview')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByRole('list', { name: 'Your numbers' })).toBeInTheDocument();
  });
});

describe('email verification banner', () => {
  const routes = {
    'GET /dashboard/overview': () => json(OVERVIEW),
    'GET /dashboard/submissions': () => json(pageOf([])),
  };

  it('is not shown to a verified account', async () => {
    signInAs();
    installAccountsApi(routes);
    renderApp('/dashboard');
    await screen.findByRole('list', { name: 'Your numbers' });
    expect(screen.queryByRole('region', { name: 'Email verification' })).toBeNull();
  });

  it('asks an unverified account to verify, and resends the link on request', async () => {
    signInAs(makeUser({ emailVerified: false }));
    const api = installAccountsApi({ ...routes, 'POST /auth/resend-verification': () => json({ message: 'If your address still needs verifying, we have sent a new link.' }) });
    renderApp('/dashboard');
    const banner = await screen.findByRole('region', { name: 'Email verification' });
    expect(banner).toHaveTextContent('ada@example.test');
    await userEvent.click(within(banner).getByRole('button', { name: 'Resend email' }));
    expect(await within(banner).findByText(/we have sent a new link/i)).toBeInTheDocument();
    expect(api.last('/auth/resend-verification').body).toEqual({ email: 'ada@example.test' });
  });

  it('removes itself once the address has been verified elsewhere', async () => {
    signInAs(makeUser({ emailVerified: false }));
    let verified = false;
    installAccountsApi({ ...routes, 'GET /auth/me': () => json(makeUser({ emailVerified: verified })) });
    renderApp('/dashboard');
    const banner = await screen.findByRole('region', { name: 'Email verification' });
    await userEvent.click(within(banner).getByRole('button', { name: 'I have verified it' }));
    expect(await within(banner).findByText(/not verified yet/i)).toBeInTheDocument();
    verified = true;
    await userEvent.click(within(banner).getByRole('button', { name: 'I have verified it' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Email verification' })).toBeNull());
  });
});

describe('my submissions', () => {
  const list = (items, extra) => (call) => json(pageOf(items, { page: Number(call.params.get('page') ?? 0) + 1, size: Number(call.params.get('size') ?? 10), ...extra }));

  it('lists the submissions with only the actions each one allows', async () => {
    signInAs();
    installAccountsApi({
      'GET /dashboard/overview': () => json(OVERVIEW),
      'GET /dashboard/submissions': list([
        row({ id: 11, name: 'Editable One', canEdit: true }),
        row({ id: 12, name: 'Locked Two', status: 'UNDER_REVIEW', canEdit: false }),
        row({ id: 13, name: 'Live Three', status: 'PUBLISHED', canEdit: false, publishedSlug: 'live-three' }),
        row({ id: 14, name: 'Old Four', legacy: true, canEdit: false }),
      ]),
    });
    renderApp('/dashboard/submissions');
    const table = await screen.findByRole('table', { name: 'Your submissions' });
    const rowOf = (name) => within(table).getByRole('link', { name, selector: '.dtable__title' }).closest('tr');

    expect(within(rowOf('Editable One')).getByRole('link', { name: 'Edit' })).toHaveAttribute('href', '/contribute?edit=11');
    expect(within(rowOf('Locked Two')).queryByRole('link', { name: 'Edit' })).toBeNull();
    expect(within(rowOf('Locked Two')).getByText('Under review')).toBeInTheDocument();
    expect(within(rowOf('Live Three')).getByRole('link', { name: 'Open' })).toHaveAttribute('href', '/components/live-three');
    expect(within(rowOf('Old Four')).getByText('Legacy')).toBeInTheDocument();
    expect(within(rowOf('Old Four')).getByRole('link', { name: 'View' })).toHaveAttribute('href', '/dashboard/submissions/14');
  });

  it('filters by status through the address, with the counts on the chips', async () => {
    signInAs();
    const api = installAccountsApi({
      'GET /dashboard/overview': () => json(OVERVIEW),
      'GET /dashboard/submissions': (call) => json(pageOf(call.params.get('status') === 'PENDING' ? [row({ name: 'Only Pending' })] : [row({ name: 'Anything' }), row({ id: 12, name: 'Else', status: 'REJECTED' })])),
    });
    renderApp('/dashboard/submissions');
    await screen.findByText('Anything');
    const group = screen.getByRole('group', { name: 'Filter by status' });
    expect(within(group).getByRole('button', { name: /^All\s*7$/ })).toHaveAttribute('aria-pressed', 'true');
    expect(within(group).getByRole('button', { name: /^Published\s*2$/ })).toBeInTheDocument();

    await userEvent.click(within(group).getByRole('button', { name: /^Pending\s*2$/ }));
    expect(await screen.findByText('Only Pending')).toBeInTheDocument();
    expect(screen.queryByText('Anything')).toBeNull();
    expect(currentLocation().search).toBe('?status=PENDING');
    expect(api.last('/dashboard/submissions').params.get('status')).toBe('PENDING');
    expect(within(group).getByRole('button', { name: /^Pending/ })).toHaveAttribute('aria-pressed', 'true');

    await userEvent.click(within(group).getByRole('button', { name: /^All/ }));
    expect(await screen.findByText('Anything')).toBeInTheDocument();
    expect(currentLocation().search).toBe('');
  });

  it('ignores nonsense in the address and asks for the first page of the default size', async () => {
    signInAs();
    const api = installAccountsApi({
      'GET /dashboard/overview': () => json(OVERVIEW),
      'GET /dashboard/submissions': () => json(pageOf([row()])),
    });
    renderApp('/dashboard/submissions?status=EVIL%27%3B--&page=-4&size=100000');
    await screen.findByRole('table', { name: 'Your submissions' });
    const call = api.last('/dashboard/submissions');
    expect(call.params.get('status')).toBeNull();
    expect(call.params.get('page')).toBe('0');
    expect(call.params.get('size')).toBe('10');
  });

  it('moves between pages (the API counts from 0, the address from 1)', async () => {
    signInAs();
    const api = installAccountsApi({
      'GET /dashboard/overview': () => json(OVERVIEW),
      'GET /dashboard/submissions': (call) => {
        const page = Number(call.params.get('page')) + 1;
        return json(pageOf([row({ id: 100 + page, name: `Submission on page ${page}` })], { page, size: 10, total: 25 }));
      },
    });
    renderApp('/dashboard/submissions');
    await screen.findByText('Submission on page 1');
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(await screen.findByText('Submission on page 2')).toBeInTheDocument();
    expect(currentLocation().search).toBe('?page=2');
    expect(api.last('/dashboard/submissions').params.get('page')).toBe('1');
  });

  it('explains an empty filter and offers the full list again', async () => {
    signInAs();
    installAccountsApi({
      'GET /dashboard/overview': () => json(OVERVIEW),
      'GET /dashboard/submissions': (call) => json(pageOf(call.params.get('status') ? [] : [row({ name: 'Everything' })])),
    });
    renderApp('/dashboard/submissions?status=REJECTED');
    expect(await screen.findByText('No rejected submissions')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Show all submissions' }));
    expect(await screen.findByText('Everything')).toBeInTheDocument();
  });
});

describe('a submission in detail', () => {
  const detail = (over = {}) => ({
    id: 11, name: 'Gradient Button', slug: 'gradient-button', description: 'A button with a gradient.', category: 'Buttons',
    frameworks: ['HTML/CSS'], tags: ['button', 'gradient'], license: 'MIT', author: 'Ada Lovelace', status: 'CHANGES_REQUESTED',
    submittedAt: '2026-12-01T10:00:00Z', reviewedAt: '2026-12-03T10:00:00Z', feedback: 'Please add a visible focus style.',
    canEdit: true, canResubmit: true, code: { html: '<button class="gb">Go</button>', css: '.gb{color:red}', javascript: '' }, ...over,
  });
  const history = [
    { previousStatus: null, newStatus: 'PENDING', changedAt: '2026-12-01T10:00:00Z' },
    { previousStatus: 'PENDING', newStatus: 'UNDER_REVIEW', changedAt: '2026-12-02T10:00:00Z' },
    { previousStatus: 'UNDER_REVIEW', newStatus: 'CHANGES_REQUESTED', feedback: 'Please add a visible focus style.', changedAt: '2026-12-03T10:00:00Z' },
  ];

  it('shows the moderator\'s feedback, the history and what the owner can do next', async () => {
    signInAs();
    const api = installAccountsApi({
      'GET /submissions/:id': () => json(detail()),
      'GET /submissions/:id/history': () => json(history),
    });
    renderApp('/dashboard/submissions/11');
    expect(await screen.findByRole('heading', { name: 'Gradient Button' })).toBeInTheDocument();
    const feedback = screen.getByRole('region', { name: 'What the moderator asked you to change' });
    expect(feedback).toHaveTextContent('Please add a visible focus style.');
    const timeline = screen.getByRole('heading', { name: 'History' }).closest('section');
    expect(within(timeline).getByText('Pending')).toBeInTheDocument();
    expect(within(timeline).getByText('Under review')).toBeInTheDocument();
    expect(within(timeline).getByText('Changes requested')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Edit submission' })).toHaveAttribute('href', '/contribute?edit=11');
    expect(screen.getByRole('button', { name: 'Resubmit for review' })).toBeInTheDocument();
    // the code is available, but folded away
    expect(screen.getByText('HTML').closest('details')).not.toHaveAttribute('open');
    expect(api.last('/submissions/11').headers.Authorization).toBe('Bearer access-token-1');
    expect(document.body.textContent).not.toMatch(/internal|moderator note/i);
  });

  it('hands the submission back for review and then shows the new state', async () => {
    signInAs();
    let current = detail();
    const api = installAccountsApi({
      'GET /submissions/:id': () => json(current),
      'GET /submissions/:id/history': () => json(history),
      'POST /submissions/:id/resubmit': () => {
        current = detail({ status: 'PENDING', feedback: null, canResubmit: false });
        return json({ id: 11, status: 'PENDING' });
      },
    });
    renderApp('/dashboard/submissions/11');
    await userEvent.click(await screen.findByRole('button', { name: 'Resubmit for review' }));
    expect(await screen.findByText('Sent back for review.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Resubmit for review' })).toBeNull());
    expect(api.to('/submissions/11/resubmit', 'POST')).toHaveLength(1);
    expect(screen.getByText('Pending', { selector: '.status' })).toBeInTheDocument();
  });

  it('says why a resubmission was refused', async () => {
    signInAs();
    installAccountsApi({
      'GET /submissions/:id': () => json(detail()),
      'GET /submissions/:id/history': () => json(history),
      'POST /submissions/:id/resubmit': () => fail(409, 'This submission is no longer waiting for changes.'),
    });
    renderApp('/dashboard/submissions/11');
    await userEvent.click(await screen.findByRole('button', { name: 'Resubmit for review' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This submission is no longer waiting for changes.');
  });

  it('explains a rejection and offers no edit or resubmit', async () => {
    signInAs();
    installAccountsApi({
      'GET /submissions/:id': () => json(detail({ status: 'REJECTED', canEdit: false, canResubmit: false, feedback: 'This duplicates an existing component.' })),
      'GET /submissions/:id/history': () => json(history),
    });
    renderApp('/dashboard/submissions/11');
    expect(await screen.findByRole('region', { name: 'Why it was rejected' })).toHaveTextContent('This duplicates an existing component.');
    expect(screen.queryByRole('link', { name: 'Edit submission' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Resubmit for review' })).toBeNull();
  });

  it('links a published submission to its public page', async () => {
    signInAs();
    installAccountsApi({
      'GET /submissions/:id': () => json(detail({ status: 'PUBLISHED', canEdit: false, canResubmit: false, publishedSlug: 'gradient-button', feedback: null })),
      'GET /submissions/:id/history': () => json(history),
    });
    renderApp('/dashboard/submissions/11');
    expect(await screen.findByRole('link', { name: 'View published component' })).toHaveAttribute('href', '/components/gradient-button');
  });

  it('treats somebody else\'s submission exactly like a missing one', async () => {
    signInAs();
    installAccountsApi({
      'GET /submissions/:id': () => fail(404, 'Submission not found'),
      'GET /submissions/:id/history': () => fail(404, 'Submission not found'),
    });
    renderApp('/dashboard/submissions/999');
    expect(await screen.findByText('Submission not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to my submissions' })).toHaveAttribute('href', '/dashboard/submissions');
  });
});

describe('profile', () => {
  const profile = { bio: 'I like buttons.', avatarUrl: '', websiteUrl: 'https://ada.example', githubUrl: '', linkedinUrl: '' };

  it('starts from the saved profile, with Save disabled until something changes', async () => {
    signInAs(makeUser({ profile }));
    installAccountsApi();
    renderApp('/dashboard/profile');
    expect(await screen.findByLabelText('Full name')).toHaveValue('Ada Lovelace');
    expect(screen.getByLabelText(/Bio/)).toHaveValue('I like buttons.');
    expect(screen.getByLabelText(/Website/)).toHaveValue('https://ada.example');
    expect(screen.getByRole('button', { name: 'Save profile' })).toBeDisabled();
    expect(screen.getByText('ada@example.test', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('Verified')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View public profile' })).toHaveAttribute('href', '/users/ada');
  });

  it('saves only the editable fields, then shows the new name everywhere', async () => {
    signInAs(makeUser({ profile }));
    const api = installAccountsApi({
      'PUT /users/me': (call) => json(makeUser({ fullName: call.body.fullName, profile: { bio: call.body.bio, avatarUrl: call.body.avatarUrl, websiteUrl: call.body.websiteUrl, githubUrl: call.body.githubUrl, linkedinUrl: call.body.linkedinUrl } })),
    });
    renderApp('/dashboard/profile');
    await screen.findByLabelText('Full name');
    typeInto('Full name', 'Augusta Ada King');
    typeInto(/GitHub/, 'https://github.com/ada');
    await userEvent.click(screen.getByRole('button', { name: 'Save profile' }));

    expect(await screen.findByText('Your profile was saved.')).toBeInTheDocument();
    expect(Object.keys(api.last('/users/me', 'PUT').body).sort()).toEqual(['avatarUrl', 'bio', 'fullName', 'githubUrl', 'linkedinUrl', 'websiteUrl']);
    expect(api.last('/users/me', 'PUT').body.githubUrl).toBe('https://github.com/ada');
    expect(getSessionState().user.fullName).toBe('Augusta Ada King');
    expect(await screen.findByRole('button', { name: 'Account menu for Augusta Ada King' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save profile' })).toBeDisabled();
  });

  it('rejects an unsafe link before it is sent', async () => {
    signInAs(makeUser({ profile }));
    const api = installAccountsApi();
    renderApp('/dashboard/profile');
    await screen.findByLabelText('Full name');
    typeInto(/Website/, 'javascript:alert(1)');
    typeInto(/GitHub/, 'https://example.com/not-github');
    await userEvent.click(screen.getByRole('button', { name: 'Save profile' }));
    expect(await screen.findByText(/must start with https/i, { selector: '.field__error' })).toBeInTheDocument();
    expect(screen.getByText(/github\.com address/i, { selector: '.field__error' })).toBeInTheDocument();
    expect(api.to('/users/me', 'PUT')).toHaveLength(0);
  });

  it('shows what the server refused on the field it belongs to', async () => {
    signInAs(makeUser({ profile }));
    installAccountsApi({ 'PUT /users/me': () => fail(400, 'Validation failed', { details: ['websiteUrl: must use https'] }) });
    renderApp('/dashboard/profile');
    await screen.findByLabelText('Full name');
    typeInto(/Bio/, 'Changed');
    await userEvent.click(screen.getByRole('button', { name: 'Save profile' }));
    expect(await screen.findByText('Must use https.', { selector: '.field__error' })).toBeInTheDocument();
    expect(getSessionState().user.profile.bio).toBe('I like buttons.');
  });

  it('can discard edits', async () => {
    signInAs(makeUser({ profile }));
    installAccountsApi();
    renderApp('/dashboard/profile');
    await screen.findByLabelText('Full name');
    typeInto('Full name', 'Someone Else');
    await userEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByLabelText('Full name')).toHaveValue('Ada Lovelace');
  });
});

describe('security', () => {
  const fillPasswords = (current, next, confirm = next) => {
    typeInto('Current password', current);
    typeInto('New password', next);
    typeInto('Confirm new password', confirm);
  };

  it('checks the new password before asking the server', async () => {
    signInAs(makeUser({ username: 'lovelace' })); // the rule against using the username only applies from 4 characters
    const api = installAccountsApi();
    renderApp('/dashboard/security');
    await screen.findByRole('heading', { name: 'Change password' });
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }));
    expect(await screen.findByText('Enter your current password.', { selector: '.field__error' })).toBeInTheDocument();

    fillPasswords('Old-password-1', 'Old-password-1');
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }));
    expect(await screen.findByText(/different from the current one/i, { selector: '.field__error' })).toBeInTheDocument();

    fillPasswords('Old-password-1', 'Engine-1842-x', 'Engine-1842-y');
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }));
    expect(await screen.findByText(/do not match/i, { selector: '.field__error' })).toBeInTheDocument();

    fillPasswords('Old-password-1', 'my-LoveLace-9');
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }));
    await waitFor(() => expect(screen.getByLabelText('New password')).toHaveAttribute('aria-invalid', 'true'));
    expect(within(document.getElementById('password-rules')).getByText(/does not contain your username/i).closest('li')).toHaveTextContent('(not met yet)');
    expect(api.to('/auth/change-password')).toHaveLength(0);
  });

  it('changes the password, swaps in the fresh session and empties the form', async () => {
    signInAs(makeUser(), 'old-token');
    const api = installAccountsApi({ 'POST /auth/change-password': () => json(makeSession(makeUser(), 'new-token')) });
    renderApp('/dashboard/security');
    await screen.findByRole('heading', { name: 'Change password' });
    fillPasswords('Old-password-1', 'Engine-1842-x');
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }));

    expect(await screen.findByText('Your password was changed. Your other devices were signed out.')).toBeInTheDocument();
    expect(api.last('/auth/change-password').body).toEqual({ currentPassword: 'Old-password-1', newPassword: 'Engine-1842-x', confirmPassword: 'Engine-1842-x' });
    expect(api.last('/auth/change-password').headers.Authorization).toBe('Bearer old-token');
    expect(getSessionState().accessToken).toBe('new-token');
    expect(screen.getByLabelText('Current password')).toHaveValue('');
    expect(screen.getByLabelText('New password')).toHaveValue('');
    expect(document.body.textContent).not.toContain('Engine-1842-x');
  });

  it('shows a wrong current password on its own field', async () => {
    signInAs();
    installAccountsApi({ 'POST /auth/change-password': () => fail(400, 'Validation failed', { details: ['currentPassword: is incorrect'] }) });
    renderApp('/dashboard/security');
    await screen.findByRole('heading', { name: 'Change password' });
    fillPasswords('Wrong-password-1', 'Engine-1842-x');
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }));
    expect(await screen.findByText('Is incorrect.', { selector: '.field__error' })).toBeInTheDocument();
    expect(screen.getByLabelText('Current password')).toHaveAttribute('aria-invalid', 'true');
    expect(getSessionState().status).toBe('authenticated');
  });

  it('signs out of every device after a confirmation, and not without one', async () => {
    signInAs();
    const api = installAccountsApi({ 'POST /auth/logout-all': () => noContent() });
    const confirm = vi.spyOn(window, 'confirm');
    renderApp('/dashboard/security');
    const button = await screen.findByRole('button', { name: 'Sign out of all devices' });

    confirm.mockReturnValueOnce(false);
    await userEvent.click(button);
    expect(api.to('/auth/logout-all')).toHaveLength(0);
    expect(getSessionState().status).toBe('authenticated');

    confirm.mockReturnValueOnce(true);
    await userEvent.click(button);
    await waitFor(() => expect(currentLocation().pathname).toBe('/login'));
    expect(api.to('/auth/logout-all')).toHaveLength(1);
    expect(getSessionState().status).toBe('anonymous');
    expect(await screen.findByText('You have been signed out everywhere.')).toBeInTheDocument();
    confirm.mockRestore();
  });
});

describe('saved components', () => {
  const [first, second] = catalog;

  it('shows the account\'s saved components and lets one go', async () => {
    signInAs();
    const api = installAccountsApi({
      'GET /dashboard/favorites/ids': () => json({ ids: [first.id, second.id] }),
      'GET /dashboard/favorites': () => json(pageOf([apiComponent(first), apiComponent(second)])),
      'DELETE /dashboard/favorites/:id': () => noContent(),
    });
    renderApp('/dashboard/favorites');
    expect(await screen.findByRole('heading', { name: 'Saved components' })).toBeInTheDocument();
    expect(await screen.findByText(first.name)).toBeInTheDocument();
    expect(screen.getByText(second.name)).toBeInTheDocument();

    await userEvent.click(await screen.findByRole('button', { name: `Remove ${first.name} from favorites` }));
    await waitFor(() => expect(screen.queryByText(first.name)).toBeNull());
    expect(screen.getByText(second.name)).toBeInTheDocument();
    await waitFor(() => expect(api.to(`/dashboard/favorites/${first.id}`, 'DELETE')).toHaveLength(1));
    expect(JSON.parse(window.localStorage.getItem(FAVORITES_KEY) ?? '[]')).toEqual([]); // the account's list never lands in this browser's storage
  });

  it('brings back a component when the server refuses to remove it', async () => {
    signInAs();
    installAccountsApi({
      'GET /dashboard/favorites/ids': () => json({ ids: [first.id] }),
      'GET /dashboard/favorites': () => json(pageOf([apiComponent(first)])),
      'DELETE /dashboard/favorites/:id': () => fail(500, 'boom'),
    });
    renderApp('/dashboard/favorites');
    await userEvent.click(await screen.findByRole('button', { name: `Remove ${first.name} from favorites` }));
    expect(await screen.findByText(/could not be saved/i)).toBeInTheDocument();
    expect(await screen.findByText(first.name)).toBeInTheDocument();
  });

  it('invites the first favorite when there are none', async () => {
    signInAs();
    installAccountsApi({ 'GET /dashboard/favorites': () => json(pageOf([])) });
    renderApp('/dashboard/favorites');
    const empty = (await screen.findByRole('heading', { name: 'No saved components here' })).closest('.state');
    expect(within(empty).getByRole('link', { name: 'Explore components' })).toHaveAttribute('href', '/explore');
  });
});

describe('favorites when signing in', () => {
  it('moves the browser\'s saved components into the account and forgets the local copy', async () => {
    const [a, b] = catalog;
    window.localStorage.setItem(FAVORITES_KEY, JSON.stringify([a.id]));
    favoritesStore.reload();
    signInAs();
    const api = installAccountsApi({
      'GET /dashboard/favorites/ids': () => json({ ids: [b.id] }),
      'POST /dashboard/favorites/:id': () => noContent(),
    });
    renderApp('/explore');
    await waitFor(() => expect(api.to(`/dashboard/favorites/${a.id}`, 'POST')).toHaveLength(1));
    await waitFor(() => expect(JSON.parse(window.localStorage.getItem(FAVORITES_KEY))).toEqual([]));
    expect(api.to(`/dashboard/favorites/${b.id}`, 'POST')).toHaveLength(0); // already in the account
    expect(favoritesStore.getSnapshot().sort()).toEqual([a.id, b.id].sort());
    expect(favoritesStore.isAccountMode()).toBe(true);
  });

  it('goes back to the browser-local list after sign-out', async () => {
    const [a] = catalog;
    signInAs();
    installAccountsApi({
      'GET /dashboard/favorites/ids': () => json({ ids: [a.id] }),
      'POST /auth/logout': () => noContent(),
    });
    renderApp('/explore');
    await waitFor(() => expect(favoritesStore.isAccountMode()).toBe(true));
    await userEvent.click(await screen.findByRole('button', { name: /account menu/i }));
    await userEvent.click(within(document.getElementById('account-menu')).getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(favoritesStore.isAccountMode()).toBe(false));
    expect(favoritesStore.getSnapshot()).toEqual([]); // the account's list does not stay on a shared computer
  });
});
