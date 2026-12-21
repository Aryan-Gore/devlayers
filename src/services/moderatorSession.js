/**
 * The moderator secret, kept IN MEMORY ONLY (never localStorage/sessionStorage, never a cookie, never in a URL).
 * Reloading the page signs the moderator out. It is one shared secret, not a user account.
 */
let token = '';
let name = '';
const listeners = new Set();

export const getModeratorToken = () => token;
export const getModeratorName = () => name;
export const hasModeratorToken = () => token !== '';

export function setModeratorSession(nextToken, nextName = '') {
  token = String(nextToken ?? '').trim();
  name = String(nextName ?? '').trim();
  listeners.forEach((listener) => listener());
}

export const clearModeratorSession = () => setModeratorSession('', '');

export function subscribeModerator(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
