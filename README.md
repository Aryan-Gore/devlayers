# DevLayers

A browsable library of reusable UI components. Search and filter the catalog, preview every component live, switch between HTML, CSS, JavaScript and React, and copy exactly the code you need. No account is required.

> **Status:** Phase 2 (frontend only). It has **not** been deployed by the author; deployment steps are below.

## Features

- 31 components across 12 categories, each with real HTML/CSS/JS/React code (frameworks are derived from the files that exist, so none is advertised without code).
- Explore: debounced search, category / framework / tag filters, 5 sort orders, pagination (12/24/48 per page), saved-only filter.
- Full URL state: `search`, `category`, `framework`, `tags`, `sort`, `page`, `pageSize`, `saved`. Refresh, Back/Forward and direct links work; invalid values are normalized.
- Detail pages: breadcrumbs, sandboxed live preview, framework tabs (`?framework=`), highlighted code, copy button, related components.
- Local favorites (browser `localStorage`), light/dark/system theme with no flash, skeletons, empty and error states, error boundaries.

## Stack

React 19, Vite, React Router, vanilla CSS with CSS variables, Lucide React, Prism.js (lazy-loaded), Vitest + React Testing Library.

## Architecture

```
src/
  app/            App, routes (lazy), providers
  catalog/<slug>/ meta.json, index.html, style.css, script.js, Component.jsx (+ Demo.jsx)
  components/     common, layout, navigation, cards, filters, pagination, preview, code, search, home
  data/           catalog assembler + validation, categories, frameworks, preview profiles
  services/       componentService (the only data boundary), catalogSource, favoritesStore
  hooks/          useExploreParams, useComponents, useAsync, useDebounce, useFavorites, useTheme
  utils/          componentFilters, pagination, queryParams, validation, clipboard, highlight
  pages/          Home, Explore, ComponentDetails, NotFound
  tests/          Vitest suites
```

- **Service layer.** Pages call `componentService.getComponents({page, limit, search, category, framework, tags, sort})` and receive `{ data, pagination: { currentPage, pageSize, totalItems, totalPages, hasNextPage, hasPreviousPage } }`, the shape of a future `GET /api/components`. Only `services/catalogSource.js` knows the data is local; swap it for `fetch` to move to Spring Boot. List items omit React source; details load the full entry.
- **Filter rules.** AND between groups (search, category, framework, tags). Category is single-select. Multiple frameworks or tags are **match-all** (more selections narrow results). Search terms are AND-ed over name, description, category, tags and framework names (`js`, `jsx` aliases). Ties sort by name then slug, so order is deterministic.
- **Previews.** HTML/CSS/JS runs in `<iframe sandbox="allow-scripts">` (no same-origin) with a CSP inside the document. React previews render the real first-party `Component.jsx`/`Demo.jsx` inside an open shadow root. Nothing is `eval`ed, and highlighted code is rendered as React elements, never `innerHTML`.
- **SEO.** `Seo` component sets title, description, canonical and Open Graph per route; Explore canonicalizes to `/explore`; unknown pages are `noindex`.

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
- Previews are first-party code. This app does not run user-submitted code and has no server-side protections of any kind. Headers in `vercel.json` are basic hardening only.
- The "customize" panel and a playground are not built; code is view/copy only.
- Favorites live in one browser and are not synced.

## Roadmap (not started)

Spring Boot + MySQL catalog API, accounts and synced favorites, community submissions, reviews, admin moderation.
