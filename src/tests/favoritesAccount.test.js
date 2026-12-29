import { describe, expect, it, vi } from 'vitest';
import { FAVORITES_KEY, createFavoritesStore } from '../services/favoritesStore';
import { MAX_MERGE, leaveAccountFavorites, syncFavoritesAtSignIn } from '../services/favoritesSync';

const apiError = (status) => Object.assign(new Error(`status ${status}`), { status });
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const stored = () => JSON.parse(localStorage.getItem(FAVORITES_KEY) ?? '[]');

function accountStore({ ids = [], add = vi.fn().mockResolvedValue(), remove = vi.fn().mockResolvedValue(), onError = vi.fn() } = {}) {
  const store = createFavoritesStore();
  store.attachAccount({ ids, add, remove, onError });
  return { store, add, remove, onError };
}

describe('favorites store in account mode', () => {
  it('changes the screen at once and sends the change to the server', async () => {
    const { store, add, remove } = accountStore({ ids: ['one'] });
    const listener = vi.fn();
    store.subscribe(listener);

    expect(store.isAccountMode()).toBe(true);
    expect(store.toggle('two')).toEqual({ active: true, persisted: true });
    expect(store.has('two')).toBe(true);
    expect(store.toggle('one')).toEqual({ active: false, persisted: true });
    expect(store.getSnapshot()).toEqual(['two']);
    expect(listener).toHaveBeenCalledTimes(2);

    await flush();
    expect(add).toHaveBeenCalledWith('two');
    expect(remove).toHaveBeenCalledWith('one');
  });

  it('never writes the account favorites into localStorage', async () => {
    const { store } = accountStore();
    store.toggle('secret-pick');
    await flush();
    expect(localStorage.getItem(FAVORITES_KEY)).toBeNull();
  });

  it('keeps the order of rapid changes (a toggle on then off arrives as add, then remove)', async () => {
    const order = [];
    const { store } = accountStore({
      add: vi.fn(async (id) => { await new Promise((resolve) => setTimeout(resolve, 5)); order.push(`add ${id}`); }),
      remove: vi.fn(async (id) => { order.push(`remove ${id}`); }),
    });
    store.toggle('x');
    store.toggle('x');
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(order).toEqual(['add x', 'remove x']);
    expect(store.has('x')).toBe(false);
  });

  it('undoes only the change the server refused and says which one it was', async () => {
    const onError = vi.fn();
    const { store } = accountStore({ ids: ['kept'], add: vi.fn().mockRejectedValue(apiError(429)), onError });
    store.toggle('refused');
    store.toggle('fine-too');
    expect(store.getSnapshot()).toEqual(['kept', 'refused', 'fine-too']);
    await flush();
    expect(store.getSnapshot()).toEqual(['kept']);
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ status: 429 }), { id: 'refused', active: true });
    expect(onError).toHaveBeenCalledWith(expect.anything(), { id: 'fine-too', active: true });
  });

  it('puts a favorite back when removing it failed', async () => {
    const onError = vi.fn();
    const { store } = accountStore({ ids: ['a', 'b'], remove: vi.fn().mockRejectedValue(apiError(503)), onError });
    store.toggle('a');
    expect(store.getSnapshot()).toEqual(['b']);
    await flush();
    expect(store.getSnapshot()).toEqual(['b', 'a']);
    expect(onError).toHaveBeenCalledWith(expect.anything(), { id: 'a', active: false });
  });

  it('does not touch the next list when a request fails after sign-out', async () => {
    let rejectAdd;
    const { store, onError } = accountStore({ add: vi.fn(() => new Promise((_, reject) => { rejectAdd = reject; })) });
    store.toggle('late');
    await flush(); // the request is now in flight
    store.detachAccount();
    store.toggle('local-pick'); // back in browser-local mode
    rejectAdd(apiError(500));
    await flush();
    expect(store.getSnapshot()).toEqual(['local-pick']);
    expect(onError).not.toHaveBeenCalled();
    expect(stored()).toEqual(['local-pick']);
  });

  it('ignores malformed ids and sanitizes what the server sends', () => {
    const { store, add } = accountStore({ ids: ['ok', '<script>', 7, 'ok'] });
    expect(store.getSnapshot()).toEqual(['ok']);
    expect(store.toggle('../etc')).toEqual({ active: false, persisted: true });
    expect(add).not.toHaveBeenCalled();
  });

  it('keeps the browser-local list safe while signed in and brings it back at sign-out', () => {
    const store = createFavoritesStore();
    store.toggle('local-1');
    store.attachAccount({ ids: ['acct-1'], add: vi.fn().mockResolvedValue(), remove: vi.fn().mockResolvedValue() });
    expect(store.getSnapshot()).toEqual(['acct-1']);
    expect(store.getLocalIds()).toEqual(['local-1']);
    store.reload(); // another tab changing storage must not replace the account list
    expect(store.getSnapshot()).toEqual(['acct-1']);
    store.detachAccount();
    expect(store.isAccountMode()).toBe(false);
    expect(store.getSnapshot()).toEqual(['local-1']);
  });

  it('can swap the error handler while attached, and ignores the call otherwise', async () => {
    const first = vi.fn();
    const second = vi.fn();
    const { store } = accountStore({ add: vi.fn().mockRejectedValue(apiError(500)), onError: first });
    store.setAccountErrorHandler(second);
    store.toggle('z');
    await flush();
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalled();
    store.detachAccount();
    expect(() => store.setAccountErrorHandler(vi.fn())).not.toThrow();
  });
});

describe('syncFavoritesAtSignIn', () => {
  const makeApi = ({ serverIds = [], add = vi.fn().mockResolvedValue(), remove = vi.fn().mockResolvedValue() } = {}) => ({
    getFavoriteIds: vi.fn().mockResolvedValue({ ids: serverIds }),
    addFavorite: add,
    removeFavorite: remove,
  });
  const localStore = (ids) => {
    const store = createFavoritesStore();
    ids.forEach((id) => store.toggle(id));
    return store;
  };

  it('merges the browser list into the account without removing anything and then forgets the local copy', async () => {
    const store = localStore(['b', 'c']);
    const api = makeApi({ serverIds: ['a', 'b'] });
    const result = await syncFavoritesAtSignIn({ store, api });

    expect(api.addFavorite.mock.calls.map(([id]) => id)).toEqual(['c']); // b is already saved
    expect(api.removeFavorite).not.toHaveBeenCalled();
    expect(result).toEqual({ total: 3, added: 1, kept: 0 });
    expect(store.getSnapshot()).toEqual(['a', 'b', 'c']);
    expect(store.isAccountMode()).toBe(true);
    expect(stored()).toEqual([]); // the next person on a shared computer sees nothing
  });

  it('works for a first sign-in with nothing saved anywhere', async () => {
    const store = createFavoritesStore();
    const api = makeApi();
    await expect(syncFavoritesAtSignIn({ store, api })).resolves.toEqual({ total: 0, added: 0, kept: 0 });
    expect(api.addFavorite).not.toHaveBeenCalled();
    expect(store.isAccountMode()).toBe(true);
  });

  it('drops entries whose component no longer exists (404) and carries on', async () => {
    const store = localStore(['gone', 'here']);
    const add = vi.fn(async (id) => { if (id === 'gone') throw apiError(404); });
    const result = await syncFavoritesAtSignIn({ store, api: makeApi({ add }) });
    expect(result).toEqual({ total: 1, added: 1, kept: 0 });
    expect(store.getSnapshot()).toEqual(['here']);
    expect(stored()).toEqual([]);
  });

  it('stops at a real failure and keeps what was not moved, so the next sign-in can retry', async () => {
    const store = localStore(['one', 'two', 'three']);
    const add = vi.fn(async (id) => { if (id === 'two') throw apiError(503); });
    const result = await syncFavoritesAtSignIn({ store, api: makeApi({ add }) });

    expect(add.mock.calls.map(([id]) => id)).toEqual(['one', 'two']); // never tried 'three'
    expect(result).toEqual({ total: 1, added: 1, kept: 3 });
    expect(store.getSnapshot()).toEqual(['one']); // account view
    expect(stored()).toEqual(['one', 'two', 'three']); // nothing lost locally
    expect(store.getLocalIds()).toEqual(['one', 'two', 'three']);
  });

  it('moves at most MAX_MERGE entries per sign-in and keeps the rest', async () => {
    const ids = Array.from({ length: MAX_MERGE + 5 }, (_, index) => `fav-${index}`);
    const store = localStore(ids);
    const api = makeApi();
    const result = await syncFavoritesAtSignIn({ store, api });
    expect(api.addFavorite).toHaveBeenCalledTimes(MAX_MERGE);
    expect(result.added).toBe(MAX_MERGE);
    expect(result.kept).toBe(ids.length);
    expect(stored()).toHaveLength(ids.length);
  });

  it('throws, and stays in browser mode, when the account list cannot be loaded', async () => {
    const store = localStore(['x']);
    const api = { ...makeApi(), getFavoriteIds: vi.fn().mockRejectedValue(apiError(500)) };
    await expect(syncFavoritesAtSignIn({ store, api })).rejects.toMatchObject({ status: 500 });
    expect(store.isAccountMode()).toBe(false);
    expect(store.getSnapshot()).toEqual(['x']);
    expect(api.addFavorite).not.toHaveBeenCalled();
  });

  it('routes later errors to the handler it was given', async () => {
    const onError = vi.fn();
    const store = createFavoritesStore();
    const api = makeApi({ remove: vi.fn().mockRejectedValue(apiError(500)) });
    await syncFavoritesAtSignIn({ store, api: { ...api, getFavoriteIds: vi.fn().mockResolvedValue({ ids: ['p'] }) }, onError });
    store.toggle('p');
    await flush();
    expect(onError).toHaveBeenCalledWith(expect.anything(), { id: 'p', active: false });
    expect(store.getSnapshot()).toEqual(['p']);
  });

  it('leaving returns to the browser-local list', async () => {
    const store = createFavoritesStore();
    await syncFavoritesAtSignIn({ store, api: makeApi({ serverIds: ['acct'] }) });
    expect(store.getSnapshot()).toEqual(['acct']);
    leaveAccountFavorites(store);
    expect(store.isAccountMode()).toBe(false);
    expect(store.getSnapshot()).toEqual([]);
  });
});
