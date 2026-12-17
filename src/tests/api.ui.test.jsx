import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from '../app/App';
import { catalog } from '../data/components';
import { emptyDraft } from '../utils/componentValidator';
import { saveLocalComponent } from '../services/localComponentService';
import { installFakeApi, removeFakeApi } from './fakeApi';

let location;
function Probe() {
  location = useLocation();
  return null;
}
const renderApp = (path) => render(<MemoryRouter initialEntries={[path]}><App /><Probe /></MemoryRouter>);
const resultsCount = async () => (await screen.findByRole('heading', { level: 2, name: /\d+ components?/ })).textContent;

let api;
beforeEach(() => {
  api = installFakeApi();
});
afterEach(() => removeFakeApi());

describe('Explore on the API', () => {
  it('loads the first page from the backend with server-side pagination', async () => {
    renderApp('/explore');
    expect(await resultsCount()).toBe(`${catalog.length} components`);
    const first = api.to('/components')[0].params;
    expect(first.get('page')).toBe('0');
    expect(first.get('size')).toBe('12');
    expect(first.get('sort')).toBe('popularity');
    expect(screen.getAllByRole('article')).toHaveLength(12);
    // Only 12 of 31 entries were ever sent to the browser for this view.
    expect(screen.queryByText(catalog.at(-1).name)).toBeNull();
  });

  it('sends the search to the backend and shows only what it returned', async () => {
    const user = userEvent.setup();
    renderApp('/explore');
    await resultsCount();
    await user.type(screen.getByRole('searchbox', { name: /search components/i }), 'toggle');
    await waitFor(() => expect(api.last('/components').params.get('search')).toBe('toggle'));
    await waitFor(async () => expect(await resultsCount()).not.toBe(`${catalog.length} components`));
    expect(await screen.findByRole('heading', { level: 3, name: 'Toggle Switch' })).toBeInTheDocument();
  });

  it('sends category and framework filters to the backend', async () => {
    const user = userEvent.setup();
    renderApp('/explore');
    await resultsCount();
    await user.click(await screen.findByRole('radio', { name: /^Buttons/ }));
    await waitFor(() => expect(api.last('/components').params.get('category')).toBe('Buttons'));
    await user.click(screen.getByRole('checkbox', { name: /^React/ }));
    await waitFor(() => expect(api.last('/components').params.getAll('framework')).toEqual(['React']));
    const expected = catalog.filter((c) => c.category === 'Buttons' && c.frameworks.includes('React')).length;
    await waitFor(async () => expect(await resultsCount()).toBe(`${expected} ${expected === 1 ? 'component' : 'components'}`));
  });

  it('asks the backend for the next page when paging', async () => {
    const user = userEvent.setup();
    renderApp('/explore');
    await resultsCount();
    await user.click(screen.getAllByRole('button', { name: 'Next page' })[0]);
    await waitFor(() => expect(api.last('/components').params.get('page')).toBe('1'));
    await waitFor(() => expect(location.search).toContain('page=2'));
    expect(screen.getAllByRole('article')).toHaveLength(12);
  });

  it('corrects an out-of-range page from the URL', async () => {
    renderApp('/explore?page=99');
    await resultsCount();
    await waitFor(() => expect(new URLSearchParams(location.search).get('page')).toBe('3'));
  });

  it('sorts on the server', async () => {
    const user = userEvent.setup();
    renderApp('/explore');
    await resultsCount();
    await user.selectOptions(screen.getByLabelText('Sort by'), 'za');
    await waitFor(() => {
      const { params } = api.last('/components');
      expect(params.get('sort')).toBe('name');
      expect(params.get('direction')).toBe('desc');
    });
  });

  it('shows an error state with retry when the server fails', async () => {
    removeFakeApi();
    api = installFakeApi({ failList: 500 });
    renderApp('/explore');
    expect(await screen.findByText('We couldn’t load components')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('keeps browser-local Studio drafts out of the public catalog', async () => {
    const saved = await saveLocalComponent({ ...emptyDraft(), name: 'My Draft', slug: 'my-draft', description: 'A draft that only lives in this browser.', category: 'Cards', tags: 'x', code: { html: '<p>x</p>', css: 'p{}', javascript: '', react: '' } });
    expect(saved.ok).toBe(true);
    renderApp('/explore');
    expect(await resultsCount()).toBe(`${catalog.length} components`);
    expect(screen.queryByText('My Draft')).toBeNull();
  });
});

describe('Details on the API', () => {
  it('loads a component by slug with its code', async () => {
    const target = catalog.find((c) => c.slug === 'primary-button');
    renderApp(`/components/${target.slug}`);
    expect(await screen.findByRole('heading', { level: 1, name: target.name })).toBeInTheDocument();
    expect(api.to(`/components/${target.slug}`)).toHaveLength(1);
    expect(screen.getByRole('region', { name: 'Live preview' })).toBeInTheDocument();
    expect(await screen.findByRole('tab', { name: /^HTML/ })).toBeInTheDocument();
  });

  it('shows API React source as text without running it (still previews the bundled component)', async () => {
    const target = catalog.find((c) => c.slug === 'primary-button');
    renderApp(`/components/${target.slug}?framework=React`);
    expect(await screen.findByRole('heading', { level: 1, name: target.name })).toBeInTheDocument();
    expect(await screen.findByText(/isolated shadow root/)).toBeInTheDocument();
  });

  it('API-only React code is never executed', async () => {
    api.database.push({ ...catalog[0], id: 'cmp-900', slug: 'api-only-demo', name: 'API Only Demo', source: 'remote', frameworks: ['HTML', 'CSS', 'React'], code: { ...catalog[0].code, react: 'export default function X(){ window.__pwned = true; return null; }' } });
    renderApp('/components/api-only-demo?framework=React');
    expect(await screen.findByRole('heading', { level: 1, name: 'API Only Demo' })).toBeInTheDocument();
    expect(await screen.findByText(/React source is shown as text, not executed/)).toBeInTheDocument();
    expect(window.__pwned).toBeUndefined();
  });

  it('shows the not-found page for an unknown slug', async () => {
    renderApp('/components/does-not-exist');
    expect(await screen.findByRole('heading', { level: 1, name: 'Component not found' })).toBeInTheDocument();
  });
});

describe('Home on the API', () => {
  it('loads stats, categories, featured and recent components through the service layer', async () => {
    renderApp('/');
    expect(await screen.findByRole('heading', { name: 'Featured components' })).toBeInTheDocument();
    await waitFor(() => expect(api.to('/components/featured')).toHaveLength(1));
    await waitFor(() => expect(api.to('/components/recent')).toHaveLength(1));
    expect(api.to('/stats').length).toBeGreaterThan(0);
    expect(api.to('/categories').length).toBeGreaterThan(0);
    expect(await screen.findByText(String(catalog.length))).toBeInTheDocument();
    const featured = catalog.filter((c) => c.featured).sort((a, b) => b.popularity - a.popularity)[0];
    const section = screen.getByRole('heading', { name: 'Featured components' }).closest('section');
    expect(await within(section).findByRole('heading', { level: 3, name: featured.name })).toBeInTheDocument();
  });
});

describe('Studio submit to backend', () => {
  const seedLocal = () => saveLocalComponent({ ...emptyDraft(), name: 'Studio Piece', slug: 'studio-piece', description: 'A component built in the Studio for the submit test.', category: 'Cards', tags: 'x', code: { html: '<p>x</p>', css: 'p{}', javascript: '', react: '' } });

  it('is hidden when no API is configured', async () => {
    removeFakeApi();
    await seedLocal();
    renderApp('/studio/export');
    expect(await screen.findByRole('heading', { name: 'Choose components' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /submit to the catalog/i })).toBeNull();
  });

  it('submits with the admin token and shows the report', async () => {
    await seedLocal();
    const user = userEvent.setup();
    renderApp('/studio/export');
    await user.type(await screen.findByLabelText('Admin token'), 'secret');
    await user.click(screen.getByRole('button', { name: 'Submit to catalog' }));
    const report = await screen.findByRole('status', { name: 'Import report' });
    expect(report).toHaveTextContent('1 imported, 0 skipped, 0 invalid');
    expect(within(report).getByText('studio-piece')).toBeInTheDocument();
    expect(api.last('/admin/components/import').headers['X-Admin-Token']).toBe('secret');
  });

  it('explains a rejected token and keeps the token out of storage', async () => {
    await seedLocal();
    const user = userEvent.setup();
    renderApp('/studio/export');
    await user.type(await screen.findByLabelText('Admin token'), 'wrong');
    await user.click(screen.getByRole('button', { name: 'Submit to catalog' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The admin token was rejected.');
    expect(JSON.stringify({ ...localStorage })).not.toContain('wrong');
  });

  it('reports duplicates without overwriting (strict mode rejects the whole file)', async () => {
    const piece = await saveLocalComponent({ ...emptyDraft(), name: 'Primary Button Two', slug: 'primary-button-two', description: 'A duplicate-slug test component for strict mode.', category: 'Buttons', tags: 'x', code: { html: '<p>x</p>', css: 'p{}', javascript: '', react: '' } });
    expect(piece.errors ?? {}).toEqual({});
    expect(piece.ok).toBe(true);
    api.database.push({ ...catalog[0], slug: 'primary-button-two' });
    const user = userEvent.setup();
    renderApp('/studio/export');
    await user.type(await screen.findByLabelText('Admin token'), 'secret');
    await user.selectOptions(screen.getByLabelText('If something is wrong'), 'strict');
    await user.click(screen.getByRole('button', { name: 'Submit to catalog' }));
    const report = await screen.findByRole('status', { name: 'Import report' });
    expect(report).toHaveTextContent('Nothing was imported (strict mode).');
    expect(report).toHaveTextContent("slug 'primary-button-two' already exists");
  });
});
