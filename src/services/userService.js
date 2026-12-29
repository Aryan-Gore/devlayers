/** Profile endpoints (/users/*). */
import { ApiError, apiGet, apiPut } from './apiClient';
import { updateUser } from './authSession';

export const PROFILE_LIMITS = Object.freeze({ fullNameMin: 2, fullNameMax: 80, bioMax: 500, avatarMax: 300, linkMax: 200 });

export const getMyProfile = (options) => apiGet('/users/me', { auth: true, retries: 0, ...options });

/** Saves the editable fields only. The role, status, email and username can not be changed from here. */
export async function updateMyProfile(values) {
  const { data } = await apiPut('/users/me', {
    fullName: values.fullName,
    bio: values.bio,
    avatarUrl: values.avatarUrl,
    websiteUrl: values.websiteUrl,
    githubUrl: values.githubUrl,
    linkedinUrl: values.linkedinUrl,
  }, { auth: true });
  updateUser(data);
  return data;
}

/** Public: only what the contributor chose to share. 404 for unknown, unverified or suspended accounts. */
export const getPublicProfile = (username, options) => apiGet(`/users/${encodeURIComponent(username)}`, { retries: 0, ...options });

export const isProfileMissing = (error) => error instanceof ApiError && error.status === 404;
