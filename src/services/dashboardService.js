/** The signed-in user's own dashboard data (/dashboard/*). Every call is scoped to the caller by the server. */
import { apiDelete, apiGet, apiPost } from './apiClient';
import { normalizeComponent } from './remoteCatalog';

export const SUBMISSION_STATUSES = ['PENDING', 'UNDER_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'PUBLISHED', 'REJECTED'];

export const getOverview = (options) => apiGet('/dashboard/overview', { auth: true, retries: 0, ...options });

const toUiPagination = (raw, fallbackPage, fallbackSize) => ({
  currentPage: Number(raw?.currentPage) || fallbackPage,
  pageSize: Number(raw?.pageSize) || fallbackSize,
  totalItems: Number(raw?.totalItems) || 0,
  totalPages: Number(raw?.totalPages) || 0,
  hasNextPage: Boolean(raw?.hasNextPage),
  hasPreviousPage: Boolean(raw?.hasPreviousPage),
});

/** `status` is one status or a comma separated list. Pages are 1-based here, 0-based on the API. */
export async function listMySubmissions({ status = '', page = 1, pageSize = 10 } = {}, options) {
  const body = await apiGet('/dashboard/submissions', {
    auth: true,
    retries: 0,
    params: { status, page: Math.max(page - 1, 0), size: pageSize },
    ...options,
  });
  return { items: body.data ?? [], pagination: toUiPagination(body.pagination, page, pageSize) };
}

export async function listMyFavorites({ page = 1, pageSize = 12 } = {}, options) {
  const body = await apiGet('/dashboard/favorites', { auth: true, retries: 0, params: { page: Math.max(page - 1, 0), size: pageSize }, ...options });
  return { items: (body.data ?? []).map(normalizeComponent), pagination: toUiPagination(body.pagination, page, pageSize) };
}

export const getFavoriteIds = (options) => apiGet('/dashboard/favorites/ids', { auth: true, retries: 0, ...options });

/** Idempotent on the server: saving twice, or removing something that is not saved, is not an error. */
export const addFavorite = (componentId) => apiPost(`/dashboard/favorites/${encodeURIComponent(componentId)}`, undefined, { auth: true });
export const removeFavorite = (componentId) => apiDelete(`/dashboard/favorites/${encodeURIComponent(componentId)}`, { auth: true });
