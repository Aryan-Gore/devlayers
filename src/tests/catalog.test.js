import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { catalog, catalogErrors } from '../data/components';
import { CATEGORY_NAMES } from '../data/categories';
import { FRAMEWORKS } from '../data/frameworks';
import { validateCatalog, validateComponent } from '../utils/validation';

const sample = () => structuredClone(catalog[0]);

describe('catalog data', () => {
  it('has no invalid entries', () => {
    expect(catalogErrors).toEqual([]);
  });

  it('contains at least 30 components', () => {
    expect(catalog.length).toBeGreaterThanOrEqual(30);
  });

  it('has unique ids and slugs', () => {
    expect(new Set(catalog.map((c) => c.id)).size).toBe(catalog.length);
    expect(new Set(catalog.map((c) => c.slug)).size).toBe(catalog.length);
  });

  it('uses every one of the 12 categories at least once', () => {
    const used = new Set(catalog.map((c) => c.category));
    expect(CATEGORY_NAMES.filter((name) => !used.has(name))).toEqual([]);
    expect(CATEGORY_NAMES).toHaveLength(12);
  });

  it('only advertises frameworks that have code, and has code only for advertised frameworks', () => {
    for (const entry of catalog) {
      for (const fw of FRAMEWORKS) {
        const advertised = entry.frameworks.includes(fw.name);
        const hasCode = entry.code[fw.codeKey].trim() !== '';
        expect(hasCode, `${entry.slug} ${fw.name}`).toBe(advertised);
      }
    }
  });

  it('every component ships a real React implementation', () => {
    for (const entry of catalog) {
      expect(entry.frameworks, entry.slug).toContain('React');
      expect(entry.code.react, entry.slug).toMatch(/export default function/);
    }
  });

  it('has meaningful, non-duplicated descriptions', () => {
    const descriptions = catalog.map((c) => c.description);
    expect(new Set(descriptions).size).toBe(descriptions.length);
    descriptions.forEach((d) => expect(d.length).toBeGreaterThanOrEqual(30));
  });

  it('vanilla JavaScript snippets are syntactically valid', () => {
    for (const entry of catalog.filter((c) => c.code.javascript)) {
      expect(() => new vm.Script(entry.code.javascript), entry.slug).not.toThrow();
    }
  });

  it('vanilla scripts run against their own markup without throwing', () => {
    // jsdom has no layout or real timers we care about; this catches broken selectors and typos.
    for (const entry of catalog.filter((c) => c.code.javascript)) {
      document.body.innerHTML = entry.code.html;
      expect(() => new Function(entry.code.javascript)(), entry.slug).not.toThrow();
    }
    document.body.innerHTML = '';
  });
});

describe('validateComponent', () => {
  it('accepts a valid entry', () => {
    expect(validateComponent(sample())).toEqual([]);
  });

  it('reports every missing required field', () => {
    const problems = validateComponent({});
    for (const field of ['id', 'slug', 'name', 'description', 'category', 'author', 'license']) {
      expect(problems).toContain(`${field} is required`);
    }
  });

  it('rejects an unknown category', () => {
    expect(validateComponent({ ...sample(), category: 'Dropdowns' }).join()).toMatch(/unknown category/);
  });

  it('rejects a bad slug', () => {
    expect(validateComponent({ ...sample(), slug: 'Bad Slug' }).join()).toMatch(/kebab-case/);
  });

  it('rejects an advertised framework with no code', () => {
    const entry = sample();
    entry.code.react = '';
    expect(validateComponent(entry).join()).toMatch(/advertises React but code.react is empty/);
  });

  it('rejects code that is not advertised', () => {
    const entry = sample();
    entry.frameworks = entry.frameworks.filter((f) => f !== 'CSS');
    expect(validateComponent(entry).join()).toMatch(/has code.css but does not advertise CSS/);
  });

  it('rejects unknown and duplicate frameworks', () => {
    const entry = sample();
    entry.frameworks = [...entry.frameworks, 'Vue', 'HTML'];
    const text = validateComponent(entry).join();
    expect(text).toMatch(/unknown framework "Vue"/);
    expect(text).toMatch(/frameworks contain duplicates/);
  });

  it('rejects bad dates, popularity, previewType and tags', () => {
    const text = validateComponent({
      ...sample(),
      createdAt: '12/10/2026',
      popularity: -1,
      previewType: 'huge',
      featured: 'yes',
      tags: ['OK tag', 'dup', 'dup'],
    }).join();
    expect(text).toMatch(/createdAt/);
    expect(text).toMatch(/popularity/);
    expect(text).toMatch(/previewType/);
    expect(text).toMatch(/featured/);
    expect(text).toMatch(/invalid tag/);
    expect(text).toMatch(/duplicates/);
  });
});

describe('validateCatalog', () => {
  it('rejects duplicate ids and slugs and keeps the first entry', () => {
    const a = sample();
    const b = { ...sample(), name: 'Other' };
    const { valid, errors } = validateCatalog([a, b]);
    expect(valid).toHaveLength(1);
    expect(errors).toHaveLength(1);
    expect(errors[0].messages.join()).toMatch(/duplicate id/);
    expect(errors[0].messages.join()).toMatch(/duplicate slug/);
  });
});
