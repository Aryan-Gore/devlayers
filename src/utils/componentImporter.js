/**
 * JSON import: parse -> validate -> review. Nothing is saved or executed here.
 *
 * Accepted files: a single component object, an array of components, or the
 * export envelope { format: 'devlayers-components', version: 1, components: [...] }.
 * Only the documented fields are copied from the file, so unexpected keys
 * (including __proto__) are ignored, and code is treated as inert text.
 */
import { FRAMEWORKS } from '../data/frameworks';
import { EXPORT_FORMAT, EXPORT_VERSION } from './componentExporter';
import { ID_PATTERN, LOCAL_AUTHOR, parseTags, slugify, validateEntry } from './componentValidator';

export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
export const MAX_IMPORT_COUNT = 100;

const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const asString = (value) => (typeof value === 'string' ? value : '');
const today = () => new Date().toISOString().slice(0, 10);

/** @returns {{ok: true, items: unknown[]} | {ok: false, error: string}} */
export function parseImportText(text) {
  if (typeof text !== 'string' || text.trim() === '') return { ok: false, error: 'The file is empty.' };
  if (text.length > MAX_IMPORT_BYTES) return { ok: false, error: 'The file is larger than 2 MB. Split it into smaller files.' };

  let data;
  try {
    data = JSON.parse(text);
  } catch (error) {
    return { ok: false, error: `This is not valid JSON (${error.message}).` };
  }

  let items;
  if (Array.isArray(data)) {
    items = data;
  } else if (isPlainObject(data) && 'components' in data) {
    if (data.format !== undefined && data.format !== EXPORT_FORMAT) {
      return { ok: false, error: `Unrecognised file format "${String(data.format).slice(0, 40)}". Expected "${EXPORT_FORMAT}".` };
    }
    if (data.version !== undefined && (!Number.isInteger(data.version) || data.version > EXPORT_VERSION)) {
      return { ok: false, error: `This file uses export version ${String(data.version).slice(0, 10)}, which this app can't read (supported: ${EXPORT_VERSION}).` };
    }
    if (!Array.isArray(data.components)) return { ok: false, error: '"components" must be an array.' };
    items = data.components;
  } else if (isPlainObject(data)) {
    items = [data];
  } else {
    return { ok: false, error: 'Expected a component object, an array of components, or an export file.' };
  }

  if (items.length === 0) return { ok: false, error: 'The file contains no components.' };
  if (items.length > MAX_IMPORT_COUNT) return { ok: false, error: `The file has ${items.length} components. The limit is ${MAX_IMPORT_COUNT} per import.` };
  return { ok: true, items };
}

/** Copies only known fields, applies defaults for optional ones. Never copies unknown keys. */
export function normalizeImported(raw) {
  const source = isPlainObject(raw) ? raw : {};
  const rawCode = isPlainObject(source.code) ? source.code : {};
  const code = {};
  for (const framework of FRAMEWORKS) code[framework.codeKey] = asString(rawCode[framework.codeKey]).replace(/\r\n/g, '\n').trim();

  return {
    id: ID_PATTERN.test(asString(source.id).trim()) ? asString(source.id).trim() : '',
    name: asString(source.name).trim(),
    slug: asString(source.slug).trim(),
    description: asString(source.description).trim(),
    category: asString(source.category).trim(),
    frameworks: Array.isArray(source.frameworks) ? source.frameworks.filter((name) => typeof name === 'string') : [],
    tags: Array.isArray(source.tags) ? parseTags(source.tags.filter((tag) => typeof tag === 'string')) : [],
    author: asString(source.author).trim() || LOCAL_AUTHOR,
    license: asString(source.license).trim(),
    createdAt: asString(source.createdAt).trim() || today(),
    popularity: Number.isInteger(source.popularity) && source.popularity >= 0 ? source.popularity : 0,
    featured: source.featured === true,
    previewType: asString(source.previewType).trim(),
    code,
  };
}

/** "card" taken -> "card-copy" -> "card-copy-2" ... */
export function makeUniqueSlug(slug, taken) {
  const base = slugify(slug) || 'component';
  if (!taken.has(base)) return base;
  const copy = `${base}-copy`.slice(0, 60);
  if (!taken.has(copy)) return copy;
  for (let n = 2; n < 1000; n += 1) {
    const candidate = `${copy.slice(0, 56)}-${n}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${base}-${Date.now()}`.slice(0, 60);
}

/**
 * Validates parsed items and detects duplicates, WITHOUT saving anything.
 *
 * @param {unknown[]} items
 * @param {{takenSlugs: Map<string,string>, takenIds: Map<string,string>, makeId: () => string}} context
 * @returns {{index: number, name: string, slug: string, status: 'ok'|'conflict'|'invalid',
 *            problems: string[], conflicts: string[], component: object|null}[]}
 */
export function reviewImport(items, { takenSlugs, takenIds, makeId }) {
  const seenSlugs = new Set();
  const seenIds = new Set();

  return items.map((raw, index) => {
    const component = normalizeImported(raw);
    const label = component.name || `Item ${index + 1}`;

    // Validate with a placeholder id so a missing id doesn't count as a schema error.
    const problems = validateEntry({ ...component, id: component.id || 'pending-id' });
    if (problems.length) return { index, name: label, slug: component.slug, status: 'invalid', problems, conflicts: [], component: null };

    const conflicts = [];
    if (takenSlugs.has(component.slug)) conflicts.push(takenSlugs.get(component.slug) === 'built-in' ? `slug "${component.slug}" belongs to a built-in component` : `slug "${component.slug}" already exists in your components`);
    else if (seenSlugs.has(component.slug)) conflicts.push(`slug "${component.slug}" appears more than once in this file`);

    if (component.id) {
      if (takenIds.has(component.id)) conflicts.push(`id "${component.id}" already exists`);
      else if (seenIds.has(component.id)) conflicts.push(`id "${component.id}" appears more than once in this file`);
    }

    seenSlugs.add(component.slug);
    if (component.id) seenIds.add(component.id);

    const ready = { ...component, id: conflicts.length || !component.id ? makeId() : component.id };
    return {
      index,
      name: label,
      slug: component.slug,
      status: conflicts.length ? 'conflict' : 'ok',
      problems: [],
      conflicts,
      // For a conflict this is the entry as it would look if imported as a copy.
      component: conflicts.length ? { ...ready, slug: makeUniqueSlug(component.slug, new Set([...takenSlugs.keys(), ...seenSlugs])) } : ready,
    };
  });
}
