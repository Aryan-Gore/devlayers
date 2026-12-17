import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiGet, apiPost, buildQuery, getApiBaseUrl, isApiEnabled } from '../services/apiClient';
import * as remote from '../services/remoteCatalog';
import { describeSubmitError, submitComponents } from '../services/adminImportService';
import * as service from '../services/componentService';
import { API_BASE, installFakeApi, removeFakeApi } from './fakeApi';

const res = (status, body) => ({ ok: status >= 200 && status < 300, status, text: async () => (body === undefined ? '' : JSON.stringify(body)) });

afterEach(() => removeFakeApi());

describe('apiClient', () => {
  it('is disabled without a base URL and trims the configured one', () => {
    vi.stubEnv('VITE_API_BASE_URL', '');
    expect(isApiEnabled()).toBe(false);
    vi.stubEnv('VITE_API_BASE_URL', ' http://x.test/api/v1/// ');
    expect(getApiBaseUrl()).toBe('http://x.test/api/v1');
    expect(isApiEnabled()).toBe(true);
  });

  it('builds query strings: skips empty values and repeats array keys', () => {
    expect(buildQuery({ a: 1, b: '', c: undefined, d: null, e: ['x', 'y'], f: false })).toBe('?a=1&e=x&e=y&f=false');
    expect(buildQuery({})).toBe('');
  });

  it('returns parsed JSON and sends no credentials', async () => {
    vi.stubEnv('VITE_API_BASE_URL', API_BASE);
    const fetchMock = vi.fn().mockResolvedValue(res(200, { ok: true }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(apiGet('/x', { params: { q: 'a b' } })).resolves.toEqual({ ok: true });
    expect(fetchMock.mock.calls[0][0]).toBe(`${API_BASE}/x?q=a+b`);
    expect(fetchMock.mock.calls[0][1].credentials).toBe('omit');
  });

  it('does not retry client errors and exposes the server message', async () => {
    vi.stubEnv('VITE_API_BASE_URL', API_BASE);
    const fetchMock = vi.fn().mockResolvedValue(res(404, { message: 'Component not found' }));
    vi.stubGlobal('fetch', fetchMock);
    const error = await apiGet('/x', { retryDelayMs: 1 }).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(404);
    expect(error.message).toBe('Component not found');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('retries transient failures (503, network) and then succeeds', async () => {
    vi.stubEnv('VITE_API_BASE_URL', API_BASE);
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(res(503, { message: 'busy' }))
      .mockRejectedValueOnce(new TypeError('failed to fetch'))
      .mockResolvedValueOnce(res(200, { done: true }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(apiGet('/x', { retryDelayMs: 1 })).resolves.toEqual({ done: true });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('gives up after the retry budget with a friendly network error', async () => {
    vi.stubEnv('VITE_API_BASE_URL', API_BASE);
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('failed to fetch'));
    vi.stubGlobal('fetch', fetchMock);
    const error = await apiGet('/x', { retries: 1, retryDelayMs: 1 }).catch((e) => e);
    expect(error.network).toBe(true);
    expect(error.message).toBe('The server could not be reached.');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('never retries a POST and sends JSON with headers', async () => {
    vi.stubEnv('VITE_API_BASE_URL', API_BASE);
    const fetchMock = vi.fn().mockResolvedValue(res(503, { message: 'busy' }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(apiPost('/y', { a: 1 }, { headers: { 'X-Admin-Token': 't' } })).rejects.toMatchObject({ status: 503 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const init = fetchMock.mock.calls[0][1];
    expect(init.method).toBe('POST');
    expect(init.headers['Content-Type']).toBe('application/json');
    expect(init.headers['X-Admin-Token']).toBe('t');
    expect(init.body).toBe('{"a":1}');
  });

  it('times out slow requests', async () => {
    vi.stubEnv('VITE_API_BASE_URL', API_BASE);
    vi.stubGlobal('fetch', vi.fn((_url, init) => new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
    })));
    const error = await apiGet('/slow', { timeoutMs: 20, retries: 0 }).catch((e) => e);
    expect(error.message).toBe('The server took too long to respond.');
  });
});

describe('remote catalog', () => {
  let api;
  beforeEach(() => {
    api = installFakeApi();
  });

  it('translates UI parameters into API parameters (0-based page, sort, includeCode)', async () => {
    await remote.getComponents({ page: 3, limit: 24, search: 'btn', category: 'Buttons', framework: ['React', 'CSS'], tags: ['cta'], sort: 'az' });
    const { params } = api.last('/components');
    expect(params.get('page')).toBe('2');
    expect(params.get('size')).toBe('24');
    expect(params.get('search')).toBe('btn');
    expect(params.get('category')).toBe('Buttons');
    expect(params.getAll('framework')).toEqual(['React', 'CSS']);
    expect(params.getAll('tags')).toEqual(['cta']);
    expect(params.get('sort')).toBe('name');
    expect(params.get('direction')).toBe('asc');
    expect(params.get('includeCode')).toBe('true');
  });

  it('caps the page size and defaults the sort to popularity', async () => {
    await remote.getComponents({ limit: 5000 });
    const { params } = api.last('/components');
    expect(params.get('size')).toBe('100');
    expect(params.get('sort')).toBe('popularity');
    expect(params.get('direction')).toBe('desc');
  });

  it('returns catalog-shaped entries and 1-based pagination', async () => {
    const result = await remote.getComponents({ page: 1, limit: 12 });
    expect(result.data).toHaveLength(12);
    expect(result.data[0]).toMatchObject({ source: 'remote', frameworks: expect.any(Array), tags: expect.any(Array), code: { html: expect.any(String), css: expect.any(String), javascript: expect.any(String) } });
    expect(result.data[0].code.react).toBeUndefined();
    expect(result.pagination).toMatchObject({ currentPage: 1, pageSize: 12, totalItems: api.database.length, hasNextPage: true, hasPreviousPage: false });
  });

  it('shows the last page when the requested page is past the end, like the local catalog', async () => {
    const result = await remote.getComponents({ page: 99, limit: 12 });
    expect(result.data.length).toBeGreaterThan(0);
    expect(result.pagination.currentPage).toBe(result.pagination.totalPages);
    expect(api.to('/components')).toHaveLength(2);
  });

  it('reports page 1 when nothing matches', async () => {
    const result = await remote.getComponents({ page: 4, search: 'zzzzzz' });
    expect(result.data).toEqual([]);
    expect(result.pagination).toMatchObject({ currentPage: 1, totalItems: 0, totalPages: 0, hasNextPage: false });
  });

  it('uses the dedicated featured and recent endpoints for the home page rails', async () => {
    await remote.getComponents({ featured: true, sort: 'popular', limit: 6 });
    await remote.getComponents({ sort: 'newest', limit: 6 });
    expect(api.to('/components/featured')).toHaveLength(1);
    expect(api.to('/components/recent')).toHaveLength(1);
    expect(api.to('/components')).toHaveLength(0);
  });

  it('answers an empty saved-only selection without a request', async () => {
    const result = await remote.getComponents({ ids: [] });
    expect(result.data).toEqual([]);
    expect(api.calls).toHaveLength(0);
  });

  it('sends saved ids to the server', async () => {
    await remote.getComponents({ ids: ['cmp-001', 'cmp-002'] });
    expect(api.last('/components').params.get('ids')).toBe('cmp-001,cmp-002');
  });

  it('loads details by slug and maps 404 to null', async () => {
    const found = await remote.getComponentBySlug(api.database[0].slug);
    expect(found.name).toBe(api.database[0].name);
    expect(found.code).toHaveProperty('react');
    await expect(remote.getComponentBySlug('missing-slug')).resolves.toBeNull();
    await expect(remote.getRelatedComponents('missing-slug')).resolves.toEqual([]);
  });

  it('maps facets, categories and stats to the shapes the pages use', async () => {
    const facets = await remote.getFacets();
    expect(facets.categories).toHaveLength(12);
    expect(facets.frameworks.map((f) => f.name)).toEqual(['HTML', 'CSS', 'JavaScript', 'React']);
    const categories = await remote.getCategorySummaries();
    expect(categories[0]).toMatchObject({ icon: expect.any(String), count: expect.any(Number) });
    expect((await remote.getCatalogStats()).components).toBe(api.database.length);
  });
});

describe('component service switch', () => {
  it('uses the API only when a base URL is configured', async () => {
    const bundled = await service.getComponents({ limit: 3 });
    expect(bundled.data[0].source).toBe('builtin');

    const api = installFakeApi();
    const viaApi = await service.getComponents({ limit: 3 });
    expect(viaApi.data[0].source).toBe('remote');
    expect(api.to('/components')).toHaveLength(1);
  });
});

describe('admin import service', () => {
  it('sends the export envelope with the token and returns the report', async () => {
    const api = installFakeApi();
    const component = { id: 'local-x1', name: 'New One', slug: 'new-one', description: 'A new component for the import test.', category: 'Cards', frameworks: ['HTML'], tags: ['x'], author: 'You', license: 'MIT', createdAt: '2026-01-01', popularity: 0, featured: false, previewType: 'card', code: { html: '<p></p>', css: '', javascript: '', react: '' } };
    const { rejected, report } = await submitComponents([component], { token: 'secret', mode: 'skip-duplicates' });
    expect(rejected).toBe(false);
    expect(report.imported).toBe(1);
    const call = api.last('/admin/components/import');
    expect(call.headers['X-Admin-Token']).toBe('secret');
    expect(JSON.parse(call.body)).toMatchObject({ format: 'devlayers-components', version: 1, components: [{ slug: 'new-one' }] });
    expect(JSON.parse(call.body).components[0]).not.toHaveProperty('source');
  });

  it('returns the report for a strict-mode rejection and explains auth failures', async () => {
    const api = installFakeApi();
    const duplicate = { ...api.database[0], source: 'local' };
    const outcome = await submitComponents([duplicate], { token: 'secret', mode: 'strict' });
    expect(outcome.rejected).toBe(true);
    expect(outcome.report.skipped).toBe(1);

    const error = await submitComponents([duplicate], { token: 'nope' }).catch((e) => e);
    expect(describeSubmitError(error)).toBe('The admin token was rejected.');
    expect(describeSubmitError(new ApiError('x', { status: 404 }))).toMatch(/not enabled/);
    expect(describeSubmitError(new ApiError('Down', { network: true }))).toBe('Down');
  });
});
