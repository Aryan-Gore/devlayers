import { CATEGORY_NAMES } from '../data/categories';
import { canonicalFramework, FRAMEWORK_NAMES } from '../data/frameworks';
import { cleanSearchInput, DEFAULT_SORT, SORT_VALUES } from './componentFilters';
import { DEFAULT_PAGE_SIZE, PAGE_SIZE_OPTIONS, toPositiveInt } from './pagination';
import { TAG_PATTERN } from './validation';

/**
 * Explore URL <-> state. The URL is the single source of truth:
 *
 *   /explore?search=button&category=Buttons&framework=React,CSS&tags=modern&sort=newest&page=2&pageSize=24&saved=1
 *
 * parse() NORMALIZES whatever it is given (bad values fall back to defaults,
 * names are canonicalized, lists are de-duplicated), and build() emits only
 * non-default values in a fixed order, so equal state always gives an equal URL.
 */
export const EXPLORE_DEFAULTS = Object.freeze({
  search: '',
  category: '',
  frameworks: [],
  tags: [],
  sort: DEFAULT_SORT,
  page: 1,
  pageSize: DEFAULT_PAGE_SIZE,
  saved: false,
});

export const MAX_TAG_FILTERS = 6;

const splitList = (value) => (value ?? '').split(',').map((item) => item.trim()).filter(Boolean);

function parseCategory(value) {
  const lower = (value ?? '').trim().toLowerCase();
  return CATEGORY_NAMES.find((name) => name.toLowerCase() === lower) ?? '';
}

function parseFrameworks(value) {
  const found = new Set(splitList(value).map(canonicalFramework).filter(Boolean));
  return FRAMEWORK_NAMES.filter((name) => found.has(name)); // canonical order
}

function parseTags(value) {
  const tags = splitList(value).map((tag) => tag.toLowerCase()).filter((tag) => TAG_PATTERN.test(tag));
  return [...new Set(tags)].sort().slice(0, MAX_TAG_FILTERS);
}

function parsePageSize(value) {
  const size = toPositiveInt(value, DEFAULT_PAGE_SIZE);
  return PAGE_SIZE_OPTIONS.includes(size) ? size : DEFAULT_PAGE_SIZE;
}

/** @param {URLSearchParams|string} input */
export function parseExploreParams(input) {
  const params = input instanceof URLSearchParams ? input : new URLSearchParams(input);
  const sort = params.get('sort');
  const saved = params.get('saved');

  return {
    search: cleanSearchInput(params.get('search')),
    category: parseCategory(params.get('category')),
    frameworks: parseFrameworks(params.get('framework')),
    tags: parseTags(params.get('tags')),
    sort: SORT_VALUES.includes(sort) ? sort : DEFAULT_SORT,
    page: toPositiveInt(params.get('page'), 1),
    pageSize: parsePageSize(params.get('pageSize')),
    saved: saved === '1' || saved === 'true',
  };
}

/** @returns {URLSearchParams} */
export function buildExploreSearchParams(state) {
  const s = { ...EXPLORE_DEFAULTS, ...state };
  const params = new URLSearchParams();

  const search = cleanSearchInput(s.search);
  if (search) params.set('search', search);
  if (s.category) params.set('category', s.category);
  if (s.frameworks.length) params.set('framework', s.frameworks.join(','));
  if (s.tags.length) params.set('tags', s.tags.join(','));
  if (s.sort !== DEFAULT_SORT) params.set('sort', s.sort);
  if (s.page > 1) params.set('page', String(s.page));
  if (s.pageSize !== DEFAULT_PAGE_SIZE) params.set('pageSize', String(s.pageSize));
  if (s.saved) params.set('saved', '1');
  return params;
}

/** '/explore?...' for a partial state, used by links from the homepage, cards and footer. */
export function exploreHref(state = {}) {
  const query = buildExploreSearchParams(state).toString();
  return query ? `/explore?${query}` : '/explore';
}

/** Count of active filters (not counting sort / paging), used for the "Filters (n)" badge. */
export function countActiveFilters(state) {
  return (
    (state.search ? 1 : 0) +
    (state.category ? 1 : 0) +
    state.frameworks.length +
    state.tags.length +
    (state.saved ? 1 : 0)
  );
}
