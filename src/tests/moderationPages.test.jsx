import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import {
  ADMIN, MODERATOR, currentLocation, fail, installAccountsApi, json, pageOf, renderApp, signInAs,
} from './accountsHarness.jsx';

const ID = '8f14e45f-ceea-4672-9a2e-0f3b7b1c2d3e';
const NOW = '2026-12-01T10:00:00Z';

const summary = (over = {}) => ({
  id: ID, name: 'Neon Button', slug: 'neon-button', category: 'Buttons', author: 'Ada', status: 'PENDING', license: 'MIT',
  frameworks: ['HTML', 'CSS'], tags: ['neon'], updatesSlug: null, claimedBy: null, claimedByMe: false, submittedBy: 'ada', legacy: false,
  submittedAt: NOW, updatedAt: NOW, reviewedAt: null, ...over,
});

/** A small stateful stand-in for the moderation API: the workflow rules live here, as they do on the server. */
function moderationBackend(initial = {}) {
  const state = {
    status: 'PENDING', claimedBy: null, claimedByMe: false, ownSubmission: false, legacy: false, validationProblems: [], warnings: [],
    contributor: { username: 'ada', fullName: 'Ada Lovelace', memberSince: '2026-01-15T00:00:00Z', submissions: 2, published: 1 },
    history: [{ previousStatus: null, newStatus: 'PENDING', changedBy: 'ada', changedAt: NOW, feedbackPublic: false }],
    ...initial,
  };
  const detail = () => ({
    id: ID, name: 'Neon Button', slug: 'neon-button', description: 'A glowing button used by the tests.', category: 'Buttons', author: 'Ada',
    license: 'MIT', previewType: 'inline', frameworks: ['HTML', 'CSS'], tags: ['neon'], status: state.status, updatesSlug: null,
    claimedBy: state.claimedBy, claimedByMe: state.claimedByMe, ownSubmission: state.ownSubmission, legacy: state.legacy,
    contributor: state.legacy ? null : state.contributor, submittedAt: NOW, updatedAt: NOW, reviewedAt: null, publishedAt: null,
    rejectionReason: null, publiclyVisible: state.status === 'PUBLISHED', publishedSlug: state.status === 'PUBLISHED' ? 'neon-button' : null,
    validationProblems: state.validationProblems, warnings: state.warnings,
    code: { html: '<button>Glow</button>', css: 'button{color:red}', javascript: '', react: '' }, history: state.history,
  });
  const move = (to, extra = () => {}) => () => {
    state.status = to;
    extra();
    return json(detail());
  };
  return {
    state,
    routes: {
      'GET /moderation/submissions/counts': () => json({ byStatus: { PENDING: 1 }, total: 1 }),
      'GET /moderation/submissions': () => json(pageOf([summary({ status: state.status })])),
      'GET /moderation/submissions/:id': () => json(detail()),
      'POST /moderation/submissions/:id/claim': move('UNDER_REVIEW', () => { state.claimedBy = 'grace'; state.claimedByMe = true; }),
      'POST /moderation/submissions/:id/approve': move('APPROVED'),
      'POST /moderation/submissions/:id/request-changes': move('CHANGES_REQUESTED'),
      'POST /moderation/submissions/:id/reject': move('REJECTED'),
      'POST /moderation/submissions/:id/publish': move('PUBLISHED'),
    },
  };
}

describe('moderation queue', () => {
  it('asks with the signed-in account\'s token (no separate moderator secret) and shows who contributed', async () => {
    signInAs(MODERATOR(), 'mod-access-token');
    const api = installAccountsApi({
      'GET /moderation/submissions/counts': () => json({ byStatus: { PENDING: 2, UNDER_REVIEW: 1, APPROVED: 1 }, total: 9 }),
      'GET /moderation/submissions': () => json(pageOf([
        summary(),
        summary({ id: 'b', name: 'Old Card', slug: 'old-card', submittedBy: null, legacy: true, author: 'Somebody', status: 'UNDER_REVIEW', claimedBy: 'grace', claimedByMe: true }),
        summary({ id: 'c', name: 'Live Badge', slug: 'live-badge', status: 'PUBLISHED', claimedBy: 'root', claimedByMe: false }),
      ])),
    });
    renderApp('/moderation');
    const table = await screen.findByRole('table', { name: 'Submissions' });

    const first = api.to('/moderation/submissions')[0];
    expect(first.headers.Authorization).toBe('Bearer mod-access-token');
    expect(first.headers['X-Moderator-Token']).toBeUndefined();
    expect(first.params.get('page')).toBe('0');
    expect(first.params.get('sort')).toBe('submittedAt');
    expect(first.params.get('direction')).toBe('desc');

    const rowOf = (name) => within(table).getByRole('link', { name }).closest('tr');
    expect(within(rowOf('Neon Button')).getByText('@ada')).toBeInTheDocument();
    expect(within(rowOf('Neon Button')).getByText('Display name: Ada')).toBeInTheDocument();
    expect(within(rowOf('Neon Button')).getByText('not public')).toBeInTheDocument();
    expect(within(rowOf('Old Card')).getByText('Legacy: no account')).toBeInTheDocument();
    expect(within(rowOf('Old Card')).getByText('You')).toBeInTheDocument();
    expect(within(rowOf('Live Badge')).queryByText('not public')).toBeNull();
    expect(within(rowOf('Live Badge')).getByText('root')).toBeInTheDocument();
    expect(within(rowOf('Neon Button')).getByRole('link', { name: 'Neon Button' })).toHaveAttribute('href', `/moderation/submissions/${ID}`);

    const group = screen.getByRole('group', { name: 'Filter by status' });
    await waitFor(() => expect(within(group).getByRole('button', { name: /^All\s*9$/ })).toBeInTheDocument());
    expect(within(group).getByRole('button', { name: /^Pending\s*2$/ })).toBeInTheDocument();
    expect(JSON.stringify({ ...window.localStorage, ...window.sessionStorage })).not.toContain('mod-access-token');
  });

  it('filters by status, category and text on the server, and the address keeps the view', async () => {
    signInAs(MODERATOR());
    const api = installAccountsApi(moderationBackend().routes);
    renderApp('/moderation');
    await screen.findByRole('link', { name: 'Neon Button' });
    const last = () => api.to('/moderation/submissions').at(-1).params;

    await userEvent.click(screen.getByRole('button', { name: /^Pending/ }));
    await waitFor(() => expect(last().get('status')).toBe('PENDING'));
    expect(currentLocation().search).toBe('?status=PENDING');

    await userEvent.selectOptions(screen.getByLabelText('Category'), 'Buttons');
    await waitFor(() => expect(last().get('category')).toBe('Buttons'));

    await userEvent.type(screen.getByLabelText('Search'), 'neon');
    await waitFor(() => expect(last().get('search')).toBe('neon'));

    await userEvent.selectOptions(screen.getByLabelText('Sort'), 'name:asc');
    await waitFor(() => expect(last().get('sort')).toBe('name'));
    expect(last().get('direction')).toBe('asc');
  });

  it('"Recently reviewed" asks for every decided status, newest decision first', async () => {
    signInAs(MODERATOR());
    const api = installAccountsApi(moderationBackend().routes);
    renderApp('/moderation');
    await screen.findByRole('link', { name: 'Neon Button' });
    await userEvent.click(screen.getByRole('button', { name: /^Recently reviewed/ }));
    await waitFor(() => expect(api.to('/moderation/submissions').at(-1).params.get('status')).toBe('CHANGES_REQUESTED,APPROVED,REJECTED,PUBLISHED'));
    expect(api.to('/moderation/submissions').at(-1).params.get('sort')).toBe('reviewedAt');
    expect(api.to('/moderation/submissions').at(-1).params.get('direction')).toBe('desc');
  });

  it('shows an administrator the same queue', async () => {
    signInAs(ADMIN());
    installAccountsApi(moderationBackend().routes);
    renderApp('/moderation');
    expect(await screen.findByText(/Signed in as Root Admin \(Administrator\)/)).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Neon Button' })).toBeInTheDocument();
  });

  it('can retry after a failure and says when nothing matches', async () => {
    signInAs(MODERATOR());
    let calls = 0;
    installAccountsApi({
      'GET /moderation/submissions/counts': () => json({ byStatus: {}, total: 0 }),
      'GET /moderation/submissions': () => (++calls === 1 ? fail(500, 'Database is down') : json(pageOf([]))),
    });
    renderApp('/moderation');
    expect(await screen.findByText('Could not load submissions')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('No submissions match')).toBeInTheDocument();
  });
});

describe('reviewing one submission', () => {
  const open = async (user = MODERATOR(), initial = {}) => {
    signInAs(user);
    const backend = moderationBackend(initial);
    const api = installAccountsApi(backend.routes);
    renderApp(`/moderation/submissions/${ID}`);
    await screen.findByRole('heading', { level: 1, name: 'Neon Button' });
    return { api, backend };
  };
  const confirmDialog = () => screen.getByRole('alertdialog');

  it('shows the submission, a sandboxed preview, who sent it and what is private', async () => {
    await open();
    expect(screen.getByText(/Not public/)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Live preview' })).toBeInTheDocument();
    const who = screen.getByRole('heading', { name: 'Contributor' }).closest('section');
    expect(within(who).getByText('Ada Lovelace')).toBeInTheDocument();
    expect(within(who).getByRole('link', { name: '@ada' })).toHaveAttribute('href', '/users/ada');
    expect(within(who).getByText('2 (1 published)')).toBeInTheDocument();
    expect(screen.getByText('(a label, not verified)')).toBeInTheDocument(); // the display name is not an identity
  });

  it('says so when a submission predates accounts', async () => {
    await open(MODERATOR(), { legacy: true });
    expect(screen.getByText(/submitted before accounts existed/i)).toBeInTheDocument();
  });

  it('walks a submission through claim, approve and publish, each after a confirmation', async () => {
    const { api } = await open();
    await userEvent.click(screen.getByRole('button', { name: 'Start review' }));
    expect(confirmDialog()).toHaveTextContent(/other moderators will see that you hold it/i);
    await userEvent.click(screen.getByRole('button', { name: /confirm: start review/i }));
    await waitFor(() => expect(api.to(`/moderation/submissions/${ID}/claim`)).toHaveLength(1));
    expect(await screen.findByText('Start review done.')).toBeInTheDocument();

    await userEvent.click(await screen.findByRole('button', { name: 'Approve' }));
    expect(confirmDialog()).toHaveTextContent(/stays private until someone publishes it/i);
    await userEvent.type(screen.getByLabelText(/internal note/i), 'checked contrast');
    await userEvent.click(screen.getByRole('button', { name: /confirm: approve/i }));
    await waitFor(() => expect(api.last(`/moderation/submissions/${ID}/approve`).body).toEqual({ note: 'checked contrast' }));

    await userEvent.click(await screen.findByRole('button', { name: /publish to the public catalog/i }));
    expect(confirmDialog()).toHaveTextContent(/becomes visible to everyone/i);
    await userEvent.click(screen.getByRole('button', { name: /confirm: publish/i }));
    await waitFor(() => expect(api.to(`/moderation/submissions/${ID}/publish`)).toHaveLength(1));
    expect(await screen.findByText(/Public: visible in the catalog/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open public page' })).toHaveAttribute('href', '/components/neon-button');
    for (const call of api.calls.filter((c) => c.path.startsWith('/moderation'))) expect(call.headers.Authorization).toBe('Bearer access-token-1');
  });

  it('does not offer a decision on a submission nobody has started reviewing', async () => {
    await open();
    expect(screen.getByRole('button', { name: 'Start review' })).toBeInTheDocument();
    for (const name of ['Approve', 'Reject', 'Request changes']) expect(screen.queryByRole('button', { name })).toBeNull();
  });

  it.each([
    ['Request changes', 'request-changes', /confirm: request changes/i],
    ['Reject', 'reject', /confirm: reject/i],
  ])('will not %s without a message to the contributor, and sends it when there is one', async (label, action, confirmName) => {
    const { api } = await open(MODERATOR(), { status: 'UNDER_REVIEW', claimedBy: 'grace', claimedByMe: true });
    await userEvent.click(screen.getByRole('button', { name: label }));
    const confirm = screen.getByRole('button', { name: confirmName });
    expect(confirm).toBeDisabled();
    const box = screen.getByRole('textbox', { name: /message to the contributor/i });
    await userEvent.type(box, 'no');
    expect(confirm).toBeDisabled();
    await userEvent.type(box, 'ne of the states are reachable by keyboard.');
    expect(confirm).toBeEnabled();
    await userEvent.click(confirm);
    await waitFor(() => expect(api.last(`/moderation/submissions/${ID}/${action}`).body).toEqual({ reason: 'none of the states are reachable by keyboard.' }));
  });

  it('can be cancelled without anything being sent', async () => {
    const { api } = await open(MODERATOR(), { status: 'UNDER_REVIEW', claimedBy: 'grace', claimedByMe: true });
    await userEvent.click(screen.getByRole('button', { name: 'Reject' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(api.calls.filter((call) => call.method === 'POST')).toHaveLength(0);
  });

  it('keeps a moderator away from their own submission, but not an administrator', async () => {
    await open(MODERATOR(), { ownSubmission: true });
    expect(screen.getByText('This is your own submission. Another moderator has to review it.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start review' })).toBeNull();
  });

  it('lets an administrator act on any submission', async () => {
    await open(ADMIN(), { ownSubmission: true });
    expect(screen.queryByText(/your own submission/i)).toBeNull();
    expect(screen.getByRole('button', { name: 'Start review' })).toBeInTheDocument();
  });

  it('shows who else is reviewing, and offers no action to another moderator', async () => {
    await open(MODERATOR(), { status: 'UNDER_REVIEW', claimedBy: 'hopper', claimedByMe: false });
    expect(screen.getByText('hopper is reviewing this submission.')).toBeInTheDocument();
    for (const name of ['Approve', 'Reject', 'Request changes']) expect(screen.queryByRole('button', { name })).toBeNull();
  });

  it('shows the server\'s refusal and reloads the current state when someone else got there first', async () => {
    signInAs(MODERATOR());
    const backend = moderationBackend();
    backend.routes['POST /moderation/submissions/:id/claim'] = () => {
      backend.state.status = 'UNDER_REVIEW';
      backend.state.claimedBy = 'hopper';
      backend.state.claimedByMe = false;
      return fail(409, 'Another moderator is already reviewing this submission.');
    };
    const api = installAccountsApi(backend.routes);
    renderApp(`/moderation/submissions/${ID}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Start review' }));
    await userEvent.click(screen.getByRole('button', { name: /confirm: start review/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Another moderator is already reviewing this submission.');
    await waitFor(() => expect(screen.getByText('hopper is reviewing this submission.')).toBeInTheDocument());
    expect(api.to(`/moderation/submissions/${ID}`, 'GET').length).toBeGreaterThanOrEqual(2);
  });

  it('shows problems the server found, and separates internal notes from what the contributor sees', async () => {
    await open(MODERATOR(), {
      validationProblems: ['The CSS is empty.'],
      warnings: ['This looks like an update of an existing component.'],
      history: [
        { previousStatus: null, newStatus: 'PENDING', changedBy: 'ada', changedAt: NOW, feedbackPublic: false },
        { previousStatus: 'PENDING', newStatus: 'UNDER_REVIEW', changedBy: 'grace', changedAt: NOW, feedback: 'Checks out so far.', feedbackPublic: false },
        { previousStatus: 'UNDER_REVIEW', newStatus: 'CHANGES_REQUESTED', changedBy: 'grace', changedAt: NOW, feedback: 'Add a focus ring.', feedbackPublic: true },
      ],
    });
    expect(screen.getByRole('heading', { name: 'Validation problems' }).closest('section')).toHaveTextContent('The CSS is empty.');
    expect(screen.getByText(/looks like an update/i)).toBeInTheDocument();
    expect(screen.getByText('Internal: Checks out so far.')).toBeInTheDocument();
    expect(screen.getByText('Shown to contributor: Add a focus ring.')).toBeInTheDocument();
  });

  it('explains a submission that cannot be found', async () => {
    signInAs(MODERATOR());
    installAccountsApi({ 'GET /moderation/submissions/:id': () => fail(404, 'Not found') });
    renderApp(`/moderation/submissions/${ID}`);
    expect(await screen.findByText('Could not load this submission')).toBeInTheDocument();
    expect(screen.getByText('That submission was not found.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to the queue' })).toHaveAttribute('href', '/moderation');
  });

  it('never reaches the server for someone without the role', async () => {
    signInAs();
    const api = installAccountsApi(moderationBackend().routes);
    renderApp(`/moderation/submissions/${ID}`);
    expect(await screen.findByRole('heading', { name: 'You do not have access to this page' })).toBeInTheDocument();
    expect(api.calls.filter((call) => call.path.startsWith('/moderation'))).toHaveLength(0); // (signing in itself loads the saved components)
  });
});
