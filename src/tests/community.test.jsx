import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../app/App';
import { clearModeratorSession } from '../services/moderatorSession';
import { buildSubmissionPayload, describeSubmissionError } from '../services/submissionService';
import { ApiError } from '../services/apiClient';
import { DRAFT_KEY, emptyContribution, validateContribution } from '../pages/Contribute';

const BASE = 'http://api.test/api/v1';
const ID = '8f14e45f-ceea-4672-9a2e-0f3b7b1c2d3e';
const TOKEN = `dlt_${'A'.repeat(43)}`;

let location;
function Probe() {
  location = useLocation();
  return null;
}
const renderApp = (path) => render(<MemoryRouter initialEntries={[path]}><App /><Probe /></MemoryRouter>);

/** A tiny in-memory backend: submissions, a moderation queue and version history. */
function installBackend({ submitStatus = 201, statusReply = null } = {}) {
  const calls = [];
  const submissions = [];
  const reply = (status, body) => ({ ok: status < 300, status, text: async () => (body === undefined ? '' : JSON.stringify(body)) });
  const detailOf = (s) => ({
    id: ID, name: s?.name ?? 'Neon Button', slug: s?.slug ?? 'neon-button', description: 'A glowing button used by the tests.', category: 'Buttons',
    author: 'Ada', license: 'MIT', previewType: 'inline', frameworks: ['HTML', 'CSS'], tags: ['neon'], status: state.status, submittedAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z', claimedBy: null, publiclyVisible: state.status === 'PUBLISHED', validationProblems: [], warnings: [],
    code: { html: '<button>Glow</button>', css: 'button{color:red}', javascript: '', react: '' },
    history: [{ newStatus: 'PENDING', previousStatus: 'DRAFT', changedBy: 'contributor', changedAt: '2026-12-01T10:00:00Z', feedbackPublic: false }],
  });
  const state = { status: 'PENDING' };

  vi.stubGlobal('fetch', vi.fn(async (input, init) => {
    const url = new URL(input);
    const path = url.pathname.replace('/api/v1', '');
    const method = init?.method ?? 'GET';
    calls.push({ method, path, params: url.searchParams, headers: init?.headers ?? {}, body: init?.body ? JSON.parse(init.body) : undefined });

    if (method === 'POST' && path === '/submissions') {
      if (submitStatus !== 201) return reply(submitStatus, { status: submitStatus, message: 'A component with the slug already exists.' });
      const body = JSON.parse(init.body);
      submissions.push(body);
      return reply(201, { id: ID, status: 'PENDING', slug: body.slug, trackingToken: TOKEN, trackingExpiresAt: '2027-03-01T00:00:00Z', submittedAt: '2026-12-01T10:00:00Z' });
    }
    if (path === `/submissions/${ID}/status`) {
      if (statusReply) return reply(statusReply, { status: statusReply, message: 'x' });
      return reply(200, { id: ID, name: 'Neon Button', slug: 'neon-button', status: 'REJECTED', submittedAt: '2026-12-01T10:00:00Z', rejectionReason: 'Needs a mobile layout.', trackingExpiresAt: '2027-03-01T00:00:00Z' });
    }
    if (path === `/submissions/${ID}/history`) return reply(200, [{ newStatus: 'PENDING', changedAt: '2026-12-01T10:00:00Z' }, { newStatus: 'REJECTED', changedAt: '2026-12-02T10:00:00Z', feedback: 'Needs a mobile layout.' }]);
    if (path.startsWith('/moderation')) {
      if (init.headers['X-Moderator-Token'] !== 'mod-secret') return reply(401, { status: 401, message: 'Invalid or missing moderator token' });
      if (path === '/moderation/submissions') {
        return reply(200, { data: [{ id: ID, name: 'Neon Button', slug: 'neon-button', category: 'Buttons', author: 'Ada', status: state.status, submittedAt: '2026-12-01T10:00:00Z' }], pagination: { page: 0, currentPage: 1, pageSize: 20, totalItems: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false } });
      }
      if (path === '/moderation/submissions/counts') return reply(200, { byStatus: { PENDING: 1 }, total: 1 });
      if (path === `/moderation/submissions/${ID}`) return reply(200, detailOf());
      const action = path.split('/').pop();
      const next = { claim: 'UNDER_REVIEW', approve: 'APPROVED', reject: 'REJECTED', publish: 'PUBLISHED' }[action];
      if (next) {
        state.status = next;
        return reply(200, action === 'publish' ? { submissionId: ID, status: 'PUBLISHED', componentSlug: 'neon-button', version: '1.0.0' } : detailOf());
      }
    }
    if (path === '/components/neon-button/versions') return reply(200, [{ version: '1.1.0', description: 'Softer glow', createdAt: '2026-12-05T00:00:00Z', current: true }, { version: '1.0.0', description: 'Initial release', createdAt: '2026-12-01T00:00:00Z', current: false }]);
    if (path === '/components/neon-button/versions/1.0.0') return reply(200, { version: '1.0.0', description: 'Initial release', current: false, code: { html: '<button>Old</button>', css: '', javascript: '', react: '' } });
    return reply(404, { status: 404, message: 'Not found' });
  }));
  vi.stubEnv('VITE_API_BASE_URL', BASE);
  return { calls, submissions, to: (p) => calls.filter((c) => c.path === p) };
}

beforeEach(() => {
  window.localStorage.clear();
  clearModeratorSession();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('submission payload and validation', () => {
  const draft = { ...emptyContribution(), name: ' Neon ', slug: 'neon', description: 'A glowing button used by the tests.', category: 'Buttons', tags: 'Neon, glow', author: ' Ada ', code: { html: '<b>x</b>\r\n', css: 'b{}', javascript: 'leftover', react: '' } };

  it('sends only listed frameworks, normalized, and no status or identity fields', () => {
    const payload = buildSubmissionPayload(draft);
    expect(payload).toMatchObject({ name: 'Neon', author: 'Ada', tags: ['neon', 'glow'], frameworks: ['HTML', 'CSS'] });
    expect(payload.code).toEqual({ html: '<b>x</b>\n', css: 'b{}', javascript: '', react: '' });
    expect(payload).not.toHaveProperty('status');
    expect(payload).not.toHaveProperty('updatesSlug');
  });

  it('adds update fields only when a component is being updated', () => {
    const payload = buildSubmissionPayload({ ...draft, updatesSlug: 'neon', versionBump: 'patch', versionDescription: ' Fixed hover ' });
    expect(payload).toMatchObject({ updatesSlug: 'neon', versionBump: 'patch', versionDescription: 'Fixed hover' });
  });

  it('requires an author and refuses the reserved one', () => {
    expect(validateContribution({ ...draft, author: '' }, new Map()).errors.author).toMatch(/enter the name/i);
    expect(validateContribution({ ...draft, author: 'DevLayers' }, new Map()).errors.author).toMatch(/reserved/i);
    expect(validateContribution(draft, new Map()).valid).toBe(false); // JavaScript code present but not selected
  });

  it('maps server failures to clear messages', () => {
    expect(describeSubmissionError(new ApiError('x', { status: 429 })).message).toMatch(/too many requests/i);
    expect(describeSubmissionError(new ApiError('x', { status: 410 })).message).toMatch(/expired/i);
    expect(describeSubmissionError(new ApiError('dup', { status: 409 }))).toMatchObject({ field: 'slug', message: 'dup' });
    expect(describeSubmissionError(new ApiError('down', { network: true })).message).toMatch(/still here/i);
  });
});

describe('Contribute page', () => {
  async function fillValid(user) {
    await user.type(screen.getByLabelText('Component name'), 'Neon Button');
    await user.type(screen.getByLabelText('Description'), 'A glowing button used by the tests.');
    await user.selectOptions(screen.getByLabelText('Category'), 'Buttons');
    await user.type(screen.getByLabelText('Author display name'), 'Ada');
    await user.type(screen.getByLabelText('Tags'), 'neon, glow');
    await user.click(screen.getByLabelText(/^HTML code/));
    fireEvent.change(screen.getByLabelText(/^HTML code/), { target: { value: '<button>Glow</button>' } });
    await user.click(screen.getByRole('tab', { name: /CSS/ }));
    fireEvent.change(screen.getByLabelText(/^CSS code/), { target: { value: 'button{color:red}' } });
  }

  it('shows every problem and keeps the work when the form is submitted empty', async () => {
    installBackend();
    const user = userEvent.setup();
    renderApp('/contribute');
    await user.click(await screen.findByRole('button', { name: 'Submit for review' }));
    expect(await screen.findByText(/problems to fix/i)).toBeInTheDocument();
    expect(location.pathname).toBe('/contribute');
  });

  it('submits through the API client, then shows the tracking token once', async () => {
    const api = installBackend();
    const user = userEvent.setup();
    renderApp('/contribute');
    await screen.findByRole('heading', { name: 'Contribute a component' });
    await fillValid(user);
    await user.click(screen.getByRole('button', { name: 'Submit for review' }));

    await waitFor(() => expect(location.pathname).toBe('/submissions/confirmation'));
    expect(await screen.findByTestId('tracking-token')).toHaveTextContent(TOKEN);
    expect(api.submissions[0]).toMatchObject({ slug: 'neon-button', author: 'Ada', category: 'Buttons', frameworks: ['HTML', 'CSS'] });
    expect(window.localStorage.getItem(DRAFT_KEY)).toBeNull();
    expect(JSON.stringify(window.localStorage)).not.toContain(TOKEN); // the token is never persisted
  });

  it('keeps the form and explains a rejected slug', async () => {
    installBackend({ submitStatus: 409 });
    const user = userEvent.setup();
    renderApp('/contribute');
    await screen.findByRole('heading', { name: 'Contribute a component' });
    await fillValid(user);
    await user.click(screen.getByRole('button', { name: 'Submit for review' }));
    expect((await screen.findAllByText(/slug already exists/i)).length).toBeGreaterThan(0);
    expect(location.pathname).toBe('/contribute');
    expect(screen.getByLabelText('Component name')).toHaveValue('Neon Button');
  });

  it('saves a draft locally and restores it', async () => {
    installBackend();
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

  it('cannot submit without the API but still validates', async () => {
    vi.stubEnv('VITE_API_BASE_URL', '');
    renderApp('/contribute');
    expect(await screen.findByRole('button', { name: 'Submit for review' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Validate' })).toBeEnabled();
  });
});

describe('tracking page', () => {
  async function lookup(user, id = ID, token = TOKEN) {
    const idField = await screen.findByLabelText('Submission id');
    await user.clear(idField);
    await user.type(idField, id);
    await user.type(screen.getByLabelText('Tracking token'), token);
    await user.click(screen.getByRole('button', { name: 'Check status' }));
  }

  it('shows the status, the contributor-facing feedback and the history; the token goes in a header', async () => {
    const api = installBackend();
    const user = userEvent.setup();
    renderApp('/submissions/status');
    await lookup(user);
    expect((await screen.findAllByText(/Needs a mobile layout\./)).length).toBeGreaterThan(0);
    expect(screen.getByText('Feedback from the moderator:')).toBeInTheDocument();
    const call = api.to(`/submissions/${ID}/status`)[0];
    expect(call.headers['X-Tracking-Token']).toBe(TOKEN);
    expect(call.path).not.toContain('dlt_');
    expect(screen.getByRole('heading', { name: 'History' })).toBeInTheDocument();
  });

  it('rejects malformed input before any request', async () => {
    const api = installBackend();
    const user = userEvent.setup();
    renderApp('/submissions/status');
    await lookup(user, 'not-an-id', 'nope');
    expect(await screen.findByRole('alert')).toHaveTextContent(/submission id looks like/i);
    expect(api.calls).toHaveLength(0);
  });

  it.each([[404, /no submission matches/i], [410, /expired/i], [429, /too many requests/i]])('explains a %s reply', async (status, message) => {
    installBackend({ statusReply: status });
    const user = userEvent.setup();
    renderApp('/submissions/status');
    await lookup(user);
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
  });
});

describe('moderation dashboard', () => {
  async function signIn(user, path = '/moderation') {
    renderApp(path);
    await user.type(await screen.findByLabelText('Moderator token'), 'mod-secret');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
  }

  it('asks for the moderator token and never calls the API without one', async () => {
    const api = installBackend();
    renderApp('/moderation');
    expect(await screen.findByLabelText('Moderator token')).toBeInTheDocument();
    expect(api.calls).toHaveLength(0);
  });

  it('lists submissions with server-side filters, sort and paging', async () => {
    const api = installBackend();
    const user = userEvent.setup();
    await signIn(user);
    expect(await screen.findByRole('link', { name: 'Neon Button' })).toBeInTheDocument();
    const first = api.to('/moderation/submissions')[0];
    expect(first.headers['X-Moderator-Token']).toBe('mod-secret');
    expect(first.params.get('page')).toBe('0');
    expect(first.params.get('sort')).toBe('submittedAt');
    expect(screen.getByText('not public')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Pending/ }));
    await waitFor(() => expect(api.to('/moderation/submissions').at(-1).params.get('status')).toBe('PENDING'));
    await user.selectOptions(screen.getByLabelText('Category'), 'Buttons');
    await waitFor(() => expect(api.to('/moderation/submissions').at(-1).params.get('category')).toBe('Buttons'));
  });

  it('returns to the sign-in form when the token is rejected', async () => {
    installBackend();
    const user = userEvent.setup();
    renderApp('/moderation');
    await user.type(await screen.findByLabelText('Moderator token'), 'wrong');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/token was rejected/i);
    expect(screen.getByLabelText('Moderator token')).toBeInTheDocument();
  });

  it('walks a submission through claim, approve and publish with confirmations', async () => {
    const api = installBackend();
    const user = userEvent.setup();
    await signIn(user, `/moderation/submissions/${ID}`);
    expect(await screen.findByRole('heading', { name: 'Neon Button' })).toBeInTheDocument();
    expect(screen.getByText(/Not public/)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Live preview' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Start review' }));
    await user.click(await screen.findByRole('button', { name: /confirm start review/i }));
    await waitFor(() => expect(api.to(`/moderation/submissions/${ID}/claim`)).toHaveLength(1));

    await user.click(await screen.findByRole('button', { name: 'Approve' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent(/stays private until you publish/i);
    await user.type(screen.getByLabelText(/internal note/i), 'checked contrast');
    await user.click(screen.getByRole('button', { name: /confirm approve/i }));
    await waitFor(() => expect(api.to(`/moderation/submissions/${ID}/approve`)[0].body).toEqual({ note: 'checked contrast' }));

    await user.click(await screen.findByRole('button', { name: /publish to the public catalog/i }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent(/becomes visible to everyone/i);
    await user.click(screen.getByRole('button', { name: /confirm publish/i }));
    await waitFor(() => expect(api.to(`/moderation/submissions/${ID}/publish`)).toHaveLength(1));
    expect(await screen.findByText(/Public: visible in the catalog/)).toBeInTheDocument();
  });

  it('will not reject without a reason and sends it when given', async () => {
    const api = installBackend();
    const user = userEvent.setup();
    await signIn(user, `/moderation/submissions/${ID}`);
    await user.click(await screen.findByRole('button', { name: 'Start review' }));
    await user.click(await screen.findByRole('button', { name: /confirm start review/i }));
    await user.click(await screen.findByRole('button', { name: 'Reject…' }));
    const confirm = screen.getByRole('button', { name: /confirm reject/i });
    expect(confirm).toBeDisabled();
    await user.type(screen.getByRole('textbox', { name: /reason/i }), 'Not accessible by keyboard.');
    await user.click(confirm);
    await waitFor(() => expect(api.to(`/moderation/submissions/${ID}/reject`)[0].body).toEqual({ reason: 'Not accessible by keyboard.' }));
  });

  it('keeps the moderator token out of storage', async () => {
    installBackend();
    const user = userEvent.setup();
    await signIn(user);
    await screen.findByRole('link', { name: 'Neon Button' });
    expect(JSON.stringify({ ...window.localStorage, ...window.sessionStorage })).not.toContain('mod-secret');
  });
});

describe('version history page', () => {
  it('lists versions, marks the current one and loads old code on demand', async () => {
    const api = installBackend();
    const user = userEvent.setup();
    renderApp('/components/neon-button/versions');
    expect(await screen.findByText('v1.1.0')).toBeInTheDocument();
    expect(screen.getByText('current')).toBeInTheDocument();
    expect(api.to('/components/neon-button/versions/1.0.0')).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'View code for v1.0.0' }));
    expect(await screen.findByText('Code of v1.0.0')).toBeInTheDocument();
    await waitFor(() => expect(api.to('/components/neon-button/versions/1.0.0')).toHaveLength(1));
  });

  it('says so when there is no API', async () => {
    vi.stubEnv('VITE_API_BASE_URL', '');
    renderApp('/components/neon-button/versions');
    expect(await screen.findByText('Version history needs the API')).toBeInTheDocument();
  });
});
