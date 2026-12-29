/**
 * Pure access rules shared by the route guards and the navigation. The server is the only real authority:
 * these helpers decide what the UI SHOWS, and every protected API call is checked again on the backend.
 */
export const ROLES = Object.freeze({ USER: 'USER', MODERATOR: 'MODERATOR', ADMIN: 'ADMIN' });

export const hasRole = (user, ...roles) => Boolean(user) && roles.includes(user.role);
export const canModerate = (user) => hasRole(user, ROLES.MODERATOR, ROLES.ADMIN);
export const isAdmin = (user) => hasRole(user, ROLES.ADMIN);

/**
 * What a route guard should do for the current session.
 *  - 'loading'   the first sign-in check has not finished yet (never redirect while it is running)
 *  - 'login'     nobody is signed in
 *  - 'forbidden' signed in, but the role is not enough
 *  - 'allowed'
 */
export function decideAccess({ status, user }, roles) {
  if (status === 'unknown') return 'loading';
  if (!user) return 'login';
  if (roles?.length && !roles.includes(user.role)) return 'forbidden';
  return 'allowed';
}

const AUTH_PAGES = new Set(['/login', '/register', '/forgot-password', '/reset-password', '/verify-email']);

/**
 * Only same-site paths are accepted as a "go back to" target, so a crafted link can never send a visitor to
 * another site after signing in. Accepts a path string or a router location ({ pathname, search, hash }).
 */
export function safeInternalPath(target, fallback = '/dashboard') {
  const text = typeof target === 'string'
    ? target
    : target && typeof target.pathname === 'string'
      ? `${target.pathname}${target.search ?? ''}${target.hash ?? ''}`
      : '';
  if (!text.startsWith('/') || text.startsWith('//') || text.startsWith('/\\')) return fallback;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f\\]/.test(text)) return fallback;
  const pathname = text.split(/[?#]/)[0];
  return AUTH_PAGES.has(pathname) ? fallback : text;
}

/** The links a signed-in user sees in the header, by role. */
export function accountLinks(user) {
  if (!user) return [];
  const links = [{ to: '/dashboard', label: 'Dashboard' }];
  if (canModerate(user)) links.push({ to: '/moderation', label: 'Moderation' });
  if (isAdmin(user)) links.push({ to: '/admin', label: 'Administration' });
  return links;
}
