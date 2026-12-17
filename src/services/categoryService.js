/**
 * Category data. With the API enabled it comes from GET /categories; otherwise it is derived from the
 * bundled catalog. Pages use these functions (or the re-exports in componentService) and never fetch directly.
 */
import { isApiEnabled } from './apiClient';
import { getCategorySummaries as localSummaries } from './localCatalogService';
import * as remote from './remoteCatalog';

/** Categories with real counts, most popular first. */
export function getCategorySummaries() {
  return isApiEnabled() ? remote.getCategorySummaries() : localSummaries();
}
