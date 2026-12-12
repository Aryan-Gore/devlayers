# DevLayers

**Build faster. Code smarter.**
A community-driven library of reusable UI components: discover, preview, customize, copy and share.

Frontend-only MVP: React + Vite, plain JavaScript, a custom CSS design system (no Tailwind) and JSON-style component data. The Spring Boot + MySQL backend arrives in Phase 7.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build into dist/
npm run preview    # serve the production build locally
```

Requires Node 18+.

## Project status

| Phase | Scope | Status |
| --- | --- | --- |
| 1 | Foundation, design system, navigation, homepage | Done |
| 2 | Catalog, categories, search and filtering (Explore page) | Next |
| 3 | Component details + isolated live preview engine | Preview engine done, page pending |
| 4 | Code viewer, syntax highlighting, copy, download | Pending |
| 5 | Customization panel and playground | Pending |
| 6 | Submission form (pending-review workflow) | Pending |
| 7 | Spring Boot + MySQL backend | Pending |
| 8 | Auth, favorites, profiles, moderation | Pending |
| 9 | Testing, optimization, deployment | Pending |

## Structure and purpose of the major files

```
index.html                      Applies the saved theme before first paint (no flash), mounts #root
public/favicon.svg              Stacked-layers mark

src/
  main.jsx                      Entry: router + theme + toast providers, global CSS
  App.jsx                       Route table; every page is lazy-loaded (code-split)

  styles/
    tokens.css                  Design tokens: raw palette, type/space/radius scales, light + dark semantic tokens
    base.css                    Reset, typography, focus ring, .container, .sr-only, skip link
    ui.css                      Shared primitives: .btn, .badge, .input, .section, .link-arrow

  context/
    ThemeContext.jsx            Light/dark state, persisted to localStorage ("devlayers-theme")
    ToastContext.jsx            useToast().show(message, { type })

  data/
    site.js                     Nav, footer links, social links (edit here, not in components)
    categories.js               The 15 categories + icon keys
    components/*.js             ONE FILE PER COMPONENT: the catalog. Auto-discovered.
    components/_template.md     The metadata shape and rules for adding a component

  services/
    catalogService.js           The only module that knows where components come from
                                (Phase 7 swaps local files for the REST API here)
    newsletterService.js        Newsletter signup (localStorage for now)

  utils/
    previewDocument.js          Builds the sandboxed iframe document (CSP + escaping)
    validators.js, format.js, cx.js

  hooks/
    useInView.js                Lazy-mounts preview iframes when scrolled near
    useDocumentTitle.js

  components/
    common/                     Layout, Logo, Icon (inline SVG set), ThemeToggle,
                                SearchBar, ToastNotification, PhasePlaceholder
    navigation/                 Navbar (responsive, accessible menu), Footer
    cards/                      ComponentCard, ComponentGrid, CategoryCard
    preview/                    PreviewFrame (sandboxed iframe)
    forms/                      NewsletterForm
    home/                       Hero and each homepage section
    editor/, filters/           Reserved for Phases 2 and 4

  pages/                        Home, Explore, ComponentDetails, Playground, Submit, NotFound
```

## Adding a component

Create `src/data/components/<id>.js` following `_template.md`. Nothing else changes: it appears on the homepage, in its category count and on its details route automatically. Only list a framework in `frameworks` if you provide real source for it in `code`.

## Security model for previews

Community code is never executed in the app context. `PreviewFrame` renders it in an iframe with `sandbox="allow-scripts"` and no `allow-same-origin`, so the preview gets an opaque origin and cannot read the app's DOM, cookies or storage. A strict Content-Security-Policy inside each preview blocks network requests, external resources, nested frames and form posts.

## Design tokens

Palette (from the brief): Rose Red `#E11D48` (primary), Dark Rose `#BE123C` (hover), Rose Pink `#F43F5E` (secondary), Rose 50/100/200 for soft backgrounds and focus, Black hero, Dark Navy `#111827` for headings and footer, Gray 50–700 for surfaces, borders and text, Green `#15803D` for success, Amber `#F59E0B` for testimonial stars.

Dark theme additions needed for contrast and not in the brief: `#1F2937` (surface step), `#4ADE80` (success on dark), `#FB7185` (error text on dark), and near-black page backgrounds `#0A0C10` / `#0F131A`.

## Before launch

- Replace `SOCIAL_LINKS` in `src/data/site.js` with your real profiles (currently site roots).
- Replace the sample testimonials in `components/home/TestimonialsSection.jsx` with real feedback.
