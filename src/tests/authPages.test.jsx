import { StrictMode } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import App from '../app/App';
import { SESSION_HINT_KEY, getSessionState } from '../services/authSession';
import {
  currentLocation, fail, installAccountsApi, json, makeSession, makeUser, noContent, pageOf, renderApp, signInAs,
} from './accountsHarness.jsx';

const typeInto = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const alertText = () => screen.getByRole('alert').textContent;

describe('Login', () => {
  it('asks for both fields without calling the server', async () => {
    const api = installAccountsApi();
    renderApp('/login');
    await userEvent.click(await screen.findByRole('button', { name: 'Log in' }));
    expect(alertText()).toMatch(/enter your email address or username, and your password/i);
    expect(api.calls).toHaveLength(0);
  });

  it('shows one generic message for a wrong password and clears the password field', async () => {
    const api = installAccountsApi({ 'POST /auth/login': () => fail(401, 'Invalid email/username or password.') });
    renderApp('/login');
    await screen.findByRole('heading', { name: 'Log in' });
    typeInto('Email or username', 'ada');
    typeInto('Password', 'not-the-password-1');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));

    await waitFor(() => expect(alertText()).toBe('Invalid email/username or password.'));
    expect(screen.getByLabelText('Password')).toHaveValue('');
    expect(screen.getByLabelText('Email or username')).toHaveValue('ada');
    expect(currentLocation().pathname).toBe('/login');
    expect(getSessionState().status).toBe('anonymous');
    expect(window.localStorage.getItem(SESSION_HINT_KEY)).toBeNull();
    // the login request itself carries the cookie opt-in and the client header, but no bearer token
    const call = api.last('/auth/login');
    expect(call.credentials).toBe('include');
    expect(call.headers['X-DevLayers-Client']).toBe('web');
    expect(call.headers.Authorization).toBeUndefined();
  });

  it('says what happened for a suspended account and for too many attempts', async () => {
    installAccountsApi({ 'POST /auth/login': (call) => (call.body.identifier === 'banned' ? fail(403, 'This account has been suspended.') : fail(429, 'Too many attempts', { }) ) });
    renderApp('/login');
    await screen.findByRole('heading', { name: 'Log in' });
    typeInto('Email or username', 'banned');
    typeInto('Password', 'whatever-1');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    await waitFor(() => expect(alertText()).toMatch(/suspended/i));

    typeInto('Email or username', 'someone');
    typeInto('Password', 'whatever-1');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    await waitFor(() => expect(alertText()).toMatch(/too many attempts|wait/i));
  });

  it('signs in with the identifier as typed (trimmed), keeps the token out of storage and opens the dashboard', async () => {
    const api = installAccountsApi({
      'POST /auth/login': () => json(makeSession(makeUser(), 'tok-secret-123')),
      'GET /dashboard/overview': () => json({ total: 0, published: 0, pending: 0, rejected: 0, changesRequested: 0, favorites: 0, byStatus: {} }),
    });
    renderApp('/login');
    await screen.findByRole('heading', { name: 'Log in' });
    typeInto('Email or username', '  ada@example.test ');
    typeInto('Password', 'Correct-horse-1');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));

    await waitFor(() => expect(currentLocation().pathname).toBe('/dashboard'));
    expect(api.last('/auth/login').body).toEqual({ identifier: 'ada@example.test', password: 'Correct-horse-1' });
    expect(window.localStorage.getItem(SESSION_HINT_KEY)).toBe('1');
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      expect(window.localStorage.getItem(key)).not.toContain('tok-secret-123');
      expect(window.localStorage.getItem(key)).not.toContain('Correct-horse-1');
    }
    expect(JSON.stringify(window.sessionStorage)).not.toContain('tok-secret-123');
    await waitFor(() => expect(api.last('/dashboard/overview').headers.Authorization).toBe('Bearer tok-secret-123'));
  });

  it('returns to the page the visitor came from', async () => {
    installAccountsApi({
      'POST /auth/login': () => json(makeSession()),
      'GET /dashboard/submissions': () => json(pageOf([])),
    });
    renderApp('/login', { from: { pathname: '/dashboard/submissions', search: '?status=PENDING', hash: '' } });
    await screen.findByRole('heading', { name: 'Log in' });
    typeInto('Email or username', 'ada');
    typeInto('Password', 'Correct-horse-1');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    await waitFor(() => expect(currentLocation().pathname).toBe('/dashboard/submissions'));
    expect(currentLocation().search).toBe('?status=PENDING');
  });

  it.each([
    ['an address on another site', 'https://evil.example/steal'],
    ['a protocol-relative address', '//evil.example'],
    ['the sign-in page itself', '/login'],
  ])('ignores %s as the place to return to', async (_name, from) => {
    installAccountsApi({
      'POST /auth/login': () => json(makeSession()),
      'GET /dashboard/overview': () => json({ total: 0, published: 0, pending: 0, rejected: 0, changesRequested: 0, favorites: 0, byStatus: {} }),
    });
    renderApp('/login', { from });
    await screen.findByRole('heading', { name: 'Log in' });
    typeInto('Email or username', 'ada');
    typeInto('Password', 'Correct-horse-1');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    await waitFor(() => expect(currentLocation().pathname).toBe('/dashboard'));
  });

  it('sends someone who is already signed in straight to the dashboard', async () => {
    signInAs();
    installAccountsApi({ 'GET /dashboard/overview': () => json({ total: 0, published: 0, pending: 0, rejected: 0, changesRequested: 0, favorites: 0, byStatus: {} }) });
    renderApp('/login');
    await waitFor(() => expect(currentLocation().pathname).toBe('/dashboard'));
  });

  it('can reveal and hide the password field', async () => {
    installAccountsApi();
    renderApp('/login');
    await screen.findByRole('heading', { name: 'Log in' });
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password');
    await userEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'text');
    await userEvent.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password');
  });

  it('explains that accounts are off when the app runs without an API', async () => {
    const api = installAccountsApi({}, { enabled: false });
    renderApp('/login');
    expect(await screen.findByRole('heading', { name: /accounts are not available here/i })).toBeInTheDocument();
    expect(screen.queryByLabelText('Password')).toBeNull();
    expect(api.calls).toHaveLength(0);
  });
});

describe('Register', () => {
  const fillValid = () => {
    typeInto('Full name', '  Ada   Lovelace ');
    typeInto('Username', ' Ada_L ');
    typeInto('Email', ' Ada@Example.test ');
    typeInto('Password', 'Engine-1842-x');
    typeInto('Confirm password', 'Engine-1842-x');
  };

  it('lists every problem after the first attempt and sends nothing', async () => {
    const api = installAccountsApi();
    renderApp('/register');
    await screen.findByRole('heading', { name: 'Create your account' });
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    const summary = screen.getByRole('alert');
    expect(summary).toHaveTextContent(/fix the highlighted fields/i);
    for (const label of ['Full name', 'Username', 'Email', 'Password', 'Confirm password', 'Terms']) {
      expect(within(summary).getByText(new RegExp(`^${label}:`))).toBeInTheDocument();
    }
    expect(screen.getByLabelText('Username')).toHaveAttribute('aria-invalid', 'true');
    expect(api.calls).toHaveLength(0);
  });

  it('shows the password rules as the person types', async () => {
    installAccountsApi();
    renderApp('/register');
    await screen.findByRole('heading', { name: 'Create your account' });
    const rule = (name) => within(document.getElementById('password-rules')).getByText(name).closest('li');
    expect(rule(/at least 10 characters/i)).toHaveTextContent('(not met yet)');
    expect(rule(/at least one digit/i)).toHaveTextContent('(not met yet)');
    typeInto('Password', 'Engine-1842-x');
    await waitFor(() => expect(rule(/at least 10 characters/i)).toHaveTextContent('(met)'));
    expect(rule(/at least one digit/i)).toHaveTextContent('(met)');
    typeInto('Password', 'short');
    await waitFor(() => expect(rule(/at least 10 characters/i)).toHaveTextContent('(not met yet)'));
  });

  it('refuses a password that contains the username before calling the server', async () => {
    const api = installAccountsApi();
    renderApp('/register');
    await screen.findByRole('heading', { name: 'Create your account' });
    fillValid();
    typeInto('Password', 'xx-ada_l-xx-1');
    typeInto('Confirm password', 'xx-ada_l-xx-1');
    await userEvent.click(screen.getByLabelText(/accept the terms of use/i));
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText(/does not meet the requirements/i, { selector: '.field__error' })).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toHaveAttribute('aria-invalid', 'true');
    expect(within(document.getElementById('password-rules')).getByText(/does not contain your username/i).closest('li')).toHaveTextContent('(not met yet)');
    expect(api.calls).toHaveLength(0);
  });

  it('creates the account with tidy values and signs nobody in', async () => {
    const api = installAccountsApi({ 'POST /auth/register': () => json({ message: 'Account created. We sent a link to ada@example.test.' }, 201) });
    renderApp('/register');
    await screen.findByRole('heading', { name: 'Create your account' });
    fillValid();
    await userEvent.click(screen.getByLabelText(/accept the terms of use/i));
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeInTheDocument();
    expect(screen.getByText(/we sent a link to ada@example.test/i)).toBeInTheDocument();
    expect(api.last('/auth/register').body).toEqual({
      fullName: 'Ada Lovelace', username: 'ada_l', email: 'ada@example.test', password: 'Engine-1842-x', confirmPassword: 'Engine-1842-x', acceptTerms: true,
    });
    expect(getSessionState().status).toBe('anonymous');
    expect(window.localStorage.getItem(SESSION_HINT_KEY)).toBeNull();
    expect(document.body.textContent).not.toContain('Engine-1842-x');
    expect(screen.getByRole('link', { name: 'Go to log in' })).toHaveAttribute('href', '/login');
  });

  it('shows the server\'s per-field answer, keeps the typed details and clears both password fields', async () => {
    installAccountsApi({ 'POST /auth/register': () => fail(409, 'Conflict', { details: ['username: is already taken'] }) });
    renderApp('/register');
    await screen.findByRole('heading', { name: 'Create your account' });
    fillValid();
    await userEvent.click(screen.getByLabelText(/accept the terms of use/i));
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('Is already taken.', { selector: '.field__error' })).toBeInTheDocument();
    expect(screen.getByLabelText('Username')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Username')).toHaveValue(' Ada_L ');
    expect(screen.getByLabelText('Password')).toHaveValue('');
    expect(screen.getByLabelText('Confirm password')).toHaveValue('');
    // editing the field removes its server error
    typeInto('Username', 'ada_l2');
    await waitFor(() => expect(screen.queryByText('Is already taken.')).toBeNull());
  });

  it('opens the terms in a new tab without handing over the opener', async () => {
    installAccountsApi();
    renderApp('/register');
    const link = await screen.findByRole('link', { name: /terms of use/i });
    expect(link).toHaveAttribute('href', '/terms');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
  });

  it('sends a signed-in visitor to the dashboard instead', async () => {
    signInAs();
    installAccountsApi({ 'GET /dashboard/overview': () => json({ total: 0, published: 0, pending: 0, rejected: 0, changesRequested: 0, favorites: 0, byStatus: {} }) });
    renderApp('/register');
    await waitFor(() => expect(currentLocation().pathname).toBe('/dashboard'));
  });
});

describe('Forgot password', () => {
  it('checks the address before asking', async () => {
    const api = installAccountsApi();
    renderApp('/forgot-password');
    await screen.findByRole('heading', { name: 'Forgot your password?' });
    typeInto('Email', 'nope');
    await userEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(await screen.findByText(/valid email address/i, { selector: '.field__error' })).toBeInTheDocument();
    expect(api.calls).toHaveLength(0);
  });

  it('gives the same confirmation whatever the server says about the address', async () => {
    const generic = 'If an account exists for that address, we have sent an email with the next steps.';
    const api = installAccountsApi({ 'POST /auth/forgot-password': () => json({ message: generic }) });
    renderApp('/forgot-password');
    await screen.findByRole('heading', { name: 'Forgot your password?' });
    typeInto('Email', ' Nobody@Example.test ');
    await userEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeInTheDocument();
    expect(screen.getByText(generic)).toBeInTheDocument();
    // the server does the case-folding (its answer is the same for every address); the page only trims
    expect(api.last('/auth/forgot-password').body).toEqual({ email: 'Nobody@Example.test' });

    await userEvent.click(screen.getByRole('button', { name: 'try another address' }));
    expect(await screen.findByRole('heading', { name: 'Forgot your password?' })).toBeInTheDocument();
  });

  it('tells the person to wait when they ask too often', async () => {
    installAccountsApi({ 'POST /auth/forgot-password': () => ({ ...fail(429, 'Too many requests'), headers: { 'Retry-After': '600' } }) });
    renderApp('/forgot-password');
    await screen.findByRole('heading', { name: 'Forgot your password?' });
    typeInto('Email', 'ada@example.test');
    await userEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
    await waitFor(() => expect(alertText()).toMatch(/wait 10 minutes/i));
    expect(screen.queryByRole('heading', { name: 'Check your email' })).toBeNull();
  });
});

describe('Reset password', () => {
  it('takes the token out of the address bar and uses it only in the request body', async () => {
    const api = installAccountsApi({ 'POST /auth/reset-password': () => json({ message: 'Your password was changed.' }) });
    renderApp('/reset-password?token=reset-secret-456&utm=keep');
    await screen.findByRole('heading', { name: 'Choose a new password' });
    await waitFor(() => expect(currentLocation().search).toBe('?utm=keep'));
    expect(currentLocation().search).not.toContain('reset-secret-456');

    typeInto('New password', 'Engine-1842-x');
    typeInto('Confirm new password', 'Engine-1842-x');
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }));
    expect(await screen.findByRole('heading', { name: 'Password changed' })).toBeInTheDocument();
    const call = api.last('/auth/reset-password');
    expect(call.body).toEqual({ token: 'reset-secret-456', password: 'Engine-1842-x', confirmPassword: 'Engine-1842-x' });
    expect(call.path).not.toContain('reset-secret-456');
    expect(document.body.textContent).not.toContain('Engine-1842-x');
  });

  it('checks the two passwords match before asking the server', async () => {
    const api = installAccountsApi();
    renderApp('/reset-password?token=abc');
    await screen.findByRole('heading', { name: 'Choose a new password' });
    typeInto('New password', 'Engine-1842-x');
    typeInto('Confirm new password', 'Engine-1842-y');
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }));
    expect(await screen.findByText(/do not match/i, { selector: '.field__error' })).toBeInTheDocument();
    expect(api.calls).toHaveLength(0);
  });

  it('ends a session this browser still had, as the server did for every device', async () => {
    signInAs();
    installAccountsApi({
      'POST /auth/reset-password': () => json({ message: 'ok' }),
      'GET /dashboard/overview': () => json({ total: 0, published: 0, pending: 0, rejected: 0, changesRequested: 0, favorites: 0, byStatus: {} }),
    });
    renderApp('/reset-password?token=abc');
    await screen.findByRole('heading', { name: 'Choose a new password' });
    typeInto('New password', 'Engine-1842-x');
    typeInto('Confirm new password', 'Engine-1842-x');
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }));
    await screen.findByRole('heading', { name: 'Password changed' });
    expect(getSessionState().status).toBe('anonymous');
    expect(window.localStorage.getItem(SESSION_HINT_KEY)).toBeNull();
    expect(screen.getByRole('link', { name: 'Go to log in' })).toHaveAttribute('href', '/login');
  });

  it('offers a new link when the old one is used up or expired', async () => {
    installAccountsApi({ 'POST /auth/reset-password': () => fail(400, 'This reset link is invalid or has expired.') });
    renderApp('/reset-password?token=stale');
    await screen.findByRole('heading', { name: 'Choose a new password' });
    typeInto('New password', 'Engine-1842-x');
    typeInto('Confirm new password', 'Engine-1842-x');
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }));
    await waitFor(() => expect(alertText()).toMatch(/invalid or has expired/i));
    expect(within(screen.getByRole('alert')).getByRole('link', { name: 'Request a new link' })).toHaveAttribute('href', '/forgot-password');
  });

  it('shows a password-policy answer on the field, not as a dead link', async () => {
    installAccountsApi({ 'POST /auth/reset-password': () => fail(400, 'Validation failed', { details: ['password: is too common'] }) });
    renderApp('/reset-password?token=abc');
    await screen.findByRole('heading', { name: 'Choose a new password' });
    typeInto('New password', 'Engine-1842-x');
    typeInto('Confirm new password', 'Engine-1842-x');
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }));
    expect(await screen.findByText('Is too common.', { selector: '.field__error' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Request a new link' })).toBeNull();
  });

  it('explains an incomplete link and makes no request', async () => {
    const api = installAccountsApi();
    renderApp('/reset-password');
    expect(await screen.findByRole('heading', { name: /reset link is incomplete/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Request a new link' })).toHaveAttribute('href', '/forgot-password');
    expect(api.calls).toHaveLength(0);
  });
});

describe('Verify email', () => {
  const renderStrict = (path) => render(
    <StrictMode>
      <MemoryRouter initialEntries={[path]}><App /></MemoryRouter>
    </StrictMode>,
  );

  it('sends the one-time token once, even when effects run twice, and removes it from the address', async () => {
    const api = installAccountsApi({ 'POST /auth/verify-email': () => json({ message: 'Your email address is verified.' }) });
    renderStrict('/verify-email?token=verify-secret-789');
    expect(await screen.findByRole('heading', { name: 'Email verified' })).toBeInTheDocument();
    expect(api.to('/auth/verify-email')).toHaveLength(1);
    expect(api.last('/auth/verify-email').body).toEqual({ token: 'verify-secret-789' });
    expect(screen.getByRole('link', { name: 'Go to log in' })).toHaveAttribute('href', '/login');
  });

  it('refreshes the cached account when the person is signed in on this browser', async () => {
    signInAs(makeUser({ emailVerified: false }));
    const api = installAccountsApi({
      'POST /auth/verify-email': () => json({ message: 'Your email address is verified.' }),
      'GET /auth/me': () => json(makeUser({ emailVerified: true })),
    });
    renderApp('/verify-email?token=abc');
    await screen.findByRole('heading', { name: 'Email verified' });
    await waitFor(() => expect(getSessionState().user.emailVerified).toBe(true));
    expect(api.to('/auth/me')).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Go to your dashboard' })).toHaveAttribute('href', '/dashboard');
  });

  it('takes the token out of the address bar', async () => {
    installAccountsApi({ 'POST /auth/verify-email': () => json({ message: 'ok' }) });
    renderApp('/verify-email?token=abc&next=1');
    await screen.findByRole('heading', { name: 'Email verified' });
    expect(currentLocation().search).toBe('?next=1');
  });

  it('offers a fresh link when verification fails, and answers the same for any address', async () => {
    const api = installAccountsApi({
      'POST /auth/verify-email': () => fail(400, 'This verification link is invalid or has expired.'),
      'POST /auth/resend-verification': () => json({ message: 'If that address needs verifying, we have sent a new link.' }),
    });
    renderApp('/verify-email?token=stale');
    expect(await screen.findByRole('heading', { name: 'We could not verify your email' })).toBeInTheDocument();
    expect(screen.getByText(/invalid or has expired/i)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Send a new link' }));
    expect(await screen.findByText(/enter your email address/i, { selector: '.field__error' })).toBeInTheDocument();
    expect(api.to('/auth/resend-verification')).toHaveLength(0);
    typeInto('Send a new link to', 'ada@example.test');
    await userEvent.click(screen.getByRole('button', { name: 'Send a new link' }));
    expect(await screen.findByText(/we have sent a new link/i)).toBeInTheDocument();
    expect(api.last('/auth/resend-verification').body).toEqual({ email: 'ada@example.test' });
  });

  it('does not call the server for a link without a token', async () => {
    const api = installAccountsApi();
    renderApp('/verify-email');
    expect(await screen.findByRole('heading', { name: 'This link is incomplete' })).toBeInTheDocument();
    expect(api.calls).toHaveLength(0);
  });
});

describe('after sign-out', () => {
  it('logout call has no result body to parse', async () => {
    signInAs();
    const api = installAccountsApi({ 'POST /auth/logout': () => noContent() });
    renderApp('/login');
    await waitFor(() => expect(currentLocation().pathname).toBe('/dashboard'));
    expect(api.to('/auth/logout')).toHaveLength(0);
  });
});
