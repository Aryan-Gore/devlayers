/**
 * Exports the file-based catalog (src/catalog/<slug>/...) into the JSON import format
 * used by the backend seed and the admin import:
 *
 *   node scripts/export-catalog.mjs            -> backend/src/main/resources/seed/catalog.json
 *   node scripts/export-catalog.mjs out.json   -> a custom path
 *
 * The output is a plain data file (the same envelope the Studio exports). Nothing in it is executed.
 */
import { readdirSync, readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const catalogDir = join(root, 'src', 'catalog');
const output = resolve(process.argv[2] ?? join(root, 'backend', 'src', 'main', 'resources', 'seed', 'catalog.json'));

const FILES = [
  ['HTML', 'html', 'index.html'],
  ['CSS', 'css', 'style.css'],
  ['JavaScript', 'javascript', 'script.js'],
  ['React', 'react', 'Component.jsx'],
];

const read = (dir, file) => (existsSync(join(dir, file)) ? readFileSync(join(dir, file), 'utf8').trim() : '');

const components = readdirSync(catalogDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort()
  .map((slug) => {
    const dir = join(catalogDir, slug);
    const meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8'));
    const code = {};
    const frameworks = [];
    for (const [name, key, file] of FILES) {
      code[key] = read(dir, file);
      if (code[key] !== '') frameworks.push(name);
    }
    return {
      id: meta.id,
      slug,
      name: meta.name,
      description: meta.description,
      category: meta.category,
      frameworks,
      tags: meta.tags,
      author: meta.author,
      license: meta.license,
      createdAt: meta.createdAt,
      popularity: meta.popularity,
      featured: Boolean(meta.featured),
      previewType: meta.previewType,
      code,
    };
  });

mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, `${JSON.stringify({ format: 'devlayers-components', version: 1, exportedAt: new Date().toISOString(), components }, null, 2)}\n`);
console.log(`Exported ${components.length} components to ${output}`);
