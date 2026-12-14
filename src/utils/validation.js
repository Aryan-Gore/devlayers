import { CATEGORY_NAMES } from '../data/categories';
import { FRAMEWORKS, FRAMEWORK_NAMES } from '../data/frameworks';
import { PREVIEW_TYPES } from '../data/previewProfiles';

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const TAG_PATTERN = /^[a-z0-9][a-z0-9-]{0,29}$/;

const STRING_FIELDS = ['id', 'slug', 'name', 'description', 'category', 'author', 'license'];

const isNonEmptyString = (value) => typeof value === 'string' && value.trim() !== '';

function isIsoDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
}

/**
 * Validates ONE catalog entry. Returns a list of human-readable problems
 * (empty array = valid). Pure: does not look at other entries.
 */
export function validateComponent(entry) {
  const problems = [];

  if (!entry || typeof entry !== 'object') return ['entry is not an object'];

  for (const field of STRING_FIELDS) {
    if (!isNonEmptyString(entry[field])) problems.push(`${field} is required`);
  }

  if (isNonEmptyString(entry.slug) && !SLUG_PATTERN.test(entry.slug)) {
    problems.push('slug must be lowercase kebab-case');
  }
  if (isNonEmptyString(entry.name) && entry.name.length > 60) problems.push('name is longer than 60 characters');
  if (isNonEmptyString(entry.description) && entry.description.trim().length < 20) {
    problems.push('description is too short to be meaningful (min 20 characters)');
  }
  if (isNonEmptyString(entry.category) && !CATEGORY_NAMES.includes(entry.category)) {
    problems.push(`unknown category "${entry.category}"`);
  }

  if (!isIsoDate(entry.createdAt)) problems.push('createdAt must be a valid YYYY-MM-DD date');
  if (!Number.isInteger(entry.popularity) || entry.popularity < 0) problems.push('popularity must be a non-negative integer');
  if (typeof entry.featured !== 'boolean') problems.push('featured must be a boolean');
  if (!PREVIEW_TYPES.includes(entry.previewType)) problems.push(`previewType must be one of: ${PREVIEW_TYPES.join(', ')}`);

  if (!Array.isArray(entry.tags) || entry.tags.length === 0) {
    problems.push('tags must be a non-empty array');
  } else {
    if (entry.tags.length > 8) problems.push('at most 8 tags are allowed');
    if (new Set(entry.tags).size !== entry.tags.length) problems.push('tags contain duplicates');
    for (const tag of entry.tags) {
      if (typeof tag !== 'string' || !TAG_PATTERN.test(tag)) problems.push(`invalid tag "${tag}" (lowercase letters, digits, hyphens)`);
    }
  }

  // --- frameworks must match the code that actually exists -----------------
  const code = entry.code && typeof entry.code === 'object' ? entry.code : null;
  if (!code) {
    problems.push('code is required');
  }

  if (!Array.isArray(entry.frameworks) || entry.frameworks.length === 0) {
    problems.push('frameworks must be a non-empty array');
  } else {
    if (new Set(entry.frameworks).size !== entry.frameworks.length) problems.push('frameworks contain duplicates');
    for (const name of entry.frameworks) {
      if (!FRAMEWORK_NAMES.includes(name)) problems.push(`unknown framework "${name}"`);
    }
  }

  if (code && Array.isArray(entry.frameworks)) {
    for (const framework of FRAMEWORKS) {
      const advertised = entry.frameworks.includes(framework.name);
      const present = isNonEmptyString(code[framework.codeKey]);
      if (advertised && !present) problems.push(`advertises ${framework.name} but code.${framework.codeKey} is empty`);
      if (!advertised && present) problems.push(`has code.${framework.codeKey} but does not advertise ${framework.name}`);
    }
    if (!isNonEmptyString(code.html)) problems.push('code.html is required (it drives the sandboxed preview)');
  }

  return problems;
}

/**
 * Validates the whole catalog: every entry plus cross-entry uniqueness of
 * `id` and `slug`. Returns the valid entries and a list of rejected ones.
 */
export function validateCatalog(entries) {
  const valid = [];
  const errors = [];
  const ids = new Set();
  const slugs = new Set();

  for (const entry of entries) {
    const messages = validateComponent(entry);
    if (entry?.id && ids.has(entry.id)) messages.push(`duplicate id "${entry.id}"`);
    if (entry?.slug && slugs.has(entry.slug)) messages.push(`duplicate slug "${entry.slug}"`);

    if (messages.length) {
      errors.push({ slug: entry?.slug ?? '(unknown)', messages });
    } else {
      ids.add(entry.id);
      slugs.add(entry.slug);
      valid.push(entry);
    }
  }

  return { valid, errors };
}
