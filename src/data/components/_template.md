# Adding a component

Create `src/data/components/<id>.js` that default-exports:

```js
export default {
  id: 'primary-button',            // unique, kebab-case, used in the URL
  name: 'Primary Button',
  description: 'One sentence.',
  category: 'Buttons',             // must match a name in src/data/categories.js
  frameworks: ['HTML', 'React'],   // only list a framework if code for it exists
  tags: ['button', 'primary'],
  author: 'DevLayers',
  license: 'MIT',
  createdAt: '2026-12-01',         // ISO date, drives "Recently added"
  featured: false,                 // true = shown in "Featured"
  stats: { likes: 0, copies: 0 },  // drives "Popular"
  dependencies: [],                // e.g. ['react'] for React implementations
  docs: 'Usage notes shown on the details page.',
  code: {
    html: '',
    css: '',
    javascript: '',
    react: '',                     // a real, valid React component (not renamed HTML)
  },
};
```

The catalog service finds the file automatically — no other code changes needed.
Code strings are JS template literals, so inside them write `\\` for a backslash
(e.g. CSS `content: '\\2713'`) and `\${` for a literal `${`. Backticks in the
embedded code must be avoided or escaped as `\``.
