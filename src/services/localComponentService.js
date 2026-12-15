/**
 * Locally created components (Studio). Browser-only: they live in localStorage
 * and are never sent anywhere. Built-in catalog entries are NEVER modified.
 *
 * The store is a small external store (subscribe / getSnapshot / getVersion)
 * consumed through useSyncExternalStore, like the favorites store. Writes
 * happen only on explicit actions (save, delete, import), never per keystroke.
 *
 * Every read is validated: malformed JSON, wrong shapes, invalid entries and
 * duplicate ids/slugs in storage are dropped (and counted in getLoadReport()),
 * so corrupted storage can never crash the app. If storage is unavailable or
 * full, components still work for the current session and isPersistent()
 * reports false so the UI can warn the owner.
 */
import { LOCAL_AUTHOR, draftFromComponent, toComponent, validateDraft, validateEntry, ID_PATTERN } from '../utils/componentValidator';
import { makeUniqueSlug } from '../utils/componentImporter';

export const LOCAL_COMPONENTS_KEY = 'devlayers-local-components';
export const MAX_LOCAL_COMPONENTS = 200;

export function createId() {
  const random = globalThis.crypto?.randomUUID
    ? globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 12)
    : Math.random().toString(36).slice(2, 14).padEnd(12, '0');
  return `local-${random}`;
}

const today = () => new Date().toISOString().slice(0, 10);

/** Tags a stored/imported entry as local. `source` is added on read and never persisted. */
const withSource = (entry) => ({ ...entry, source: 'local' });
const withoutSource = ({ source: _source, ...entry }) => entry;

export function createLocalComponentStore(getStorage = () => window.localStorage) {
  const listeners = new Set();
  let components = null; // loaded lazily; array reference is stable until something changes
  let version = 0;
  let persistent = true;
  let loadReport = { dropped: 0 };

  function read() {
    let parsed = [];
    try {
      const raw = getStorage().getItem(LOCAL_COMPONENTS_KEY);
      parsed = raw ? JSON.parse(raw) : [];
    } catch {
      loadReport = { dropped: 0, unreadable: true };
      return [];
    }
    if (!Array.isArray(parsed)) {
      loadReport = { dropped: 0, unreadable: true };
      return [];
    }

    const slugs = new Set();
    const ids = new Set();
    const valid = [];
    for (const candidate of parsed.slice(0, MAX_LOCAL_COMPONENTS)) {
      const clean = candidate && typeof candidate === 'object' ? withoutSource(candidate) : null;
      const ok = clean && ID_PATTERN.test(String(clean.id)) && validateEntry(clean).length === 0 && !slugs.has(clean.slug) && !ids.has(clean.id);
      if (!ok) continue;
      slugs.add(clean.slug);
      ids.add(clean.id);
      valid.push(withSource(clean));
    }
    loadReport = { dropped: Math.max(parsed.length - valid.length, 0) };
    return valid;
  }

  function write(next) {
    try {
      getStorage().setItem(LOCAL_COMPONENTS_KEY, JSON.stringify(next.map(withoutSource)));
      persistent = true;
    } catch {
      persistent = false; // quota exceeded / blocked: still usable this session
    }
    return persistent;
  }

  const current = () => (components ??= read());

  function commit(next) {
    components = next;
    version += 1;
    const persisted = write(next);
    listeners.forEach((listener) => listener());
    return persisted;
  }

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: current,
    getVersion: () => version,
    getById: (id) => current().find((component) => component.id === id) ?? null,
    getBySlug: (slug) => current().find((component) => component.slug === slug) ?? null,
    isPersistent: () => persistent,
    getLoadReport: () => loadReport,

    /** Replaces the whole list (callers pass already-validated entries). Returns {persisted}. */
    replaceAll: (next) => ({ persisted: commit(next.map(withSource)) }),

    /** Discards memory and re-reads storage (initial load, or another tab changed it). */
    reload() {
      components = read();
      version += 1;
      listeners.forEach((listener) => listener());
    },
  };
}

export const localStore = createLocalComponentStore();

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === LOCAL_COMPONENTS_KEY || event.key === null) localStore.reload();
  });
}

// ---------------------------------------------------------------------------------------
// Identities (uniqueness)
// ---------------------------------------------------------------------------------------

let builtinPromise;
/** Built-in slugs/ids, loaded on first use (Studio only). */
export function loadBuiltinIdentities() {
  builtinPromise ??= import('../data/builtinIdentities');
  return builtinPromise;
}

/** slug -> 'built-in' | 'local' and id -> same, for every component that exists right now. */
export async function getTakenIdentities(store = localStore) {
  const builtin = await loadBuiltinIdentities();
  const takenSlugs = new Map(builtin.builtinSlugs);
  const takenIds = new Map(builtin.builtinIds);
  for (const component of store.getSnapshot()) {
    takenSlugs.set(component.slug, 'local');
    takenIds.set(component.id, 'local');
  }
  return { takenSlugs, takenIds };
}

/** Which local component id owns a slug (so editing a component doesn't clash with itself). */
export const slugOwner = (slug, store = localStore) => store.getBySlug(slug)?.id ?? null;

// ---------------------------------------------------------------------------------------
// Actions. Each returns { ok, ... } and never throws for expected failures.
// ---------------------------------------------------------------------------------------

/**
 * Validates a form draft and saves it (create when `id` is omitted, update otherwise).
 * @returns {Promise<{ok: true, component: object, persisted: boolean} | {ok: false, errors: Record<string,string>}>}
 */
export async function saveLocalComponent(draft, { id = null, store = localStore } = {}) {
  const { takenSlugs } = await getTakenIdentities(store);
  const existing = id ? store.getById(id) : null;
  if (id && !existing) return { ok: false, errors: { _form: 'This component no longer exists, so it can’t be updated.' } };

  const result = validateDraft(draft, { takenSlugs, currentId: id, ownerOf: (slug) => slugOwner(slug, store) });
  if (!result.valid) return { ok: false, errors: result.errors };

  if (!existing && store.getSnapshot().length >= MAX_LOCAL_COMPONENTS) {
    return { ok: false, errors: { _form: `You can keep at most ${MAX_LOCAL_COMPONENTS} local components. Export and delete some first.` } };
  }

  const component = withSource({
    ...toComponent(draft, {
      id: existing?.id ?? createId(),
      createdAt: existing?.createdAt ?? today(),
      popularity: existing?.popularity ?? 0,
      featured: existing?.featured ?? false,
      author: existing?.author ?? LOCAL_AUTHOR,
    }),
    updatedAt: new Date().toISOString(),
  });

  const problems = validateEntry(component);
  if (problems.length) return { ok: false, errors: { _form: problems.join(' ') } };

  const list = store.getSnapshot();
  const next = existing ? list.map((item) => (item.id === existing.id ? component : item)) : [component, ...list];
  const { persisted } = store.replaceAll(next);
  return { ok: true, component, persisted };
}

export function deleteLocalComponent(id, store = localStore) {
  const existing = store.getById(id);
  if (!existing) return { ok: false };
  const { persisted } = store.replaceAll(store.getSnapshot().filter((item) => item.id !== id));
  return { ok: true, component: existing, persisted };
}

/** Saves a copy named "<name> (copy)" with a fresh id and a unique slug. */
export async function duplicateLocalComponent(id, store = localStore) {
  const original = store.getById(id);
  if (!original) return { ok: false, errors: { _form: 'Component not found.' } };

  const { takenSlugs } = await getTakenIdentities(store);
  const draft = draftFromComponent(original);
  draft.name = `${original.name} (copy)`.slice(0, 60);
  draft.slug = makeUniqueSlug(original.slug, takenSlugs);
  return saveLocalComponent(draft, { store });
}

/**
 * Adds already-reviewed imported entries in ONE write. Re-validates everything and
 * re-checks uniqueness at commit time (the list may have changed since the review).
 * @returns {Promise<{ok: boolean, added: object[], skipped: {name: string, reason: string}[], persisted: boolean}>}
 */
export async function importLocalComponents(entries, store = localStore) {
  const { takenSlugs, takenIds } = await getTakenIdentities(store);
  const added = [];
  const skipped = [];

  for (const raw of entries) {
    const entry = withoutSource(raw);
    const problems = validateEntry(entry);
    if (problems.length) skipped.push({ name: entry.name ?? '(unnamed)', reason: problems[0] });
    else if (takenSlugs.has(entry.slug)) skipped.push({ name: entry.name, reason: `slug "${entry.slug}" is already taken` });
    else if (takenIds.has(entry.id)) skipped.push({ name: entry.name, reason: `id "${entry.id}" is already taken` });
    else if (store.getSnapshot().length + added.length >= MAX_LOCAL_COMPONENTS) skipped.push({ name: entry.name, reason: `limit of ${MAX_LOCAL_COMPONENTS} components reached` });
    else {
      takenSlugs.set(entry.slug, 'local');
      takenIds.set(entry.id, 'local');
      added.push(withSource({ ...entry, updatedAt: new Date().toISOString() }));
    }
  }

  if (added.length === 0) return { ok: false, added, skipped, persisted: store.isPersistent() };
  const { persisted } = store.replaceAll([...added, ...store.getSnapshot()]);
  return { ok: true, added, skipped, persisted };
}
