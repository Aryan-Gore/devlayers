/**
 * One whole story through the real screens against a small in-memory server that enforces the rules the real one does
 * (verified email before submitting, roles on every call, moderators cannot review their own work, audit entries).
 *
 * register -> verify -> log in -> submit -> the dashboard shows it -> a moderator asks for changes -> the contributor
 * resubmits -> the moderator approves and publishes -> an administrator makes the contributor a moderator ->
 * the audit log shows all of it -> anything outside a role is refused.
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { getSessionState } from '../services/authSession';
import { currentLocation, fail, installAccountsApi, json, makeSession, makeUser, noContent, pageOf, renderApp } from './accountsHarness.jsx';

const typeInto = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

function createServer() {
  const state = {
    nextUser: 100,
    nextAudit: 1,
    users: [
      makeUser({ id: 8, username: 'grace', fullName: 'Grace Hopper', email: 'grace@example.test', role: 'MODERATOR', password: 'Moderator-pass-1' }),
      makeUser({ id: 9, username: 'root', fullName: 'Root Admin', email: 'root@example.test', role: 'ADMIN', password: 'Administrator-pass-1' }),
    ],
    verification: {}, // token -> user id
    submission: null,
    audit: [],
  };
  const publicUser = ({ password: _password, ...user }) => user;
  const actorOf = (call) => state.users.find((user) => `tok-${user.username}` === call.headers.Authorization?.replace('Bearer ', ''));
  const log = (actor, action, entityType, entityId, details = null) => {
    state.audit.unshift({ id: state.nextAudit++, createdAt: '2026-12-27T10:00:00Z', actorId: actor?.id ?? null, actor: actor?.username ?? null, action, entityType, entityId: String(entityId), details });
  };
  const needs = (call, ...roles) => {
    const actor = actorOf(call);
    if (!actor) return { error: fail(401, 'Authentication required.') };
    if (roles.length && !roles.includes(actor.role)) return { error: fail(403, 'You do not have permission to do that.') };
    return { actor };
  };
  const row = (s) => ({
    id: s.id, name: s.name, slug: s.slug, category: s.category, status: s.status, submittedAt: s.submittedAt, updatedAt: s.submittedAt,
    canEdit: ['PENDING', 'CHANGES_REQUESTED'].includes(s.status), canResubmit: s.status === 'CHANGES_REQUESTED', legacy: false,
    publishedSlug: s.status === 'PUBLISHED' ? s.slug : null,
  });
  const detailFor = (s) => ({
    ...row(s), description: s.description, frameworks: ['HTML', 'CSS'], tags: ['neon'], license: 'MIT', previewType: 'inline', author: s.author,
    feedback: s.status === 'CHANGES_REQUESTED' ? s.feedback : null, code: s.code, rejectionReason: null,
  });
  const moderationDetail = (s, viewer) => ({
    ...detailFor(s), previewType: 'inline', claimedBy: s.claimedBy, claimedByMe: s.claimedBy === viewer.username, ownSubmission: s.ownerId === viewer.id, legacy: false,
    contributor: { username: 'ada', fullName: 'Ada Lovelace', memberSince: '2026-12-01T00:00:00Z', submissions: 1, published: s.status === 'PUBLISHED' ? 1 : 0 },
    reviewedAt: null, publishedAt: null, publiclyVisible: s.status === 'PUBLISHED', validationProblems: [], warnings: [], updatesSlug: null,
    history: s.history,
  });
  const step = (s, actor, to, feedback = null, isPublic = false) => {
    s.history.push({ previousStatus: s.status, newStatus: to, changedBy: actor.username, changedAt: '2026-12-27T10:00:00Z', feedback, feedbackPublic: isPublic });
    s.status = to;
  };

  const routes = {
    'POST /auth/register': (call) => {
      const id = state.nextUser++;
      const user = makeUser({ id, username: call.body.username, fullName: call.body.fullName, email: call.body.email, emailVerified: false, password: call.body.password });
      state.users.push(user);
      state.verification[`verify-${id}`] = id;
      log(user, 'USER_REGISTERED', 'USER', id);
      return json({ message: `Account created. We sent a link to ${user.email}.` }, 201);
    },
    'POST /auth/verify-email': (call) => {
      const id = state.verification[call.body.token];
      if (!id) return fail(400, 'This verification link is invalid or has expired.');
      delete state.verification[call.body.token];
      const user = state.users.find((entry) => entry.id === id);
      user.emailVerified = true;
      log(user, 'EMAIL_VERIFIED', 'USER', id);
      return json({ message: 'Your email address is verified.' });
    },
    'POST /auth/login': (call) => {
      const user = state.users.find((entry) => entry.username === call.body.identifier || entry.email === call.body.identifier);
      if (!user || user.password !== call.body.password) return fail(401, 'Invalid email/username or password.');
      return json(makeSession(publicUser(user), `tok-${user.username}`));
    },
    'POST /auth/logout': () => noContent(),
    'POST /auth/refresh': () => fail(401, 'No session.'),
    'GET /auth/me': (call) => { const { actor, error } = needs(call); return error ?? json(publicUser(actor)); },

    'GET /dashboard/overview': (call) => {
      const { actor, error } = needs(call);
      if (error) return error;
      const mine = state.submission && state.submission.ownerId === actor.id ? [state.submission] : [];
      const count = (status) => mine.filter((s) => s.status === status).length;
      return json({ total: mine.length, published: count('PUBLISHED'), pending: count('PENDING'), rejected: count('REJECTED'), changesRequested: count('CHANGES_REQUESTED'), favorites: 0, byStatus: Object.fromEntries(mine.map((s) => [s.status, 1])) });
    },
    'GET /dashboard/submissions': (call) => {
      const { actor, error } = needs(call);
      if (error) return error;
      return json(pageOf(state.submission && state.submission.ownerId === actor.id ? [row(state.submission)] : []));
    },
    'POST /submissions': (call) => {
      const { actor, error } = needs(call);
      if (error) return error;
      if (!actor.emailVerified) return fail(403, 'Verify your email address before submitting.');
      state.submission = {
        id: 'sub-1', ownerId: actor.id, status: 'PENDING', name: call.body.name, slug: call.body.slug, category: call.body.category, description: call.body.description,
        author: call.body.author || actor.fullName, code: call.body.code, submittedAt: '2026-12-27T09:00:00Z', claimedBy: null, feedback: null,
        history: [{ previousStatus: null, newStatus: 'PENDING', changedBy: actor.username, changedAt: '2026-12-27T09:00:00Z', feedbackPublic: false }],
      };
      log(actor, 'SUBMISSION_CREATED', 'SUBMISSION', 'sub-1');
      return json({ id: 'sub-1', status: 'PENDING', slug: call.body.slug, submittedAt: state.submission.submittedAt }, 201);
    },
    'GET /submissions/:id': (call) => {
      const { actor, error } = needs(call);
      if (error) return error;
      return state.submission && state.submission.ownerId === actor.id ? json(detailFor(state.submission)) : fail(404, 'Submission not found');
    },
    'GET /submissions/:id/history': (call) => {
      const { actor, error } = needs(call);
      if (error) return error;
      return state.submission && state.submission.ownerId === actor.id
        ? json(state.submission.history.map((h) => ({ ...h, feedback: h.feedbackPublic ? h.feedback : undefined })))
        : fail(404, 'Submission not found');
    },
    'POST /submissions/:id/resubmit': (call) => {
      const { actor, error } = needs(call);
      if (error) return error;
      if (!state.submission || state.submission.ownerId !== actor.id) return fail(404, 'Submission not found');
      if (state.submission.status !== 'CHANGES_REQUESTED') return fail(409, 'This submission is no longer waiting for changes.');
      step(state.submission, actor, 'PENDING');
      log(actor, 'SUBMISSION_RESUBMITTED', 'SUBMISSION', 'sub-1');
      return json({ id: 'sub-1', status: 'PENDING' });
    },

    'GET /moderation/submissions/counts': (call) => {
      const { error } = needs(call, 'MODERATOR', 'ADMIN');
      return error ?? json({ byStatus: state.submission ? { [state.submission.status]: 1 } : {}, total: state.submission ? 1 : 0 });
    },
    'GET /moderation/submissions': (call) => {
      const { actor, error } = needs(call, 'MODERATOR', 'ADMIN');
      if (error) return error;
      const items = state.submission ? [{
        ...row(state.submission), author: state.submission.author, license: 'MIT', frameworks: ['HTML', 'CSS'], tags: ['neon'], updatesSlug: null,
        claimedBy: state.submission.claimedBy, claimedByMe: state.submission.claimedBy === actor.username, submittedBy: 'ada',
      }] : [];
      return json(pageOf(items));
    },
    'GET /moderation/submissions/:id': (call) => {
      const { actor, error } = needs(call, 'MODERATOR', 'ADMIN');
      return error ?? json(moderationDetail(state.submission, actor));
    },
    'POST /moderation/submissions/:id/claim': (call) => {
      const { actor, error } = needs(call, 'MODERATOR', 'ADMIN');
      if (error) return error;
      state.submission.claimedBy = actor.username;
      step(state.submission, actor, 'UNDER_REVIEW');
      log(actor, 'SUBMISSION_CLAIM', 'SUBMISSION', 'sub-1');
      return json(moderationDetail(state.submission, actor));
    },
    'POST /moderation/submissions/:id/request-changes': (call) => {
      const { actor, error } = needs(call, 'MODERATOR', 'ADMIN');
      if (error) return error;
      state.submission.feedback = call.body.reason;
      step(state.submission, actor, 'CHANGES_REQUESTED', call.body.reason, true);
      log(actor, 'SUBMISSION_REQUEST_CHANGES', 'SUBMISSION', 'sub-1');
      return json(moderationDetail(state.submission, actor));
    },
    'POST /moderation/submissions/:id/approve': (call) => {
      const { actor, error } = needs(call, 'MODERATOR', 'ADMIN');
      if (error) return error;
      step(state.submission, actor, 'APPROVED');
      log(actor, 'SUBMISSION_APPROVE', 'SUBMISSION', 'sub-1');
      return json(moderationDetail(state.submission, actor));
    },
    'POST /moderation/submissions/:id/publish': (call) => {
      const { actor, error } = needs(call, 'MODERATOR', 'ADMIN');
      if (error) return error;
      step(state.submission, actor, 'PUBLISHED');
      log(actor, 'SUBMISSION_PUBLISH', 'SUBMISSION', 'sub-1');
      return json(moderationDetail(state.submission, actor));
    },

    'GET /admin/users': (call) => {
      const { error } = needs(call, 'ADMIN');
      if (error) return error;
      const text = (call.params.get('search') ?? '').toLowerCase();
      return json(pageOf(state.users.map(publicUser).filter((user) => !text || user.username.includes(text) || user.email.includes(text))));
    },
    'GET /admin/users/:id': (call) => {
      const { error } = needs(call, 'ADMIN');
      if (error) return error;
      const user = state.users.find((entry) => String(entry.id) === call.vars.id);
      return user ? json({ user: publicUser(user), profile: {}, activeSessions: 1, submissions: user.username === 'ada' && state.submission ? 1 : 0, submissionsByStatus: {}, favorites: 0 }) : fail(404, 'No such user');
    },
    'PATCH /admin/users/:id/role': (call) => {
      const { actor, error } = needs(call, 'ADMIN');
      if (error) return error;
      const user = state.users.find((entry) => String(entry.id) === call.vars.id);
      user.role = call.body.role;
      log(actor, 'USER_ROLE_CHANGED', 'USER', user.id, `role: ${call.body.role}`);
      return json(publicUser(user));
    },
    'GET /admin/audit-logs': (call) => {
      const { error } = needs(call, 'ADMIN');
      return error ?? json(pageOf(state.audit, { size: 25 }));
    },
  };
  return { state, routes };
}

describe('the whole journey', () => {
  it('works from registration to publication to a role change, and refuses what each role may not do', { timeout: 90_000 }, async () => {
    const server = createServer();
    const api = installAccountsApi(server.routes);
    const user = userEvent.setup({ delay: null });
    const header = () => within(document.querySelector('.navbar'));
    const signOut = async () => {
      await user.click(screen.getByRole('button', { name: /account menu/i }));
      await user.click(within(document.getElementById('account-menu')).getByRole('button', { name: 'Sign out' }));
      await waitFor(() => expect(getSessionState().status).toBe('anonymous'));
    };
    const logIn = async (identifier, password) => {
      await user.click(await header().findByRole('link', { name: 'Log in' }));
      await screen.findByRole('heading', { name: 'Log in' });
      typeInto('Email or username', identifier);
      typeInto('Password', password);
      await user.click(screen.getByRole('button', { name: 'Log in' }));
      await waitFor(() => expect(getSessionState().status).toBe('authenticated'));
    };

    // 1. A visitor registers. Nobody is signed in afterwards.
    const first = renderApp('/register');
    await screen.findByRole('heading', { name: 'Create your account' });
    typeInto('Full name', 'Ada Lovelace');
    typeInto('Username', 'ada');
    typeInto('Email', 'ada@example.test');
    typeInto('Password', 'Engine-1842-x');
    typeInto('Confirm password', 'Engine-1842-x');
    await user.click(screen.getByLabelText(/accept the terms of use/i));
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeInTheDocument();
    expect(getSessionState().status).toBe('anonymous');

    // 2. Before verifying, she can log in but cannot submit.
    await logIn('ada', 'Engine-1842-x');
    await user.click(within(screen.getByRole('navigation', { name: 'Primary' })).getByRole('link', { name: 'Contribute' }));
    await screen.findByRole('heading', { name: 'Contribute a component' });
    expect(screen.getByRole('button', { name: 'Submit for review' })).toBeDisabled();
    expect(screen.getByRole('region', { name: 'Email verification' })).toBeInTheDocument();
    await signOut();
    first.unmount();

    // 3. She opens the link from the email.
    const second = renderApp('/verify-email?token=verify-100');
    expect(await screen.findByRole('heading', { name: 'Email verified' })).toBeInTheDocument();
    second.unmount();

    // 4. She logs in and sees an empty dashboard, then submits.
    const third = renderApp('/');
    await logIn('ada@example.test', 'Engine-1842-x');
    expect(await screen.findByRole('heading', { name: 'Your dashboard' })).toBeInTheDocument();
    expect(await screen.findByText('You have not submitted anything yet')).toBeInTheDocument();
    await user.click(within(screen.getByRole('navigation', { name: 'Primary' })).getByRole('link', { name: 'Contribute' }));
    await screen.findByRole('heading', { name: 'Contribute a component' });
    typeInto('Component name', 'Neon Button');
    typeInto('Description', 'A glowing button used by the journey test.');
    await user.selectOptions(screen.getByLabelText('Category'), 'Buttons');
    typeInto('Tags', 'neon, glow');
    typeInto(/^HTML code/, '<button>Glow</button>');
    await user.click(screen.getByRole('tab', { name: /CSS/ }));
    typeInto(/^CSS code/, 'button{color:red}');
    await user.click(screen.getByRole('button', { name: 'Submit for review' }));
    expect(await screen.findByRole('heading', { name: 'Submission received' })).toBeInTheDocument();
    expect(server.state.submission).toMatchObject({ ownerId: 100, status: 'PENDING', author: 'Ada Lovelace' }); // linked to the account; blank display name = full name

    // 5. It shows up on her dashboard.
    await user.click(screen.getByRole('link', { name: 'Follow this submission' }));
    expect(await screen.findByRole('heading', { name: 'Neon Button' })).toBeInTheDocument();
    expect(screen.getByText('Pending', { selector: '.status' })).toBeInTheDocument();

    // 6. She may not enter the moderators' or the administrators' areas (each address is a fresh visit to the site).
    third.unmount();
    const callsBefore = api.calls.length;
    for (const path of ['/moderation', '/admin']) {
      const view = renderApp(path);
      expect(await screen.findByRole('heading', { name: 'You do not have access to this page' })).toBeInTheDocument();
      view.unmount();
    }
    expect(api.calls.slice(callsBefore).filter((call) => /^\/(moderation|admin)/.test(call.path))).toHaveLength(0);
    renderApp('/');
    await signOut();

    // 7. A moderator asks for changes, with a reason the contributor will see.
    await logIn('grace', 'Moderator-pass-1');
    await user.click(await within(screen.getByRole('navigation', { name: 'Primary' })).findByRole('link', { name: 'Moderation' }));
    const queue = await screen.findByRole('table', { name: 'Submissions' });
    expect(within(queue).getByText('@ada')).toBeInTheDocument();
    await user.click(within(queue).getByRole('link', { name: 'Neon Button' }));
    await user.click(await screen.findByRole('button', { name: 'Start review' }));
    await user.click(screen.getByRole('button', { name: /confirm: start review/i }));
    await user.click(await screen.findByRole('button', { name: 'Request changes' }));
    typeInto(/message to the contributor/i, 'Please add a visible focus style.');
    await user.click(screen.getByRole('button', { name: /confirm: request changes/i }));
    await waitFor(() => expect(server.state.submission.status).toBe('CHANGES_REQUESTED'));
    await signOut();

    // 8. The contributor reads the feedback and resubmits. Pages load lazily and the page being left stays on screen until
    // the next one is ready (the overview has a link with the same name as the list), so each step waits for its own page.
    await logIn('ada', 'Engine-1842-x');
    expect(await screen.findByText(/1 submission needs changes from you/i)).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Review the feedback' }));
    const mine = await screen.findByRole('table', { name: 'Your submissions' });
    await user.click(within(mine).getByRole('link', { name: 'Neon Button' }));
    expect(await screen.findByRole('region', { name: 'What the moderator asked you to change' })).toHaveTextContent('Please add a visible focus style.');
    await user.click(screen.getByRole('button', { name: 'Resubmit for review' }));
    await waitFor(() => expect(server.state.submission.status).toBe('PENDING'));
    await signOut();

    // 9. The moderator approves and publishes it.
    await logIn('grace', 'Moderator-pass-1');
    await user.click(await within(screen.getByRole('navigation', { name: 'Primary' })).findByRole('link', { name: 'Moderation' }));
    await user.click(within(await screen.findByRole('table', { name: 'Submissions' })).getByRole('link', { name: 'Neon Button' }));
    await user.click(await screen.findByRole('button', { name: 'Start review' }));
    await user.click(screen.getByRole('button', { name: /confirm: start review/i }));
    await user.click(await screen.findByRole('button', { name: 'Approve' }));
    await user.click(screen.getByRole('button', { name: /confirm: approve/i }));
    await user.click(await screen.findByRole('button', { name: /publish to the public catalog/i }));
    await user.click(screen.getByRole('button', { name: /confirm: publish/i }));
    await waitFor(() => expect(server.state.submission.status).toBe('PUBLISHED'));
    await signOut();

    // 10. An administrator makes the contributor a moderator.
    await logIn('root', 'Administrator-pass-1');
    await user.click(await within(screen.getByRole('navigation', { name: 'Primary' })).findByRole('link', { name: 'Administration' }));
    await user.click(await screen.findByRole('link', { name: 'Users' }));
    await screen.findByLabelText('Search by username or email');
    typeInto('Search by username or email', 'ada');
    await user.click(await screen.findByRole('button', { name: 'Manage ada' }));
    await user.click(await screen.findByRole('button', { name: 'Make moderator' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(server.state.users.find((entry) => entry.username === 'ada').role).toBe('MODERATOR'));

    // 11. The audit log tells the whole story, newest first.
    await user.click(screen.getByRole('link', { name: 'Audit log' }));
    const table = await screen.findByRole('table', { name: 'Audit log entries' });
    const actions = within(table).getAllByRole('row').slice(1).map((entry) => within(entry).getAllByRole('cell')[2].textContent);
    expect(actions).toEqual([
      'USER_ROLE_CHANGED', 'SUBMISSION_PUBLISH', 'SUBMISSION_APPROVE', 'SUBMISSION_CLAIM', 'SUBMISSION_RESUBMITTED',
      'SUBMISSION_REQUEST_CHANGES', 'SUBMISSION_CLAIM', 'SUBMISSION_CREATED', 'EMAIL_VERIFIED', 'USER_REGISTERED',
    ]);
    expect(JSON.stringify(server.state.audit)).not.toMatch(/Engine-1842-x|Moderator-pass-1|Administrator-pass-1|tok-/);
    await signOut();

    // 12. The new moderator's own navigation now shows the moderators' area, but never the administrators'.
    await logIn('ada', 'Engine-1842-x');
    const nav = within(screen.getByRole('navigation', { name: 'Primary' }));
    expect(await nav.findByRole('link', { name: 'Moderation' })).toBeInTheDocument();
    expect(nav.queryByRole('link', { name: 'Administration' })).toBeNull();
    expect(await screen.findByRole('heading', { name: 'Your dashboard' })).toBeInTheDocument();
    expect(currentLocation().pathname).toBe('/dashboard');

    // Nothing the browser stored contains a password or an access token.
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const value = window.localStorage.getItem(window.localStorage.key(index));
      expect(value).not.toMatch(/Engine-1842-x|Moderator-pass-1|Administrator-pass-1|tok-/);
    }
    expect(JSON.stringify(window.sessionStorage)).not.toMatch(/tok-|Engine-1842-x/);
  });
});
