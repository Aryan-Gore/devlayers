# DevLayers

A browsable library of reusable UI components. Search and filter the catalog, preview every component live, switch between HTML, CSS, JavaScript and React, and copy exactly the code you need. Browsing needs no account; contributing and moderating do (Phase 6).

> **Status:** Phase 6: React frontend + Spring Boot / MySQL API with community submissions (Phase 5) and accounts, roles and dashboards (Phase 6). Nothing here has been deployed by the author; deployment steps are below. **Verification status:** the frontend is tested; the Phase 6 backend code has not been compiled or run. See [Backend status](#backend-status-read-this-first).

## Features

- 31 components across 12 categories, each with real HTML/CSS/JS/React code (frameworks are derived from the files that exist, so none is advertised without code).
- Explore: debounced search, category / framework / tag filters, 5 sort orders, pagination (12/24/48 per page), saved-only filter.
- Full URL state: `search`, `category`, `framework`, `tags`, `sort`, `page`, `pageSize`, `saved`. Refresh, Back/Forward and direct links work; invalid values are normalized.
- Detail pages: breadcrumbs, sandboxed live preview, framework tabs (`?framework=`), highlighted code, copy button, related components.
- **Component Studio** (`/studio`): create, edit, duplicate, delete, import and export your own components, stored in this browser only. See below.
- Local favorites (browser `localStorage`), light/dark/system theme with no flash, skeletons, empty and error states, error boundaries.
- **Accounts and roles (Phase 6):** register with email verification, sign in with email or username, password reset, profile and public profile, a contributor dashboard, moderator and administrator dashboards, favorites synced to your account. See [Accounts, roles and sessions](#accounts-roles-and-sessions-phase-6).
- **Community submissions (Phase 5):** verified contributors submit components, moderators review them (approve, reject, request changes) and publish them with a version history.

## Stack

**Frontend:** React 19, Vite, React Router, vanilla CSS with CSS variables, Lucide React, Prism.js (lazy-loaded), Vitest + React Testing Library.

**Backend:** Java 21, Spring Boot 3.3 (Web, Data JPA/Hibernate, Validation, Actuator, Cache + Caffeine), Flyway, MySQL 8, springdoc OpenAPI, Maven. **Backend tests:** JUnit 5, Mockito, Spring Boot Test, MockMvc, H2 (MySQL mode) and Testcontainers (MySQL).

## Architecture

```
src/
  app/            App, routes (lazy), providers
  catalog/<slug>/ meta.json, index.html, style.css, script.js, Component.jsx (+ Demo.jsx)
  components/     common, layout, navigation, cards, filters, pagination, preview, code, search, home, studio
  data/           catalog assembler + validation, categories, frameworks, preview profiles
  services/       componentService (the only data boundary), catalogSource, favoritesStore, localComponentService (Studio storage),
                  apiClient (the only code that calls fetch), authSession (in-memory token), authService, userService,
                  dashboardService, moderationService, adminService, submissionService, favoritesSync
  context/        AuthContext (session state, silent refresh, sign-in/out)
  hooks/          useExploreParams, useComponents, useAsync, useDebounce, useFavorites, useTheme, useAuth
  utils/          componentFilters, pagination, queryParams, validation, clipboard, highlight,
                  componentValidator, componentImporter, componentExporter, previewDocument
  pages/          Home, Explore, ComponentDetails, Studio, Contribute, Moderation, PublicProfile, NotFound,
                  auth/ (Login, Register, ...), dashboard/, admin/
  tests/          Vitest suites
```

- **Two data sources, one contract (Phase 4).** `VITE_API_BASE_URL` set → the API (`services/remoteCatalog.js`); empty → the bundled catalog (`services/localCatalogService.js`, exactly Phases 1-3). `componentService.js` picks one; `apiClient.js` is the only code that calls `fetch`.
- **Service layer.** Pages call `componentService.getComponents({page, limit, search, category, framework, tags, sort})` and receive `{ data, pagination: { currentPage, pageSize, totalItems, totalPages, hasNextPage, hasPreviousPage } }`, the shape of a future `GET /api/components`. List items omit React source; details load the full entry.
- **Filter rules.** AND between groups (search, category, framework, tags). Category is single-select. Multiple frameworks or tags are **match-all** (more selections narrow results). Search terms are AND-ed over name, description, category, tags and framework names (`js`, `jsx` aliases). Ties sort by name then slug, so order is deterministic.
- **Previews.** HTML/CSS/JS runs in `<iframe sandbox="allow-scripts">` (no same-origin) with a CSP inside the document. React previews render the real first-party `Component.jsx`/`Demo.jsx` inside an open shadow root. Nothing is `eval`ed, and highlighted code is rendered as React elements, never `innerHTML`.
- **SEO.** `Seo` component sets title, description, canonical and Open Graph per route; Explore canonicalizes to `/explore`; unknown pages are `noindex`.

## Component Studio (Phase 3)

`/studio` is an owner-operated tool for your own components. The Studio itself needs no account, no backend and does no publishing; everything lives in this browser's `localStorage`. (To contribute a component to the shared catalog, use `/contribute` while signed in; see below.)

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

## Backend (Phase 4)

### Backend status (read this first)

**Phases 4 and 5** (catalog API, imports, community submissions) were compiled and tested by the project owner: `mvn test` passed
(135 tests, one skipped), and so did the MySQL Testcontainers test once Docker was reachable. **Phase 6** (accounts, roles, sessions,
dashboards, ownership) was written in an environment that could not download Maven dependencies, so **that Java code has not been compiled
and its tests have not been run by the author**. What *was* verified: every Java file parses (`javac`, syntax only), Spring wiring and the JPA
queries and the V4 migration were cross-checked against the entities with scripts, and the whole frontend is covered by Vitest. The first thing
to do is `mvn -DskipTests test-compile`, then `mvn test` (below), and to fix anything they report; the failure output is the fastest way to do that.

Also unverified: Docker Compose with the Mailpit service, a real SMTP server, a real browser walkthrough of the account screens, deployment,
and API latency (nothing was measured, so no performance numbers are claimed).

### Architecture

```
React (Vite)  --fetch-->  Spring Boot  --JPA/Hibernate-->  MySQL 8
 apiClient.js             controller -> service -> repository      (schema owned by Flyway)
```

```
backend/src/main/java/com/componentlibrary/
  controller/     ComponentController, CategoryController, HealthController, AdminImportController  (HTTP only)
  service/        ComponentService, CategoryService, ComponentQueryFactory  (logic, caching, transactions)
  repository/     ComponentRepository (+ JpaSpecificationExecutor), CategoryRepository, projections
  specification/  ComponentSpecifications  (search/filters built as database queries)
  entity/         Component, ComponentCode, ComponentTag, ComponentFramework, Category  (never serialized)
  dto/            request (import) and response records; the response shape IS the frontend catalog contract
  mapper/         ComponentMapper  (explicit entity -> DTO mapping)
  importer/       ImportService, ImportValidator, CatalogSeeder, ImportCommandRunner
  exception/      GlobalExceptionHandler and the domain exceptions
  config/         SecurityConfig (filter chain + CORS), SecurityHeadersFilter, CacheConfig, WebConfig, AdminAccessInterceptor,
                  JacksonConfig, OpenApiConfig
  security/       JWT, cookies, password policy, rate limiter, CSRF guard, request-size guard   (Phase 6)
  account/        registration, sessions, profiles, favorites, admin users and categories, audit log, mail   (Phase 6)
  submission/     community submissions: ownership, editing, validation          (Phase 5, owners in Phase 6)
  moderation/     the review workflow                                            (Phase 5, roles in Phase 6)
  validation/     CatalogRules (the same rules as the frontend validators)
backend/src/main/resources/
  application.yml, application-dev.yml, application-prod.yml
  db/migration/   V1__create_schema.sql, V2__seed_categories.sql, V3__submissions_and_versions.sql, V4__accounts_and_roles.sql
  seed/catalog.json   the 31 bundled components (generated, see below)
```

### Database schema

```mermaid
erDiagram
  categories ||--o{ components : "has"
  components ||--o{ component_code : "has"
  components ||--o{ component_tags : "has"
  components ||--o{ component_frameworks : "has"
  categories { bigint id PK
    varchar name UK
    varchar slug UK
    varchar description
    datetime created_at }
  components { bigint id PK
    varchar external_id UK
    varchar name
    varchar slug UK
    varchar description
    bigint category_id FK
    varchar author_name
    varchar license
    varchar preview_type
    boolean featured
    int popularity
    varchar status
    datetime created_at
    datetime updated_at }
  component_code { bigint id PK
    bigint component_id FK
    varchar framework
    longtext html_code
    longtext css_code
    longtext javascript_code
    longtext source_code
    datetime created_at
    datetime updated_at }
  component_tags { bigint id PK
    bigint component_id FK
    varchar tag }
  component_frameworks { bigint id PK
    bigint component_id FK
    varchar framework }
```

Notes on the design:

- `external_id` is an addition to the specified columns: the public id the frontend and favorites already use (`cmp-001`, `local-…`). The numeric `id` stays internal.
- `component_code` holds one row per *bundle*: `framework = 'VANILLA'` carries `html_code`/`css_code`/`javascript_code`, `framework = 'REACT'` carries `source_code`. `component_frameworks` lists what is advertised (HTML, CSS, JavaScript, React) and is what filters use.
- Child rows are `ON DELETE CASCADE`; `(component_id, tag)`, `(component_id, framework)` and slugs/ids are unique. Indexes cover `(status, category)`, `(status, popularity)`, `(status, created_at)`, `(status, featured, popularity)`, tag and framework lookups.
- Flyway owns the schema (`ddl-auto: validate`); Hibernate never creates tables.
- Only `PUBLISHED` components are visible to the public API.

### API

Base path `/api/v1`. Swagger UI: `/swagger-ui.html`, OpenAPI JSON: `/v3/api-docs` (disabled in the `prod` profile unless `SWAGGER_ENABLED=true`).

| Method | Path | Purpose |
|---|---|---|
| GET | `/components` | search, filter, sort, paginate (database-level) |
| GET | `/components/{slug}` | one component with all code (incl. React source) |
| GET | `/components/featured` `/popular` `/recent` | rails (`?limit=`, default 6, max 50) |
| GET | `/components/{slug}/related` | related components |
| GET | `/components/facets` | filter options with counts |
| GET | `/components/categories`, `/categories`, `/categories/{slug}` | categories with counts |
| GET | `/stats` | catalog totals |
| GET | `/health` | liveness + database check (503 if the database is down) |
| POST | `/admin/components/import` | controlled import, needs `X-Admin-Token` (see below) |

`GET /components` parameters: `page` (0-based), `size` (default 12, capped at 100), `search`, `category` (name or slug), `framework` (repeat or comma-separated; **all** must match), `tags` (all must match), `sort` (`popularity`, `name`, `createdAt`, `updatedAt`; `popularity,desc` form also accepted), `direction`, `featured`, `ids`, `includeCode` (default `false`: list items carry no code; the UI sends `true` because cards render live previews, and React source is never in list responses). Ordering is always deterministic (requested sort, then name, then slug). Invalid values return `400`; a page past the end returns an empty `data` with correct totals.

```powershell
curl "http://localhost:8080/api/v1/components?page=0&size=12&search=button&category=Buttons&framework=React&sort=popularity,desc"
curl "http://localhost:8080/api/v1/components/glassmorphism-card"
curl "http://localhost:8080/api/v1/components/featured?limit=4"
curl "http://localhost:8080/api/v1/categories"
```

Response shape (list):

```json
{ "data": [ { "id": "cmp-001", "slug": "…", "name": "…", "description": "…", "category": "Buttons",
              "frameworks": ["HTML","CSS","React"], "tags": ["…"], "author": "DevLayers", "license": "MIT",
              "previewType": "card", "featured": false, "popularity": 940, "createdAt": "2026-11-02",
              "code": { "html": "…", "css": "…", "javascript": "…" } } ],
  "pagination": { "page": 0, "currentPage": 1, "pageSize": 12, "totalItems": 31, "totalPages": 3,
                  "hasNextPage": true, "hasPreviousPage": false } }
```

Errors always look like `{ "timestamp", "status", "error", "message", "path", "details"? }`. They never contain stack traces, SQL or driver text (those go to the server log). `404` component/category not found, `409` duplicate, `400` invalid input, `405` for any write attempt on the public routes, `503` database trouble, `500` anything else.

### Writes: the controlled import (no public write API)

There is **no public create/update/delete** on the catalog routes: any write method there is refused (`401` when not signed in, `403` when signed in; accounts and roles, added in Phase 6, are for contributing and moderating, not for editing the catalog directly). Components enter the database only through the import workflow or through moderation publishing (Phase 5), and the import never overwrites an existing component (duplicate slugs or ids are reported and skipped, or reject the file in `strict` mode):

1. **Startup seed**: `APP_SEED_ENABLED=true` (default in `dev`, off in `prod`) imports `seed/catalog.json` in skip-duplicates mode. It is idempotent: restarting never duplicates anything.
2. **CLI import** (needs shell access, opens no port):
   ```powershell
   java -jar target\component-library-backend-0.4.0.jar --spring.main.web-application-type=none --app.import.file=C:\path\my-components.json --app.import.mode=skip-duplicates --app.import.dry-run=true
   ```
   Drop `dry-run` to write. Prints a per-component report and exits (0 ok, 1 failed, 2 problems found).
3. **Operator endpoint** `POST /api/v1/admin/components/import?mode=skip-duplicates|strict&dryRun=true|false` with header `X-Admin-Token`. It is a single shared secret (`ADMIN_IMPORT_TOKEN`) compared in constant time, **not user authentication and not an account role**; it predates Phase 6 and is unchanged. With no token configured the route answers `404` like an unknown URL. The token is checked before the body is read; bodies over 2 MB, or without a Content-Length header, are refused (`413`), at most 100 components per request. The Studio's *Export → Submit to the catalog* panel uses this endpoint (the token is typed by you and kept in memory only).

The body is the Studio export format (`{ "format": "devlayers-components", "version": 1, "components": [...] }`). Each entry is validated (field limits, category exists, license and previewType allowed, frameworks listed **iff** their code exists, HTML required, reserved slugs rejected, tags normalized); invalid entries are reported with their messages and everything else still imports (unless `strict`). Imported code is stored as text and is never executed, on the server or in the app (React source from the API is shown as text; only first-party components bundled with the app are rendered).

Report example:

```json
{ "mode": "skip-duplicates", "dryRun": false, "total": 3, "imported": 1, "skipped": 1, "invalid": 1,
  "items": [ { "index": 0, "slug": "glass-card", "status": "SKIPPED_DUPLICATE", "messages": ["slug 'glass-card' already exists"] },
             { "index": 1, "slug": "new-one", "status": "IMPORTED", "messages": [] },
             { "index": 2, "slug": "bad-one", "status": "INVALID", "messages": ["category 'Nope' does not exist"] } ] }
```

Writes happen in one transaction (all new components of a request, or none) and every successful import clears the caches.

### Migrating the existing catalog

The 31 bundled components are already exported to `backend/src/main/resources/seed/catalog.json` (the file is ordinary data, read by the importer). To regenerate it after editing `src/catalog/`: `node scripts/export-catalog.mjs`. To move your Studio components into MySQL: Studio → Export (JSON file) → run the CLI import above, or submit them from the Export page. Recovery: imports never delete or overwrite, so re-running is safe; to undo an import, delete the rows in MySQL (`DELETE FROM components WHERE external_id = '…'`; child rows cascade) or restore a database backup.

### Performance and caching

- Search, filtering, sorting, counting and pagination run in SQL (JPA Specifications + `Pageable`); the catalog is never loaded into memory.
- List rows are loaded with a constant number of queries (no N+1: batched fetching of tags/frameworks/code, categories batch-loaded). Lists omit code unless requested; React source is only on the details response.
- Hikari connection pool (size and timeouts configurable), gzip for JSON, ETag + `Cache-Control: public, max-age=60` on catalog GETs, in-memory Caffeine caches (5 min) for details, featured/popular/recent, categories, facets and stats, cleared after every import. Search pages are deliberately not cached. Cached data is public catalog data only.
- Nothing has been measured yet. When the backend runs, time it yourself, for example `curl -w "%{time_total}\n" -o NUL -s "http://localhost:8080/api/v1/components?size=12"`.

### Security

Input validation and length limits everywhere; sort fields come from an allow-list (no user text reaches SQL; all queries are parameterized JPA); page size capped; CORS only for `CORS_ALLOWED_ORIGINS`; no stack traces or SQL in responses; secrets only from environment variables; `X-Content-Type-Options`, `X-Frame-Options` and `Referrer-Policy` headers; no write routes without the operator token or a role; stored JavaScript is never executed by the server. **Rate limiting is built in but in memory per API instance** (sign-in, registration, email requests, submissions and more); behind several instances or a proxy add a gateway/WAF limit and read the notes on `RATE_LIMIT_TRUST_FORWARDED_FOR`. The operator token is a shared secret, so use a long random value (or leave it empty to switch the endpoint off) and serve the API over HTTPS only. Account security is described in [Accounts, roles and sessions](#accounts-roles-and-sessions-phase-6).

### Run it locally (PowerShell)

Prerequisites: JDK 21, Maven 3.9+, and either Docker or MySQL 8.

**Option A: Docker Compose (database + API):**

```powershell
Copy-Item .env.example .env            # then edit .env: MYSQL_PASSWORD, MYSQL_ROOT_PASSWORD and JWT_SECRET (see the comments in the file)
docker compose up --build              # MySQL + API on http://localhost:8080 + Mailpit inbox on http://localhost:8025 ; the catalog is seeded on first start
```

**Option B: your own MySQL + Maven:**

```powershell
# one time, in a MySQL shell:
#   CREATE DATABASE devlayers CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
#   CREATE USER 'devlayers'@'%' IDENTIFIED BY 'choose-a-password';
#   GRANT ALL PRIVILEGES ON devlayers.* TO 'devlayers'@'%';
cd backend
$env:DB_PASSWORD = "choose-a-password"          # DB_URL / DB_USERNAME default to localhost:3306/devlayers and devlayers
mvn spring-boot:run                              # dev profile: Flyway migrates, the catalog is seeded, emails are printed in the log
```

Flyway runs automatically at startup (`flyway_schema_history` records it). Check: `http://localhost:8080/api/v1/health`.

**Frontend against the API:**

```powershell
# in the project root
"VITE_API_BASE_URL=http://localhost:8080/api/v1" | Out-File -Encoding ascii .env.local
npm run dev                                       # http://localhost:5173
```

Delete `.env.local` (or leave the variable empty) to go back to the bundled catalog.

### Environment variables (backend)

| Variable | Purpose | Default |
|---|---|---|
| `SPRING_PROFILES_ACTIVE` | `dev` or `prod` | `dev` |
| `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` | MySQL connection (password has no default) | `jdbc:mysql://localhost:3306/devlayers…`, `devlayers`, none |
| `CORS_ALLOWED_ORIGINS` | comma-separated frontend origins | `http://localhost:5173,http://localhost:4173` |
| `ADMIN_IMPORT_TOKEN` | enables the admin import endpoint | empty = disabled |
| `APP_SEED_ENABLED` | seed the bundled catalog at startup | `true` in dev, `false` in prod |
| `DB_POOL_SIZE` | connection pool size | `10` |
| `SWAGGER_ENABLED` | Swagger UI/OpenAPI in `prod` | `false` |
| `PORT` | HTTP port | `8080` |

The account, session and email variables (`JWT_SECRET`, `MAIL_*`, `AUTH_COOKIE_*`, `BOOTSTRAP_ADMIN_EMAIL`, rate limits, ...) are listed under [Accounts, roles and sessions](#environment-variables-phase-6-additions); `.env.example` documents all of them.

### Testing

```powershell
cd backend
mvn test            # unit + MockMvc/H2 tests; MySqlContainerTest runs only if Docker is available
cd ..
npm test            # frontend: 486 tests (catalog, Studio, API mode, accounts, dashboards, end-to-end journey)
```

Backend suites for Phases 4 and 5 (Phase 6 suites are listed under [Accounts, roles and sessions](#tests)): `ComponentApiTest` (list, pagination, search, filters, combined filters, sorting, details, featured/popular/recent, related, categories, facets, stats, health, no-write surface, error bodies), `AdminImportTest` and `AdminImportDisabledTest` (token, persistence, duplicates, strict, invalid input, dry run, scripts stored as text, size limit), `ComponentPersistenceTest` (relationships, cascade, unique constraints), plus unit tests for the query factory, specifications helpers, mapper, validator, import service (Mockito) and admin interceptor, and `MySqlContainerTest` (real MySQL, schema validation, 31-component seed).

### Production deployment

- **Database:** a managed MySQL 8 (any provider), utf8mb4. Create a dedicated user. Flyway creates the tables on first start.
- **Backend:** build the image from `backend/Dockerfile` (`docker build -t devlayers-api backend`) and run it on any container platform (Render, Railway, Fly.io, ECS, Cloud Run, …) with `SPRING_PROFILES_ACTIVE=prod`, `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `CORS_ALLOWED_ORIGINS=https://your-frontend`, `FRONTEND_URL`, `JWT_SECRET`, the `MAIL_*` settings, and optionally `ADMIN_IMPORT_TOKEN`. **Read the [production checklist](#production-configuration-and-checklist)** (HTTPS, same-site hosting, SMTP, first administrator) first. Seed once with `APP_SEED_ENABLED=true` (idempotent), then you may turn it off. Point the platform health check at `/api/v1/health` (or `/actuator/health/liveness`). Terminate TLS at the platform.
- **Frontend:** Vercel/Netlify with `VITE_API_BASE_URL=https://your-api/api/v1` set at build time.
- Logs go to stdout (the `prod` profile uses a timestamped pattern at INFO).

## Community contributions (Phase 5, updated by Phase 6)

> **Verification status.** Phase 5 was built and tested by the project owner on their own machine (`mvn test`: BUILD SUCCESS,
> 135 backend tests with one skipped, then the MySQL Testcontainers test as well). **Phase 6 then changed this feature**:
> contributors and moderators are now real accounts, so tracking tokens and the shared moderator secret are gone from
> normal use. The Phase 6 backend code has **not** been compiled or run by its author (see
> [Backend status](#backend-status-read-this-first)). This section describes the behaviour as of Phase 6.

Developers submit components at `/contribute` while signed in with a verified email; moderators review them at
`/moderation`; approved components are published to the public catalog with a version history.

```
Contributor ── POST /submissions (account) ──► component_submissions (PENDING, owner_id = the account)
Moderator   ── claim ► approve | reject | request changes ► publish ──► PublishingService (one transaction)
                                                                          └─► components + component_versions
Public API (/components, /categories ...) reads ONLY components with status PUBLISHED
```

### Workflow

```
PENDING ──claim──► UNDER_REVIEW ──┬─► APPROVED ──publish──► PUBLISHED
   ▲                              ├─► REJECTED                       (final)
   │                              └─► CHANGES_REQUESTED
   └────────── resubmit ◄──────────────────┘
```

`DRAFT` exists only in the contributor's browser ("Save draft" uses localStorage), so the first stored state is
`PENDING`. Everything not drawn above is refused with `409`. A contributor may **edit** a submission while it is
`PENDING` or `CHANGES_REQUESTED` and **resubmit** after changes were requested. `REJECTED` and `PUBLISHED` are final
(a rejected contributor submits again as a new submission). Every move is one `submission_history` row (with the
acting user's id) plus an audit-log entry. A moderator cannot review their own submission (administrators may), and
once a submission is claimed only the moderator holding it, or an administrator, can decide it (two moderators cannot
process the same submission at once).

### Database

`V3__submissions_and_versions.sql` created the submission tables; `V4__accounts_and_roles.sql` (Phase 6) added
`owner_id`, `legacy_unclaimed` and `claimed_by_user_id`, and `actor_user_id` on the history.

```mermaid
erDiagram
    categories ||--o{ component_submissions : "category_id"
    component_submissions ||--|{ submission_code : has
    component_submissions ||--o{ submission_tags : has
    component_submissions ||--|{ submission_history : "status changes"
    component_submissions }o--o| components : "published_component_id"
    components ||--|{ component_versions : "one row per version"
    users ||--o{ component_submissions : "owner_id"
```

`component_submissions` (public random `public_id`, never the numeric id; `active_slug` is unique while a submission is
open, so two people cannot hold the same slug even under a race), `submission_code` (same VANILLA/REACT layout as
`component_code`), `submission_tags`, `submission_history` (append-only; `feedback_public` marks what the contributor may
see), `component_versions` (code snapshot per version, unique `(component, version)`). `components.current_version` is the
version shown publicly. Submissions are deliberately **separate** from the catalog tables: nothing is copied over until
publishing.

### API (`/api/v1`)

| Method and path | Access | Purpose |
| --- | --- | --- |
| `POST /submissions` | signed in, **verified email**, rate limited, 1 MB cap | Create a submission owned by the caller |
| `GET /submissions/{id}`, `/status`, `/history` | the owner (Bearer token), or a legacy tracking token | Contributor view; no moderator-only notes |
| `PUT /submissions/{id}` | the owner, while `PENDING` or `CHANGES_REQUESTED` | Edit |
| `POST /submissions/{id}/resubmit` | the owner, from `CHANGES_REQUESTED` | Send back for review |
| `POST /submissions/{id}/claim-legacy` | signed in + `X-Tracking-Token` | Attach a pre-accounts submission to your account |
| `GET /moderation/submissions` | MODERATOR, ADMIN | Queue: `status, category, search, sort(submittedAt,updatedAt,name), direction, page, size` |
| `GET /moderation/submissions/counts` | MODERATOR, ADMIN | Count per status |
| `GET /moderation/submissions/{id}` | MODERATOR, ADMIN | Code, validation problems, warnings, contributor summary, full history |
| `POST /moderation/submissions/{id}/claim` `approve` `reject` `request-changes` `publish` | MODERATOR, ADMIN | Status moves. `reject` and `request-changes` need `{"reason": "..."}` (5-1000 chars, **shown to the contributor**); the others accept `{"note": "..."}` (internal, never shown to the contributor) |
| `GET /components/{slug}/versions`, `/versions/{version}` | public | Version history; one version with its code |

Errors keep the usual JSON shape; `429` carries `Retry-After`; `410` means an expired legacy tracking token.

### Validation (server side is authoritative)

The frontend checks the same rules for fast feedback, but the backend re-checks everything with the importer's
`ImportValidator` plus extra rules: name/slug/description/category/license/preview type, at least one valid tag,
author display name 2-80 characters (blank = the account's full name; the name is a label, not a verified identity),
HTML required, every listed framework needs code and every code tab needs its framework, code at most 60,000 characters
per tab, no control or null characters, reserved slugs refused, disabled categories refused, malformed JSON and wrong
content types refused, request body at most 1 MB (checked from `Content-Length` **before** parsing; chunked bodies are
refused). Duplicate detection: slug already public, slug already in an open submission, identical code already submitted
or published (SHA-256 of the normalized code). Clients cannot choose status, owner, popularity, featured or dates.
Submitted code is stored as inert text; the server never executes it, and previews run only in the sandboxed iframe.

### Submissions made before accounts existed (legacy tracking tokens)

Before Phase 6 a contributor was identified only by a tracking token (256 random bits, shown once, stored as an
HMAC-SHA256 keyed with `TRACKING_TOKEN_SECRET`). Those submissions have no known owner, so migration `V4` **keeps them,
marks them `legacy_unclaimed`, and never assigns them to any account on its own**. If `TRACKING_TOKEN_SECRET` is still
set, the holder of the old token can still read the status (`X-Tracking-Token`) and, once signed in, **claim** it
(`POST /submissions/{id}/claim-legacy`, audit entry `SUBMISSION_LEGACY_CLAIMED`). Without the secret those tokens stop
working and the submissions stay visible to moderators, marked "Legacy". New submissions never use tracking tokens.

### Moderation access

There is no shared moderator secret any more (`MODERATOR_TOKEN` is ignored, `X-Moderator-Token` is rejected by CORS).
Access is the `MODERATOR` or `ADMIN` role on a verified, active account, checked on every request on the server;
see [Roles and permissions](#roles-and-permissions). Every decision records who made it, when, the previous and the new
status, and the feedback. Moderator-only notes are never returned by contributor-facing endpoints.

### Publishing and versioning

`PublishingService.publish` runs in **one transaction** under a row lock: it checks the submission is APPROVED, validates
again, checks slug uniqueness, writes the component with code, tags and frameworks, creates the version row, then marks
the submission PUBLISHED with a timestamp and history. Any failure rolls everything back, the submission stays APPROVED
and can be retried; the failed attempt is recorded in the history (separate transaction), and the catalog caches are
cleared only after a successful commit. A first publication is version `1.0.0`. A submission with `updatesSlug` proposes a
new version: the existing code is first preserved as a version, the live component is updated in place (the original
author is kept), and a new `MAJOR.MINOR.PATCH` row is added (`versionBump`, default minor, plus a required description).
Version rows are only ever inserted, never updated, and `(component, version)` is unique, so an old version cannot be
overwritten. Anyone can read the history at `/components/:slug/versions`.

### Performance

Queue paging, filtering, search and sorting run in the database (`SubmissionSpecifications`); rows are lightweight (no
code); code is loaded only for the single-submission view; tag collections use batch fetching (no N+1); indexes on
`(status, submitted_at)`, `(owner_id, status)`, category, slug and content hash. Public component and version reads are
cached and all caches are cleared after publishing. Search pages are not cached.

### Remaining limitations

Update submissions are reviewed by moderators but any verified contributor may propose them for any component;
identical-code detection compares against submissions and versions published after the Phase 5 migration (baseline
versions created by the migration have no hash); the submission rate limit is in memory per instance (add a gateway
limit); the code editor has no linting beyond the live preview; reviewing React code is reading only (it is never
executed); contributors are not emailed when a decision is made (they see it on their dashboard).

## Accounts, roles and sessions (Phase 6)

> **Verification status, read this first.**
> - **Frontend:** 486 Vitest tests pass (checked in three time zones), the production build has no warnings, and ESLint (unused code, hook rules, undefined names) is clean. Selected checks were also *mutation-tested*: production code was deliberately broken to confirm a test fails.
> - **Backend:** 65 new and 28 modified Java source files, 25 new and 8 modified test classes (the backend now declares 429 test methods in 46 classes, up from 135 at the end of Phase 5) were written, but **the code has never been compiled with Maven and none of the new or changed tests have run**; the sandbox that produced it could not download dependencies. What was checked: every file parses with `javac`, Spring wiring and JPA queries were reviewed by script and by hand, the V4 migration was compared with the entities. Treat the first `mvn test` as the real verification, and send me the output of anything that fails.
> - **Never exercised anywhere:** a real browser walkthrough, Docker Compose with the new Mailpit service, a real SMTP server, a deployment.

Everything below describes how the code is *designed* to behave.

### What it adds

Registration with email verification, sign-in by email or username, short-lived access tokens with rotating refresh tokens
in an HttpOnly cookie, sign-out, password reset and change, profiles and public profile pages, a contributor dashboard
(`/dashboard`), a moderator dashboard (`/moderation`), an administrator area (`/admin`: users, categories, audit log,
platform statistics), server-synced favorites, and ownership of every new submission. Browsing the catalog still needs no
account. With `VITE_API_BASE_URL` empty (bundled catalog) the account features are simply not offered.

### Roles and permissions

Roles are `USER`, `MODERATOR` and `ADMIN`. They are stored on the account and **read from the database on every request**;
the role shown by the frontend is only for choosing which menu items to display. Nobody can register as moderator or
administrator, and no endpoint lets a user change their own role or status.

| Capability | Visitor | USER, email not verified | USER, verified | MODERATOR | ADMIN |
| --- | :-: | :-: | :-: | :-: | :-: |
| Browse the catalog, public profiles | yes | yes | yes | yes | yes |
| Register, log in, reset password | yes | yes | yes | yes | yes |
| Own profile, password change, dashboard, favorites | | yes | yes | yes | yes |
| Submit, edit own, resubmit | | no (403) | yes | yes | yes |
| Review queue: claim, approve, reject, request changes, publish | | | | yes (not their own work) | yes |
| See contributor summary on a submission | | | | yes | yes |
| Users: list, search, details, suspend, reactivate | | | | | yes |
| Grant or revoke `MODERATOR` | | | | | yes (target must be verified and active) |
| Categories: create, edit, enable/disable, delete unused | | | | | yes |
| Platform statistics, audit log | | | | | yes |
| Make or remove an `ADMIN`; change your own role or status; suspend an `ADMIN` | nobody through the API | | | | |

Notes: a suspended account is refused on its **next request** (its tokens are revoked and the user is re-read each time);
a moderator cannot grant themselves anything; the first administrator comes from
[a documented bootstrap](#first-administrator), never from open registration. Unknown or unauthorized routes are
denied by default (`anyRequest().denyAll()`), and every protected route is also annotated with `@PreAuthorize`.
The older **operator import** endpoint (`POST /admin/components/import`, header `X-Admin-Token`) is a Phase 4 shared secret,
not a role: it is **off unless `ADMIN_IMPORT_TOKEN` is set**, and you should leave it empty in production unless you need it.

### Architecture

```
Browser (React)                                 Spring Boot API                               MySQL
  AuthContext  ── access token: memory only ──► JwtDecoder → AuthUser (role + status re-read from the DB each request)
  apiClient    ── Authorization: Bearer ──────► @PreAuthorize / SecurityFilterChain (deny by default)
  HttpOnly cookie dl_refresh (never in JS) ───► /api/v1/auth/refresh only (path-scoped), rotated every time ─► refresh_tokens (hash)
  emails: verification / reset links ◄──────── MailService (SMTP, or the log in development) ─► email_verification_tokens, password_reset_tokens (hash)
```

```
backend/src/main/java/com/componentlibrary/
  security/   JwtService, AuthSettings, AuthCookies, PasswordPolicy, OpaqueTokens, RateLimiter, ClientIp,
              ClientHeaderInterceptor (CSRF guard), RequestSizeInterceptor, JwtUserConverter, RestAuthHandlers
  config/     SecurityConfig (filter chain, CORS), SecurityHeadersFilter, WebConfig, ...
  account/    AuthService, ProfileService, DashboardService, FavoriteService, AdminUserService, AdminCategoryService,
              AdminStatsService, AuditLogService, AdminBootstrap, AccountValidator, mail/ (SMTP or log)
  submission/ SubmissionService (ownership, edit, resubmit), SubmissionLookupService, SubmissionValidator
  moderation/ review workflow, claim, decisions
  controller/ AuthController, UserController, DashboardController, SubmissionController, ModerationController,
              AdminController, AdminUserController (HTTP only)
src/ (frontend)
  context/AuthContext.jsx, services/{authSession,authService,apiClient,userService,dashboardService,moderationService,adminService,...}
  components/{auth,account,navigation}, pages/{auth,dashboard,admin}, utils/{routeGuards,accountValidation,passwordRules}
```

### Database (`V4__accounts_and_roles.sql`)

```mermaid
erDiagram
  users ||--o| user_profiles : "has"
  users ||--o{ refresh_tokens : "sessions"
  users ||--o{ email_verification_tokens : "has"
  users ||--o{ password_reset_tokens : "has"
  users ||--o{ user_favorites : "saves"
  components ||--o{ user_favorites : "saved by"
  users ||--o{ audit_logs : "actor"
  users ||--o{ component_submissions : "owner_id"
  users { bigint id PK
    varchar username UK
    varchar email UK
    varchar password_hash
    varchar full_name
    varchar role
    varchar account_status
    boolean email_verified
    datetime terms_accepted_at
    datetime last_login_at }
  refresh_tokens { bigint id PK
    bigint user_id FK
    varchar token_hash UK
    datetime expires_at
    datetime revoked_at
    boolean rotated }
  audit_logs { bigint id PK
    bigint actor_user_id FK
    varchar action
    varchar entity_type
    varchar entity_id
    varchar details }
```

- `users`: `username` and `email` are stored lower-case and unique; `password_hash` is BCrypt (strength 12). `role` is `USER | MODERATOR | ADMIN`, `account_status` is `ACTIVE | SUSPENDED`.
- `user_profiles` (one per user): bio, avatar URL, website, GitHub and LinkedIn URLs. Public profiles (`/users/{username}`) show only these plus the username, display name and published-component information, and only for active, verified accounts. Email addresses are never public.
- `refresh_tokens`, `email_verification_tokens`, `password_reset_tokens` store only the **SHA-256 hash** of a random 256-bit token, an expiry and a used/revoked time. A leaked database dump therefore contains no usable token and no password.
- `user_favorites`: unique `(user_id, component_id)`, cascades with the user and the component.
- `audit_logs`: who (`actor_user_id`, null for the system), what (`action`, `entity_type`, `entity_id`), when, and a `details` text that never holds passwords, tokens or other secrets.
- Changes to older tables: `component_submissions.owner_id`, `legacy_unclaimed`, `claimed_by_user_id`; `submission_history.actor_user_id`; `categories.enabled`. All existing submissions are marked **legacy and unclaimed** (nobody is guessed to be their owner).

**Migration and rollback.** Flyway applies `V4` automatically at startup after `V1`-`V3`; it only adds tables and columns and
marks existing submissions as legacy, so existing catalog data is untouched. Flyway has no automatic "down" migration: take a
database backup before the first start with this version, and to go back restore that backup (or drop the Phase 6 tables and
columns by hand and delete the `V4` row in `flyway_schema_history`).

### API (`/api/v1`)

All bodies are JSON. Responses never contain password hashes, token hashes or refresh tokens, and the API returns DTOs, never entities.
Errors use `{ timestamp, status, error, message, path, details[] }`; `details` holds field messages such as `"password: must contain at least one digit"`.

**Authentication**

| Method and path | Access | Purpose |
| --- | --- | --- |
| `POST /auth/register` | public, rate limited | Create a `USER` account and send a verification email (`201`), or `409` saying whether the username, the email or both are taken |
| `POST /auth/login` | public, client header, rate limited | `{identifier, password}` (email or username) → `{accessToken, tokenType, expiresIn, user}` + the refresh cookie |
| `POST /auth/refresh` | cookie, client header | Rotate the refresh token, return a new access token |
| `POST /auth/logout` | cookie, client header | Revoke this refresh token, clear the cookie (`204`) |
| `POST /auth/logout-all` | signed in | Revoke every session of the account (`204`) |
| `GET /auth/me` | signed in | The current user (fresh from the database) |
| `POST /auth/verify-email` | public | `{token}` |
| `POST /auth/resend-verification` | public, rate limited | `{email}`; always the same answer |
| `POST /auth/forgot-password` | public, rate limited | `{email}`; always the same answer |
| `POST /auth/reset-password` | public | `{token, password}`; revokes every refresh token of the account |
| `POST /auth/change-password` | signed in, rate limited | `{currentPassword, newPassword}`; ends the other sessions |

**Profile, dashboard, favorites**

| Method and path | Access | Purpose |
| --- | --- | --- |
| `GET /users/me`, `PUT /users/me` | signed in | Own profile; update name, bio, avatar URL, website, GitHub, LinkedIn (a role or status field is not accepted) |
| `GET /users/{username}` | public | Public profile only |
| `GET /dashboard/overview` | signed in | Counts by status, favorites |
| `GET /dashboard/submissions` | signed in | My submissions: `status`, `page`, `size` |
| `GET /dashboard/favorites`, `/favorites/ids` | signed in | Saved components (published only), or just their ids |
| `POST` / `DELETE /dashboard/favorites/{componentId}` | signed in | Save / remove |

**Administration** (`ADMIN` only; the first two rows of the moderation API are in the Phase 5 section above)

| Method and path | Purpose |
| --- | --- |
| `GET /admin/users` | `search` (username, email or name), filter by `role` and `status`; paginated |
| `GET /admin/users/{id}` | Details, session count, submission counts |
| `PATCH /admin/users/{id}/status` | `{status: ACTIVE\|SUSPENDED, reason?}` |
| `PATCH /admin/users/{id}/role` | `{role: USER\|MODERATOR, reason?}` |
| `GET /admin/statistics` | Users by role and status, submissions by status, pending queue, recent activity |
| `GET /admin/audit-logs` | Filter by `action`, `entityType`, `actorId` and free-text `search`; paginated, newest first |
| `GET` / `POST` / `PUT` / `DELETE /admin/categories` | List, create, edit (name, description, `enabled`), delete only when nothing references it |

Pagination is `?page=0&size=20` and answers `{ data, pagination: { page, currentPage, pageSize, totalItems, totalPages, hasNextPage, hasPreviousPage } }`.
Swagger UI (`/swagger-ui.html`) lists everything when enabled.

### Flows

**Registration and verification.** The form needs full name, username (3-30 characters: letters, digits, `_` and `-`, starting with a letter or
digit, stored in lower case, some names reserved), email, password, confirmation, and acceptance of the terms. The server checks every
rule again. *Unique usernames and emails mean registration has to tell people when one is taken*, so **this is the one endpoint that
reveals whether an email address already has an account** (`409`). The mitigation is a rate limit of 5 registrations per hour per
address; if that trade-off is unacceptable for you, replace the `409` with a generic answer and an email to the existing owner. A
verification email contains a link to `/verify-email?token=…`; the page reads the token, **removes it from the address bar**, and
sends it once. Tokens expire after 24 hours, work once, and asking for a new one invalidates the
older ones. Until the address is verified the user can sign in and browse, but cannot submit, edit or resubmit (`403`).

**Password rules.** At least 10 characters (at most 72 bytes, the BCrypt limit), a letter and a digit, at least 4 different
characters, not a very common password, and not containing the username or the part of the email before `@` (when those are 4+
characters long). The same rules run in the browser (a live checklist) and on the server.

**Sign-in.** The identifier may be an email or a username. Failure always says *"Invalid email/username or password."*, whichever part was wrong,
and takes about the same time for unknown accounts. Failed attempts are counted per account+address (5 per 15 minutes) and per
address (30 per 15 minutes), then `429` with `Retry-After`. A **suspended** account is told so only after the correct password
(`403`), and an unverified one may sign in. Success returns the access token in the body and sets the refresh cookie.

**Token lifecycle**

| Token | What it is | Where it lives | Lifetime | Server stores | Ends when |
| --- | --- | --- | --- | --- | --- |
| Access token | JWT (HS256), claims `iss`, `sub` (user id), `iat`, `exp`, `jti`; **no role claim** | JavaScript memory only | 10 minutes | nothing | it expires |
| Refresh token | 256 random bits, opaque | HttpOnly cookie `dl_refresh`, `Path=/api/v1/auth`, `Secure`, `SameSite` (configurable) | 14 days, **replaced at every refresh** | SHA-256 hash | logout, logout-all, password change/reset, suspension, reuse detection, expiry |
| Verification token | 256 random bits | link in an email | 24 hours | SHA-256 hash | used once, replaced by a newer one, expiry |
| Reset token | 256 random bits | link in an email | 60 minutes | SHA-256 hash | used once, replaced by a newer one, expiry |

*Access token.* The frontend keeps it (and the user object) in memory; nothing sensitive is written to `localStorage`
(only a harmless "was signed in" hint that decides whether to try a silent refresh on page load). It is renewed shortly
before it expires and, after a `401`, once more before the request is retried.

*Refresh rotation.* Each refresh revokes the cookie's token and issues a new one, under a database lock so two requests cannot both succeed.
If a token that was already **rotated** is presented again, it is treated as theft: every session of the account is revoked and the event
`REFRESH_TOKEN_REUSE` is audited. A second tab that races within a 10-second grace window is refused without clearing the cookie, because
the other tab's new cookie is already stored. A token revoked by logout or suspension is simply refused.

*Logout.* Revokes the refresh token on the server, clears the cookie, and the frontend clears its memory and redirects.

*Known trade-offs.* Access tokens are not individually revocable, so after a password change or reset an already-issued access token
still works for up to 10 minutes (refresh tokens die at once, so the session cannot be extended). Suspension and role changes
are immediate on the server because the account is re-read on every request; the *menu* in an open browser tab updates at
the next refresh, sign-in or reload, but the server never trusts it.

**Password reset.** `/forgot-password` always answers *"If that address has an account, we have sent a link"*. The emailed link opens
`/reset-password`; the new password must pass the rules; the token works once for 60 minutes; success revokes every session,
sends a "your password was changed" notice and takes the user to sign in. Passwords are never emailed or logged.

**Ownership and review.** The submission's owner is the account that sent it. The dashboard lists only your own, shows reviewer feedback
and history (never internal notes), lets you edit while `PENDING` or `CHANGES_REQUESTED`, and resubmit. Moderators work from
`/moderation` ([workflow](#workflow)). Local favorites are merged into the account at sign-in (up to 100, unpublished ones skipped).

### Security design

- **No long-lived token in the browser's storage.** Access token in memory, refresh token in an HttpOnly cookie that JavaScript cannot read and that the API never puts in a response body.
- **CSRF without a CSRF token.** Only `login`, `refresh` and `logout` use the cookie. They require the custom header `X-DevLayers-Client: web`, which a cross-site form cannot send and which needs a CORS preflight that only the configured origins pass, **and**, when the browser sends an `Origin`, that origin must be on the allow-list. Everything else is authenticated by the `Authorization` header, which a forged cross-site request cannot attach, so no cookie is trusted outside `/api/v1/auth`.
- **CORS** allows only `CORS_ALLOWED_ORIGINS` (a wildcard is refused at startup) and credentials only on `/api/v1/auth/**`. The operator import route has its own narrow rule for its `X-Admin-Token` header.
- **Passwords** are hashed with BCrypt, never stored, logged or returned; the length cap stops BCrypt truncation and oversized-password abuse.
- **Tokens** (refresh, verification, reset) are random 256-bit values, compared by SHA-256 hash, single-purpose, and always checked for expiry and revocation.
- **Account enumeration.** Login, resend-verification and forgot-password give identical answers whether or not an account exists, and per-address email budgets silently stop sending instead of revealing anything. **Registration is the exception** (see above): it must say that a username or email is taken, and is rate limited for that reason.
- **Rate limiting** on register, login, refresh, email requests, password change and submissions (in memory, per API instance).
- **Request size.** JSON bodies over `REQUEST_MAX_BYTES` (default 64 KB) are refused with `413` on the account, moderation and admin endpoints before parsing; submissions have their own 1 MB limit.
- **Audit log** for registrations, verification, role and status changes, password events, refresh-token reuse, failed and suspended sign-ins, review decisions, publishing, category changes. It never stores passwords, tokens or request bodies.
- **Headers:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store` on private endpoints. Stack traces and SQL never reach responses.
- **Avatars** are rendered only from `https` URLs, with `referrerpolicy="no-referrer"` and a text fallback. Profile links must be `https` addresses (the GitHub field must be on `github.com`, the LinkedIn field on `linkedin.com`) and open in a new tab with `rel="noopener noreferrer nofollow ugc"`.

### First administrator

No default account and no password in configuration exist. To create the first administrator:

1. Set `BOOTSTRAP_ADMIN_EMAIL` to the email address of that person and (re)start the API.
2. That person registers at `/register` with exactly that address and clicks the verification link (with Docker Compose it arrives in the Mailpit inbox, `http://localhost:8025`).
3. When the address is verified, **and only while no administrator exists**, the account is promoted once (audit entry `ADMIN_BOOTSTRAPPED`). If they verified before you set the variable, the promotion happens at the next API start.
4. Sign in; **Administration** appears in the menu. Remove `BOOTSTRAP_ADMIN_EMAIL` from the configuration.

Further moderators are made from `/admin/users`. There is deliberately no API to create administrators: to add another, a database operator changes the role in MySQL
(`UPDATE users SET role = 'ADMIN' WHERE email = '…';`) and should note it in the runbook.

### Run it locally (PowerShell)

```powershell
Copy-Item .env.example .env
# Edit .env: MYSQL_PASSWORD, MYSQL_ROOT_PASSWORD, JWT_SECRET (the file shows a one-line PowerShell generator),
# BOOTSTRAP_ADMIN_EMAIL=<your own address>. If port 8080 is taken: BACKEND_PORT=8081.
docker compose up --build
# API       http://localhost:8080/api/v1/health         Mailpit inbox  http://localhost:8025
"VITE_API_BASE_URL=http://localhost:8080/api/v1" | Out-File -Encoding ascii .env.local
npm install
npm run dev                                              # http://localhost:5173
```

Without Docker: use the `dev` profile (`SPRING_PROFILES_ACTIVE=dev`, the default for `mvn spring-boot:run`). It prints verification and reset links to the **server log**
(`MAIL_MODE=log`, development only, the production profile refuses to start with it) and uses a random signing key if `JWT_SECRET` is empty (everyone is signed out at each restart).

### Production configuration and checklist

Never commit secrets: keep them in your host's secret store or an untracked `.env`.

- [ ] `SPRING_PROFILES_ACTIVE=prod`; a dedicated MySQL user; database backup before the first start with `V4`.
- [ ] `JWT_SECRET`: random, at least 32 characters, unique per environment (`openssl rand -base64 48`).
- [ ] HTTPS everywhere (terminate TLS at the platform or proxy); keep `AUTH_COOKIE_SECURE=true` (the default); consider HSTS at the proxy.
- [ ] **Deploy the web app and the API on the same site**: `app.example.com` + `api.example.com`, or the API proxied under the app's own address. Keep `AUTH_COOKIE_SAMESITE=Lax`. Hosting them on unrelated domains (for example `*.vercel.app` + `*.onrender.com`) needs `SameSite=None`, which browsers increasingly block as a third-party cookie; sign-in would then not survive a reload.
- [ ] `CORS_ALLOWED_ORIGINS` = the exact `https://…` origin(s) of the web app; `FRONTEND_URL` the same origin.
- [ ] Real SMTP: `MAIL_MODE=smtp`, host, port, credentials, `MAIL_FROM` on a domain with SPF/DKIM/DMARC set up. Send yourself a verification and a reset email before launch.
- [ ] `BOOTSTRAP_ADMIN_EMAIL` set only until the first administrator exists, then removed.
- [ ] `RATE_LIMIT_TRUST_FORWARDED_FOR=true` **only** behind a proxy you control that overwrites `X-Forwarded-For`. If it stays `false` behind a proxy, every visitor looks like the proxy and shares one rate-limit bucket.
- [ ] The rate limiter is in memory per instance: run one instance, or add a gateway or WAF limit as well.
- [ ] `ADMIN_IMPORT_TOKEN` empty (import off) unless needed; `SWAGGER_ENABLED=false`; `APP_SEED_ENABLED=false` after the first start.
- [ ] Replace the placeholder text on `/terms` with terms and a privacy notice that your own legal advisor has reviewed.
- [ ] Decide how to rotate `JWT_SECRET` (it signs everybody out) and how long to keep logs and `audit_logs`.
- [ ] Run `mvn test`, `npm test` and `npm run build` in CI before every release.

### Environment variables (Phase 6 additions)

| Variable | Meaning | Default |
| --- | --- | --- |
| `JWT_SECRET` | Access-token signing key, ≥ 32 characters. **Required in production** | none (random per start in `dev`) |
| `JWT_ACCESS_TOKEN_MINUTES` | Access-token lifetime | `10` |
| `REFRESH_TOKEN_DAYS` | Refresh-token lifetime | `14` |
| `EMAIL_VERIFICATION_HOURS`, `PASSWORD_RESET_MINUTES` | Link lifetimes | `24`, `60` |
| `BCRYPT_STRENGTH` | BCrypt cost (≥ 10 in production) | `12` |
| `AUTH_COOKIE_SECURE` | `Secure` flag of the refresh cookie | `true` (`false` in `dev`) |
| `AUTH_COOKIE_SAMESITE` | `Strict`, `Lax` or `None` (`None` needs `Secure`) | `Lax` |
| `AUTH_COOKIE_DOMAIN` | Cookie domain; empty = host-only (recommended) | empty |
| `FRONTEND_URL` | Origin used to build email links | `http://localhost:5173` |
| `CORS_ALLOWED_ORIGINS` | Allowed browser origins, explicit | `http://localhost:5173,http://localhost:4173` |
| `BOOTSTRAP_ADMIN_EMAIL` | Address of the first administrator | empty |
| `MAIL_MODE` | `smtp` (required in production) or `log` (development only) | `log` |
| `MAIL_HOST`, `MAIL_PORT`, `MAIL_FROM` | SMTP server, port, sender address | none, `587`, none |
| `MAIL_USERNAME`, `MAIL_PASSWORD` | SMTP credentials | empty |
| `MAIL_SMTP_AUTH` | Force SMTP login on or off | on when `MAIL_USERNAME` is set |
| `MAIL_STARTTLS`, `MAIL_SSL` | STARTTLS / implicit TLS | `true`, `false` |
| `REQUEST_MAX_BYTES` | Largest JSON body on account, moderation and admin endpoints | `65536` |
| `RATE_LIMIT_LOGIN_LIMIT`, `RATE_LIMIT_LOGIN_IP_LIMIT`, `RATE_LIMIT_REGISTER_LIMIT`, `RATE_LIMIT_EMAIL_ACTIONS_LIMIT`, `RATE_LIMIT_EMAIL_PER_ADDRESS_LIMIT`, `RATE_LIMIT_PASSWORD_CHANGE_LIMIT`, `RATE_LIMIT_REFRESH_LIMIT`, `RATE_LIMIT_SUBMISSION_EDIT_LIMIT` | Count per window (windows are fixed; see `application.yml`) | `5`, `30`, `5`, `10`, `3`, `5`, `120`, `30` |
| `TRACKING_TOKEN_SECRET` | **Legacy**: only for tracking links created before accounts existed | empty |
| `MODERATOR_TOKEN` | **Removed**: ignored | |
| `BACKEND_PORT` | Host port of the API container in `docker-compose.yml` | `8080` |

### Frontend routes

| Route | Who |
| --- | --- |
| `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email` | everyone (signed-in users are sent to the dashboard) |
| `/dashboard`, `/dashboard/profile`, `/dashboard/submissions` (+ `/:id`), `/dashboard/favorites`, `/dashboard/security` | signed in |
| `/moderation`, `/moderation/submissions/:id` | `MODERATOR`, `ADMIN` |
| `/admin`, `/admin/users`, `/admin/categories`, `/admin/audit-logs` | `ADMIN` |
| `/users/:username` | public profile |

A guard shows the sign-in page (and returns you to where you were, never to an outside address), or an "unauthorized" page when the
role is wrong; none of these checks replaces the server's. When the session cannot be renewed, the app clears its state and
sends you to sign in with a notice; a half-written submission is kept as a local draft so it is not lost.

### Tests

Backend (JUnit 5, MockMvc, H2 in MySQL mode; **written but not yet run**): `AuthRegistrationTest`, `AuthLoginTest`,
`AuthSessionTest` (rotation, reuse detection, logout, expiry, suspended users), `EmailVerificationTest`, `PasswordResetTest`,
`ChangePasswordTest`, `ProfileApiTest`, `DashboardApiTest` (ownership, favorites), `AdminUserApiTest`, `AdminCategoryApiTest`,
`AdminStatsApiTest` (audit log), `AdminBootstrapTest`, `AuthorizationMatrixTest` (a table of routes against each role, plus deny-by-default checks for unknown paths),
`ModerationRulesTest`, `ModerationWorkflowTest`, `SubmissionEditFlowTest`, `LegacySubmissionTest`, `CorsPreflightTest`, and unit tests for
`PasswordPolicy`, `JwtService`, `AuthSettings`, `AuthCookies`, `AccountValidator`, `OpaqueTokens`, `RateLimiter`, `Mail`.

```powershell
cd backend
mvn -DskipTests test-compile     # first: does everything compile?
mvn test                         # all backend tests (MySqlContainerTest only runs when Docker is reachable)
cd ..
npm test                         # frontend: 486 tests
npm run build
```

Frontend (Vitest, React Testing Library; **run**): registration, login, forgot/reset password and e-mail verification pages; session handling
(refresh, single-flight retry, expiry); protected routes and role-aware navigation; dashboard, moderation and admin pages; favorites sync;
the submission flow while signed in; public profiles; and `endToEnd.test.jsx`, one long journey against an in-memory server:
register → verify → log in → submit → see it on the dashboard → blocked from `/moderation` and `/admin` → a moderator requests changes →
the contributor resubmits → the moderator approves and publishes → an administrator makes the contributor a moderator → the audit log shows
it all → the new moderator's menu changes.

### Limitations of this phase

- No two-factor sign-in, no email-address change, no account deletion or data export, no "remember this device" list.
- Contributors are not emailed about review decisions; they see them on the dashboard. Only three emails exist: verification, password reset, "your password was changed".
- The admin area covers users, categories, statistics and the audit log. **Tag management, management of already-published components and site-wide settings are not built.**
- The Terms of Use page is placeholder text and must be replaced before real use.
- Rate limits live in memory in each API instance and are lost on restart.
- Access tokens cannot be revoked one by one (up to 10 minutes of validity remains after a password change); a stale menu in an open tab is corrected at the next refresh.
- Moderator promotion needs a verified, active account; there is no API to create administrators (see [First administrator](#first-administrator)).

## Install and run

```powershell
npm install
npm run dev        # http://localhost:5173
npm test           # Vitest, single run
npm run build      # production build to dist/
npm run preview    # serve dist/ at http://localhost:4173
```

## Environment

Copy `.env.example` to `.env`. `VITE_API_BASE_URL` (e.g. `http://localhost:8080/api/v1`) switches the app to the backend; leave it empty to use the bundled catalog. `VITE_SITE_URL` (e.g. `https://your-app.vercel.app`, no trailing slash) enables canonical/og tags in `index.html` and generates `sitemap.xml`. `VITE_` variables are public and compiled into the bundle: never put secrets in them. Backend secrets (database password, `JWT_SECRET`, SMTP password, operator token) are plain environment variables of the backend only and must never be committed.

## Deploy (Vercel)

1. Push the project to GitHub.
2. Vercel → Add New → Project → import the repository. Framework preset: Vite (build `npm run build`, output `dist`; `vercel.json` already sets these and the SPA rewrite).
3. Add environment variable `VITE_SITE_URL` with the production URL, then Deploy. If you only know the URL after the first deploy, set it and redeploy.

Netlify works too: `netlify.toml` and `public/_redirects` provide the SPA fallback. For the API, add `VITE_API_BASE_URL=https://your-api.example.com/api/v1` as a build-time variable (it is baked in at build time, so rebuild after changing it) and add the frontend URL to the backend's `CORS_ALLOWED_ORIGINS` and `FRONTEND_URL`. **Sign-in uses a cookie, so host the site and the API on the same site** (for example `app.example.com` and `api.example.com`); unrelated domains need `SameSite=None`, which browsers increasingly block. See the production checklist above.

## Known limitations

- SEO metadata is set client-side; there is no prerendering, so crawlers that don't run JavaScript see only the default tags. The sitemap lists routes only.
- `popularity` is an editorial ranking value, not a usage count, and is never shown as a statistic.
- Built-in previews are first-party code. Studio previews run your own HTML/CSS/JS in a sandboxed iframe, and local React code is never executed. There are no server-side protections of any kind; headers in `vercel.json` are basic hardening only.
- The "customize" panel and a playground are not built; code is view/copy only.
- Studio drafts live in one browser and are not synced (see Component Studio). **Favorites** are synced to your account only while you are signed in with the API enabled; otherwise they stay in the browser. In API mode, Studio drafts are not shown in Explore until an admin imports them.
- The "saved only" filter sends favorite ids in the URL, so at most 100 are applied in API mode.
- Search uses `LIKE '%term%'`, which cannot use an index. That is fine for hundreds of components; a MySQL FULLTEXT index is the next step for a much larger catalog.

## Roadmap (not started)

Not built yet, in no particular order: two-factor sign-in, email-address change, account deletion and data export, reviews, tag and published-component management and site settings in the admin area, email notifications about review decisions, a gateway-level rate limit.
