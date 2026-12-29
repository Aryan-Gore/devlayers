/**
 * Browser-side checks that mirror the server's account rules, so people see problems before they submit.
 * The server runs every check again and has the final word; these are a convenience, never a defence.
 */
import { isPasswordAcceptable, passwordChecks } from './passwordRules';

export const USERNAME_PATTERN = /^[a-z0-9][a-z0-9_-]{2,29}$/;
const EMAIL_PATTERN = /^[A-Za-z0-9._%+'-]{1,64}@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,24}$/;

export const RESERVED_USERNAMES = new Set([
  'me', 'admin', 'administrator', 'root', 'system', 'support', 'help', 'moderator', 'moderation', 'mod',
  'devlayers', 'componenthub', 'api', 'null', 'undefined', 'anonymous', 'user', 'users', 'staff',
  'official', 'security', 'abuse', 'postmaster', 'webmaster', 'info', 'contact', 'noreply', 'no-reply',
  'login', 'logout', 'register', 'signup', 'signin', 'settings', 'dashboard', 'profile', 'account',
]);

export const collapseSpaces = (value) => String(value ?? '').trim().replace(/\s+/g, ' ');
export const normalizeUsername = (value) => String(value ?? '').trim().toLowerCase();
export const normalizeEmail = (value) => String(value ?? '').trim().toLowerCase();

export function emailProblem(raw) {
  const email = normalizeEmail(raw);
  if (!email) return 'Enter your email address.';
  const local = email.split('@')[0];
  if (email.length > 254 || !EMAIL_PATTERN.test(email) || local.startsWith('.') || local.endsWith('.') || local.includes('..')) {
    return 'Enter a valid email address.';
  }
  return '';
}

export function fullNameProblem(raw) {
  const name = collapseSpaces(raw);
  if (!name) return 'Enter your full name.';
  if (name.length < 2 || name.length > 80) return 'Your name must be 2 to 80 characters.';
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f-\u009f]/.test(name)) return 'Your name contains characters that are not allowed.';
  if (!/\p{L}/u.test(name)) return 'Your name must contain at least one letter.';
  return '';
}

export function usernameProblem(raw) {
  const username = normalizeUsername(raw);
  if (!username) return 'Choose a username.';
  if (!USERNAME_PATTERN.test(username)) return 'Use 3 to 30 letters, digits, hyphens or underscores, starting with a letter or digit.';
  if (RESERVED_USERNAMES.has(username)) return 'This username is reserved. Please choose another.';
  return '';
}

/** @returns {{ errors: Record<string, string>, valid: boolean }} */
export function validateRegistration(form) {
  const errors = {};
  const fullName = fullNameProblem(form.fullName);
  if (fullName) errors.fullName = fullName;
  const username = usernameProblem(form.username);
  if (username) errors.username = username;
  const email = emailProblem(form.email);
  if (email) errors.email = email;
  if (!isPasswordAcceptable(form.password, { username: normalizeUsername(form.username), email: normalizeEmail(form.email) })) {
    errors.password = 'Your password does not meet the requirements listed below.';
  }
  if (!form.confirmPassword) errors.confirmPassword = 'Repeat your password.';
  else if (form.password !== form.confirmPassword) errors.confirmPassword = 'The passwords do not match.';
  if (!form.acceptTerms) errors.acceptTerms = 'You must accept the terms to create an account.';
  return { errors, valid: Object.keys(errors).length === 0 };
}

/** Used by reset-password and change-password. `who` lets the checks reject a password that contains the username. */
export function validateNewPassword({ password, confirmPassword }, who) {
  const errors = {};
  if (!isPasswordAcceptable(password, who)) errors.password = 'Your password does not meet the requirements listed below.';
  if (!confirmPassword) errors.confirmPassword = 'Repeat your new password.';
  else if (password !== confirmPassword) errors.confirmPassword = 'The passwords do not match.';
  return { errors, valid: Object.keys(errors).length === 0 };
}

/** '' when fine; otherwise a short message. Mirrors the server: https only, public host, optional domain list. */
export function webAddressProblem(raw, { max = 200, domains = [] } = {}) {
  const text = String(raw ?? '').trim();
  if (!text) return '';
  if (text.length > max) return `Use at most ${max} characters.`;
  // eslint-disable-next-line no-control-regex
  if (/[\s\u0000-\u001f\u007f]/.test(text)) return 'This address must not contain spaces.';
  let url;
  try {
    url = new URL(text);
  } catch {
    return 'Enter a full address starting with https://';
  }
  if (url.protocol !== 'https:') return 'The address must start with https://';
  if (url.username || url.password) return 'The address must not contain a username or password.';
  const host = url.hostname.toLowerCase();
  if (host === 'localhost' || /^[0-9.]+$/.test(host) || host.includes(':') || host.startsWith('[')) return 'Use a public host name.';
  if (domains.length > 0 && !domains.some((domain) => host === domain || host.endsWith(`.${domain}`))) {
    return `This must be a ${domains.join(' or ')} address.`;
  }
  return '';
}

export function validateProfile(values) {
  const errors = {};
  const fullName = fullNameProblem(values.fullName);
  if (fullName) errors.fullName = fullName;
  if (String(values.bio ?? '').trim().length > 500) errors.bio = 'Your bio can have at most 500 characters.';
  const avatar = webAddressProblem(values.avatarUrl, { max: 300 });
  if (avatar) errors.avatarUrl = avatar;
  const website = webAddressProblem(values.websiteUrl, { max: 200 });
  if (website) errors.websiteUrl = website;
  const github = webAddressProblem(values.githubUrl, { max: 200, domains: ['github.com'] });
  if (github) errors.githubUrl = github;
  const linkedin = webAddressProblem(values.linkedinUrl, { max: 200, domains: ['linkedin.com'] });
  if (linkedin) errors.linkedinUrl = linkedin;
  return { errors, valid: Object.keys(errors).length === 0 };
}

export { passwordChecks };

/** The address as a normalized string if (and only if) it is a well-formed https URL; otherwise null. */
export function safeHttpsUrl(value) {
  try {
    const url = new URL(String(value ?? '').trim());
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}
