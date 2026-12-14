import { useEffect } from 'react';

const SITE_NAME = 'DevLayers';
export const DEFAULT_TITLE = `${SITE_NAME} — Build faster. Code smarter.`;
export const DEFAULT_DESCRIPTION =
  'DevLayers is a library of reusable UI components. Preview them live, inspect clean HTML, CSS, JavaScript and React code, and copy it into your project.';

const siteUrl = () => (import.meta.env.VITE_SITE_URL || window.location.origin).replace(/\/+$/, '');

/** Creates or updates a <meta>/<link> in <head>. Direct DOM access is required for document metadata. */
function upsert(tag, selectorAttr, selectorValue, attrs) {
  let element = document.head.querySelector(`${tag}[${selectorAttr}="${selectorValue}"]`);
  if (!element) {
    element = document.createElement(tag);
    element.setAttribute(selectorAttr, selectorValue);
    document.head.appendChild(element);
  }
  Object.entries(attrs).forEach(([key, value]) => element.setAttribute(key, value));
}

/**
 * Per-page SEO: unique title, description, canonical URL, Open Graph / Twitter
 * tags and a robots directive. Renders nothing.
 *
 * Note: the app is client-rendered, so crawlers that don't run JavaScript see
 * the site-wide tags in index.html. See README "Known limitations".
 */
export default function Seo({ title, description = DEFAULT_DESCRIPTION, path = '/', noindex = false, type = 'website' }) {
  useEffect(() => {
    const fullTitle = title ? `${title} · ${SITE_NAME}` : DEFAULT_TITLE;
    const url = `${siteUrl()}${path}`;
    document.title = fullTitle;

    upsert('meta', 'name', 'description', { content: description });
    upsert('meta', 'name', 'robots', { content: noindex ? 'noindex,follow' : 'index,follow' });
    upsert('link', 'rel', 'canonical', { href: url });
    upsert('meta', 'property', 'og:title', { content: fullTitle });
    upsert('meta', 'property', 'og:description', { content: description });
    upsert('meta', 'property', 'og:url', { content: url });
    upsert('meta', 'property', 'og:type', { content: type });
    upsert('meta', 'name', 'twitter:title', { content: fullTitle });
    upsert('meta', 'name', 'twitter:description', { content: description });
  }, [title, description, path, noindex, type]);

  return null;
}
