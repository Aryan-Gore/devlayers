/** Public version history of a published component (GET /components/{slug}/versions[/{version}]). */
import { apiGet, isApiEnabled } from './apiClient';

export const versionsAvailable = () => isApiEnabled();

export const getVersions = (slug, options) => apiGet(`/components/${encodeURIComponent(slug)}/versions`, options);

export const getVersion = (slug, version, options) =>
  apiGet(`/components/${encodeURIComponent(slug)}/versions/${encodeURIComponent(version)}`, options);
