import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../services/apiClient';
import { buildSubmissionPayload, describeSubmissionError, submissionToDraft } from '../services/submissionService';
import { DRAFT_KEY, editDraftKey, emptyContribution, validateContribution } from '../pages/Contribute';
import { getSessionState } from '../services/authSession';
import {
  currentLocation, fail, installAccountsApi, json, makeSession, makeUser, renderApp, signInAs,
} from './accountsHarness.jsx';

const ID = '8f14e45f-ceea-4672-9a2e-0f3b7b1c2d3e';
const TOKEN = `dlt_${'A'.repeat(43)}`;
const typeInto = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('submission payload and validation', () => {
  const draft = { ...emptyContribution(), name: ' Neon ', slug: 'neon', description: 'A glowing button used by the tests.', category: 'Buttons', tags: 'Neon, glow', author: ' Ada ', code: { html: '<b>x</b>\r\n', css: 'b{}', javascript: 'leftover', react: '' } };

  it('sends only listed frameworks, normalized, and no status or identity fields', () => {
    const payload = buildSubmissionPayload(draft);
    expect(payload).toMatchObject({ name: 'Neon', author: 'Ada', tags: ['neon', 'glow'], frameworks: ['HTML', 'CSS'] });
    expect(payload.code).toEqual({ html: '<b>x</b>\n', css: 'b{}', javascript: '', react: '' });
    for (const key of ['status', 'updatesSlug', 'owner', 'ownerId', 'userId', 'username', 'email', 'role']) expect(payload).not.toHaveProperty(key);
  });

  it('adds update fields only when a component is being updated', () => {
    const payload = buildSubmissionPayload({ ...draft, updatesSlug: 'neon', versionBump: 'patch', versionDescription: ' Fixed hover ' });
    expect(payload).toMatchObject({ updatesSlug: 'neon', versionBump: 'patch', versionDescription: 'Fixed hover' });
  });

  it('makes the author name optional (the server then shows the account\'s full name) and refuses the reserved one', () => {
    expect(validateContribution({ ...draft, author: '' }, new Map()).errors.author).toBeUndefined();
    expect(validateContribution({ ...draft, author: 'A' }, new Map()).errors.author).toMatch(/2 to 80/);
    expect(validateContribution({ ...draft, author: 'DevLayers' }, new Map()).errors.author).toMatch(/reserved/i);
    expect(validateContribution(draft, new Map()).valid).toBe(false); // JavaScript code present but not selected
  });

  it('turns the server\'s view of a submission back into a form that sends the same thing', () => {
    const view = {
      name: 'Neon', slug: 'neon', description: 'A glowing button used by the tests.', category: 'Buttons', frameworks: ['HTML', 'CSS'], tags: ['neon', 'glow'],
      license: 'MIT', previewType: 'inline', author: 'Ada', code: { html: '<b>x</b>', css: 'b{}', javascript: '', react: '' }, status: 'PENDING', id: 5, canEdit: true,
    };
    const form = submissionToDraft(view);
    expect(form).toMatchObject({ name: 'Neon', slug: 'neon', tags: 'neon, glow', author: 'Ada', frameworks: ['HTML', 'CSS'], updatesSlug: '' });
    expect(buildSubmissionPayload(form)).toMatchObject({ name: 'Neon', slug: 'neon', tags: ['neon', 'glow'], author: 'Ada', code: { html: '<b>x</b>', css: 'b{}', javascript: '', react: '' } });
  });

  it('maps server failures to clear messages', () => {
    expect(describeSubmissionError(new ApiError('x', { status: 429 })).message).toMatch(/too many requests/i);
    expect(describeSubmissionError(new ApiError('x', { status: 410 })).message).toMatch(/expired/i);
    expect(describeSubmissionError(new ApiError('dup', { status: 409 }))).toMatchObject({ field: 'slug', message: 'dup' });
    expect(describeSubmissionError(new ApiError('down', { network: true })).message).toMatch(/still here/i);
    expect(describeSubmissionError(new ApiError('Verify your email address first.', { status: 403 })).message).toBe('Verify your email address first.');
    const expired = new ApiError('x', { status: 401 });
    expired.sessionExpired = true;
    expect(describeSubmissionError(expired).message).toMatch(/session has ended.*work is still here/i);
  });
});

describe('Contribute page', () => {
  async function fillValid({ author = '' } = {}) {
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Component name'), 'Neon Button');
    await user.type(screen.getByLabelText('Description'), 'A glowing button used by the tests.');
    await user.selectOptions(screen.getByLabelText('Category'), 'Buttons');
    if (author) await user.type(screen.getByLabelText(/Author display name/), author);
    await user.type(screen.getByLabelText('Tags'), 'neon, glow');
    fireEvent.change(screen.getByLabelText(/^HTML code/), { target: { value: '<button>Glow</button>' } });
    await user.click(screen.getByRole('tab', { name: /CSS/ }));
    fireEvent.change(screen.getByLabelText(/^CSS code/), { target: { value: 'button{color:red}' } });
    return user;
  }

  it('is a sign-in page for a visitor, and remembers where they were going', async () => {
    installAccountsApi();
    renderApp('/contribute');
    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(currentLocation().state.from.pathname).toBe('/contribute');
  });

  it('shows every problem and keeps the work when the form is submitted empty', async () => {
    signInAs();
    const api = installAccountsApi();
    const user = userEvent.setup();
    renderApp('/contribute');
    await user.click(await screen.findByRole('button', { name: 'Submit for review' }));
    expect(await screen.findByText(/problems to fix/i)).toBeInTheDocument();
    expect(currentLocation().pathname).toBe('/contribute');
    expect(api.to('/submissions', 'POST')).toHaveLength(0);
  });

  it('submits as the signed-in account and shows a receipt without any token', async () => {
    signInAs(makeUser(), 'tok-contrib');
    const api = installAccountsApi({
      'POST /submissions': (call) => json({ id: ID, status: 'PENDING', slug: call.body.slug, submittedAt: '2026-12-01T10:00:00Z' }, 201),
      'GET /submissions/:id': () => json({ id: ID, name: 'Neon Button', status: 'PENDING', canEdit: true, canResubmit: false, code: {}, frameworks: [], tags: [] }),
      'GET /submissions/:id/history': () => json([]),
    });
    renderApp('/contribute');
    await screen.findByRole('heading', { name: 'Contribute a component' });
    expect(screen.getByText(/signed in as/i).closest('p')).toHaveTextContent('Ada Lovelace');
    await fillValid();
    await userEvent.click(screen.getByRole('button', { name: 'Submit for review' }));

    await waitFor(() => expect(currentLocation().pathname).toBe('/submissions/confirmation'));
    expect(await screen.findByRole('heading', { name: 'Submission received' })).toBeInTheDocument();
    const call = api.last('/submissions', 'POST');
    expect(call.headers.Authorization).toBe('Bearer tok-contrib');
    expect(call.body).toMatchObject({ slug: 'neon-button', author: '', category: 'Buttons', frameworks: ['HTML', 'CSS'], tags: ['neon', 'glow'] });
    expect(Object.keys(call.body)).not.toContain('status');
    expect(window.localStorage.getItem(DRAFT_KEY)).toBeNull();
    expect(document.body.textContent).not.toMatch(/dlt_|tracking token/i);
    expect(screen.getByText(ID)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Follow this submission' })).toHaveAttribute('href', `/dashboard/submissions/${ID}`);
    expect(screen.getByRole('link', { name: 'Submit another' })).toHaveAttribute('href', '/contribute');
  });

  it('sends the display name when one is typed', async () => {
    signInAs();
    const api = installAccountsApi({ 'POST /submissions': () => json({ id: ID, status: 'PENDING', slug: 'neon-button', submittedAt: '2026-12-01T10:00:00Z' }, 201) });
    renderApp('/contribute');
    await screen.findByRole('heading', { name: 'Contribute a component' });
    const user = await fillValid({ author: 'Ada L.' });
    await user.click(screen.getByRole('button', { name: 'Submit for review' }));
    await waitFor(() => expect(api.to('/submissions', 'POST')).toHaveLength(1));
    expect(api.last('/submissions', 'POST').body.author).toBe('Ada L.');
  });

  it('keeps the form and explains a rejected slug', async () => {
    signInAs();
    installAccountsApi({ 'POST /submissions': () => fail(409, 'A component with the slug already exists.') });
    renderApp('/contribute');
    await screen.findByRole('heading', { name: 'Contribute a component' });
    const user = await fillValid();
    await user.click(screen.getByRole('button', { name: 'Submit for review' }));
    expect((await screen.findAllByText(/slug already exists/i)).length).toBeGreaterThan(0);
    expect(currentLocation().pathname).toBe('/contribute');
    expect(screen.getByLabelText('Component name')).toHaveValue('Neon Button');
    expect(window.localStorage.getItem(DRAFT_KEY)).not.toBeNull(); // nothing is lost
  });

  it('keeps everything the person typed when their session ends while submitting, and restores it after logging in again', async () => {
    signInAs();
    installAccountsApi({
      'POST /submissions': () => fail(401, 'Token expired'),
      'POST /auth/refresh': () => fail(401, 'Refresh token expired'),
      'POST /auth/login': () => json(makeSession()),
    });
    renderApp('/contribute');
    await screen.findByRole('heading', { name: 'Contribute a component' });
    const user = await fillValid();
    await user.click(screen.getByRole('button', { name: 'Submit for review' }));

    await waitFor(() => expect(currentLocation().pathname).toBe('/login'));
    expect(currentLocation().state.from.pathname).toBe('/contribute');
    expect(await screen.findByText('Your session has ended. Please sign in again.')).toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem(DRAFT_KEY))).toMatchObject({ name: 'Neon Button', slug: 'neon-button' });
    expect(getSessionState().status).toBe('anonymous');

    typeInto('Email or username', 'ada');
    typeInto('Password', 'Correct-horse-1');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    await waitFor(() => expect(currentLocation().pathname).toBe('/contribute'));
    expect(await screen.findByText(/saved draft was restored/i)).toBeInTheDocument();
    expect(screen.getByLabelText('Component name')).toHaveValue('Neon Button');
    expect(screen.getByLabelText(/^HTML code/)).toHaveValue('<button>Glow</button>');
  });

  it('lets an unverified account write and save a draft, but not submit', async () => {
    signInAs(makeUser({ emailVerified: false }));
    const api = installAccountsApi();
    renderApp('/contribute');
    await screen.findByRole('heading', { name: 'Contribute a component' });
    expect(screen.getByRole('region', { name: 'Email verification' })).toBeInTheDocument();
    expect(screen.getByText(/verify your email address to submit/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Submit for review' })).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Component name'), 'Half done');
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(JSON.parse(window.localStorage.getItem(DRAFT_KEY)).name).toBe('Half done');
    expect(api.to('/submissions', 'POST')).toHaveLength(0);
  });

  it('saves a draft locally and restores it', async () => {
    signInAs();
    installAccountsApi();
    const user = userEvent.setup();
    const first = renderApp('/contribute');
    await user.type(await screen.findByLabelText('Component name'), 'Half done');
    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(JSON.parse(window.localStorage.getItem(DRAFT_KEY)).name).toBe('Half done');
    first.unmount();
    renderApp('/contribute');
    expect(await screen.findByLabelText('Component name')).toHaveValue('Half done');
    expect(screen.getByText(/saved draft was restored/i)).toBeInTheDocument();
  });

  it('says accounts are needed when the app runs without its API', async () => {
    renderApp('/contribute');
    expect(await screen.findByRole('heading', { name: /accounts are not available here/i })).toBeInTheDocument();
  });
});

describe('editing a submission', () => {
  const view = (over = {}) => ({
    id: 11, name: 'Gradient Button', slug: 'gradient-button', description: 'A button with a gradient.', category: 'Buttons',
    frameworks: ['HTML', 'CSS'], tags: ['button'], license: 'MIT', previewType: 'inline', author: 'Ada Lovelace', status: 'CHANGES_REQUESTED',
    canEdit: true, canResubmit: true, code: { html: '<button class="gb">Go</button>', css: '.gb{color:red}', javascript: '', react: '' }, ...over,
  });
  const routes = (current = view()) => ({
    'GET /submissions/:id': () => json(current),
    'GET /submissions/:id/history': () => json([]),
    'PUT /submissions/:id': () => json({ id: 11, status: current.status }),
    'POST /submissions/:id/resubmit': () => json({ id: 11, status: 'PENDING' }),
  });

  it('opens the saved submission in the form', async () => {
    signInAs();
    const api = installAccountsApi(routes());
    renderApp('/contribute?edit=11');
    expect(await screen.findByRole('heading', { name: 'Edit your submission' })).toBeInTheDocument();
    expect(screen.getByLabelText('Component name')).toHaveValue('Gradient Button');
    expect(screen.getByLabelText(/^HTML code/)).toHaveValue('<button class="gb">Go</button>');
    expect(screen.getByRole('link', { name: 'Cancel' })).toHaveAttribute('href', '/dashboard/submissions/11');
    expect(api.last('/submissions/11').headers.Authorization).toBe('Bearer access-token-1');
  });

  it('saves the changes and returns to the submission', async () => {
    signInAs();
    const api = installAccountsApi(routes(view({ status: 'PENDING', canResubmit: false })));
    renderApp('/contribute?edit=11');
    await screen.findByRole('heading', { name: 'Edit your submission' });
    expect(screen.queryByRole('button', { name: 'Save and resubmit' })).toBeNull();
    typeInto('Description', 'A button with a nicer gradient.');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(currentLocation().pathname).toBe('/dashboard/submissions/11'));
    expect(api.last('/submissions/11', 'PUT').body.description).toBe('A button with a nicer gradient.');
    expect(api.to('/submissions/11/resubmit', 'POST')).toHaveLength(0);
    expect(window.localStorage.getItem(editDraftKey(11))).toBeNull();
  });

  it('saves and hands the submission back to the moderators, in that order', async () => {
    signInAs();
    const api = installAccountsApi(routes());
    renderApp('/contribute?edit=11');
    await screen.findByRole('heading', { name: 'Edit your submission' });
    typeInto('Description', 'A button with a visible focus ring.');
    await userEvent.click(screen.getByRole('button', { name: 'Save and resubmit' }));
    await waitFor(() => expect(currentLocation().pathname).toBe('/dashboard/submissions/11'));
    const writes = api.calls.filter((call) => call.method !== 'GET' && call.path.startsWith('/submissions/11'));
    expect(writes.map((call) => `${call.method} ${call.path}`)).toEqual(['PUT /submissions/11', 'POST /submissions/11/resubmit']);
  });

  it('says what is left to do when the changes were saved but the hand-back was refused', async () => {
    signInAs();
    const backend = routes();
    backend['POST /submissions/:id/resubmit'] = () => fail(409, 'This submission is no longer waiting for changes.');
    installAccountsApi(backend);
    renderApp('/contribute?edit=11');
    await screen.findByRole('heading', { name: 'Edit your submission' });
    typeInto('Description', 'Edited description text.');
    await userEvent.click(screen.getByRole('button', { name: 'Save and resubmit' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Your changes were saved, but the submission could not be sent back for review: This submission is no longer waiting for changes.');
    expect(currentLocation().pathname).toBe('/contribute');
    expect(window.localStorage.getItem(editDraftKey(11))).toBeNull(); // the server has the work
  });

  it('keeps edits apart from the draft of a new submission', async () => {
    signInAs();
    installAccountsApi({ ...routes(), 'PUT /submissions/:id': () => fail(500, 'boom') });
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...emptyContribution(), name: 'Unrelated new draft' }));
    renderApp('/contribute?edit=11');
    await screen.findByRole('heading', { name: 'Edit your submission' });
    expect(screen.getByLabelText('Component name')).toHaveValue('Gradient Button');
    typeInto('Description', 'Edited description text.');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(window.localStorage.getItem(editDraftKey(11))).not.toBeNull());
    expect(JSON.parse(window.localStorage.getItem(DRAFT_KEY)).name).toBe('Unrelated new draft');
  });

  it('refuses a submission that can no longer be edited', async () => {
    signInAs();
    installAccountsApi(routes(view({ status: 'UNDER_REVIEW', canEdit: false, canResubmit: false })));
    renderApp('/contribute?edit=11');
    expect(await screen.findByText('This submission can no longer be edited')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View the submission' })).toHaveAttribute('href', '/dashboard/submissions/11');
    expect(screen.queryByLabelText('Component name')).toBeNull();
  });

  it('treats a submission of somebody else like one that does not exist', async () => {
    signInAs();
    installAccountsApi({ 'GET /submissions/:id': () => fail(404, 'Submission not found') });
    renderApp('/contribute?edit=999');
    expect(await screen.findByText('Submission not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'My submissions' })).toHaveAttribute('href', '/dashboard/submissions');
  });
});

describe('confirmation page', () => {
  it('has nothing to show after a reload, and points to the dashboard instead', async () => {
    signInAs();
    installAccountsApi();
    renderApp('/submissions/confirmation');
    expect(await screen.findByText('There is no new submission to show here')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'My submissions' })).toHaveAttribute('href', '/dashboard/submissions');
  });
});

describe('finding an older submission', () => {
  const view = { id: ID, name: 'Neon Button', slug: 'neon-button', status: 'REJECTED', submittedAt: '2026-12-01T10:00:00Z', rejectionReason: 'Needs a mobile layout.', trackingExpiresAt: '2027-03-01T00:00:00Z', legacy: true };
  const history = [{ newStatus: 'PENDING', changedAt: '2026-12-01T10:00:00Z' }, { newStatus: 'REJECTED', changedAt: '2026-12-02T10:00:00Z', feedback: 'Needs a mobile layout.' }];
  const lookupRoutes = {
    'GET /submissions/:id/status': () => json(view),
    'GET /submissions/:id/history': () => json(history),
  };

  async function lookup(id = ID, token = TOKEN) {
    const idField = await screen.findByLabelText('Submission id');
    fireEvent.change(idField, { target: { value: id } });
    fireEvent.change(screen.getByLabelText('Tracking token'), { target: { value: token } });
    await userEvent.click(screen.getByRole('button', { name: 'Check status' }));
  }

  it('shows the status, the feedback and the history; the token travels in a header, never in the address', async () => {
    const api = installAccountsApi(lookupRoutes);
    renderApp('/submissions/status');
    await lookup();
    expect((await screen.findAllByText(/Needs a mobile layout\./)).length).toBeGreaterThan(0);
    expect(screen.getByText('Feedback from the moderator:')).toBeInTheDocument();
    const call = api.to(`/submissions/${ID}/status`)[0];
    expect(call.headers['X-Tracking-Token']).toBe(TOKEN);
    expect(call.path).not.toContain('dlt_');
    expect(call.headers.Authorization).toBeUndefined(); // nobody is signed in
    expect(screen.getByRole('heading', { name: 'History' })).toBeInTheDocument();
    expect(currentLocation().search).toBe('');
    expect(JSON.stringify({ ...window.localStorage, ...window.sessionStorage })).not.toContain(TOKEN);
  });

  it('rejects malformed input before any request', async () => {
    const api = installAccountsApi(lookupRoutes);
    renderApp('/submissions/status');
    await lookup('not-an-id', 'nope');
    expect(await screen.findByRole('alert')).toHaveTextContent(/submission id looks like/i);
    expect(api.calls).toHaveLength(0);
  });

  it.each([[404, /no submission matches/i], [410, /expired/i], [429, /too many requests/i]])('explains a %s reply', async (status, message) => {
    installAccountsApi({ 'GET /submissions/:id/status': () => fail(status, 'x') });
    renderApp('/submissions/status');
    await lookup();
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
  });

  it('asks an anonymous visitor to log in before linking an old submission to an account', async () => {
    installAccountsApi(lookupRoutes);
    renderApp('/submissions/status');
    await lookup();
    const notice = (await screen.findByText(/not linked to an account/i)).closest('.community__notice');
    expect(within(notice).getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
    expect(screen.queryByRole('button', { name: 'Link it to my account' })).toBeNull();
  });

  it('links an old submission to the signed-in account, using the token once', async () => {
    signInAs(makeUser(), 'tok-claim');
    const api = installAccountsApi({ ...lookupRoutes, 'POST /submissions/:id/claim-legacy': () => json({ id: ID, status: 'REJECTED' }) });
    renderApp('/submissions/status');
    await lookup();
    await userEvent.click(await screen.findByRole('button', { name: 'Link it to my account' }));
    expect(await screen.findByText(/now linked to your account/i)).toBeInTheDocument();
    const call = api.last(`/submissions/${ID}/claim-legacy`, 'POST');
    expect(call.headers['X-Tracking-Token']).toBe(TOKEN);
    expect(call.headers.Authorization).toBe('Bearer tok-claim');
    expect(screen.getByRole('link', { name: 'Open it on your dashboard' })).toHaveAttribute('href', `/dashboard/submissions/${ID}`);
    expect(screen.getByLabelText('Tracking token')).toHaveValue(''); // no longer needed, no longer kept
  });

  it('shows why a link attempt failed', async () => {
    signInAs();
    installAccountsApi({ ...lookupRoutes, 'POST /submissions/:id/claim-legacy': () => fail(409, 'This submission already belongs to an account.') });
    renderApp('/submissions/status');
    await lookup();
    await userEvent.click(await screen.findByRole('button', { name: 'Link it to my account' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This submission already belongs to an account.');
  });
});

describe('version history page', () => {
  const routes = {
    'GET /components/neon-button/versions': () => json([
      { version: '1.1.0', description: 'Softer glow', createdAt: '2026-12-05T00:00:00Z', current: true },
      { version: '1.0.0', description: 'Initial release', createdAt: '2026-12-01T00:00:00Z', current: false },
    ]),
    'GET /components/neon-button/versions/:version': () => json({ version: '1.0.0', description: 'Initial release', current: false, code: { html: '<button>Old</button>', css: '', javascript: '', react: '' } }),
  };

  it('lists versions, marks the current one and loads old code on demand', async () => {
    const api = installAccountsApi(routes);
    renderApp('/components/neon-button/versions');
    expect(await screen.findByText('v1.1.0')).toBeInTheDocument();
    expect(screen.getByText('current')).toBeInTheDocument();
    expect(api.to('/components/neon-button/versions/1.0.0')).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: 'View code for v1.0.0' }));
    expect(await screen.findByText('Code of v1.0.0')).toBeInTheDocument();
    await waitFor(() => expect(api.to('/components/neon-button/versions/1.0.0')).toHaveLength(1));
  });

  it('says so when there is no API', async () => {
    renderApp('/components/neon-button/versions');
    expect(await screen.findByText('Version history needs the API')).toBeInTheDocument();
  });
});
