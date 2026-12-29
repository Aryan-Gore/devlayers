/** Administration endpoints (/admin/*). The server allows them to ADMIN accounts only. */
import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from './apiClient';

const toUiPagination = (raw, fallbackPage, fallbackSize) => ({
  currentPage: Number(raw?.currentPage) || fallbackPage,
  pageSize: Number(raw?.pageSize) || fallbackSize,
  totalItems: Number(raw?.totalItems) || 0,
  totalPages: Number(raw?.totalPages) || 0,
  hasNextPage: Boolean(raw?.hasNextPage),
  hasPreviousPage: Boolean(raw?.hasPreviousPage),
});

const paged = async (path, params, page, pageSize, options) => {
  const body = await apiGet(path, { auth: true, retries: 0, params: { ...params, page: Math.max(page - 1, 0), size: pageSize }, ...options });
  return { items: body.data ?? [], pagination: toUiPagination(body.pagination, page, pageSize) };
};

export const getStatistics = (options) => apiGet('/admin/statistics', { auth: true, retries: 0, ...options });

export const listUsers = ({ search = '', role = '', status = '', page = 1, pageSize = 20 } = {}, options) =>
  paged('/admin/users', { search, role, status }, page, pageSize, options);

export const getUser = (id, options) => apiGet(`/admin/users/${encodeURIComponent(id)}`, { auth: true, retries: 0, ...options });

/** status: 'ACTIVE' | 'SUSPENDED'. A suspension ends the person's sessions at once. */
export async function setUserStatus(id, status, reason = '') {
  const { data } = await apiPatch(`/admin/users/${encodeURIComponent(id)}/status`, { status, reason: reason.trim() || undefined }, { auth: true });
  return data;
}

/** role: 'USER' | 'MODERATOR'. Administrators can not be created or changed through the API. */
export async function setUserRole(id, role) {
  const { data } = await apiPatch(`/admin/users/${encodeURIComponent(id)}/role`, { role }, { auth: true });
  return data;
}

/** Every filter is optional. `action` and `entityType` are exact codes; `search` looks in the action, entity id and details. */
export const listAuditLogs = ({ action = '', entityType = '', actorId = '', search = '', page = 1, pageSize = 25 } = {}, options) =>
  paged('/admin/audit-logs', { action, entityType, actorId, search }, page, pageSize, options);

export const listCategories = (options) => apiGet('/admin/categories', { auth: true, retries: 0, ...options });

export async function createCategory({ name, description }) {
  const { data } = await apiPost('/admin/categories', { name, description }, { auth: true });
  return data;
}

export async function updateCategory(id, { name, description, enabled }) {
  const { data } = await apiPut(`/admin/categories/${encodeURIComponent(id)}`, { name, description, enabled }, { auth: true });
  return data;
}

export const deleteCategory = (id) => apiDelete(`/admin/categories/${encodeURIComponent(id)}`, { auth: true });

/** A sentence for the person using the admin pages. The server's own message is kept: it says exactly what was refused. */
export function describeAdminError(error) {
  if (error?.sessionExpired || error?.status === 401) return 'Your session has ended. Please log in again.';
  if (error?.network) return 'The server could not be reached. Check your connection and try again.';
  if (error?.status === 429) return error.retryAfter ? `Too many requests. Try again in ${error.retryAfter} seconds.` : 'Too many requests. Try again in a moment.';
  const details = Array.isArray(error?.details) && error.details.length > 0 ? ` ${error.details.join(' ')}` : '';
  return `${error?.message || 'The request failed.'}${details}`.trim();
}
