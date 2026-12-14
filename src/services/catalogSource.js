/**
 * The ONLY place that knows where catalog data comes from.
 *
 * Today: the file-based catalog in src/catalog, loaded lazily as its own chunk.
 * Phase 7: delete this file and have componentService.js call the Spring Boot
 * REST API instead. Nothing above the service layer changes.
 */
let pending;

export function loadCatalog() {
  pending ??= import('../data/components').then((module) => module.catalog);
  return pending;
}
