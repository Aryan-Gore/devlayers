/**
 * Community submissions (POST /submissions, GET /submissions/{id}/status|history).
 * All HTTP goes through apiClient. The tracking token is sent in the X-Tracking-Token header (never in the URL)
 * and is held only in component state: it is shown to the submitter once and cannot be recovered later.
 */
import { ApiError, apiGet, apiPost, isApiEnabled } from './apiClient';
import { parseTags } from '../utils/componentValidator';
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

/** @returns {Promise<{id, status, slug, trackingToken, trackingExpiresAt, submittedAt}>} @throws {ApiError} */
export async function createSubmission(draft) {
  const { data } = await apiPost('/submissions', buildSubmissionPayload(draft), { timeoutMs: 30_000 });
  return data;
}

const tokenHeader = (token) => ({ 'X-Tracking-Token': token });

export const getSubmissionStatus = (id, token, options) =>
  apiGet(`/submissions/${encodeURIComponent(id)}/status`, { headers: tokenHeader(token), retries: 0, ...options });

export const getSubmissionHistory = (id, token, options) =>
  apiGet(`/submissions/${encodeURIComponent(id)}/history`, { headers: tokenHeader(token), retries: 0, ...options });

/** Status plus history for the tracking page: { submission, history }. */
export async function trackSubmission(id, token) {
  const submission = await getSubmissionStatus(id, token);
  const history = await getSubmissionHistory(id, token);
  return { submission, history };
}

/** A short message for every failure a contributor can meet. Returns { message, field?: 'slug' | 'token' }. */
export function describeSubmissionError(error) {
  if (!(error instanceof ApiError)) return { message: 'Something went wrong. Please try again.' };
  if (error.network) return { message: `${error.message} Your work is still here: try again in a moment.` };
  switch (error.status) {
    case 400: return { message: error.details?.length ? 'The server found problems with the submission.' : error.message, details: error.details ?? [] };
    case 401: return { message: 'A valid tracking token is required.', field: 'token' };
    case 404: return { message: 'No submission matches that id and token. Check both for typos.', field: 'token' };
    case 409: return { message: error.message, field: 'slug' };
    case 410: return { message: 'This tracking token has expired, so the status can no longer be shown.', field: 'token' };
    case 413: return { message: 'The submission is too large. Shorten the code and try again.' };
    case 429: return { message: 'Too many requests from your connection. Please wait a few minutes and try again.' };
    case 503: return { message: 'The service is temporarily unavailable. Please try again shortly.' };
    default: return { message: error.status === 404 ? 'Not found.' : error.message };
  }
}

/** The not-enabled case: the server answers 404 on POST /submissions when no tracking secret is configured. */
export const isSubmissionsDisabled = (error) => error instanceof ApiError && error.status === 404;
