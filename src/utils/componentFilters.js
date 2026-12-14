/**
 * Search, filter and sort logic for catalog entries. Pure functions: no React,
 * no I/O. The service layer calls these on local data today; a Spring Boot
 * API would implement the same rules server-side.
 *
 * FILTER RULES (documented contract)
 *  - Different filter groups are combined with AND.
 *  - category   single value.
 *  - framework  multi-select, a component must support EVERY selected framework.
 *  - tags       multi-select, a component must carry EVERY selected tag.
 *  - search     every whitespace-separated term must appear somewhere in the
 *               name, description, category, tags or framework names.
 *  Every extra selection therefore narrows the results, and removing one
 *  selection only ever widens them.
 */

export const SORT_OPTIONS = [
  { value: 'popular', label: 'Most Popular' },
  { value: 'newest', label: 'Newest' },
  { value: 'oldest', label: 'Oldest' },
  { value: 'az', label: 'A–Z' },
  { value: 'za', label: 'Z–A' },
];
export const DEFAULT_SORT = 'popular';
export const SORT_VALUES = SORT_OPTIONS.map((option) => option.value);

export const MAX_SEARCH_LENGTH = 80;

/** Lowercase, strip accents, collapse whitespace. */
export function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Trims, collapses whitespace and bounds the length of raw user search input. */
export function cleanSearchInput(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_SEARCH_LENGTH);
}

const FRAMEWORK_ALIASES = { JavaScript: 'js', React: 'jsx reactjs' };

// One normalized "haystack" per entry, computed once (entries are immutable).
const haystacks = new WeakMap();

function getHaystack(component) {
  let text = haystacks.get(component);
  if (text === undefined) {
    text = normalizeText(
      [
        component.name,
        component.description,
        component.category,
        component.tags.join(' '),
        component.frameworks.map((name) => `${name} ${FRAMEWORK_ALIASES[name] ?? ''}`).join(' '),
      ].join(' '),
    );
    haystacks.set(component, text);
  }
  return text;
}

export function matchesSearch(component, query) {
  const terms = normalizeText(query).split(' ').filter(Boolean);
  if (terms.length === 0) return true;
  const haystack = getHaystack(component);
  return terms.every((term) => haystack.includes(term));
}

const lowerSet = (values) => new Set((values ?? []).map((value) => String(value).toLowerCase()));

/**
 * @param {object[]} components
 * @param {{search?: string, category?: string, frameworks?: string[], tags?: string[],
 *          ids?: string[]|null, featured?: boolean}} filters
 */
export function filterComponents(components, filters = {}) {
  const { search = '', category = '', frameworks = [], tags = [], ids = null, featured } = filters;
  const wantedFrameworks = [...lowerSet(frameworks)];
  const wantedTags = [...lowerSet(tags)];
  const idSet = ids ? new Set(ids) : null;

  return components.filter((component) => {
    if (category && component.category !== category) return false;
    if (featured !== undefined && component.featured !== featured) return false;
    if (idSet && !idSet.has(component.id)) return false;

    if (wantedFrameworks.length) {
      const have = lowerSet(component.frameworks);
      if (!wantedFrameworks.every((name) => have.has(name))) return false;
    }
    if (wantedTags.length) {
      const have = lowerSet(component.tags);
      if (!wantedTags.every((tag) => have.has(tag))) return false;
    }
    return matchesSearch(component, search);
  });
}

const compareText = (a, b) => a.localeCompare(b, 'en', { sensitivity: 'base', numeric: true });
const byName = (a, b) => compareText(a.name, b.name) || compareText(a.slug, b.slug);

const COMPARATORS = {
  popular: (a, b) => b.popularity - a.popularity || byName(a, b),
  newest: (a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0) || byName(a, b),
  oldest: (a, b) => (a.createdAt > b.createdAt ? 1 : a.createdAt < b.createdAt ? -1 : 0) || byName(a, b),
  az: byName,
  za: (a, b) => byName(b, a),
};

/** Returns a NEW sorted array. Ties are always broken by name then slug, so order is deterministic. */
export function sortComponents(components, sort = DEFAULT_SORT) {
  const compare = COMPARATORS[sort] ?? COMPARATORS[DEFAULT_SORT];
  return [...components].sort(compare);
}
