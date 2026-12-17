/**
 * JSON export of locally created components.
 *
 * File format (version 1):
 *   {
 *     "format": "devlayers-components",
 *     "version": 1,
 *     "exportedAt": "2026-12-14T12:00:00.000Z",
 *     "components": [ { id, name, slug, description, category, frameworks, tags,
 *                       author, license, createdAt, popularity, featured,
 *                       previewType, code: { html, css, javascript, react } } ]
 *   }
 *
 * Exports are plain data. Nothing in them is ever executed on import.
 */
export const EXPORT_FORMAT = 'devlayers-components';
export const EXPORT_VERSION = 1;

/** Only the documented fields are exported (no internal flags like `source`). */
export function cleanForExport(component) {
  const { id, name, slug, description, category, frameworks, tags, author, license, createdAt, popularity, featured, previewType, code } = component;
  return {
    id,
    name,
    slug,
    description,
    category,
    frameworks: [...frameworks],
    tags: [...tags],
    author,
    license,
    createdAt,
    popularity,
    featured,
    previewType,
    code: { html: code.html ?? '', css: code.css ?? '', javascript: code.javascript ?? '', react: code.react ?? '' },
  };
}

export function buildExportPayload(components, now = new Date()) {
  return {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    exportedAt: now.toISOString(),
    components: components.map(cleanForExport),
  };
}

/** devlayers-<slug>.json for one component, devlayers-components-YYYY-MM-DD.json otherwise. */
export function exportFileName(components, now = new Date()) {
  if (components.length === 1) return `devlayers-${components[0].slug}.json`;
  return `devlayers-components-${now.toISOString().slice(0, 10)}.json`;
}

/** @returns {{filename: string, json: string, count: number}} */
export function serializeExport(components, now = new Date()) {
  return {
    filename: exportFileName(components, now),
    json: JSON.stringify(buildExportPayload(components, now), null, 2) + '\n',
    count: components.length,
  };
}

/** Triggers a browser download. A temporary anchor is the only way to save a file from the browser. */
export function downloadJson(filename, json) {
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
