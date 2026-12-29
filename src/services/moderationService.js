/**
 * Moderator API (/moderation/submissions...). Available to MODERATOR and ADMIN accounts: the request carries the
 * signed-in user's access token and the server checks the role again. Writes are never retried automatically.
 */
import { ApiError, apiGet, apiPost } from './apiClient';

export const SORTS = [
  { value: 'submittedAt:desc', label: 'Newest first' },
  { value: 'submittedAt:asc', label: 'Oldest first' },
  { value: 'reviewedAt:desc', label: 'Recently reviewed' },
  { value: 'name:asc', label: 'Name A–Z' },
];

export const STATUSES = ['PENDING', 'UNDER_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'REJECTED', 'PUBLISHED'];
export const STATUS_LABELS = {
  PENDING: 'Pending',
  UNDER_REVIEW: 'Under review',
  CHANGES_REQUESTED: 'Changes requested',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  PUBLISHED: 'Published',
  DRAFT: 'Draft',
};

/** Statuses a moderator has already decided on (the "recently reviewed" view). */
export const REVIEWED_STATUSES = 'CHANGES_REQUESTED,APPROVED,REJECTED,PUBLISHED';

/** 1-based UI page -> 0-based API page; returns { items, pagination } with the UI's 1-based shape. */
export async function listSubmissions({ status, category, search, sort = 'submittedAt:desc', page = 1, pageSize = 20 } = {}, options = {}) {
  const [sortField, direction] = sort.split(':');
  const body = await apiGet('/moderation/submissions', {
    auth: true,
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

export const getSubmissionCounts = (options) => apiGet('/moderation/submissions/counts', { auth: true, retries: 0, ...options });

export const getModerationDetail = (id, options) =>
  apiGet(`/moderation/submissions/${encodeURIComponent(id)}`, { auth: true, retries: 0, ...options });

/**
 * action: 'claim' | 'approve' | 'reject' | 'request-changes' | 'publish'.
 * body: { note } (internal, moderators only) or { reason } (shown to the contributor).
 */
export async function moderate(id, action, body = {}) {
  const { data } = await apiPost(`/moderation/submissions/${encodeURIComponent(id)}/${action}`, body, { auth: true });
  return data;
}

export function describeModerationError(error) {
  if (!(error instanceof ApiError)) return 'Something went wrong. Please try again.';
  if (error.network) return error.message;
  switch (error.status) {
    case 401: return 'Your session has ended. Please sign in again.';
    case 403: return error.message || 'You do not have permission to do that.';
    case 404: return 'That submission was not found.';
    case 409: return error.message;
    case 400: return error.details?.length ? `${error.message}: ${error.details.join('; ')}` : error.message;
    case 413: return 'The request was too large.';
    case 429: return 'Too many attempts. Wait a few minutes before trying again.';
    default: return error.message;
  }
}
