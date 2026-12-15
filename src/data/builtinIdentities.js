/**
 * Slugs and ids of the BUILT-IN catalog, so Studio can refuse to overwrite them.
 * Only loaded (dynamically) by Studio code paths, never by Explore or Home.
 */
const metas = import.meta.glob('../catalog/*/meta.json', { eager: true, import: 'default' });

/** @type {Map<string,string>} slug -> 'built-in' */
export const builtinSlugs = new Map(Object.keys(metas).map((path) => [path.split('/').at(-2), 'built-in']));
/** @type {Map<string,string>} id -> 'built-in' */
export const builtinIds = new Map(Object.values(metas).map((meta) => [meta.id, 'built-in']));
