/**
 * Submits Studio components to the controlled backend import (POST /admin/components/import).
 *
 * This is an owner tool, not a public feature: the server answers 404 unless an admin token is configured and
 * 401 unless the request carries it. The token is typed by the owner, held in component state only (never
 * stored) and sent in the X-Admin-Token header. Existing components are never overwritten: duplicates are
 * reported and skipped, or (strict mode) reject the whole file.
 */
import { ApiError, apiPost } from './apiClient';
import { buildExportPayload } from '../utils/componentExporter';

export const IMPORT_MODES = [
  { value: 'skip-duplicates', label: 'Skip duplicates', description: 'Import new components; report and skip ones that already exist.' },
  { value: 'strict', label: 'Strict', description: 'If anything is invalid or duplicated, import nothing.' },
];

/**
 * @returns {Promise<{rejected: boolean, report: object}>}
 * @throws {ApiError} for 401 (bad token), 404 (disabled), 413, network errors, ...
 */
export async function submitComponents(components, { token, mode = 'skip-duplicates', dryRun = false } = {}) {
  const body = buildExportPayload(components);
  try {
    const { data } = await apiPost('/admin/components/import', body, {
      params: { mode, dryRun: dryRun ? 'true' : undefined },
      headers: { 'X-Admin-Token': token },
      timeoutMs: 30_000,
    });
    return { rejected: false, report: data };
  } catch (error) {
    // Strict mode answers 409 with a full report of what was wrong.
    if (error instanceof ApiError && error.status === 409 && error.body?.items) {
      return { rejected: true, report: error.body };
    }
    throw error;
  }
}

/** A short human message for the failures an owner is likely to see. */
export function describeSubmitError(error) {
  if (!(error instanceof ApiError)) return 'Something went wrong while submitting.';
  if (error.status === 401) return 'The admin token was rejected.';
  if (error.status === 404) return 'Admin import is not enabled on this server (no ADMIN_IMPORT_TOKEN is configured).';
  if (error.status === 413) return 'The export is too large for one import. Submit fewer components.';
  if (error.network) return error.message;
  return error.details?.length ? `${error.message} (${error.details.join('; ')})` : error.message;
}
