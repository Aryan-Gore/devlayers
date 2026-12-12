/**
 * Component catalog service.
 *
 * Every file in src/data/components/*.js is picked up automatically, so adding
 * a component never requires touching application code: drop in a new file
 * that default-exports an object with the shape documented in
 * data/components/_template.md.
 *
 * In Phase 7 this module is the only place that changes: the same functions
 * will call the Spring Boot REST API instead of reading local files.
 */
import { CATEGORIES } from '../data/categories';

const modules = import.meta.glob('../data/components/*.js', { eager: true });

const REQUIRED = ['id', 'name', 'description', 'category', 'frameworks', 'tags', 'author', 'license', 'code'];

function validate(component, source) {
  const missing = REQUIRED.filter((key) => component?.[key] == null);
  if (missing.length) console.warn(`[catalog] ${source} is missing: ${missing.join(', ')}`);
  if (component?.category && !CATEGORIES.some((c) => c.name === component.category)) {
    console.warn(`[catalog] ${source} uses unknown category "${component.category}"`);
  }
  // Never claim framework support without framework-specific source.
  if (component?.frameworks?.includes('React') && !component?.code?.react) {
    console.warn(`[catalog] ${source} lists React but has no code.react`);
  }
  return missing.length === 0;
}

const catalog = Object.entries(modules)
  .map(([path, mod]) => ({ component: mod.default, path }))
  .filter(({ component, path }) => component && validate(component, path))
  .map(({ component }) => ({
    featured: false,
    stats: { likes: 0, copies: 0 },
    createdAt: '2026-01-01',
    dependencies: [],
    ...component,
  }));

const byDateDesc = (a, b) => new Date(b.createdAt) - new Date(a.createdAt);
const byLikesDesc = (a, b) => b.stats.likes - a.stats.likes;

export function getAllComponents() {
  return catalog;
}

export function getComponentById(id) {
  return catalog.find((c) => c.id === id) ?? null;
}

export function getFeaturedComponents(limit = 3) {
  return catalog.filter((c) => c.featured).sort(byLikesDesc).slice(0, limit);
}

export function getRecentComponents(limit = 4) {
  return [...catalog].sort(byDateDesc).slice(0, limit);
}

export function getPopularComponents(limit = 4) {
  return [...catalog].sort(byLikesDesc).slice(0, limit);
}

export function getCategoryCounts() {
  const counts = Object.fromEntries(CATEGORIES.map((c) => [c.name, 0]));
  catalog.forEach((c) => {
    if (c.category in counts) counts[c.category] += 1;
  });
  return counts;
}

export function getCatalogStats() {
  const frameworks = new Set(catalog.flatMap((c) => c.frameworks));
  return {
    components: catalog.length,
    categories: CATEGORIES.length,
    frameworks: frameworks.size,
  };
}
