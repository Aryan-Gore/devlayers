/**
 * Component service: the ONLY data boundary the UI talks to.
 *
 * Every function is async and returns API-shaped data, so swapping the local
 * catalog for the Spring Boot backend only changes THIS file:
 *
 *   getComponents(params)  ->  GET /api/components?page=1&limit=12&search=button&category=Buttons&framework=React&sort=popular
 *   getComponentBySlug()   ->  GET /api/components/{slug}
 *   getRelatedComponents() ->  GET /api/components/{slug}/related
 *   getFacets()            ->  GET /api/components/facets
 *   getCategorySummaries() ->  GET /api/categories
 *   getCatalogStats()      ->  GET /api/stats
 *
 * List responses are `{ data: [...], pagination: {...} }`. List items are
 * SUMMARIES: they omit the React source, which is only needed on the details
 * page, so a server never has to ship the whole catalog to render a grid.
 */
import { CATEGORIES } from '../data/categories';
import { FRAMEWORKS } from '../data/frameworks';
import { DEFAULT_SORT, filterComponents, sortComponents } from '../utils/componentFilters';
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, paginate, toPositiveInt } from '../utils/pagination';
import { loadCatalog } from './catalogSource';
import { localStore } from './localComponentService';

// Built-in catalog + locally created (Studio) components behind ONE interface.
// The merged list is cached until the local components change, so filtering a
// big catalog never re-merges on every call. With a real API this function
// disappears: the server returns the combined set.
let merged = { local: null, builtin: null, all: null };

async function loadAll() {
  const builtin = await loadCatalog();
  const local = localStore.getSnapshot();
  if (merged.builtin !== builtin || merged.local !== local) {
    merged = { builtin, local, all: local.length ? [...builtin, ...local] : builtin };
  }
  return merged.all;
}

function toSummary(component) {
  const { react: _react, ...previewCode } = component.code;
  return { ...component, code: previewCode };
}

const asArray = (value) => (Array.isArray(value) ? value : value ? [value] : []);

/**
 * @param {object} [params]
 * @param {number} [params.page=1]
 * @param {number} [params.limit=12]
 * @param {string} [params.search]
 * @param {string} [params.category]
 * @param {string|string[]} [params.framework]   every listed framework must be supported
 * @param {string|string[]} [params.tags]        every listed tag must be present
 * @param {string} [params.sort='popular']       popular | newest | oldest | az | za
 * @param {string[]} [params.ids]                restrict to these component ids (local favorites)
 * @param {boolean} [params.featured]
 * @returns {Promise<{data: object[], pagination: object}>}
 */
export async function getComponents(params = {}) {
  const catalog = await loadAll();
  const { page = 1, limit = DEFAULT_PAGE_SIZE, sort = DEFAULT_SORT, search, category, ids, featured } = params;

  const filtered = filterComponents(catalog, {
    search,
    category,
    frameworks: asArray(params.framework),
    tags: asArray(params.tags),
    ids,
    featured,
  });

  const { items, pagination } = paginate(sortComponents(filtered, sort), {
    page: toPositiveInt(page, 1),
    pageSize: Math.min(toPositiveInt(limit, DEFAULT_PAGE_SIZE), MAX_PAGE_SIZE),
  });

  return { data: items.map(toSummary), pagination };
}

/** Full entry (including the React source) or null when the slug does not exist. */
export async function getComponentBySlug(slug) {
  const catalog = await loadAll();
  return catalog.find((component) => component.slug === slug) ?? null;
}

/**
 * Components related to `slug`: same category scores 2, each shared tag scores 1.
 * Ties fall back to popularity, then name, so the result is deterministic.
 */
export async function getRelatedComponents(slug, limit = 4) {
  const catalog = await loadAll();
  const current = catalog.find((component) => component.slug === slug);
  if (!current) return [];

  const tags = new Set(current.tags);
  return catalog
    .filter((component) => component.slug !== slug)
    .map((component) => ({
      component,
      score: (component.category === current.category ? 2 : 0) + component.tags.filter((tag) => tags.has(tag)).length,
    }))
    .filter((entry) => entry.score > 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.component.popularity - a.component.popularity ||
        a.component.slug.localeCompare(b.component.slug),
    )
    .slice(0, limit)
    .map((entry) => toSummary(entry.component));
}

/** Filter options with counts, for the Explore filter panel. */
export async function getFacets({ maxTags = 16 } = {}) {
  const catalog = await loadAll();

  const categories = CATEGORIES.map((category) => ({
    name: category.name,
    count: catalog.filter((component) => component.category === category.name).length,
  }));

  const frameworks = FRAMEWORKS.map((framework) => ({
    name: framework.name,
    count: catalog.filter((component) => component.frameworks.includes(framework.name)).length,
  }));

  const tagCounts = new Map();
  for (const component of catalog) {
    for (const tag of component.tags) tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
  }
  const tags = [...tagCounts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, maxTags);

  return { categories, frameworks, tags };
}

/** Categories with real counts, ordered by combined popularity (most popular first). */
export async function getCategorySummaries() {
  const catalog = await loadAll();

  return CATEGORIES.map((category) => {
    const members = catalog.filter((component) => component.category === category.name);
    return {
      ...category,
      count: members.length,
      popularity: members.reduce((sum, component) => sum + component.popularity, 0),
    };
  })
    .filter((category) => category.count > 0)
    .sort((a, b) => b.popularity - a.popularity || a.name.localeCompare(b.name));
}

/** Platform statistics computed from the actual catalog (built-in plus any local components). */
export async function getCatalogStats() {
  const catalog = await loadAll();
  return {
    components: catalog.length,
    categories: new Set(catalog.map((component) => component.category)).size,
    frameworks: new Set(catalog.flatMap((component) => component.frameworks)).size,
    tags: new Set(catalog.flatMap((component) => component.tags)).size,
  };
}
