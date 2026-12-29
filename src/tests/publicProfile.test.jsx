import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { initialsOf } from '../components/common/Avatar';
import { fail, installAccountsApi, json, renderApp, signInAs } from './accountsHarness.jsx';

const profile = (over = {}) => ({
  username: 'ada', fullName: 'Ada Lovelace', bio: 'I write <b>small</b> components.\nAnd I enjoy it.', avatarUrl: 'https://img.example/ada.png',
  websiteUrl: 'https://ada.example', githubUrl: 'https://github.com/ada', linkedinUrl: 'https://www.linkedin.com/in/ada',
  memberSince: '2026-01-15T00:00:00Z', contributions: 2,
  components: [
    { slug: 'glass-card', name: 'Glass Card', category: 'Cards', publishedAt: '2026-11-01T00:00:00Z' },
    { slug: 'neon-button', name: 'Neon Button', category: 'Buttons', publishedAt: '2026-12-01T00:00:00Z' },
  ],
  ...over,
});

describe('public profile', () => {
  it('shows what the contributor shared and what they published', async () => {
    installAccountsApi({ 'GET /users/:username': () => json(profile()) });
    renderApp('/users/ada');
    expect(await screen.findByRole('heading', { level: 1, name: 'Ada Lovelace' })).toBeInTheDocument();
    expect(screen.getByText(/@ada · member since/)).toBeInTheDocument();
    expect(screen.getByText(/2 published components/)).toBeInTheDocument();
    const list = screen.getByRole('heading', { name: 'Published components' }).closest('section');
    expect(within(list).getByRole('link', { name: 'Glass Card' })).toHaveAttribute('href', '/components/glass-card');
    expect(within(list).getByRole('link', { name: 'Neon Button' })).toHaveAttribute('href', '/components/neon-button');
  });

  it('shows the bio as plain text, never as markup', async () => {
    installAccountsApi({ 'GET /users/:username': () => json(profile({ bio: 'Hello <img src=x onerror=alert(1)> <script>alert(2)</script>' })) });
    renderApp('/users/ada');
    const about = (await screen.findByRole('region', { name: 'About' }));
    expect(about).toHaveTextContent('Hello <img src=x onerror=alert(1)> <script>alert(2)</script>');
    expect(about.querySelector('img, script')).toBeNull();
  });

  it('links out only to https addresses, in a way that gives the other site nothing', async () => {
    installAccountsApi({ 'GET /users/:username': () => json(profile()) });
    renderApp('/users/ada');
    const links = within(await screen.findByRole('list', { name: 'Links' }));
    for (const [name, href] of [['Website', 'https://ada.example/'], ['GitHub', 'https://github.com/ada'], ['LinkedIn', 'https://www.linkedin.com/in/ada']]) {
      const link = links.getByRole('link', { name });
      expect(link).toHaveAttribute('href', href);
      expect(link).toHaveAttribute('target', '_blank');
      expect(link.getAttribute('rel')).toEqual(expect.stringContaining('noopener'));
      expect(link.getAttribute('rel')).toEqual(expect.stringContaining('noreferrer'));
      expect(link.getAttribute('rel')).toEqual(expect.stringContaining('nofollow'));
    }
  });

  it.each([
    ['a script address', 'javascript:alert(document.cookie)'],
    ['a plain http address', 'http://ada.example'],
    ['an address with a password in it', 'https://ada:secret@ada.example'],
    ['a data address', 'data:text/html,<script>alert(1)</script>'],
    ['nonsense', 'not a url'],
  ])('does not make a link out of %s, even if the server sent it', async (_what, bad) => {
    installAccountsApi({ 'GET /users/:username': () => json(profile({ websiteUrl: bad, githubUrl: bad, linkedinUrl: bad })) });
    renderApp('/users/ada');
    await screen.findByRole('heading', { level: 1, name: 'Ada Lovelace' });
    expect(screen.queryByRole('list', { name: 'Links' })).toBeNull();
    expect(document.querySelector('a[href^="javascript:"], a[href^="data:"], a[href^="http:"]')).toBeNull();
  });

  it('loads a profile picture without telling the other site where it is shown, and falls back to initials', async () => {
    installAccountsApi({ 'GET /users/:username': () => json(profile()) });
    const first = renderApp('/users/ada');
    await screen.findByRole('heading', { level: 1, name: 'Ada Lovelace' });
    const image = document.querySelector('.area__head .avatar img');
    expect(image).toHaveAttribute('src', 'https://img.example/ada.png');
    expect(image).toHaveAttribute('referrerpolicy', 'no-referrer');
    expect(image).toHaveAttribute('loading', 'lazy');
    first.unmount();

    for (const avatarUrl of ['', 'http://img.example/ada.png', 'javascript:alert(1)']) {
      installAccountsApi({ 'GET /users/:username': () => json(profile({ avatarUrl })) });
      const view = renderApp('/users/ada');
      await screen.findByRole('heading', { level: 1, name: 'Ada Lovelace' });
      expect(document.querySelector('.area__head .avatar img')).toBeNull();
      expect(document.querySelector('.area__head .avatar')).toHaveTextContent('AL');
      view.unmount();
    }
  });

  it('shows only the public fields, even if the server sent more by mistake', async () => {
    installAccountsApi({ 'GET /users/:username': () => json(profile({ email: 'secret@example.test', role: 'ADMIN', status: 'ACTIVE', id: 77, lastLoginAt: '2026-12-20T00:00:00Z' })) });
    renderApp('/users/ada');
    await screen.findByRole('heading', { level: 1, name: 'Ada Lovelace' });
    expect(document.body.textContent).not.toContain('secret@example.test');
    expect(document.body.textContent).not.toMatch(/admin/i);
  });

  it('is requested without any sign-in, and anyone can read it', async () => {
    signInAs();
    const api = installAccountsApi({ 'GET /users/:username': () => json(profile()) });
    renderApp('/users/ada');
    await screen.findByRole('heading', { level: 1, name: 'Ada Lovelace' });
    const call = api.last('/users/ada');
    expect(call.headers.Authorization).toBeUndefined();
    expect(call.credentials).not.toBe('include');
  });

  it('encodes the name in the request, so it cannot reach another path', async () => {
    const api = installAccountsApi({ 'GET /users/:username': () => fail(404, 'Not found') });
    renderApp('/users/..%2Fadmin%2Fusers');
    expect(await screen.findByText('No contributor with that name')).toBeInTheDocument();
    expect(api.calls.some((call) => call.path.startsWith('/admin'))).toBe(false);
  });

  it('says there is no such contributor', async () => {
    installAccountsApi({ 'GET /users/:username': () => fail(404, 'Not found') });
    renderApp('/users/nobody');
    expect(await screen.findByText('No contributor with that name')).toBeInTheDocument();
  });

  it('says profiles are unavailable when the app runs without its API', async () => {
    const api = installAccountsApi({}, { enabled: false });
    renderApp('/users/ada');
    expect(await screen.findByText('Profiles are not available here')).toBeInTheDocument();
    expect(api.calls).toHaveLength(0);
  });

  it('says when nothing has been published yet', async () => {
    installAccountsApi({ 'GET /users/:username': () => json(profile({ components: [], contributions: 0, bio: '', websiteUrl: '', githubUrl: '', linkedinUrl: '' })) });
    renderApp('/users/ada');
    expect(await screen.findByText('Nothing published yet.')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'About' })).toBeNull();
  });
});

describe('initialsOf', () => {
  it.each([['Ada Lovelace', 'AL'], ['ada', 'A'], ['  Grace   Brewster  Hopper ', 'GH'], ['李小龍', '李'], ['', '?'], [null, '?']])('%j -> %s', (name, expected) => {
    expect(initialsOf(name)).toBe(expected);
  });
});
