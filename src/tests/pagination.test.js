import { describe, expect, it } from 'vitest';
import { buildPagination, getItemRange, getPageWindow, getTotalPages, paginate } from '../utils/pagination';
import { buildExploreSearchParams, parseExploreParams } from '../utils/queryParams';

describe('pagination', () => {
  it('calculates total pages', () => {
    expect(getTotalPages(0, 12)).toBe(0);
    expect(getTotalPages(12, 12)).toBe(1);
    expect(getTotalPages(13, 12)).toBe(2);
    expect(getTotalPages(31, 12)).toBe(3);
  });
  it('builds the API-shaped pagination object', () => {
    expect(buildPagination({ page: 2, pageSize: 12, totalItems: 31 })).toEqual({
      currentPage: 2, pageSize: 12, totalItems: 31, totalPages: 3, hasNextPage: true, hasPreviousPage: true,
    });
  });
  it('clamps invalid pages', () => {
    expect(buildPagination({ page: 99, pageSize: 12, totalItems: 31 }).currentPage).toBe(3);
    expect(buildPagination({ page: 0, pageSize: 12, totalItems: 31 }).currentPage).toBe(1);
    expect(buildPagination({ page: -4, pageSize: 12, totalItems: 31 }).currentPage).toBe(1);
    expect(buildPagination({ page: 'abc', pageSize: 12, totalItems: 31 }).currentPage).toBe(1);
  });
  it('handles zero results', () => {
    const p = buildPagination({ page: 5, pageSize: 12, totalItems: 0 });
    expect(p).toMatchObject({ currentPage: 1, totalPages: 0, hasNextPage: false, hasPreviousPage: false });
    expect(getItemRange(p)).toEqual({ from: 0, to: 0 });
  });
  it('falls back to the default page size for invalid sizes', () => {
    expect(buildPagination({ page: 1, pageSize: 0, totalItems: 50 }).pageSize).toBe(12);
    expect(buildPagination({ page: 1, pageSize: 'abc', totalItems: 50 }).pageSize).toBe(12);
  });
  it('slices the right items on each page', () => {
    const items = Array.from({ length: 31 }, (_, i) => i);
    expect(paginate(items, { page: 1 }).items).toHaveLength(12);
    expect(paginate(items, { page: 3 }).items).toEqual([24, 25, 26, 27, 28, 29, 30]);
    expect(getItemRange(paginate(items, { page: 3 }).pagination)).toEqual({ from: 25, to: 31 });
  });
  it('builds a page window that always includes first and last', () => {
    const w = getPageWindow(10, 20);
    expect(w[0]).toBe(1);
    expect(w.at(-1)).toBe(20);
    expect(w).toContain(10);
    expect(getPageWindow(1, 3)).toEqual([1, 2, 3]);
    expect(getPageWindow(1, 0)).toEqual([]);
  });
});

describe('explore URL params', () => {
  it('parses and normalizes', () => {
    const s = parseExploreParams('search=%20Button%20&category=buttons&framework=react,css,nope&tags=Modern,modern&sort=bogus&page=-3&pageSize=7');
    expect(s).toMatchObject({ search: 'Button', category: 'Buttons', frameworks: ['CSS', 'React'], tags: ['modern'], sort: 'popular', page: 1, pageSize: 12 });
  });
  it('emits only non-default values in a stable order', () => {
    expect(buildExploreSearchParams({}).toString()).toBe('');
    const url = buildExploreSearchParams({ search: 'x', category: 'Cards', frameworks: ['React'], sort: 'az', page: 2, pageSize: 24 }).toString();
    expect(url).toBe('search=x&category=Cards&framework=React&sort=az&page=2&pageSize=24');
  });
  it('round-trips', () => {
    const q = 'search=modal&category=Modals&framework=CSS%2CReact&sort=newest&page=2';
    expect(buildExploreSearchParams(parseExploreParams(q)).toString()).toBe(q);
  });
});
