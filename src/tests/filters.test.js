import { describe, expect, it } from 'vitest';
import { catalog } from '../data/components';
import { filterComponents, matchesSearch, sortComponents } from '../utils/componentFilters';

const names = (list) => list.map((c) => c.name);

describe('search', () => {
  it('matches name, description, category, tags and frameworks', () => {
    const byName = filterComponents(catalog, { search: 'accordion' });
    expect(names(byName)).toContain('Accordion');
    expect(filterComponents(catalog, { search: 'Background Effects' }).every((c) => c.category === 'Background Effects')).toBe(true);
    const tag = catalog[0].tags[0];
    expect(filterComponents(catalog, { search: tag }).map((c) => c.id)).toContain(catalog[0].id);
    expect(filterComponents(catalog, { search: 'faq' }).length).toBeGreaterThan(0);
  });
  it('is case, accent and whitespace insensitive and AND-s terms', () => {
    expect(filterComponents(catalog, { search: '  ACCORDION  ' })).toEqual(filterComponents(catalog, { search: 'accordion' }));
    expect(filterComponents(catalog, { search: 'accordion zzzzqq' })).toEqual([]);
  });
  it('supports js / jsx aliases', () => {
    expect(filterComponents(catalog, { search: 'jsx' }).length).toBeGreaterThan(0);
  });
  it('empty search matches everything', () => {
    expect(matchesSearch(catalog[0], '')).toBe(true);
    expect(filterComponents(catalog, { search: '   ' })).toHaveLength(catalog.length);
  });
});

describe('filters', () => {
  it('filters by category', () => {
    const result = filterComponents(catalog, { category: 'Buttons' });
    expect(result.length).toBeGreaterThan(0);
    expect(result.every((c) => c.category === 'Buttons')).toBe(true);
  });
  it('framework filter requires every selected framework', () => {
    const react = filterComponents(catalog, { frameworks: ['React'] });
    const both = filterComponents(catalog, { frameworks: ['React', 'JavaScript'] });
    expect(both.length).toBeLessThanOrEqual(react.length);
    expect(both.every((c) => c.frameworks.includes('React') && c.frameworks.includes('JavaScript'))).toBe(true);
    // bento-grid has no JavaScript
    expect(names(both)).not.toContain('Bento Grid');
  });
  it('tag filter requires every selected tag', () => {
    const tag = catalog[0].tags[0];
    const result = filterComponents(catalog, { tags: [tag] });
    expect(result.every((c) => c.tags.includes(tag))).toBe(true);
    expect(filterComponents(catalog, { tags: [tag, 'definitely-not-a-tag'] })).toEqual([]);
  });
  it('combines groups with AND', () => {
    const result = filterComponents(catalog, { category: 'Advanced Components', frameworks: ['React'], search: 'accordion' });
    expect(names(result)).toEqual(['Accordion']);
  });
  it('restricts by ids, and an empty id list yields nothing', () => {
    expect(filterComponents(catalog, { ids: [catalog[1].id] })).toHaveLength(1);
    expect(filterComponents(catalog, { ids: [] })).toEqual([]);
  });
  it('filters featured', () => {
    expect(filterComponents(catalog, { featured: true }).every((c) => c.featured)).toBe(true);
  });
});

describe('sorting', () => {
  it('sorts A–Z and Z–A', () => {
    const az = names(sortComponents(catalog, 'az'));
    expect(az).toEqual([...az].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base', numeric: true })));
    expect(names(sortComponents(catalog, 'za'))).toEqual([...az].reverse());
  });
  it('sorts by newest and oldest', () => {
    const newest = sortComponents(catalog, 'newest').map((c) => c.createdAt);
    expect(newest).toEqual([...newest].sort().reverse());
    const oldest = sortComponents(catalog, 'oldest').map((c) => c.createdAt);
    expect(oldest).toEqual([...oldest].sort());
  });
  it('sorts by popularity, descending', () => {
    const pop = sortComponents(catalog, 'popular').map((c) => c.popularity);
    expect(pop).toEqual([...pop].sort((a, b) => b - a));
  });
  it('is deterministic and does not mutate its input', () => {
    const copy = [...catalog];
    const first = sortComponents(catalog, 'newest').map((c) => c.id);
    const second = sortComponents([...catalog].reverse(), 'newest').map((c) => c.id);
    expect(second).toEqual(first);
    expect(catalog).toEqual(copy);
  });
});
