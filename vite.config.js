import { readdirSync } from 'node:fs';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Catalog React sources (src/catalog/<slug>/Component.jsx) are shown to users
 * verbatim, so they contain `import './Thing.css'`. That CSS is rendered inside
 * an isolated shadow root by ReactPreview, NOT globally, so those imports are
 * resolved to an empty module to stop the CSS leaking into the app.
 */
function stubCatalogCss() {
  const ID = '\0catalog-css-stub';
  return {
    name: 'devlayers:stub-catalog-css',
    enforce: 'pre',
    resolveId(source, importer) {
      if (importer && /[\\/]src[\\/]catalog[\\/]/.test(importer) && source.endsWith('.css')) return ID;
      return null;
    },
    load(id) {
      return id === ID ? 'export default "";' : null;
    },
  };
}

/** Injects canonical / og:url / og:image and emits sitemap.xml when VITE_SITE_URL is set. */
function siteMeta(siteUrl) {
  const base = siteUrl.replace(/\/+$/, '');
  return {
    name: 'devlayers:site-meta',
    transformIndexHtml(html) {
      if (!base) return html;
      const tags = [
        `<link rel="canonical" href="${base}/" />`,
        `<meta property="og:url" content="${base}/" />`,
        `<meta property="og:image" content="${base}/og-image.png" />`,
        `<meta name="twitter:image" content="${base}/og-image.png" />`,
      ].join('\n    ');
      return html.replace('</head>', `    ${tags}\n  </head>`);
    },
    generateBundle() {
      if (!base) return;
      const slugs = readdirSync('src/catalog', { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => d.name)
        .sort();
      const urls = ['/', '/explore', ...slugs.map((s) => `/components/${s}`)];
      const xml =
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
        urls.map((u) => `  <url><loc>${base}${u}</loc></url>`).join('\n') +
        '\n</urlset>\n';
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: xml });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    plugins: [stubCatalogCss(), react(), siteMeta(env.VITE_SITE_URL || '')],
    build: { target: 'es2022' },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: ['./src/tests/setup.js'],
      css: true,
      testTimeout: 30000,
      hookTimeout: 30000,
      include: ['src/**/*.test.{js,jsx}'],
    },
  };
});
