/**
 * A stand-in for the Spring Boot API used by the frontend tests. It answers the same routes with the same
 * response shapes, evaluating filters/sorting/pagination on the SERVER side of the fake (using the bundled
 * catalog as its "database"), and records every request so tests can prove what the UI sent.
 */
import { vi } from 'vitest';
import { catalog } from '../data/components';
import { filterComponents, sortComponents } from '../utils/componentFilters';

export const API_BASE = 'http://api.test/api/v1';

const SORT_BACK = { 'popularity:desc': 'popular', 'createdAt:desc': 'newest', 'createdAt:asc': 'oldest', 'name:asc': 'az', 'name:desc': 'za' };

const toApi = (component, level) => {
  const { source: _source, code, ...rest } = component;
  const body = { ...rest };
  if (level === 'preview') body.code = { html: code.html, css: code.css, javascript: code.javascript };
  if (level === 'full') body.code = { ...code };
  return body;
};

const all = (value) => (Array.isArray(value) ? value : value ? [value] : []);

export function installFakeApi({ adminToken = 'secret', failList = null } = {}) {
  const calls = [];
  const database = [...catalog];

  const respond = (status, body) => ({ ok: status >= 200 && status < 300, status, text: async () => (body === undefined ? '' : JSON.stringify(body)) });

  const handle = (url, init) => {
    const path = url.pathname.replace('/api/v1', '');
    const q = url.searchParams;
    const method = init?.method ?? 'GET';

    if (method === 'POST' && path === '/admin/components/import') {
      if ((init.headers['X-Admin-Token'] ?? '') !== adminToken) return respond(401, { status: 401, message: 'Invalid or missing admin token' });
      const body = JSON.parse(init.body);
      const mode = q.get('mode') ?? 'skip-duplicates';
      const items = body.components.map((component, index) => {
        const duplicate = database.some((entry) => entry.slug === component.slug);
        return { index, slug: component.slug, status: duplicate ? 'SKIPPED_DUPLICATE' : q.get('dryRun') === 'true' ? 'WOULD_IMPORT' : 'IMPORTED', messages: duplicate ? [`slug '${component.slug}' already exists`] : [] };
      });
      const skipped = items.filter((item) => item.status === 'SKIPPED_DUPLICATE').length;
      const imported = items.filter((item) => item.status === 'IMPORTED' || item.status === 'WOULD_IMPORT').length;
      if (mode === 'strict' && skipped > 0) return respond(409, { mode, dryRun: false, total: items.length, imported: 0, skipped, invalid: 0, items });
      return respond(200, { mode, dryRun: q.get('dryRun') === 'true', total: items.length, imported, skipped, invalid: 0, items });
    }

    if (path === '/components') {
      if (failList) return respond(failList, { status: failList, message: 'Something went wrong on our side.' });
      const sort = SORT_BACK[`${q.get('sort')}:${q.get('direction')}`] ?? 'popular';
      const filtered = filterComponents(database, {
        search: q.get('search') ?? '',
        category: q.get('category') ?? '',
        frameworks: q.getAll('framework'),
        tags: q.getAll('tags'),
        ids: q.get('ids') ? q.get('ids').split(',') : null,
        featured: q.get('featured') === null ? undefined : q.get('featured') === 'true',
      });
      const sorted = sortComponents(filtered, sort);
      const size = Math.min(Number(q.get('size') ?? 12), 100);
      const page = Number(q.get('page') ?? 0);
      const totalPages = Math.ceil(sorted.length / size);
      return respond(200, {
        data: sorted.slice(page * size, page * size + size).map((c) => toApi(c, q.get('includeCode') === 'true' ? 'preview' : 'none')),
        pagination: { page, currentPage: page + 1, pageSize: size, totalItems: sorted.length, totalPages, hasNextPage: page + 1 < totalPages, hasPreviousPage: page > 0 },
      });
    }
    if (path === '/components/featured') return respond(200, sortComponents(database.filter((c) => c.featured), 'popular').slice(0, Number(q.get('limit') ?? 6)).map((c) => toApi(c, 'preview')));
    if (path === '/components/recent') return respond(200, sortComponents(database, 'newest').slice(0, Number(q.get('limit') ?? 6)).map((c) => toApi(c, 'preview')));
    if (path === '/components/facets') {
      const count = (key, values) => values.map((name) => ({ name, count: database.filter((c) => all(c[key]).includes(name)).length }));
      const tagCounts = new Map();
      database.forEach((c) => c.tags.forEach((tag) => tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1)));
      return respond(200, {
        categories: [...new Set(database.map((c) => c.category))].map((name) => ({ name, count: database.filter((c) => c.category === name).length })),
        frameworks: count('frameworks', ['HTML', 'CSS', 'JavaScript', 'React']),
        tags: [...tagCounts].map(([name, n]) => ({ name, count: n })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, Number(q.get('maxTags') ?? 16)),
      });
    }
    if (path === '/categories') {
      const names = [...new Set(database.map((c) => c.category))];
      return respond(200, names.map((name) => {
        const members = database.filter((c) => c.category === name);
        return { name, slug: name.toLowerCase().replace(/\s+/g, '-'), description: `${name} components`, count: members.length, popularity: members.reduce((sum, c) => sum + c.popularity, 0) };
      }));
    }
    if (path === '/stats') {
      return respond(200, { components: database.length, categories: new Set(database.map((c) => c.category)).size, frameworks: 4, tags: new Set(database.flatMap((c) => c.tags)).size });
    }
    const related = path.match(/^\/components\/([^/]+)\/related$/);
    if (related) return respond(200, database.filter((c) => c.slug !== related[1] && c.category === database.find((d) => d.slug === related[1])?.category).slice(0, 4).map((c) => toApi(c, 'preview')));
    const detail = path.match(/^\/components\/([^/]+)$/);
    if (detail) {
      const found = database.find((c) => c.slug === detail[1]);
      return found ? respond(200, toApi(found, 'full')) : respond(404, { status: 404, message: 'Component not found' });
    }
    return respond(404, { status: 404, message: 'Not found' });
  };

  const fetchMock = vi.fn(async (input, init) => {
    const url = new URL(input);
    calls.push({ method: init?.method ?? 'GET', path: url.pathname.replace('/api/v1', ''), params: url.searchParams, headers: init?.headers ?? {}, body: init?.body });
    return handle(url, init);
  });
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('VITE_API_BASE_URL', API_BASE);

  return {
    calls,
    /** Requests to a path, in order. */
    to: (path) => calls.filter((call) => call.path === path),
    last: (path) => calls.filter((call) => call.path === path).at(-1),
    database,
  };
}

export function removeFakeApi() {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
}
