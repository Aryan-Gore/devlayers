import { describe, expect, it, vi } from 'vitest';
import { createFavoritesStore, FAVORITES_KEY, sanitizeIds } from '../services/favoritesStore';
import { copyText } from '../utils/clipboard';

describe('favorites store', () => {
  it('persists across store instances (page reload)', () => {
    const a = createFavoritesStore();
    a.toggle('cmp-001');
    a.toggle('cmp-002');
    expect(JSON.parse(localStorage.getItem(FAVORITES_KEY))).toEqual(['cmp-001', 'cmp-002']);
    expect(createFavoritesStore().getSnapshot()).toEqual(['cmp-001', 'cmp-002']);
  });
  it('toggles off and notifies subscribers', () => {
    const store = createFavoritesStore();
    const listener = vi.fn();
    store.subscribe(listener);
    expect(store.toggle('cmp-001').active).toBe(true);
    expect(store.toggle('cmp-001').active).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);
    expect(store.has('cmp-001')).toBe(false);
  });
  it('tolerates malformed JSON and wrong shapes', () => {
    localStorage.setItem(FAVORITES_KEY, '{not json');
    expect(createFavoritesStore().getSnapshot()).toEqual([]);
    localStorage.setItem(FAVORITES_KEY, '{"a":1}');
    expect(createFavoritesStore().getSnapshot()).toEqual([]);
    expect(sanitizeIds(['ok-1', 5, null, '<script>', 'ok-1', { a: 1 }])).toEqual(['ok-1']);
  });
  it('keeps working in memory when storage throws', () => {
    const broken = () => ({ getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } });
    const store = createFavoritesStore(broken);
    const result = store.toggle('cmp-001');
    expect(result).toEqual({ active: true, persisted: false });
    expect(store.has('cmp-001')).toBe(true);
  });
  it('ignores invalid ids', () => {
    expect(createFavoritesStore().toggle('../etc').active).toBe(false);
  });
});

describe('copyText', () => {
  it('uses the Clipboard API', async () => {
    const writeText = vi.fn().mockResolvedValue();
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    expect(await copyText('hello')).toBe(true);
    expect(writeText).toHaveBeenCalledWith('hello');
  });
  it('falls back to execCommand when the Clipboard API rejects', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) }, configurable: true });
    document.execCommand = vi.fn().mockReturnValue(true);
    expect(await copyText('x')).toBe(true);
    expect(document.execCommand).toHaveBeenCalledWith('copy');
  });
  it('reports failure when both paths fail', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    document.execCommand = vi.fn().mockReturnValue(false);
    expect(await copyText('x')).toBe(false);
  });
});
