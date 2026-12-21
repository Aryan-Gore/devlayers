/**
 * Moderator API (/moderation/submissions...). Every call sends the in-memory moderator secret in
 * X-Moderator-Token. Writes are never retried automatically.
 */
import { ApiError, apiGet, apiPost } from './apiClient';
import { getModeratorName, getModeratorToken } from './moderatorSession';

export const SORTS = [
  { value: 'submittedAt:desc', label: 'Newest first' },
  { value: 'submittedAt:asc', label: 'Oldest first' },
  { value: 'name:asc', label: 'Name A–Z' },
];

export const STATUSES = ['PENDING', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'PUBLISHED'];
export const STATUS_LABELS = { PENDING: 'Pending', UNDER_REVIEW: 'Under review', APPROVED: 'Approved', REJECTED: 'Rejected', PUBLISHED: 'Published', DRAFT: 'Draft' };

const headers = () => {
  const result = { 'X-Moderator-Token': getModeratorToken() };
  if (getModeratorName()) result['X-Moderator-Name'] = getModeratorName();
  return result;
};

/** 1-based UI page -> 0-based API page; returns { items, pagination } with the UI's 1-based shape. */
export async function listSubmissions({ status, category, search, sort = 'submittedAt:desc', page = 1, pageSize = 20 } = {}, options = {}) {
  const [sortField, direction] = sort.split(':');
  const body = await apiGet('/moderation/submissions', {
    headers: headers(),
    retries: 0,
    params: { status, category, search, sort: sortField, direction, page: Math.max(page - 1, 0), size: pageSize },
    ...options,
  });
  const p = body.pagination ?? {};
  return {
    items: body.data ?? [],
    pagination: {
      currentPage: Number(p.currentPage) || page,
      pageSize: Number(p.pageSize) || pageSize,
      totalItems: Number(p.totalItems) || 0,
      totalPages: Number(p.totalPages) || 0,
      hasNextPage: Boolean(p.hasNextPage),
      hasPreviousPage: Boolean(p.hasPreviousPage),
    },
  };
}

export const getSubmissionCounts = (options) => apiGet('/moderation/submissions/counts', { headers: headers(), retries: 0, ...options });

export const getModerationDetail = (id, options) =>
  apiGet(`/moderation/submissions/${encodeURIComponent(id)}`, { headers: headers(), retries: 0, ...options });

/** action: 'claim' | 'approve' | 'reject' | 'publish'. body: { note } or { reason }. */
export async function moderate(id, action, body = {}) {
  const { data } = await apiPost(`/moderation/submissions/${encodeURIComponent(id)}/${action}`, body, { headers: headers() });
  return data;
}

export function describeModerationError(error) {
  if (!(error instanceof ApiError)) return 'Something went wrong. Please try again.';
  if (error.network) return error.message;
  switch (error.status) {
    case 401: return 'The moderator token was rejected.';
    case 404: return error.message === 'Submission not found' ? 'That submission was not found.' : 'Moderation is not enabled on this server (no MODERATOR_TOKEN is configured).';
    case 409: return error.message;
    case 400: return error.details?.length ? `${error.message}: ${error.details.join('; ')}` : error.message;
    case 413: return 'The request was too large.';
    case 429: return 'Too many attempts. Wait a few minutes before trying again.';
    default: return error.message;
  }
}
