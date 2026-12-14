/**
 * Supported implementations. `name` is the public framework name used in the
 * catalog, filters and URLs; `codeKey` is the matching key in `entry.code`.
 * A framework is advertised for a component ONLY when that code exists.
 */
export const FRAMEWORKS = [
  { name: 'HTML', codeKey: 'html', language: 'markup', filename: 'index.html' },
  { name: 'CSS', codeKey: 'css', language: 'css', filename: 'style.css' },
  { name: 'JavaScript', codeKey: 'javascript', language: 'javascript', filename: 'script.js' },
  { name: 'React', codeKey: 'react', language: 'jsx', filename: 'Component.jsx' },
];

export const FRAMEWORK_NAMES = FRAMEWORKS.map((framework) => framework.name);

export function getFramework(name) {
  return FRAMEWORKS.find((framework) => framework.name === name) ?? null;
}

/** Case-insensitive lookup that returns the canonical name, or null. */
export function canonicalFramework(value) {
  const lower = String(value ?? '').trim().toLowerCase();
  return FRAMEWORKS.find((framework) => framework.name.toLowerCase() === lower)?.name ?? null;
}
