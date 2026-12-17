/**
 * Component service: the ONLY data boundary the UI talks to.
 *
 * Two interchangeable sources behind one contract:
 *   - VITE_API_BASE_URL set    -> the Spring Boot API (remoteCatalog.js): server-side search, filters,
 *                                 sorting and pagination.
 *   - VITE_API_BASE_URL empty  -> the bundled catalog plus browser-local Studio components
 *                                 (localCatalogService.js). No network needed.
 *
 * Every function is async. List responses are `{ data: [...], pagination: {...} }`; list items are
 * summaries (no React source), details load the full entry.
 *
 *   getComponents(params)      GET /components?page&size&search&category&framework&tags&sort&direction
 *   getComponentBySlug(slug)   GET /components/{slug}
 *   getRelatedComponents(slug) GET /components/{slug}/related
 *   getFacets()                GET /components/facets
 *   getCategorySummaries()     GET /categories
 *   getCatalogStats()          GET /stats
 *
 * Studio drafts (browser-local components) appear in Explore only in bundled mode. In API mode the
 * public catalog is the database, and a draft joins it only after an admin import.
 */
import { isApiEnabled } from './apiClient';
import * as local from './localCatalogService';
import * as remote from './remoteCatalog';

const source = () => (isApiEnabled() ? remote : local);

export const getComponents = (params) => source().getComponents(params);
export const getComponentBySlug = (slug) => source().getComponentBySlug(slug);
export const getRelatedComponents = (slug, limit) => source().getRelatedComponents(slug, limit);
export const getFacets = (options) => source().getFacets(options);
export const getCategorySummaries = () => source().getCategorySummaries();
export const getCatalogStats = () => source().getCatalogStats();
