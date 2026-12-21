/**
 * Catalog backed by the Spring Boot API. It speaks the SAME contract as the local catalog, so pages
 * and hooks never know which one they are using: it translates parameters (1-based page, "popular"
 * sort, ...) into API requests and normalizes responses back into catalog entries.
 */
import { CATEGORIES } from '../data/categories';
import { FRAMEWORKS } from '../data/frameworks';
import { MAX_PAGE_SIZE, DEFAULT_PAGE_SIZE, toPositiveInt } from '../utils/pagination';
import { DEFAULT_SORT } from '../utils/componentFilters';
import { ApiError, apiGet } from './apiClient';

const SORTS = {
  popular: { sort: 'popularity', direction: 'desc' },
  newest: { sort: 'createdAt', direction: 'desc' },
  oldest: { sort: 'createdAt', direction: 'asc' },
  az: { sort: 'name', direction: 'asc' },
  za: { sort: 'name', direction: 'desc' },
};

/** The favorites filter sends ids in the URL, so it is bounded (the API accepts at most 100). */
export const MAX_ID_FILTER = 100;

const asArray = (value) => (Array.isArray(value) ? value : value ? [value] : []);

/** API entry -> catalog entry (the exact shape the UI already renders). */
export function normalizeComponent(raw) {
  const code = raw?.code ?? {};
  return {
    id: raw.id,
    slug: raw.slug,
    name: raw.name,
    description: raw.description,
    category: raw.category,
    frameworks: asArray(raw.frameworks),
    tags: asArray(raw.tags),
    author: raw.author ?? '',
    license: raw.license ?? 'MIT',
    previewType: raw.previewType ?? 'card',
    featured: Boolean(raw.featured),
    popularity: Number(raw.popularity) || 0,
    createdAt: raw.createdAt,
    version: raw.version ?? null,
    source: 'remote',
    code: {
      html: code.html ?? '',
      css: code.css ?? '',
      javascript: code.javascript ?? '',
      ...(code.react === undefined ? {} : { react: code.react }),
    },
  };
}

function normalizePagination(raw, requestedPage) {
  const totalItems = Number(raw?.totalItems) || 0;
  const totalPages = Number(raw?.totalPages) || 0;
  const currentPage = totalItems === 0 ? 1 : Math.min(Number(raw?.currentPage) || requestedPage, Math.max(totalPages, 1));
  return {
    currentPage,
    pageSize: Number(raw?.pageSize) || DEFAULT_PAGE_SIZE,
    totalItems,
    totalPages,
    hasNextPage: currentPage < totalPages,
    hasPreviousPage: currentPage > 1 && totalPages > 0,
  };
}

export async function getComponents(params = {}) {
  const { page = 1, limit = DEFAULT_PAGE_SIZE, sort = DEFAULT_SORT, search, category, featured, ids } = params;
  const pageNumber = toPositiveInt(page, 1);
  const size = Math.min(toPositiveInt(limit, DEFAULT_PAGE_SIZE), MAX_PAGE_SIZE);

  // An empty "saved only" selection can never match anything: no request needed.
  if (Array.isArray(ids) && ids.length === 0) {
    return { data: [], pagination: normalizePagination({ totalItems: 0, totalPages: 0, pageSize: size }, 1) };
  }

  // The home page's "featured" and "recent" rails use the dedicated endpoints.
  const hasFilters = Boolean(search) || Boolean(category) || asArray(params.framework).length > 0 || asArray(params.tags).length > 0;
  const simple = !hasFilters && ids === undefined && pageNumber === 1;
  if (simple && featured === true && sort === 'popular') {
    const list = await apiGet('/components/featured', { params: { limit: size } });
    return railResult(list, size);
  }
  if (simple && featured === undefined && sort === 'newest') {
    const list = await apiGet('/components/recent', { params: { limit: size } });
    return railResult(list, size);
  }

  const query = (pageToLoad) => ({
    page: pageToLoad - 1,
    size,
    search,
    category,
    framework: asArray(params.framework),
    tags: asArray(params.tags),
    featured,
    ids: ids ? ids.slice(0, MAX_ID_FILTER).join(',') : undefined,
    includeCode: true,
    ...(SORTS[sort] ?? SORTS[DEFAULT_SORT]),
  });

  let body = await apiGet('/components', { params: query(pageNumber) });
  // Keep the local-catalog behaviour: a page past the end shows the last page instead of nothing.
  const totalPages = Number(body?.pagination?.totalPages) || 0;
  if (body.data.length === 0 && totalPages > 0 && pageNumber > totalPages) {
    body = await apiGet('/components', { params: query(totalPages) });
  }
  return {
    data: body.data.map(normalizeComponent),
    pagination: normalizePagination(body.pagination, pageNumber),
  };
}

function railResult(list, size) {
  const data = asArray(list).map(normalizeComponent);
  return { data, pagination: normalizePagination({ totalItems: data.length, totalPages: data.length ? 1 : 0, currentPage: 1, pageSize: size }, 1) };
}

/** Full entry (with React source) or null when the slug does not exist. */
export async function getComponentBySlug(slug) {
  try {
    return normalizeComponent(await apiGet(`/components/${encodeURIComponent(slug)}`));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export async function getRelatedComponents(slug, limit = 4) {
  try {
    const list = await apiGet(`/components/${encodeURIComponent(slug)}/related`, { params: { limit } });
    return asArray(list).map(normalizeComponent);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return [];
    throw error;
  }
}

export async function getFacets({ maxTags = 16 } = {}) {
  const facets = await apiGet('/components/facets', { params: { maxTags } });
  const byName = (items) => new Map(asArray(items).map((item) => [item.name, Number(item.count) || 0]));
  const categories = byName(facets.categories);
  const frameworks = byName(facets.frameworks);
  return {
    // Same fixed order as the local catalog; names the API does not know yet simply count 0.
    categories: CATEGORIES.map((category) => ({ name: category.name, count: categories.get(category.name) ?? 0 })),
    frameworks: FRAMEWORKS.map((framework) => ({ name: framework.name, count: frameworks.get(framework.name) ?? 0 })),
    tags: asArray(facets.tags).map((tag) => ({ name: tag.name, count: Number(tag.count) || 0 })),
  };
}

export async function getCategorySummaries() {
  const list = await apiGet('/categories');
  const icons = new Map(CATEGORIES.map((category) => [category.name, category.icon]));
  return asArray(list)
    .map((category) => ({
      name: category.name,
      icon: icons.get(category.name) ?? 'layouts',
      description: category.description ?? '',
      count: Number(category.count) || 0,
      popularity: Number(category.popularity) || 0,
    }))
    .filter((category) => category.count > 0)
    .sort((a, b) => b.popularity - a.popularity || a.name.localeCompare(b.name));
}

export async function getCatalogStats() {
  const stats = await apiGet('/stats');
  return {
    components: Number(stats.components) || 0,
    categories: Number(stats.categories) || 0,
    frameworks: Number(stats.frameworks) || 0,
    tags: Number(stats.tags) || 0,
  };
}
