/**
 * Pagination utilities. Pure, framework-free, and shaped like the future
 * Spring Boot response:
 *
 *   { currentPage, pageSize, totalItems, totalPages, hasNextPage, hasPreviousPage }
 */
export const PAGE_SIZE_OPTIONS = [12, 24, 48];
export const DEFAULT_PAGE_SIZE = 12;
export const MAX_PAGE_SIZE = 100;

/** Positive integer, otherwise the fallback. Accepts numbers and numeric strings. */
export function toPositiveInt(value, fallback) {
  const n = typeof value === 'string' && /^\d+$/.test(value.trim()) ? Number(value) : value;
  return Number.isSafeInteger(n) && n >= 1 ? n : fallback;
}

export function normalizePageSize(value, fallback = DEFAULT_PAGE_SIZE) {
  return Math.min(toPositiveInt(value, fallback), MAX_PAGE_SIZE);
}

export function getTotalPages(totalItems, pageSize) {
  if (!(totalItems > 0)) return 0;
  return Math.ceil(totalItems / pageSize);
}

/**
 * Clamps a requested page into the valid range. With zero results the
 * current page is 1 (there is simply nothing to show on it).
 */
export function clampPage(page, totalPages) {
  const requested = toPositiveInt(page, 1);
  return Math.min(requested, Math.max(1, totalPages));
}

export function buildPagination({ page, pageSize, totalItems }) {
  const size = normalizePageSize(pageSize);
  const totalPages = getTotalPages(totalItems, size);
  const currentPage = clampPage(page, totalPages);
  return {
    currentPage,
    pageSize: size,
    totalItems,
    totalPages,
    hasNextPage: currentPage < totalPages,
    hasPreviousPage: currentPage > 1 && totalPages > 0,
  };
}

/** Slices one page out of an array and returns it with its pagination info. */
export function paginate(items, { page = 1, pageSize = DEFAULT_PAGE_SIZE } = {}) {
  const pagination = buildPagination({ page, pageSize, totalItems: items.length });
  const start = (pagination.currentPage - 1) * pagination.pageSize;
  return { items: items.slice(start, start + pagination.pageSize), pagination };
}

/** 1-based inclusive range of the items on the current page, e.g. {from: 13, to: 24}. */
export function getItemRange({ currentPage, pageSize, totalItems }) {
  if (totalItems === 0) return { from: 0, to: 0 };
  const from = (currentPage - 1) * pageSize + 1;
  return { from, to: Math.min(currentPage * pageSize, totalItems) };
}

/**
 * Page numbers to render, with 'ellipsis' markers: [1, 'ellipsis', 4, 5, 6, 'ellipsis', 20].
 * Always includes the first and last page and `siblings` pages around the current one.
 */
export function getPageWindow(currentPage, totalPages, siblings = 1) {
  if (totalPages <= 0) return [];
  const slots = siblings * 2 + 5; // first, last, current, siblings, 2 ellipses
  if (totalPages <= slots) return Array.from({ length: totalPages }, (_, i) => i + 1);

  const left = Math.max(currentPage - siblings, 2);
  const right = Math.min(currentPage + siblings, totalPages - 1);
  const showLeftGap = left > 2;
  const showRightGap = right < totalPages - 1;

  const pages = [1];
  if (showLeftGap) pages.push('ellipsis-left');
  else for (let p = 2; p < left; p += 1) pages.push(p);
  for (let p = left; p <= right; p += 1) pages.push(p);
  if (showRightGap) pages.push('ellipsis-right');
  else for (let p = right + 1; p < totalPages; p += 1) pages.push(p);
  pages.push(totalPages);
  return pages;
}
