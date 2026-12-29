/**
 * Account endpoints (/auth/*). All HTTP goes through apiClient. Passwords are sent once, over the wire, and are
 * never kept: not in state after the request, not in storage, not in logs. The access token goes to the in-memory
 * session store; the refresh token is an HttpOnly cookie this code can neither read nor write.
 */
import { ApiError, apiGet, apiPost } from './apiClient';
import { clearSession, forgetSignIn, rememberSignIn, setSession, updateUser } from './authSession';

/** Create an account. The server answers { message }; nobody is signed in until they log in. */
export async function register(form) {
  const { data } = await apiPost('/auth/register', {
    fullName: form.fullName,
    username: form.username,
    email: form.email,
    password: form.password,
    confirmPassword: form.confirmPassword,
    acceptTerms: form.acceptTerms === true,
  });
  return data;
}

/** `identifier` is an email address or a username. Resolves to the signed-in account. */
export async function login({ identifier, password }) {
  const { data } = await apiPost('/auth/login', { identifier: String(identifier ?? '').trim(), password });
  setSession(data);
  rememberSignIn();
  return data.user;
}

/** Ends this browser's session. Local state is always cleared, even if the server could not be reached. */
export async function logout() {
  try {
    await apiPost('/auth/logout');
  } catch {
    /* the cookie may outlive a failed call; it still expires on its own and is revoked on the next sign-in */
  } finally {
    clearSession();
    forgetSignIn();
  }
}

/** Ends every session of this account (all devices). */
export async function logoutEverywhere() {
  await apiPost('/auth/logout-all', undefined, { auth: true });
  clearSession();
  forgetSignIn();
}

/** Reloads the signed-in account (for example after the email was verified in another tab). */
export async function fetchCurrentUser() {
  const user = await apiGet('/auth/me', { auth: true, retries: 0 });
  updateUser(user);
  return user;
}

export async function verifyEmail(token) {
  const { data } = await apiPost('/auth/verify-email', { token });
  return data;
}

export async function resendVerification(email) {
  const { data } = await apiPost('/auth/resend-verification', { email: String(email ?? '').trim() });
  return data;
}

export async function forgotPassword(email) {
  const { data } = await apiPost('/auth/forgot-password', { email: String(email ?? '').trim() });
  return data;
}

export async function resetPassword({ token, password, confirmPassword }) {
  const { data } = await apiPost('/auth/reset-password', { token, password, confirmPassword });
  return data;
}

/** Other devices are signed out by the server; this device receives a fresh session. */
export async function changePassword({ currentPassword, newPassword, confirmPassword }) {
  const { data } = await apiPost('/auth/change-password', { currentPassword, newPassword, confirmPassword }, { auth: true });
  setSession(data);
  return data.user;
}

// ---- turning failures into words the form can show ------------------------------------------------------------

/** "must contain a digit" -> "Must contain a digit." (the server sends lower-case fragments after the field name). */
const sentence = (text) => {
  const trimmed = String(text ?? '').trim();
  if (!trimmed) return trimmed;
  const capitalized = trimmed[0].toUpperCase() + trimmed.slice(1);
  return /[.!?]$/.test(capitalized) ? capitalized : `${capitalized}.`;
};

/** "password: must contain a digit" -> { password: 'Must contain a digit.' }; anything else is a general problem. */
export function parseProblems(details = []) {
  const fields = {};
  const general = [];
  for (const line of details) {
    const match = /^([A-Za-z][A-Za-z0-9]*): (.+)$/.exec(String(line));
    if (match) fields[match[1]] = fields[match[1]] ? `${fields[match[1]]} ${sentence(match[2])}` : sentence(match[2]);
    else general.push(sentence(line));
  }
  return { fields, general };
}

const waitText = (seconds) => {
  if (!seconds) return 'a few minutes';
  const minutes = Math.ceil(seconds / 60);
  return minutes <= 1 ? 'a minute' : `${minutes} minutes`;
};

/**
 * @returns {{ message: string, fields: Record<string,string>, general: string[] }}
 * Messages never reveal more than the server said: a failed sign-in stays "invalid email/username or password".
 */
export function describeAuthError(error) {
  if (!(error instanceof ApiError)) return { message: 'Something went wrong. Please try again.', fields: {}, general: [] };
  const { fields, general } = parseProblems(error.details);
  const hasFields = Object.keys(fields).length > 0;
  if (error.network) return { message: `${error.message} Check your connection and try again.`, fields, general };
  switch (error.status) {
    case 400:
      return { message: hasFields ? 'Please fix the highlighted fields.' : error.message, fields, general };
    case 409:
      return { message: hasFields ? 'Some of these details are already in use.' : error.message, fields, general };
    case 413:
      return { message: 'That request was too large.', fields, general };
    case 429:
      return { message: `Too many attempts. Please wait ${waitText(error.retryAfter)} and try again.`, fields, general };
    case 503:
      return { message: 'The service is temporarily unavailable. Please try again shortly.', fields, general };
    default:
      return { message: error.message || 'Something went wrong. Please try again.', fields, general };
  }
}
