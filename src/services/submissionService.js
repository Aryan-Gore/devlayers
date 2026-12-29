/**
 * Community submissions (/submissions...). Submitting needs a signed-in account with a verified email address:
 * the server links every submission to its creator, and only the creator (or a moderator) can read or edit it.
 *
 * Submissions made BEFORE accounts existed were tracked with a token instead. They can still be looked up with
 * that token (sent in the X-Tracking-Token header, never in the URL, and held only in component state) and
 * claimed by the signed-in person who holds it.
 * All HTTP goes through apiClient.
 */
import { ApiError, apiGet, apiPost, apiPut, isApiEnabled } from './apiClient';
import { parseTags, emptyDraft } from '../utils/componentValidator';
import { FRAMEWORKS } from '../data/frameworks';

export const canSubmit = () => isApiEnabled();

/** Draft (form state) -> the JSON body the backend expects. Only listed frameworks send code. */
export function buildSubmissionPayload(draft) {
  const code = {};
  for (const framework of FRAMEWORKS) {
    const text = (draft.code?.[framework.codeKey] ?? '').replace(/\r\n/g, '\n');
    code[framework.codeKey] = draft.frameworks.includes(framework.name) ? text : '';
  }
  const payload = {
    name: draft.name.trim(),
    slug: draft.slug,
    description: draft.description.trim(),
    category: draft.category,
    frameworks: FRAMEWORKS.filter((f) => draft.frameworks.includes(f.name)).map((f) => f.name),
    tags: parseTags(draft.tags),
    author: (draft.author ?? '').trim(),
    license: draft.license,
    previewType: draft.previewType,
    code,
  };
  if (draft.updatesSlug?.trim()) {
    payload.updatesSlug = draft.updatesSlug.trim();
    payload.versionBump = draft.versionBump || 'minor';
    payload.versionDescription = (draft.versionDescription ?? '').trim();
  }
  return payload;
}

/** The server's view of a submission (GET /submissions/{id}) -> form state, so an owner can edit it. */
export function submissionToDraft(submission) {
  const base = emptyDraft();
  return {
    ...base,
    name: submission.name ?? '',
    slug: submission.slug ?? '',
    description: submission.description ?? '',
    category: submission.category ?? '',
    frameworks: FRAMEWORKS.filter((f) => (submission.frameworks ?? []).includes(f.name)).map((f) => f.name),
    tags: (submission.tags ?? []).join(', '),
    license: submission.license ?? base.license,
    previewType: submission.previewType ?? base.previewType,
    code: { ...base.code, ...Object.fromEntries(Object.entries(submission.code ?? {}).filter(([, value]) => typeof value === 'string')) },
    author: submission.author ?? '',
    updatesSlug: submission.updatesSlug ?? '',
    versionBump: submission.versionBump || 'minor',
    versionDescription: submission.versionDescription ?? '',
  };
}

/** @returns {Promise<{id, status, slug, submittedAt}>} @throws {ApiError} */
export async function createSubmission(draft) {
  const { data } = await apiPost('/submissions', buildSubmissionPayload(draft), { auth: true, timeoutMs: 30_000 });
  return data;
}

/** The owner's full view of one submission, including feedback and what they may do next. */
export const getMySubmission = (id, options) =>
  apiGet(`/submissions/${encodeURIComponent(id)}`, { auth: true, retries: 0, ...options });

export const getMySubmissionHistory = (id, options) =>
  apiGet(`/submissions/${encodeURIComponent(id)}/history`, { auth: true, retries: 0, ...options });

/** Replaces the content of a submission that is still editable (PENDING or CHANGES_REQUESTED). */
export async function updateSubmission(id, draft) {
  const { data } = await apiPut(`/submissions/${encodeURIComponent(id)}`, buildSubmissionPayload(draft), { auth: true, timeoutMs: 30_000 });
  return data;
}

/** CHANGES_REQUESTED -> PENDING: hands the improved submission back to the moderators. */
export async function resubmitSubmission(id) {
  const { data } = await apiPost(`/submissions/${encodeURIComponent(id)}/resubmit`, undefined, { auth: true });
  return data;
}

// ---- submissions made before accounts existed ------------------------------------------------------------------

const tokenHeader = (token) => ({ 'X-Tracking-Token': token });

export const getSubmissionStatus = (id, token, options) =>
  apiGet(`/submissions/${encodeURIComponent(id)}/status`, { headers: tokenHeader(token), auth: 'optional', retries: 0, ...options });

export const getSubmissionHistory = (id, token, options) =>
  apiGet(`/submissions/${encodeURIComponent(id)}/history`, { headers: tokenHeader(token), auth: 'optional', retries: 0, ...options });

/** Status plus history for the tracking page: { submission, history }. */
export async function trackSubmission(id, token) {
  const submission = await getSubmissionStatus(id, token);
  const history = await getSubmissionHistory(id, token);
  return { submission, history };
}

/** Attaches a pre-accounts submission to the signed-in account. Needs its tracking token. */
export async function claimLegacySubmission(id, token) {
  const { data } = await apiPost(`/submissions/${encodeURIComponent(id)}/claim-legacy`, undefined, { auth: true, headers: tokenHeader(token) });
  return data;
}

/** A short message for every failure a contributor can meet. Returns { message, details?, field?: 'slug' | 'token' }. */
export function describeSubmissionError(error) {
  if (!(error instanceof ApiError)) return { message: 'Something went wrong. Please try again.' };
  if (error.network) return { message: `${error.message} Your work is still here: try again in a moment.` };
  switch (error.status) {
    case 400: return { message: error.details?.length ? 'The server found problems with the submission.' : error.message, details: error.details ?? [] };
    case 401: return error.sessionExpired
      ? { message: 'Your session has ended. Sign in again; your work is still here.' }
      : { message: 'A valid tracking token is required.', field: 'token' };
    case 403: return { message: error.message || 'You are not allowed to do that.' };
    case 404: return { message: 'No submission matches that id (and tracking token, if one is needed). Check for typos.', field: 'token' };
    case 409: return { message: error.message, field: 'slug' };
    case 410: return { message: 'This tracking token has expired, so the status can no longer be shown.', field: 'token' };
    case 413: return { message: 'The submission is too large. Shorten the code and try again.' };
    case 429: return { message: 'Too many requests from your connection. Please wait a few minutes and try again.' };
    case 503: return { message: 'The service is temporarily unavailable. Please try again shortly.' };
    default: return { message: error.message };
  }
}
