import { describe, expect, it } from 'vitest';
import { catalog } from '../data/components';
import { createLocalComponentStore, deleteLocalComponent, duplicateLocalComponent, importLocalComponents, LOCAL_COMPONENTS_KEY, saveLocalComponent } from '../services/localComponentService';
import { emptyDraft, parseTags, slugify, validateDraft } from '../utils/componentValidator';
import { MAX_IMPORT_COUNT, parseImportText, reviewImport } from '../utils/componentImporter';
import { buildExportPayload, exportFileName, serializeExport } from '../utils/componentExporter';
import { buildPreviewDocument, PREVIEW_CSP } from '../utils/previewDocument';

/** An in-memory Storage so each test gets its own isolated "browser". */
const memoryStorage = (initial = {}) => {
  const data = { ...initial };
  return { getItem: (key) => data[key] ?? null, setItem: (key, value) => { data[key] = String(value); }, removeItem: (key) => delete data[key], data };
};
const newStore = (storage = memoryStorage()) => ({ storage, store: createLocalComponentStore(() => storage) });

const validDraft = (over = {}) => ({
  ...emptyDraft(),
  name: 'Glass Card',
  slug: 'glass-card',
  description: 'A translucent card with a blurred backdrop and soft border.',
  category: 'Cards',
  frameworks: ['HTML', 'CSS'],
  tags: 'glass, modern',
  code: { html: '<div class="glass">Hi</div>', css: '.glass{padding:16px}', javascript: '', react: '' },
  ...over,
});

describe('slugify and tags', () => {
  it('slugifies names', () => {
    expect(slugify('Glass Card!')).toBe('glass-card');
    expect(slugify('  Crème brûlée  ')).toBe('creme-brulee');
    expect(slugify('***')).toBe('');
  });
  it('parses tags: trims, lowercases, hyphenates, de-duplicates', () => {
    expect(parseTags(' Modern, Dark mode ,modern,, ')).toEqual(['modern', 'dark-mode']);
  });
});

describe('draft validation', () => {
  it('requires the core fields, with helpful messages', () => {
    const { errors, valid } = validateDraft(emptyDraft());
    expect(valid).toBe(false);
    for (const field of ['name', 'slug', 'description', 'category', 'tags', 'code.html', 'code.css']) expect(errors[field], field).toBeTruthy();
  });
  it('accepts a valid draft', () => {
    expect(validateDraft(validDraft()).valid).toBe(true);
  });
  it('requires at least one framework, and HTML', () => {
    expect(validateDraft(validDraft({ frameworks: [] })).errors.frameworks).toMatch(/at least one/i);
    expect(validateDraft(validDraft({ frameworks: ['CSS'], code: { html: '', css: 'a{}', javascript: '', react: '' } })).errors.frameworks).toMatch(/HTML is required/);
  });
  it('requires code for every selected framework and rejects code for unselected ones', () => {
    const missing = validateDraft(validDraft({ frameworks: ['HTML', 'CSS', 'React'] }));
    expect(missing.errors['code.react']).toMatch(/React is selected but its code is empty/);
    const extra = validateDraft(validDraft({ code: { html: '<p>x</p>', css: 'a{}', javascript: 'let a = 1', react: '' } }));
    expect(extra.errors['code.javascript']).toMatch(/JavaScript isn't selected/);
  });
  it('validates lengths and allowed values', () => {
    expect(validateDraft(validDraft({ name: 'x'.repeat(61) })).errors.name).toMatch(/60/);
    expect(validateDraft(validDraft({ description: 'too short' })).errors.description).toMatch(/at least 20/);
    expect(validateDraft(validDraft({ slug: 'Bad Slug' })).errors.slug).toMatch(/lowercase/);
    expect(validateDraft(validDraft({ category: 'Nope' })).errors.category).toBeTruthy();
    expect(validateDraft(validDraft({ license: 'WTFPL' })).errors.license).toBeTruthy();
    expect(validateDraft(validDraft({ previewType: 'huge' })).errors.previewType).toBeTruthy();
    expect(validateDraft(validDraft({ tags: 'a,b,c,d,e,f,g,h,i' })).errors.tags).toMatch(/at most 8/);
    expect(validateDraft(validDraft({ tags: 'ok, bad!tag' })).errors.tags).toMatch(/bad!tag/);
  });
  it('flags slugs owned by built-in or other local components, but not the component being edited', () => {
    const takenSlugs = new Map([['accordion', 'built-in'], ['mine', 'local']]);
    expect(validateDraft(validDraft({ slug: 'accordion' }), { takenSlugs }).errors.slug).toMatch(/built-in/);
    expect(validateDraft(validDraft({ slug: 'mine' }), { takenSlugs, ownerOf: () => 'local-1' }).errors.slug).toMatch(/already have/);
    expect(validateDraft(validDraft({ slug: 'mine' }), { takenSlugs, currentId: 'local-1', ownerOf: () => 'local-1' }).valid).toBe(true);
  });
});

describe('local store: create, edit, duplicate, delete', () => {
  it('creates a component with a stable unique id', async () => {
    const { store } = newStore();
    const result = await saveLocalComponent(validDraft(), { store });
    expect(result.ok).toBe(true);
    expect(result.component).toMatchObject({ name: 'Glass Card', slug: 'glass-card', source: 'local', author: 'You', popularity: 0, featured: false });
    expect(result.component.id).toMatch(/^local-[a-z0-9]{12}$/);
    expect(store.getSnapshot()).toHaveLength(1);
  });
  it('never overwrites a built-in slug, and never writes anything when validation fails', async () => {
    const { store, storage } = newStore();
    const clash = await saveLocalComponent(validDraft({ slug: catalog[0].slug }), { store });
    expect(clash.ok).toBe(false);
    expect(clash.errors.slug).toMatch(/built-in/);
    expect(storage.data[LOCAL_COMPONENTS_KEY]).toBeUndefined();
    expect(store.getSnapshot()).toHaveLength(0);
  });
  it('rejects duplicate local slugs', async () => {
    const { store } = newStore();
    await saveLocalComponent(validDraft(), { store });
    const second = await saveLocalComponent(validDraft({ name: 'Other' }), { store });
    expect(second.ok).toBe(false);
    expect(second.errors.slug).toMatch(/already have/);
  });
  it('edits in place: keeps id and createdAt, may keep its own slug, and rejects another component’s slug', async () => {
    const { store } = newStore();
    const a = (await saveLocalComponent(validDraft(), { store })).component;
    const b = (await saveLocalComponent(validDraft({ name: 'B', slug: 'b-card' }), { store })).component;

    const edited = await saveLocalComponent(validDraft({ name: 'Glass Card v2' }), { id: a.id, store });
    expect(edited.ok).toBe(true);
    expect(edited.component).toMatchObject({ id: a.id, createdAt: a.createdAt, name: 'Glass Card v2', slug: 'glass-card' });
    expect(store.getSnapshot()).toHaveLength(2);

    const clash = await saveLocalComponent(validDraft({ slug: b.slug }), { id: a.id, store });
    expect(clash.ok).toBe(false);
  });
  it('duplicates with a fresh id and a unique slug (repeatedly)', async () => {
    const { store } = newStore();
    const original = (await saveLocalComponent(validDraft(), { store })).component;
    const first = await duplicateLocalComponent(original.id, store);
    expect(first.ok).toBe(true);
    const second = await duplicateLocalComponent(original.id, store);
    const all = store.getSnapshot();
    expect(second.ok).toBe(true);
    expect(new Set(all.map((c) => c.id)).size).toBe(all.length);
    expect(new Set(all.map((c) => c.slug)).size).toBe(all.length);
    expect(all.some((c) => c.name === 'Glass Card (copy)' && c.slug === 'glass-card-copy')).toBe(true);
    expect(all.some((c) => c.slug === 'glass-card-copy-2')).toBe(true);
  });
  it('deletes only the requested component', async () => {
    const { store } = newStore();
    const a = (await saveLocalComponent(validDraft(), { store })).component;
    await saveLocalComponent(validDraft({ name: 'B', slug: 'b-card' }), { store });
    expect(deleteLocalComponent(a.id, store).ok).toBe(true);
    expect(store.getSnapshot().map((c) => c.slug)).toEqual(['b-card']);
    expect(deleteLocalComponent(a.id, store).ok).toBe(false);
  });
});

describe('local persistence', () => {
  it('survives a "refresh" (new store instance over the same storage)', async () => {
    const { store, storage } = newStore();
    await saveLocalComponent(validDraft(), { store });
    const reloaded = createLocalComponentStore(() => storage);
    expect(reloaded.getSnapshot().map((c) => c.slug)).toEqual(['glass-card']);
    expect(reloaded.getSnapshot()[0].source).toBe('local');
    expect(JSON.parse(storage.data[LOCAL_COMPONENTS_KEY])[0].source).toBeUndefined(); // internal flag is not persisted
  });
  it('ignores malformed JSON and wrong shapes', () => {
    expect(createLocalComponentStore(() => memoryStorage({ [LOCAL_COMPONENTS_KEY]: '{oops' })).getSnapshot()).toEqual([]);
    expect(createLocalComponentStore(() => memoryStorage({ [LOCAL_COMPONENTS_KEY]: '{"a":1}' })).getSnapshot()).toEqual([]);
  });
  it('drops invalid and duplicate stored entries and reports how many', async () => {
    const { store, storage } = newStore();
    const good = (await saveLocalComponent(validDraft(), { store })).component;
    const stored = JSON.parse(storage.data[LOCAL_COMPONENTS_KEY]);
    storage.data[LOCAL_COMPONENTS_KEY] = JSON.stringify([stored[0], stored[0], { ...good, id: 'x', slug: 'NOT valid' }, 42, null, { name: 'junk' }]);
    const reloaded = createLocalComponentStore(() => storage);
    expect(reloaded.getSnapshot()).toHaveLength(1);
    expect(reloaded.getLoadReport().dropped).toBe(5);
  });
  it('keeps working in memory (and says so) when storage is unavailable', async () => {
    const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    const store = createLocalComponentStore(() => broken);
    const result = await saveLocalComponent(validDraft(), { store });
    expect(result).toMatchObject({ ok: true, persisted: false });
    expect(store.isPersistent()).toBe(false);
    expect(store.getSnapshot()).toHaveLength(1);
  });
});

describe('import', () => {
  const ctx = (taken = {}) => ({ takenSlugs: new Map(Object.entries(taken)), takenIds: new Map(), makeId: () => 'local-generated01' });
  const sample = () => ({ name: 'Glass Card', slug: 'glass-card', description: 'A translucent card with a blurred backdrop.', category: 'Cards', frameworks: ['HTML', 'CSS'], tags: ['glass'], license: 'MIT', previewType: 'card', code: { html: '<p>x</p>', css: 'p{}' } });

  it('rejects invalid JSON, wrong shapes, empty and oversize input with clear messages', () => {
    expect(parseImportText('{nope')).toMatchObject({ ok: false, error: expect.stringMatching(/not valid JSON/) });
    expect(parseImportText('')).toMatchObject({ ok: false });
    expect(parseImportText('42')).toMatchObject({ ok: false });
    expect(parseImportText('[]')).toMatchObject({ ok: false, error: expect.stringMatching(/no components/) });
    expect(parseImportText(JSON.stringify({ format: 'other', components: [] }))).toMatchObject({ ok: false, error: expect.stringMatching(/Unrecognised/) });
    expect(parseImportText(JSON.stringify({ format: 'devlayers-components', version: 99, components: [sample()] }))).toMatchObject({ ok: false, error: expect.stringMatching(/version/) });
    expect(parseImportText(JSON.stringify(Array(MAX_IMPORT_COUNT + 1).fill(sample())))).toMatchObject({ ok: false, error: expect.stringMatching(/limit/) });
    expect(parseImportText('x'.repeat(2 * 1024 * 1024 + 1))).toMatchObject({ ok: false, error: expect.stringMatching(/2 MB/) });
  });
  it('accepts a single object, an array and an export envelope', () => {
    expect(parseImportText(JSON.stringify(sample())).items).toHaveLength(1);
    expect(parseImportText(JSON.stringify([sample(), sample()])).items).toHaveLength(2);
    expect(parseImportText(JSON.stringify(buildExportPayload([{ ...sample(), id: 'a', author: 'You', createdAt: '2026-01-01', popularity: 0, featured: false, code: { html: 'x', css: 'y', javascript: '', react: '' } }]))).items).toHaveLength(1);
  });
  it('reviews valid items as ready and fills defaults', () => {
    const [item] = reviewImport([sample()], ctx());
    expect(item).toMatchObject({ status: 'ok', conflicts: [], problems: [] });
    expect(item.component).toMatchObject({ id: 'local-generated01', author: 'You', popularity: 0, featured: false });
  });
  it('reports schema problems per item and does not block the valid ones', () => {
    const items = reviewImport([sample(), { ...sample(), slug: 'b', category: 'Nope', frameworks: ['HTML', 'React'] }, 'garbage'], ctx());
    expect(items.map((i) => i.status)).toEqual(['ok', 'invalid', 'invalid']);
    expect(items[1].problems.join(' ')).toMatch(/unknown category/);
    expect(items[1].problems.join(' ')).toMatch(/advertises React/);
  });
  it('detects duplicate slugs and ids: built-in, existing local, and within the file', () => {
    const builtin = reviewImport([{ ...sample(), slug: 'accordion' }], ctx({ accordion: 'built-in' }))[0];
    expect(builtin.status).toBe('conflict');
    expect(builtin.conflicts[0]).toMatch(/built-in/);
    expect(builtin.component.slug).toBe('accordion-copy');

    const local = reviewImport([sample()], ctx({ 'glass-card': 'local' }))[0];
    expect(local.conflicts[0]).toMatch(/already exists/);

    const within = reviewImport([sample(), sample()], ctx());
    expect(within.map((i) => i.status)).toEqual(['ok', 'conflict']);
    expect(within[1].conflicts[0]).toMatch(/more than once/);

    const ids = reviewImport([{ ...sample(), id: 'dup' }, { ...sample(), slug: 'other', id: 'dup' }], ctx());
    expect(ids[1].conflicts[0]).toMatch(/id "dup"/);
  });
  it('copies only documented fields (unknown and __proto__ keys are ignored)', () => {
    const raw = JSON.parse('{"__proto__": {"polluted": true}, "evil": "<script>alert(1)</script>"}');
    const [item] = reviewImport([{ ...sample(), ...raw }], ctx());
    expect(item.status).toBe('ok');
    expect(item.component.evil).toBeUndefined();
    expect({}.polluted).toBeUndefined();
  });
  it('commits imports in one write, re-checking uniqueness', async () => {
    const { store } = newStore();
    const items = reviewImport([sample(), { ...sample(), slug: 'second-card', name: 'Second' }], ctx());
    const result = await importLocalComponents(items.map((i) => i.component).map((c, n) => ({ ...c, id: `local-import-${n}` })), store);
    expect(result).toMatchObject({ ok: true, skipped: [] });
    expect(store.getSnapshot()).toHaveLength(2);
    const again = await importLocalComponents([{ ...items[0].component, id: 'local-import-9' }], store);
    expect(again.ok).toBe(false);
    expect(again.skipped[0].reason).toMatch(/slug/);
  });
});

describe('export', () => {
  const entry = (slug, over = {}) => ({ id: `id-${slug}`, name: slug, slug, description: 'A long enough description for validation.', category: 'Cards', frameworks: ['HTML', 'CSS'], tags: ['x'], author: 'You', license: 'MIT', createdAt: '2026-01-01', popularity: 0, featured: false, previewType: 'card', source: 'local', code: { html: '<p>x</p>', css: 'p{}', javascript: '', react: '' }, ...over });

  it('names files predictably', () => {
    expect(exportFileName([entry('glass-card')])).toBe('devlayers-glass-card.json');
    expect(exportFileName([entry('a'), entry('b')], new Date('2026-12-14T10:00:00Z'))).toBe('devlayers-components-2026-12-14.json');
  });
  it('exports one component with metadata and code preserved, minus internal flags', () => {
    const { filename, json, count } = serializeExport([entry('glass-card')], new Date('2026-12-14T10:00:00Z'));
    const data = JSON.parse(json);
    expect(filename).toBe('devlayers-glass-card.json');
    expect(count).toBe(1);
    expect(data).toMatchObject({ format: 'devlayers-components', version: 1, exportedAt: '2026-12-14T10:00:00.000Z' });
    expect(data.components[0]).toMatchObject({ id: 'id-glass-card', slug: 'glass-card', license: 'MIT', code: { html: '<p>x</p>', css: 'p{}' } });
    expect(data.components[0].source).toBeUndefined();
  });
  it('exports several components', () => {
    expect(JSON.parse(serializeExport([entry('a'), entry('b'), entry('c')]).json).components.map((c) => c.slug)).toEqual(['a', 'b', 'c']);
  });
  it('round-trips: export then import reproduces the components', () => {
    const original = [entry('a'), entry('b', { frameworks: ['HTML'], code: { html: '<i>b</i>', css: '', javascript: '', react: '' } })];
    const parsed = parseImportText(serializeExport(original).json);
    const review = reviewImport(parsed.items, { takenSlugs: new Map(), takenIds: new Map(), makeId: () => 'new' });
    expect(review.map((r) => r.status)).toEqual(['ok', 'ok']);
    expect(review[1].component).toMatchObject({ slug: 'b', frameworks: ['HTML'], code: { html: '<i>b</i>' } });
  });
});

describe('preview document isolation', () => {
  it('ships a strict CSP and neutralises closing tags in user code', () => {
    const doc = buildPreviewDocument({ html: '<p>x</p>', css: 'a{}</style><script>alert(1)</script>', javascript: 'var s="</script><img src=x onerror=alert(1)>"' });
    expect(doc).toContain(PREVIEW_CSP);
    expect(PREVIEW_CSP).toMatch(/default-src 'none'/);
    expect(PREVIEW_CSP).toMatch(/connect-src 'none'/);
    expect(doc).not.toMatch(/<\/style><script>alert/);
    expect(doc).toContain('"<\\/script><img'); // the script's own `</script>` text cannot end the wrapper early
    expect(doc).toContain('a{}<\\/style>'); // nor can `</style>` in the CSS
  });
  it('adds the error reporter only on request', () => {
    expect(buildPreviewDocument({ html: 'x' })).not.toContain('devlayers-preview-error');
    expect(buildPreviewDocument({ html: 'x' }, { reportErrors: true })).toContain('devlayers-preview-error');
  });
});
