import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach } from 'vitest';
import { cleanup, configure } from '@testing-library/react';
import { favoritesStore } from '../services/favoritesStore';
import { localStore } from '../services/localComponentService';

// Lazy route chunks and the catalog load asynchronously; slow machines need more than the 1s default.
configure({ asyncUtilTimeout: 8000 });

// jsdom lacks these browser APIs; stubs keep components that feature-detect them simple.
if (!window.matchMedia) {
  window.matchMedia = (query) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  });
}
if (!window.ResizeObserver) {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
window.scrollTo = () => {};

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
  favoritesStore.reload();
  localStore.reload();
});

afterEach(() => {
  cleanup();
});
