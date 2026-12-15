/**
 * Catalog assembler.
 *
 * Each component is a folder in src/catalog/<slug>/ holding REAL source files:
 *
 *   meta.json       metadata (id, name, description, category, tags, ...)
 *   index.html      HTML markup
 *   style.css       CSS
 *   script.js       vanilla JavaScript (optional)
 *   Component.jsx   React implementation (optional, a real component that is
 *                   compiled, tested and rendered by the React preview)
 *
 * This module turns those files into catalog entries of the documented shape.
 * `frameworks` is DERIVED from the files that exist, so a framework can never
 * be advertised without code. Adding a component = adding a folder.
 *
 * Only the service layer (services/catalogSource.js) imports this module, and
 * it does so lazily, so the catalog is a separate async chunk.
 */
import { FRAMEWORKS } from './frameworks';
import { validateCatalog } from '../utils/validation';

const metas = import.meta.glob('../catalog/*/meta.json', { eager: true, import: 'default' });
const html = import.meta.glob('../catalog/*/index.html', { eager: true, query: '?raw', import: 'default' });
const css = import.meta.glob('../catalog/*/style.css', { eager: true, query: '?raw', import: 'default' });
const javascript = import.meta.glob('../catalog/*/script.js', { eager: true, query: '?raw', import: 'default' });
const react = import.meta.glob('../catalog/*/Component.jsx', { eager: true, query: '?raw', import: 'default' });

const sources = { html, css, javascript, react };

function build([path, meta]) {
  const slug = path.split('/').at(-2);
  const read = (key, file) => (sources[key][`../catalog/${slug}/${file}`] ?? '').trim();

  const code = {};
  for (const framework of FRAMEWORKS) {
    code[framework.codeKey] = read(framework.codeKey, framework.filename);
  }

  return {
    ...meta,
    slug,
    source: 'builtin',
    frameworks: FRAMEWORKS.filter((framework) => code[framework.codeKey] !== '').map((framework) => framework.name),
    code,
  };
}

const entries = Object.entries(metas)
  .map(build)
  .sort((a, b) => a.slug.localeCompare(b.slug));

const result = validateCatalog(entries);

if (import.meta.env.DEV && result.errors.length) {
  console.warn('[catalog] invalid entries were skipped:', result.errors);
}

/** Valid entries only, sorted by slug (stable base order). */
export const catalog = Object.freeze(result.valid);
/** Rejected entries with their validation messages (used by tests). */
export const catalogErrors = result.errors;
