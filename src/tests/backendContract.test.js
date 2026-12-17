import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { catalog } from '../data/components';
import { CATEGORY_NAMES } from '../data/categories';
import { PREVIEW_TYPES } from '../data/previewProfiles';
import { LICENSES, LIMITS, emptyDraft, toComponent, validateEntry } from '../utils/componentValidator';
import { buildExportPayload } from '../utils/componentExporter';

const seed = JSON.parse(readFileSync(resolve(process.cwd(), 'backend/src/main/resources/seed/catalog.json'), 'utf8'));
const migration = readFileSync(resolve(process.cwd(), 'backend/src/main/resources/db/migration/V2__seed_categories.sql'), 'utf8');

// The same rules the backend's ImportValidator enforces (see backend/.../CatalogRules.java).
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const RESERVED = ['featured', 'popular', 'recent', 'categories', 'facets', 'stats'];

function backendProblems(item) {
  const problems = [];
  if (!SLUG.test(item.slug) || item.slug.length > 60) problems.push('slug');
  if (RESERVED.includes(item.slug)) problems.push('reserved slug');
  if (!item.name || item.name.length > 60) problems.push('name');
  if (item.description.length < 20 || item.description.length > 300) problems.push('description');
  if (!CATEGORY_NAMES.includes(item.category)) problems.push('category');
  if (!LICENSES.includes(item.license)) problems.push('license');
  if (!PREVIEW_TYPES.includes(item.previewType)) problems.push('previewType');
  if (item.tags.length > 8 || item.tags.some((tag) => tag.length > 40)) problems.push('tags');
  if (!item.code.html.trim()) problems.push('code.html');
  const keys = { HTML: 'html', CSS: 'css', JavaScript: 'javascript', React: 'react' };
  for (const [framework, key] of Object.entries(keys)) {
    const listed = item.frameworks.includes(framework);
    const present = (item.code[key] ?? '').trim() !== '';
    if (listed !== present) problems.push(`framework ${framework} vs code`);
    if ((item.code[key] ?? '').length > LIMITS.codeChars) problems.push(`code.${key} too long`);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(item.createdAt)) problems.push('createdAt');
  return problems;
}

describe('seed file for the backend', () => {
  it('is the import envelope', () => {
    expect(seed.format).toBe('devlayers-components');
    expect(seed.version).toBe(1);
  });

  it('contains every bundled component, unchanged', () => {
    expect(seed.components).toHaveLength(catalog.length);
    for (const entry of catalog) {
      const exported = seed.components.find((item) => item.slug === entry.slug);
      expect(exported, entry.slug).toBeTruthy();
      expect(exported).toMatchObject({
        id: entry.id,
        name: entry.name,
        description: entry.description,
        category: entry.category,
        frameworks: entry.frameworks,
        tags: entry.tags,
        popularity: entry.popularity,
        featured: Boolean(entry.featured),
        previewType: entry.previewType,
        code: { html: entry.code.html, css: entry.code.css, javascript: entry.code.javascript, react: entry.code.react },
      });
    }
  });

  it('passes both the frontend and the backend validation rules', () => {
    for (const item of seed.components) {
      expect(backendProblems(item), item.slug).toEqual([]);
      expect(validateEntry({ ...item }), item.slug).toEqual([]);
    }
  });

  it('has unique ids and slugs', () => {
    expect(new Set(seed.components.map((item) => item.id)).size).toBe(seed.components.length);
    expect(new Set(seed.components.map((item) => item.slug)).size).toBe(seed.components.length);
  });
});

describe('database categories', () => {
  it('migration V2 creates exactly the frontend categories (names and slugs)', () => {
    const rows = [...migration.matchAll(/VALUES \('([^']+)', '([^']+)'/g)].map((match) => ({ name: match[1], slug: match[2] }));
    expect(rows.map((row) => row.name)).toEqual(CATEGORY_NAMES);
    for (const row of rows) expect(row.slug).toBe(row.name.toLowerCase().replace(/\s+/g, '-'));
  });
});

describe('Studio export is accepted by the backend contract', () => {
  it('a component built by the Studio validates against the backend rules', () => {
    const draft = {
      ...emptyDraft(),
      name: 'Glass Card',
      slug: 'glass-card',
      description: 'A translucent card with a blurred backdrop and soft border.',
      category: 'Cards',
      tags: 'glass, modern',
      code: { html: '<div>Hi</div>', css: 'div{}', javascript: '', react: '' },
    };
    const component = toComponent(draft, { id: 'local-abc123def456', createdAt: '2026-12-15' });
    const payload = buildExportPayload([component]);
    expect(payload.format).toBe('devlayers-components');
    expect(payload.version).toBe(1);
    expect(payload.components[0]).not.toHaveProperty('source');
    expect(backendProblems(payload.components[0])).toEqual([]);
    expect(Object.keys(payload.components[0]).sort()).toEqual(
      ['author', 'category', 'code', 'createdAt', 'description', 'featured', 'frameworks', 'id', 'license', 'name', 'popularity', 'previewType', 'slug', 'tags'],
    );
  });
});
