/**
 * Registry of the React implementations that can be previewed.
 *
 * These are FIRST-PARTY files bundled at build time (src/catalog/<slug>/Demo.jsx
 * or Component.jsx). Nothing is evaluated from strings or user input, so the
 * React preview never runs arbitrary code. Each one is its own lazy chunk.
 */
const demos = import.meta.glob('../../catalog/*/Demo.jsx');
const components = import.meta.glob('../../catalog/*/Component.jsx');

/** Resolves to the React component to render for `slug`, or rejects if there is none. */
export function loadReactPreview(slug) {
  const loader = demos[`../../catalog/${slug}/Demo.jsx`] ?? components[`../../catalog/${slug}/Component.jsx`];
  if (!loader) return Promise.reject(new Error(`No React preview for "${slug}"`));
  return loader().then((module) => module.default);
}

/** True when a first-party React implementation for `slug` is bundled with the app. */
export function hasReactPreview(slug) {
  return `../../catalog/${slug}/Demo.jsx` in demos || `../../catalog/${slug}/Component.jsx` in components;
}
