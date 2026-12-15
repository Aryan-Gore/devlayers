# DevLayers

A browsable library of reusable UI components. Search and filter the catalog, preview every component live, switch between HTML, CSS, JavaScript and React, and copy exactly the code you need. No account is required.

> **Status:** Phase 3 (frontend only): catalog + Component Studio. It has **not** been deployed by the author; deployment steps are below.

## Features

- 31 components across 12 categories, each with real HTML/CSS/JS/React code (frameworks are derived from the files that exist, so none is advertised without code).
- Explore: debounced search, category / framework / tag filters, 5 sort orders, pagination (12/24/48 per page), saved-only filter.
- Full URL state: `search`, `category`, `framework`, `tags`, `sort`, `page`, `pageSize`, `saved`. Refresh, Back/Forward and direct links work; invalid values are normalized.
- Detail pages: breadcrumbs, sandboxed live preview, framework tabs (`?framework=`), highlighted code, copy button, related components.
- **Component Studio** (`/studio`): create, edit, duplicate, delete, import and export your own components, stored in this browser only. See below.
- Local favorites (browser `localStorage`), light/dark/system theme with no flash, skeletons, empty and error states, error boundaries.

## Stack

React 19, Vite, React Router, vanilla CSS with CSS variables, Lucide React, Prism.js (lazy-loaded), Vitest + React Testing Library.

## Architecture

```
src/
  app/            App, routes (lazy), providers
  catalog/<slug>/ meta.json, index.html, style.css, script.js, Component.jsx (+ Demo.jsx)
  components/     common, layout, navigation, cards, filters, pagination, preview, code, search, home, studio
  data/           catalog assembler + validation, categories, frameworks, preview profiles
  services/       componentService (the only data boundary), catalogSource, favoritesStore, localComponentService (Studio storage)
  hooks/          useExploreParams, useComponents, useAsync, useDebounce, useFavorites, useTheme
  utils/          componentFilters, pagination, queryParams, validation, clipboard, highlight,
                  componentValidator, componentImporter, componentExporter, previewDocument
  pages/          Home, Explore, ComponentDetails, Studio, NotFound
  tests/          Vitest suites
```

- **Service layer.** Pages call `componentService.getComponents({page, limit, search, category, framework, tags, sort})` and receive `{ data, pagination: { currentPage, pageSize, totalItems, totalPages, hasNextPage, hasPreviousPage } }`, the shape of a future `GET /api/components`. Only `services/catalogSource.js` knows the data is local; swap it for `fetch` to move to Spring Boot. List items omit React source; details load the full entry.
- **Filter rules.** AND between groups (search, category, framework, tags). Category is single-select. Multiple frameworks or tags are **match-all** (more selections narrow results). Search terms are AND-ed over name, description, category, tags and framework names (`js`, `jsx` aliases). Ties sort by name then slug, so order is deterministic.
- **Previews.** HTML/CSS/JS runs in `<iframe sandbox="allow-scripts">` (no same-origin) with a CSP inside the document. React previews render the real first-party `Component.jsx`/`Demo.jsx` inside an open shadow root. Nothing is `eval`ed, and highlighted code is rendered as React elements, never `innerHTML`.
- **SEO.** `Seo` component sets title, description, canonical and Open Graph per route; Explore canonicalizes to `/explore`; unknown pages are `noindex`.

## Component Studio (Phase 3)

`/studio` is an owner-operated tool for your own components. There are no accounts, no backend and no publishing; everything lives in this browser's `localStorage`.

- **My Components**: search, category filter, count, Edit / Preview / Duplicate / Export / Delete (delete asks for confirmation). Local entries carry a **Local** badge; the built-in catalog is read-only and can never be overwritten.
- **Create / Edit**: name, unique slug (auto-derived until you edit it), description, category, frameworks, tags, license, preview type and a four-tab code editor (HTML, CSS, JavaScript, React) with syntax highlighting, line numbers, copy, clear (two clicks), Tab indentation (press Esc then Tab to leave the editor). Validation is inline; a failed save never discards your input. Leaving with unsaved changes prompts first.
- **Live preview**: HTML/CSS/JS in a sandboxed iframe, desktop/mobile widths, refresh, 400 ms debounce. Runtime errors from the preview are shown as plain text.
- **Explore integration**: saved components appear in Explore and on `/components/<slug>` through the same service (search, filters, sort, pagination, code viewer, favorites). Local detail pages are `noindex`.

### Import / export format

```json
{
  "format": "devlayers-components",
  "version": 1,
  "exportedAt": "2026-01-01T00:00:00.000Z",
  "components": [
    {
      "id": "local-abc123def456",
      "slug": "glass-card",
      "name": "Glass card",
      "description": "…",
      "category": "Cards",
      "frameworks": ["HTML", "CSS"],
      "tags": ["glass"],
      "license": "MIT",
      "previewType": "card",
      "code": { "html": "…", "css": "…", "javascript": "", "react": "" }
    }
  ]
}
```

Import also accepts a single component object or a bare array. Limits: 2 MB per file, 100 components per import. Unknown fields are ignored. Every entry is validated and shown for **review before anything is saved**; duplicate slugs or IDs are flagged and can be imported as a copy (`slug-copy`, `slug-copy-2`) or skipped. Imported code is stored as text and is never executed on import. Exports are named `devlayers-<slug>.json` (one) or `devlayers-components-YYYY-MM-DD.json` (many).

### localStorage limitations

- Data is per browser and per origin (e.g. `localhost:5173` and your deployed URL do not share it), is not synced, and disappears if site data is cleared. **Export regularly** if the components matter to you.
- Quota is about 5 MB; at most 200 local components. If storage is full or blocked (private mode), the Studio keeps working in memory and shows a warning that changes will not survive a reload.
- Corrupt or invalid stored entries are skipped, not crashed on.
- The unsaved-changes guard covers in-app links and tab close/reload; the browser Back/Forward buttons cannot be intercepted with this router.

### Security notes

- Local **React** code is stored and shown but **never executed**; the HTML/CSS/JS preview stands in for it.
- Local HTML/CSS/JS runs in `<iframe sandbox="allow-scripts">` without `allow-same-origin`, so it cannot reach this app's storage, cookies or DOM, plus a CSP in the preview document. Highlighted code is rendered as React elements, not `innerHTML`.
- This is client-side containment for code you wrote or imported yourself. It is not server-side protection, and you should still only import files you trust.

## Install and run

```powershell
npm install
npm run dev        # http://localhost:5173
npm test           # Vitest, single run
npm run build      # production build to dist/
npm run preview    # serve dist/ at http://localhost:4173
```

## Environment

Copy `.env.example` to `.env`. `VITE_SITE_URL` (e.g. `https://your-app.vercel.app`, no trailing slash) enables canonical/og tags in `index.html` and generates `sitemap.xml`. `VITE_` variables are public. There are no secrets.

## Deploy (Vercel)

1. Push the project to GitHub.
2. Vercel → Add New → Project → import the repository. Framework preset: Vite (build `npm run build`, output `dist`; `vercel.json` already sets these and the SPA rewrite).
3. Add environment variable `VITE_SITE_URL` with the production URL, then Deploy. If you only know the URL after the first deploy, set it and redeploy.

Netlify works too: `netlify.toml` and `public/_redirects` provide the SPA fallback.

## Known limitations

- SEO metadata is set client-side; there is no prerendering, so crawlers that don't run JavaScript see only the default tags. The sitemap lists routes only.
- `popularity` is an editorial ranking value, not a usage count, and is never shown as a statistic.
- Built-in previews are first-party code. Studio previews run your own HTML/CSS/JS in a sandboxed iframe, and local React code is never executed. There are no server-side protections of any kind; headers in `vercel.json` are basic hardening only.
- The "customize" panel and a playground are not built; code is view/copy only.
- Favorites and Studio components live in one browser and are not synced (see Component Studio).

## Roadmap (not started)

Phase 4 and beyond: Spring Boot + MySQL catalog API, accounts and synced favorites, community submissions, reviews, admin moderation.
