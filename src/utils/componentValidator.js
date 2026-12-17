/**
 * Studio validation. Pure functions, no storage and no React.
 *
 * `validateDraft` checks what the owner typed into the form and returns
 * messages KEYED BY FIELD, so the UI can show them inline next to the input.
 * It never changes or drops the draft. `toComponent` builds a catalog entry
 * from a valid draft, and the result is re-checked with the same
 * `validateComponent` the built-in catalog uses, so local and built-in
 * components obey exactly one schema.
 */
import { CATEGORY_NAMES } from '../data/categories';
import { FRAMEWORKS } from '../data/frameworks';
import { PREVIEW_TYPES } from '../data/previewProfiles';
import { SLUG_PATTERN, TAG_PATTERN, validateComponent } from './validation';

export const LICENSES = ['MIT', 'Apache-2.0', 'BSD-3-Clause', 'ISC', 'CC0-1.0', 'Unlicense'];
export const DEFAULT_LICENSE = 'MIT';
export const LOCAL_AUTHOR = 'You';
/** Ids double as favorites keys, so they must also satisfy the favorites store's id pattern. */
export const ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/i;

export const LIMITS = {
  name: 60,
  slug: 60,
  descriptionMin: 20,
  descriptionMax: 300,
  tags: 8,
  codeChars: 60000,
};

/** "Glass Card!" -> "glass-card" */
export function slugify(text) {
  return String(text ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, LIMITS.slug)
    .replace(/-+$/g, '');
}

/** "Modern, Dark mode ,modern" -> ['modern', 'dark-mode']  (trim, lowercase, spaces to hyphens, de-duplicate) */
export function parseTags(input) {
  const raw = Array.isArray(input) ? input : String(input ?? '').split(',');
  const tags = raw.map((tag) => String(tag).trim().toLowerCase().replace(/\s+/g, '-')).filter(Boolean);
  return [...new Set(tags)];
}

export function emptyDraft() {
  return {
    name: '',
    slug: '',
    description: '',
    category: '',
    frameworks: ['HTML', 'CSS'],
    tags: '',
    license: DEFAULT_LICENSE,
    previewType: 'card',
    code: { html: '', css: '', javascript: '', react: '' },
  };
}

export function draftFromComponent(component) {
  return {
    name: component.name,
    slug: component.slug,
    description: component.description,
    category: component.category,
    frameworks: [...component.frameworks],
    tags: component.tags.join(', '),
    license: component.license,
    previewType: component.previewType,
    code: { html: '', css: '', javascript: '', react: '', ...component.code },
  };
}

const isBlank = (value) => typeof value !== 'string' || value.trim() === '';

/**
 * @param {object} draft
 * @param {{takenSlugs?: Map<string,string>, takenIds?: Map<string,string>, currentId?: string}} [context]
 *        takenSlugs: slug -> 'built-in' | 'local' (who owns it). currentId: the component being edited.
 * @returns {{errors: Record<string,string>, valid: boolean, messages: {field: string, message: string}[]}}
 */
export function validateDraft(draft, { takenSlugs = new Map(), currentId = null, ownerOf = () => null } = {}) {
  const errors = {};
  const add = (field, message) => {
    errors[field] ??= message;
  };

  // --- name / slug / description -------------------------------------------------
  if (isBlank(draft.name)) add('name', 'Enter a name for the component.');
  else if (draft.name.trim().length > LIMITS.name) add('name', `Keep the name to ${LIMITS.name} characters or fewer.`);

  if (isBlank(draft.slug)) add('slug', 'Enter a slug. It becomes the URL: /components/your-slug.');
  else if (draft.slug.length > LIMITS.slug) add('slug', `Keep the slug to ${LIMITS.slug} characters or fewer.`);
  else if (!SLUG_PATTERN.test(draft.slug)) add('slug', 'Use lowercase letters, digits and single hyphens only, e.g. "glass-card".');
  else {
    const owner = takenSlugs.get(draft.slug);
    const isSelf = owner === 'local' && currentId !== null && ownerOf(draft.slug) === currentId;
    if (owner && !isSelf) {
      add('slug', owner === 'built-in' ? 'This slug belongs to a built-in component. Choose a different one.' : 'You already have a component with this slug. Choose a different one.');
    }
  }

  const description = String(draft.description ?? '').trim();
  if (!description) add('description', 'Describe what the component does.');
  else if (description.length < LIMITS.descriptionMin) add('description', `Write at least ${LIMITS.descriptionMin} characters (currently ${description.length}).`);
  else if (description.length > LIMITS.descriptionMax) add('description', `Keep the description to ${LIMITS.descriptionMax} characters or fewer (currently ${description.length}).`);

  // --- choices --------------------------------------------------------------------
  if (isBlank(draft.category)) add('category', 'Choose a category.');
  else if (!CATEGORY_NAMES.includes(draft.category)) add('category', 'Choose one of the listed categories.');

  if (!LICENSES.includes(draft.license)) add('license', 'Choose one of the listed licenses.');
  if (!PREVIEW_TYPES.includes(draft.previewType)) add('previewType', 'Choose one of the listed preview types.');

  // --- tags -----------------------------------------------------------------------
  const tags = parseTags(draft.tags);
  if (tags.length === 0) add('tags', 'Add at least one tag, separated by commas.');
  else if (tags.length > LIMITS.tags) add('tags', `Use at most ${LIMITS.tags} tags (you have ${tags.length}).`);
  else {
    const bad = tags.find((tag) => !TAG_PATTERN.test(tag));
    if (bad) add('tags', `"${bad}" isn't a valid tag. Use letters, digits and hyphens (max 30 characters).`);
  }

  // --- frameworks and their code ----------------------------------------------------
  const frameworks = Array.isArray(draft.frameworks) ? draft.frameworks : [];
  if (frameworks.length === 0) {
    add('frameworks', 'Select at least one framework.');
  } else if (!frameworks.includes('HTML')) {
    add('frameworks', 'HTML is required: the live preview and the sandboxed iframe run the HTML/CSS/JavaScript version.');
  }

  const code = draft.code ?? {};
  for (const framework of FRAMEWORKS) {
    const selected = frameworks.includes(framework.name);
    const text = code[framework.codeKey] ?? '';
    const field = `code.${framework.codeKey}`;

    if (text.length > LIMITS.codeChars) add(field, `${framework.name} code is too long (max ${LIMITS.codeChars.toLocaleString('en-US')} characters).`);
    else if (selected && isBlank(text)) add(field, `${framework.name} is selected but its code is empty. Add the code, or deselect ${framework.name}.`);
    else if (!selected && !isBlank(text)) add(field, `This tab has code but ${framework.name} isn't selected. Select ${framework.name}, or clear the tab.`);
  }

  const messages = Object.entries(errors).map(([field, message]) => ({ field, message }));
  return { errors, valid: messages.length === 0, messages };
}

/** Builds a catalog entry from a VALID draft. Identity/date fields come from the caller. */
export function toComponent(draft, { id, createdAt, popularity = 0, featured = false, author = LOCAL_AUTHOR }) {
  const code = {};
  for (const framework of FRAMEWORKS) {
    const text = (draft.code?.[framework.codeKey] ?? '').replace(/\r\n/g, '\n').trim();
    code[framework.codeKey] = draft.frameworks.includes(framework.name) ? text : '';
  }

  return {
    id,
    name: draft.name.trim(),
    slug: draft.slug,
    description: draft.description.trim(),
    category: draft.category,
    frameworks: FRAMEWORKS.filter((framework) => draft.frameworks.includes(framework.name)).map((framework) => framework.name),
    tags: parseTags(draft.tags),
    author,
    license: draft.license,
    createdAt,
    popularity,
    featured,
    previewType: draft.previewType,
    code,
  };
}

/** The shared catalog validator, plus the Studio-only rules (license list). */
export function validateEntry(entry) {
  const problems = validateComponent(entry);
  if (entry && !LICENSES.includes(entry.license)) problems.push(`license must be one of: ${LICENSES.join(', ')}`);
  for (const framework of FRAMEWORKS) {
    const text = entry?.code?.[framework.codeKey];
    if (typeof text === 'string' && text.length > LIMITS.codeChars) problems.push(`code.${framework.codeKey} is too long`);
  }
  return problems;
}
