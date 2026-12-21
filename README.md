# DevLayers

A browsable library of reusable UI components. Search and filter the catalog, preview every component live, switch between HTML, CSS, JavaScript and React, and copy exactly the code you need. No account is required.

> **Status:** Phase 4: React frontend + Spring Boot / MySQL catalog API. Nothing here has been deployed by the author; deployment steps are below. **Verification status of the Java backend:** see [Backend status](#backend-status-read-this-first).

## Features

- 31 components across 12 categories, each with real HTML/CSS/JS/React code (frameworks are derived from the files that exist, so none is advertised without code).
- Explore: debounced search, category / framework / tag filters, 5 sort orders, pagination (12/24/48 per page), saved-only filter.
- Full URL state: `search`, `category`, `framework`, `tags`, `sort`, `page`, `pageSize`, `saved`. Refresh, Back/Forward and direct links work; invalid values are normalized.
- Detail pages: breadcrumbs, sandboxed live preview, framework tabs (`?framework=`), highlighted code, copy button, related components.
- **Component Studio** (`/studio`): create, edit, duplicate, delete, import and export your own components, stored in this browser only. See below.
- Local favorites (browser `localStorage`), light/dark/system theme with no flash, skeletons, empty and error states, error boundaries.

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
  services/       componentService (the only data boundary), catalogSource, favoritesStore, localComponentService (Studio storage)
  hooks/          useExploreParams, useComponents, useAsync, useDebounce, useFavorites, useTheme
  utils/          componentFilters, pagination, queryParams, validation, clipboard, highlight,
                  componentValidator, componentImporter, componentExporter, previewDocument
  pages/          Home, Explore, ComponentDetails, Studio, NotFound
  tests/          Vitest suites
```

- **Two data sources, one contract (Phase 4).** `VITE_API_BASE_URL` set → the API (`services/remoteCatalog.js`); empty → the bundled catalog (`services/localCatalogService.js`, exactly Phases 1-3). `componentService.js` picks one; `apiClient.js` is the only code that calls `fetch`.
- **Service layer.** Pages call `componentService.getComponents({page, limit, search, category, framework, tags, sort})` and receive `{ data, pagination: { currentPage, pageSize, totalItems, totalPages, hasNextPage, hasPreviousPage } }`, the shape of a future `GET /api/components`. List items omit React source; details load the full entry.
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

## Backend (Phase 4)

### Backend status (read this first)

The backend in `backend/` was written in an environment that could not download Maven dependencies, so **the Java code has not been compiled and its tests have not been run by the author**. What *was* verified: every Java file parses (a `javac` syntax pass), the seed data and migration category list were checked against the validation rules by automated frontend tests (`src/tests/backendContract.test.js`), and the production frontend bundle was exercised in a real browser against a stand-in HTTP server. The first thing to do is run the backend tests on your machine (`mvn test`, below). If something fails, the failure output is the fastest way to fix it.

Also unverified: Docker/Compose, a real MySQL connection, Hibernate schema validation against MySQL (`MySqlContainerTest` covers it when Docker is available), and API latency (nothing was measured, so no performance numbers are claimed).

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
  config/         CorsConfig, CacheConfig, WebConfig, AdminAccessInterceptor, JacksonConfig, OpenApiConfig
  validation/     CatalogRules (the same rules as the frontend validators)
backend/src/main/resources/
  application.yml, application-dev.yml, application-prod.yml
  db/migration/   V1__create_schema.sql, V2__seed_categories.sql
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

There are no accounts in this phase, so there is **no public create/update/delete**; `POST/PUT/DELETE` on the catalog routes return 405. Components enter the database only through the import workflow, which never overwrites an existing component (duplicate slugs or ids are reported and skipped, or reject the file in `strict` mode):

1. **Startup seed**: `APP_SEED_ENABLED=true` (default in `dev`, off in `prod`) imports `seed/catalog.json` in skip-duplicates mode. It is idempotent: restarting never duplicates anything.
2. **CLI import** (needs shell access, opens no port):
   ```powershell
   java -jar target\component-library-backend-0.4.0.jar --spring.main.web-application-type=none --app.import.file=C:\path\my-components.json --app.import.mode=skip-duplicates --app.import.dry-run=true
   ```
   Drop `dry-run` to write. Prints a per-component report and exits (0 ok, 1 failed, 2 problems found).
3. **Admin endpoint** `POST /api/v1/admin/components/import?mode=skip-duplicates|strict&dryRun=true|false` with header `X-Admin-Token`. It is a single shared secret (`ADMIN_IMPORT_TOKEN`) compared in constant time, **not user authentication**. With no token configured the route answers `404` like an unknown URL. The token is checked before the body is read; bodies over 2 MB, or without a Content-Length header, are refused (`413`), at most 100 components per request. The Studio's *Export → Submit to the catalog* panel uses this endpoint (the token is typed by you and kept in memory only).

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

Input validation and length limits everywhere; sort fields come from an allow-list (no user text reaches SQL; all queries are parameterized JPA); page size capped; CORS only for `CORS_ALLOWED_ORIGINS`; no stack traces or SQL in responses; secrets only from environment variables; `X-Content-Type-Options`, `X-Frame-Options` and `Referrer-Policy` headers; no write routes without the admin token; stored JavaScript is never executed by the server. **Rate limiting is not implemented in the app**: put the API behind your platform's gateway/WAF or a reverse proxy rate limit. The admin token is a shared secret, so use a long random value and serve the API over HTTPS only.

### Run it locally (PowerShell)

Prerequisites: JDK 21, Maven 3.9+, and either Docker or MySQL 8.

**Option A: Docker Compose (database + API):**

```powershell
Copy-Item .env.example .env            # then edit .env: set MYSQL_PASSWORD, MYSQL_ROOT_PASSWORD (and ADMIN_IMPORT_TOKEN if you want imports)
docker compose up --build              # MySQL + API on http://localhost:8080 ; the catalog is seeded on first start
```

**Option B: your own MySQL + Maven:**

```powershell
# one time, in a MySQL shell:
#   CREATE DATABASE devlayers CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
#   CREATE USER 'devlayers'@'%' IDENTIFIED BY 'choose-a-password';
#   GRANT ALL PRIVILEGES ON devlayers.* TO 'devlayers'@'%';
cd backend
$env:DB_PASSWORD = "choose-a-password"          # DB_URL / DB_USERNAME default to localhost:3306/devlayers and devlayers
mvn spring-boot:run                              # dev profile: Flyway migrates, the catalog is seeded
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

### Testing

```powershell
cd backend
mvn test            # unit + MockMvc/H2 tests; MySqlContainerTest runs only if Docker is available
cd ..
npm test            # frontend: 182 tests incl. API-mode integration, fake backend, contract tests
```

Backend suites: `ComponentApiTest` (list, pagination, search, filters, combined filters, sorting, details, featured/popular/recent, related, categories, facets, stats, health, no-write surface, error bodies), `AdminImportTest` and `AdminImportDisabledTest` (token, persistence, duplicates, strict, invalid input, dry run, scripts stored as text, size limit), `ComponentPersistenceTest` (relationships, cascade, unique constraints), plus unit tests for the query factory, specifications helpers, mapper, validator, import service (Mockito) and admin interceptor, and `MySqlContainerTest` (real MySQL, schema validation, 31-component seed).

### Production deployment

- **Database:** a managed MySQL 8 (any provider), utf8mb4. Create a dedicated user. Flyway creates the tables on first start.
- **Backend:** build the image from `backend/Dockerfile` (`docker build -t devlayers-api backend`) and run it on any container platform (Render, Railway, Fly.io, ECS, Cloud Run, …) with `SPRING_PROFILES_ACTIVE=prod`, `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `CORS_ALLOWED_ORIGINS=https://your-frontend`, and optionally `ADMIN_IMPORT_TOKEN`. Seed once with `APP_SEED_ENABLED=true` (idempotent), then you may turn it off. Point the platform health check at `/api/v1/health` (or `/actuator/health/liveness`). Terminate TLS at the platform.
- **Frontend:** Vercel/Netlify with `VITE_API_BASE_URL=https://your-api/api/v1` set at build time.
- Logs go to stdout (the `prod` profile uses a timestamped pattern at INFO).

## Community contributions (Phase 5)

> **Verification status.** The frontend is tested (204 Vitest tests, production build). The Spring Boot code and its
> JUnit tests were written but have **not been compiled or run** in the environment that produced them (no Maven
> Central, MySQL or Docker there). Run `mvn test` first and fix anything it reports; see "Run it" below.

Developers submit components at `/contribute`; moderators review them at `/moderation`; approved components are
published to the public catalog with a version history. There are still **no user accounts**.

```
Contributor ── POST /submissions ──► component_submissions (PENDING, private)   ──► tracking token (shown once)
Moderator  ── claim ► approve ► publish ──► PublishingService (one transaction) ──► components + component_versions
Public API (/components, /categories ...) reads ONLY components with status PUBLISHED
```

### Workflow

`DRAFT → PENDING → UNDER_REVIEW → APPROVED → PUBLISHED`, and `UNDER_REVIEW → REJECTED`.
Everything else is refused with `409`. DRAFT exists only in the contributor's browser ("Save draft" uses
localStorage), so the first stored state is PENDING. Rejected and published submissions are final; a rejected
contributor submits again as a new submission (new token). Each move is one history row (`submission_history`)
plus an audit log line (`devlayers.audit` logger).

### Database (Flyway `V3__submissions_and_versions.sql`)

```mermaid
erDiagram
    categories ||--o{ component_submissions : "category_id"
    component_submissions ||--|{ submission_code : has
    component_submissions ||--o{ submission_tags : has
    component_submissions ||--|{ submission_history : "status changes"
    component_submissions }o--o| components : "published_component_id"
    components ||--|{ component_versions : "one row per version"
```

`component_submissions` (public random `public_id`, never the numeric id; `tracking_token_hash`; `active_slug` is
unique while a submission is open, so two people cannot hold the same slug even under a race), `submission_code`
(same VANILLA/REACT layout as `component_code`), `submission_tags`, `submission_history` (append-only; `feedback_public`
marks what the contributor may see), `component_versions` (code snapshot per version, unique `(component, version)`).
`components.current_version` is the version shown publicly. The migration gives every existing component version 1.0.0.
Submissions are deliberately **separate** from the catalog tables: nothing is copied over until publishing.

### API (`/api/v1`)

| Method and path | Access | Purpose |
| --- | --- | --- |
| `POST /submissions` | public, rate limited, 1 MB cap | Create a submission; returns `{id, trackingToken, ...}` once |
| `GET /submissions/{id}`, `/status`, `/history` | `id` + header `X-Tracking-Token` | Contributor view; no code, no moderator-only notes |
| `GET /moderation/submissions` | `X-Moderator-Token` | Queue: `status, category, search, sort(submittedAt,updatedAt,name), direction, page, size` |
| `GET /moderation/submissions/counts` | moderator | Count per status |
| `GET /moderation/submissions/{id}` | moderator | Code, validation problems, warnings, full history |
| `POST /moderation/submissions/{id}/claim` `approve` `reject` `publish` | moderator | Status moves. `reject` needs `{"reason": "..."}` (5-1000 chars, shown to the contributor); the others accept `{"note": "..."}` (internal) |
| `GET /components/{slug}/versions`, `/versions/{version}` | public | Version history; one version with its code |

`ComponentResponse` gained a `version` field. Errors keep the usual JSON shape; 429 carries `Retry-After`, 410 means an
expired tracking token. Swagger UI documents all of it when enabled.

### Validation (server side is authoritative)

The frontend checks the same rules for fast feedback, but the backend re-checks everything with the importer's
`ImportValidator` plus extra rules: name/slug/description/category/license/preview type, at least one valid tag,
author name 2-80 characters (not "DevLayers"), HTML required, every listed framework needs code and every code tab needs
its framework, code at most 60,000 characters per tab, no control or null characters, reserved slugs refused, malformed
JSON and wrong content types refused, request body at most 1 MB (checked from `Content-Length` **before** parsing; chunked
bodies are refused). Duplicate detection: slug already public, slug already in an open submission, identical code already
submitted or published (SHA-256 of the normalized code). Clients cannot choose status, popularity, featured or dates.
Submitted code is stored as inert text; the server never executes it, and previews run only in the sandboxed iframe.

### Tracking tokens (no accounts)

256 random bits (`dlt_...`), shown once on the confirmation page, never stored: only an **HMAC-SHA256** keyed with
`TRACKING_TOKEN_SECRET` is saved, and it is compared in constant time. Lookups need the random submission id *and* the
token; an unknown id and a wrong token both answer `404`. Tokens expire after 90 days (`410`). Status lookups are
rate limited. **Anyone holding the token and id can see that submission's status**, so treat it like a password; there is
no recovery if it is lost. With no `TRACKING_TOKEN_SECRET` the whole feature is off (404).

### Moderation security: what it is and is not

Because accounts were deferred, moderation uses **one shared secret** (`MODERATOR_TOKEN`, at least 32 characters, from
the environment, never in source control) sent in `X-Moderator-Token` and checked in an interceptor *before* any body is
read. With no secret the area answers 404. Repeated wrong tokens from one address are blocked (429). The frontend keeps
the token in memory only (reload = signed out). Optional `X-Moderator-Name` is an unverified label for the audit log.

Limitations, stated plainly: this is **not user authentication**. Anyone with the secret can do everything a moderator
can; actions cannot be attributed to a person (the name label is self-declared); secrets cannot be rotated per person or
revoked individually; a leaked secret means rotating it for everyone. The rate limiter is in memory per instance. The
moderation pages are a client route, so the **API** is what is protected, not the HTML. Put `/moderation` and
`/api/v1/moderation/**` behind additional deployment-layer protection (VPN, IP allow-list, basic auth or an identity-aware
proxy) and terminate TLS. **Migration path:** add accounts and roles (e.g. Spring Security with sessions or JWT), replace
`ModeratorAccessInterceptor` with role checks, store the real user id in `submission_history.changed_by`, and add a
contributor id to `component_submissions` so tracking tokens can become "my submissions".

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
`(status, submitted_at)`, category, slug and content hash. Public component and version reads are cached and all caches are
cleared after publishing. Search pages are not cached.

### Configuration

| Variable | Meaning |
| --- | --- |
| `TRACKING_TOKEN_SECRET` | Secret (>= 32 chars) hashing tracking tokens. Empty = submissions off. Changing it invalidates existing tokens |
| `MODERATOR_TOKEN` | Secret (>= 32 chars) for `/moderation`. Empty = moderation off |
| `TRACKING_TOKEN_TTL_DAYS` | Token lifetime, default 90 |
| `RATE_LIMIT_SUBMIT_LIMIT` / `RATE_LIMIT_STATUS_LIMIT` | Per address: 5 submissions per hour, 30 status lookups per 10 minutes |
| `RATE_LIMIT_TRUST_FORWARDED_FOR` | `true` only behind a trusted proxy that overwrites `X-Forwarded-For` |
| `CORS_ALLOWED_ORIGINS` | Must include the frontend origin (submissions and moderation allow GET/POST from it) |

Generate secrets with `openssl rand -base64 48`. Never commit them. If your host has no secret manager, put them in
the host's environment settings or an untracked `.env`, and say so in your runbook; do not hard-code them.
Logs go to stdout; audit lines have the form `moderation.publish id=... slug=... by=...`.

### Tests

Backend (JUnit, MockMvc on H2 in MySQL mode): `SubmissionApiTest` (validation, duplicates, limits, tokens, expiry),
`ModerationWorkflowTest` (access, queue, full submit -> publish journey, rejection, illegal transitions, update ->
version 1.1.0 with old code intact), `SubmissionRollbackTest` (failure mid-publish rolls back and is retryable),
`RateLimitApiTest`, `SubmissionDisabledAndLimitsTest`, and unit tests for the status machine, SemVer, tokens, rate
limiter, validator and code hashing. Frontend: `src/tests/community.test.jsx` (22 tests).

### Remaining limitations

No accounts, per-user moderation or contributor profiles; one shared moderator secret; in-memory rate limiting per
instance (add a gateway limit); a lost tracking token cannot be recovered; identical-code detection compares against
submissions and versions published after this migration (baseline versions created by the migration have no hash);
update submissions are reviewed by moderators but anyone may propose them for any component; no e-mail notifications;
the code editor has no linting beyond the live preview; reviewing React code is reading only (it is never executed).

## Install and run

```powershell
npm install
npm run dev        # http://localhost:5173
npm test           # Vitest, single run
npm run build      # production build to dist/
npm run preview    # serve dist/ at http://localhost:4173
```

## Environment

Copy `.env.example` to `.env`. `VITE_API_BASE_URL` (e.g. `http://localhost:8080/api/v1`) switches the app to the backend; leave it empty to use the bundled catalog. `VITE_SITE_URL` (e.g. `https://your-app.vercel.app`, no trailing slash) enables canonical/og tags in `index.html` and generates `sitemap.xml`. `VITE_` variables are public and compiled into the bundle: never put secrets in them. Backend secrets (database password, admin token) are plain environment variables of the backend only.

## Deploy (Vercel)

1. Push the project to GitHub.
2. Vercel → Add New → Project → import the repository. Framework preset: Vite (build `npm run build`, output `dist`; `vercel.json` already sets these and the SPA rewrite).
3. Add environment variable `VITE_SITE_URL` with the production URL, then Deploy. If you only know the URL after the first deploy, set it and redeploy.

Netlify works too: `netlify.toml` and `public/_redirects` provide the SPA fallback. For the API, add `VITE_API_BASE_URL=https://your-api.example.com/api/v1` as a build-time variable (it is baked in at build time, so rebuild after changing it) and add the frontend URL to the backend's `CORS_ALLOWED_ORIGINS`.

## Known limitations

- SEO metadata is set client-side; there is no prerendering, so crawlers that don't run JavaScript see only the default tags. The sitemap lists routes only.
- `popularity` is an editorial ranking value, not a usage count, and is never shown as a statistic.
- Built-in previews are first-party code. Studio previews run your own HTML/CSS/JS in a sandboxed iframe, and local React code is never executed. There are no server-side protections of any kind; headers in `vercel.json` are basic hardening only.
- The "customize" panel and a playground are not built; code is view/copy only.
- Favorites and Studio drafts live in one browser and are not synced (see Component Studio). In API mode, drafts are not shown in Explore until an admin imports them.
- The "saved only" filter sends favorite ids in the URL, so at most 100 are applied in API mode.
- Search uses `LIKE '%term%'`, which cannot use an index. That is fine for hundreds of components; a MySQL FULLTEXT index is the next step for a much larger catalog.

## Roadmap (not started)

Accounts and roles (to replace the shared moderator secret), synced favorites, reviews. Community submissions and moderation exist since Phase 5, without accounts.
